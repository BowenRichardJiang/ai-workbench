/**
 * DSH host half of AI Workbench v0.4.
 *
 * Owns the local workflow engine, serves its same-origin API, registers the
 * chat-driven project-director skill, runs DSH subagent steps, and wakes the
 * originating conversation when a workflow finishes so it can summarize.
 */

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WorkbenchEngine, WorkbenchError, AGENT_LABEL, MODE_LABEL, WORKBENCH_VERSION, summarizeUsage, officialUnavailable, redactProgress } from './lib/engine.js';
import { API_PREFIX, createApiHandler } from './lib/api.js';

export const name = 'ai-workbench';
export const inject = ['webServer', 'tools', 'skills', 'subagents'];

const VERSION = WORKBENCH_VERSION;
const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.join(MODULE_DIR, 'skills', 'multi-ai');
const SKILL_NAME = 'multi-ai';
const SKILL_DESCRIPTION = '多AI独立盲审或接力协作。按任务派给 Codex、Claude Code、Antigravity、WorkBuddy 或 DSH 子代理。官方后端权限由插件配置，其他成员继承主对话权限。完成后自动汇总。';
const OFFICIAL_NOTICE = '官方后端要求发起会话在线，仅返回最终答复，无内部进度、用量或文件清单。权限由官方 provider 的 permissionMode 配置，不继承工作台权限快照。';

const output = {
  schema: {
    type: 'object',
    properties: {
      report: { type: 'string' },
      workflowId: { type: 'string' },
      status: { type: 'string' },
      mode: { type: 'string' },
      nextOffset: { type: 'integer' },
    },
    required: ['report'],
    additionalProperties: false,
  },
  render: (_args, value) => [{ type: 'text', text: String(value?.report ?? '') }],
};

export function clipText(text, max = 8000) {
  const value = String(text ?? '');
  if (value.length <= max) return value;
  const headLength = Math.max(0, Math.floor(max * 0.55));
  const tailLength = Math.max(0, max - headLength);
  return `${value.slice(0, headLength)}\n\n…（中间省略 ${value.length - headLength - tailLength} 字符；用 step + offset 分段读取全文）…\n\n${value.slice(-tailLength)}`;
}

const SANDBOX_LABEL = {
  'danger-full-access': '完全访问',
  'workspace-write': '工作目录可写',
  'read-only': '只读',
};
const APPROVAL_LABEL = { never: '不询问', ask: '按需询问' };

export function permissionSummary(permission) {
  if (!permission) return '未知权限';
  const source = permission.source === 'session'
    ? '继承主对话'
    : permission.source === 'default'
      ? '工作台默认'
      : permission.source === 'legacy'
        ? '旧版设置'
        : '权限快照';
  return `${source} · ${SANDBOX_LABEL[permission.sandbox] ?? permission.sandbox} · ${APPROVAL_LABEL[permission.approval] ?? permission.approval}`;
}

/** Capture the main conversation's effective permission bundle at dispatch time. */
export function captureSessionPermission(ctx, agent) {
  const session = agent?.session;
  if (!session) return null;
  let preset = null;
  let sandbox = null;
  let approval = null;
  try {
    const presets = ctx.get('permissionPresets');
    preset = presets?.current(session) ?? null;
    if (preset && preset !== 'custom' && preset !== 'CUSTOM_PRESET') {
      const spec = presets.resolve(preset);
      sandbox = spec?.sandbox ?? null;
      approval = spec?.approval ?? null;
    }
  } catch {}
  try {
    if (!sandbox) sandbox = ctx.get('sandboxPolicy')?.resolve({ session })?.mode ?? null;
  } catch {}
  try {
    if (!approval) approval = ctx.get('approval')?.overrideOf(session) ?? null;
  } catch {}
  return {
    preset: preset === 'CUSTOM_PRESET' ? 'custom' : (preset ?? 'custom'),
    sandbox: sandbox ?? 'workspace-write',
    approval: approval ?? 'ask',
    source: 'session',
    capturedAt: Date.now(),
  };
}

/** Default policy for manual workflows that have no originating conversation. */
export function captureDefaultPermission(ctx) {
  try {
    const presets = ctx.get('permissionPresets');
    const preset = presets?.catalog?.()?.defaultPreset;
    if (preset) {
      const spec = presets.resolve(preset);
      return {
        preset,
        sandbox: spec.sandbox,
        approval: spec.approval,
        source: 'default',
        capturedAt: Date.now(),
      };
    }
  } catch {}
  let sandbox = 'workspace-write';
  try { sandbox = ctx.get('sandboxPolicy')?.defaultMode ?? sandbox; } catch {}
  return {
    preset: 'deployment-default',
    sandbox,
    approval: 'ask',
    source: 'default',
    capturedAt: Date.now(),
  };
}

function isSubagentCaller(ctx, agent) {
  // Fail closed: an unknown caller or a missing subagent service must not be
  // mistaken for a trusted top-level project director.
  if (!agent) return true;
  try {
    const subagents = ctx.get('subagents');
    if (!subagents || typeof subagents.rootOf !== 'function') return true;
    return subagents.rootOf(agent) !== agent;
  } catch {
    return true;
  }
}

function agentText(providers) {
  if (!providers) return '仍在检测本机 Codex、Antigravity 和 WorkBuddy…';
  const lines = ['codex', 'antigravity'].map((key) => {
    const provider = providers[key];
    if (!provider?.available) return `${AGENT_LABEL[key]}：不可用（${provider?.error ?? '未检测到'}）`;
    return `${AGENT_LABEL[key]}：可用${provider.version ? `，版本 ${provider.version}` : ''}`;
  });
  const workbuddy = providers.workbuddy;
  if (!workbuddy?.available) {
    lines.push(`WorkBuddy：不可用（${workbuddy?.error ?? '未检测到'}）`);
  } else {
    const parts = [
      `版本 ${workbuddy.version ?? '未知'}${workbuddy.desktopVersion ? `（桌面版 ${workbuddy.desktopVersion}）` : ''}`,
    ];
    if (workbuddy.defaultModel) {
      parts.push(`默认本地模型 ${workbuddy.defaultModelName ?? workbuddy.defaultModel}（不消耗 WorkBuddy credits）`);
    } else {
      parts.push('未配置本地模型；云端模型需先在 CodeBuddy CLI 独立配置中登录');
    }
    lines.push(`WorkBuddy：可用，${parts.join('；')}`);
  }
  lines.push('DSH 子代理：仅由对话发起的工作流可用');
  return lines.join('\n');
}

function formatWalletAmount(wallet) {
  const amount = Number(wallet?.balance);
  const currency = String(wallet?.currency ?? '');
  const symbol = currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : `${currency} `;
  const formatted = Number.isFinite(amount)
    ? amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    : String(wallet?.balance ?? '0');
  return `${symbol}${formatted}`;
}

function formatCreditValue(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return number.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

/**
 * Build a readable report. Without `step`, every result keeps both ends and
 * advertises its full length. With `step`, returns a paged slice and the next
 * offset so the project director can read arbitrarily long results completely.
 */
function stepDetails(step) {
  const lines = [];
  if (step.backend?.provider) lines.push(`官方后端 ${step.backend.provider}。权限由插件配置，仅最终答复，无用量。`);
  if (step.artifacts?.length) {
    lines.push(`文件清单（provider 报告 ${step.artifacts.length} 项，未核实落盘）`);
    for (const item of step.artifacts.slice(0, 20)) lines.push(`- ${item.path} · ${item.action} · ${item.status}`);
    if (step.artifacts.length > 20) lines.push('其余文件请在工作台查看。');
  }
  return lines;
}

function workflowPermissions(workflow) {
  const lines = [];
  if (workflow.steps.some((step) => !step.backend?.provider)) lines.push(`非官方后端权限快照：${permissionSummary(workflow.permission)}`);
  if (workflow.steps.some((step) => step.backend?.provider)) lines.push(OFFICIAL_NOTICE);
  return lines.join('\n');
}

export function workflowReadResult(workflow, options = {}) {
  const includeLogs = options.includeLogs === true;
  const requestedLimit = Number.isFinite(options.limit) ? Math.trunc(options.limit) : null;
  const pageLimit = Math.max(500, Math.min(30000, requestedLimit ?? 8000));
  const overviewLimit = Math.max(500, Math.min(12000, requestedLimit ?? 2500));
  const usage = workflow.usage ?? summarizeUsage(workflow.steps);
  const delivery = workflow.delivery?.status ?? 'skipped';
  const header = [
    `工作流：${workflow.title}`,
    `工作流编号：${workflow.id}`,
    `状态：${workflow.status}${workflow.error ? `（${workflow.error}）` : ''}`,
    `协作方式：${MODE_LABEL[workflow.mode] ?? '顺序接力'}（${workflow.mode ?? 'relay'}）`,
    workflowPermissions(workflow),
    `回传状态：${delivery}${workflow.delivery?.error ? `（${workflow.delivery.error}）` : ''}`,
    `Token 累计：输入 ${usage.inputTokens} / 输出 ${usage.outputTokens}${usage.totalOnlyTokens ? ` / 仅上报总量 ${usage.totalOnlyTokens}` : ''} / 合计 ${usage.totalTokens}（${usage.usageRecords ?? usage.stepsWithUsage} 条记录；含此前尝试）`,
    `工作目录：${workflow.cwd}`,
  ];

  if (options.step != null) {
    const stepNumber = Number(options.step);
    if (!Number.isInteger(stepNumber) || stepNumber < 1 || stepNumber > workflow.steps.length) {
      throw new WorkbenchError(`step 必须是 1 到 ${workflow.steps.length} 之间的整数。`);
    }
    const step = workflow.steps[stepNumber - 1];
    const output = String(step.output ?? '');
    const start = Math.max(0, Math.min(output.length, Number.isFinite(options.offset) ? Math.trunc(options.offset) : 0));
    const end = Math.min(output.length, start + pageLimit);
    const slice = output.slice(start, end);
    const nextOffset = end < output.length ? end : null;
    const lines = [
      ...header,
      '',
      `— 第 ${stepNumber}/${workflow.steps.length} 位成员 · ${AGENT_LABEL[step.agent] ?? step.agent} · ${step.status}${step.promptChars ? ` · 提示 ${step.promptChars} 字符` : ''}${step.requestedModel ? ` · 请求模型 ${step.requestedModel}` : ''}${step.requestedEffort ? ` · 强度 ${step.requestedEffort}` : ''}`,
      `任务：${step.instruction}`,
      ...stepDetails(step),
      step.error ? `错误：${step.error}` : '',
      `结果总长：${output.length} 字符；本段范围：${output.length ? `${start + 1}–${end}` : '0–0'}。`,
      slice ? `结果片段：\n${slice}` : '结果片段：（空）',
      nextOffset == null ? '已读到结果末尾。' : `next_offset：${nextOffset}（还有 ${output.length - end} 字符；用相同 step 和 offset=${nextOffset} 继续读取）`,
    ].filter((line) => line !== '');
    if (includeLogs && step.logs?.length) {
      lines.push('', '最近日志：');
      for (const entry of step.logs.slice(-30)) lines.push(`- ${entry.text}`);
    }
    return { report: lines.join('\n'), nextOffset };
  }

  const lines = [...header];
  workflow.steps.forEach((step, index) => {
    lines.push('', `— 第 ${index + 1} 位成员 · ${AGENT_LABEL[step.agent] ?? step.agent} · ${step.status}${step.promptChars ? ` · 提示 ${step.promptChars} 字符` : ''}${step.requestedModel ? ` · 请求模型 ${step.requestedModel}` : ''}${step.requestedEffort ? ` · 强度 ${step.requestedEffort}` : ''}`);
    lines.push(`任务：${step.instruction}`);
    lines.push(...stepDetails(step));
    if (step.error) lines.push(`错误：${step.error}`);
    if (step.output) {
      lines.push(`结果长度：${step.output.length} 字符`);
      if (step.digest) lines.push(`结论摘要：\n${clipText(step.digest, overviewLimit)}`);
      else lines.push(`结果摘录：\n${clipText(step.output, overviewLimit)}`);
    } else if (step.status === 'running') {
      lines.push(`当前进展：${step.activity ?? '执行中'}`);
    }
    if (step.model) lines.push(`实际模型：${step.model}`);
    else if (step.requestedModel) lines.push(`请求模型：${step.requestedModel}`);
    if (step.requestedEffort) lines.push(`推理强度：${step.requestedEffort}`);
    if (step.usage) {
      lines.push(`Token：输入 ${step.usage.inputTokens ?? '—'} / 输出 ${step.usage.outputTokens ?? '—'}`);
    }
    if (includeLogs && step.logs?.length) {
      lines.push('最近日志：');
      for (const entry of step.logs.slice(-20)) lines.push(`- ${entry.text}`);
    }
  });
  lines.push('', '需要核对原文时再调用 ai_workbench_read，传 step（从 1 开始）及 offset、limit 分段读取完整结果。');
  return { report: lines.join('\n'), nextOffset: null };
}

/** Conversation tools only ever see workflows created by that exact conversation. */
export function canAccessWorkflow(workflow, sessionId) {
  return Boolean(sessionId) && Boolean(workflow?.originSessionId) && workflow.originSessionId === sessionId;
}

export function stateReport(engine, { sessionId = null, detailed = false } = {}) {
  const state = engine.getState();
  const visible = state.workflows.filter((workflow) => canAccessWorkflow(workflow, sessionId));
  const lines = [
    `AI 工作台 v${VERSION}`,
    agentText(state.providers),
    ...Object.values(state.backends?.official ?? {}).map((backend) =>
      `${AGENT_LABEL[backend.agent]} 官方（${backend.providerName}）：${backend.available ? '已启用' : backend.hint}`),
    'Codex 默认走本地 CLI，指定 backend=official 才走官方。Claude Code（claude）仅走官方。' + OFFICIAL_NOTICE,
    `工作台默认权限：${permissionSummary(state.defaultPermission)}。`,
    `当前会话可见工作流 ${visible.length} 个。`,
  ];
  const storage = engine.getStorageStatus?.();
  if (storage && !storage.ok) {
    lines.push(`存储警告：${storage.lastError ?? '状态写入失败'}。请先确认磁盘可写，成功保存后再派工。`);
  }
  for (const workflow of visible.slice(0, detailed ? 12 : 5)) {
    const done = workflow.steps.filter((step) => step.status === 'success').length;
    lines.push(`- ${workflow.id}｜${workflow.title}｜${workflow.status}｜${MODE_LABEL[workflow.mode] ?? '顺序接力'}｜${done}/${workflow.steps.length}｜回传 ${workflow.delivery?.status ?? '—'}`);
  }
  const quotaLines = [];
  for (const key of ['codex', 'antigravity']) {
    const quota = state.quotas[key];
    if (!quota) { quotaLines.push(`${AGENT_LABEL[key]} 额度：尚未取得`); continue; }
    const groups = (quota.groups ?? []).filter((group) => !(key === 'antigravity' && /claude|gpt/i.test(String(group?.name ?? ''))));
    if (!quota.ok && groups.length === 0) { quotaLines.push(`${AGENT_LABEL[key]} 额度：${quota.error ?? '不可用'}`); continue; }
    if (detailed) {
      const windows = groups.flatMap((group) =>
        (group.windows ?? []).map((window) =>
          `${group.name} ${window.label} 剩余 ${window.remainingPercent}%（预计重置：${window.resetAt ? new Date(window.resetAt).toLocaleString('zh-CN') : '暂无'}）`));
      quotaLines.push(`${AGENT_LABEL[key]} 额度${quota.ok ? '' : '（上次数据，刷新失败）'}：${windows.join('；') || '无窗口'}`);
    } else {
      const windows = groups.flatMap((group) =>
        (group.windows ?? []).map((window) => `${group.name} ${window.label} ${window.remainingPercent}%`));
      quotaLines.push(`${AGENT_LABEL[key]} 额度${quota.ok ? '' : '（上次数据）'}：${windows.join(' · ') || '无窗口'}`);
    }
  }
  const credits = state.quotas.workbuddy;
  if (!credits) {
    quotaLines.push('WorkBuddy credits：尚未取得');
  } else if (!credits.ok && credits.remaining == null) {
    quotaLines.push(`WorkBuddy credits：${credits.error ?? '不可用'}`);
  } else {
    const percentText = credits.percent == null ? '占比未知' : `${credits.percent}%`;
    const creditText = `剩余 ${formatCreditValue(credits.remaining)} / ${formatCreditValue(credits.total)} credits（${percentText}）`;
    const planText = credits.planName ? `，套餐 ${credits.planName}` : '';
    const note = state.providers?.workbuddy?.defaultModel
      ? '；未显式指定云端模型时默认用本地模型，不扣这些 credits'
      : '';
    quotaLines.push(`WorkBuddy credits${credits.ok ? '' : '（上次数据，刷新失败）'}：${creditText}${planText}${note}`);
  }
  const deepseek = state.quotas.deepseek;
  if (!deepseek) {
    quotaLines.push('DeepSeek 账户余额：尚未取得');
  } else if (!deepseek.ok) {
    quotaLines.push(`DeepSeek 账户余额：${deepseek.error ?? (deepseek.signedOut ? '账户未登录' : '不可用')}`);
  } else {
    const wallets = (deepseek.wallets ?? []).map(formatWalletAmount).join('、');
    const bonus = (deepseek.bonusWallets ?? []).map(formatWalletAmount).join('、');
    const parts = [
      wallets ? `充值 ${wallets}` : null,
      bonus ? `赠金 ${bonus}` : null,
    ].filter(Boolean);
    quotaLines.push(`DeepSeek 账户余额：${parts.join('；') || '当前无钱包余额'}`);
  }
  return [...lines, ...quotaLines,
    '入口：/multi-ai；需要完整额度、预计重置时间与 credits/余额明细时传 details=true 或打开左侧 AI 工作台。'].join('\n');
}

export function registerTools(ctx, engine) {
  ctx.effect(() => ctx.tools.register({
    name: 'ai_workbench_state',
    description: '派工前查看本机执行者、Claude Code 和 Codex 官方后端可用性、权限、本会话工作流与存储状态。details=true 展开额度、预计重置时间、WorkBuddy credits 与 DeepSeek 账户余额。',
    parameters: { type: 'object', properties: { details: { type: 'boolean', description: '展开详细额度、重置时间与更多工作流；默认 false。' } }, additionalProperties: false },
    output,
    async execute(args, exec) {
      if (isSubagentCaller(ctx, exec?.agent)) {
        throw new Error('执行子代理不能查看工作台；只有顶层项目总监助手可以读取工作流状态。');
      }
      const permission = captureSessionPermission(ctx, exec?.agent);
      const report = stateReport(engine, { sessionId: exec?.agent?.id ?? null, detailed: args?.details === true });
      return { report: permission ? `非官方后端将继承：${permissionSummary(permission)}\n${report}` : report };
    },
  }), 'ai-workbench: state tool');

  ctx.effect(() => ctx.tools.register({
    name: 'ai_workbench_create',
    description: '创建后台工作流。同题评审用 independent 并行盲审，有依赖用 relay 顺序接力（默认）。Claude Code 仅官方，Codex 默认本地 CLI，可选 backend=official。' + OFFICIAL_NOTICE + '其他成员继承主对话权限。WorkBuddy 默认用已配置的本地模型（不扣 credits），指定云端模型需独立 CLI 登录。同目录有写入能力的工作流会排队，存储异常时拒绝启动。',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '工作流名称；省略时取首位成员任务的开头。' },
        cwd: { type: 'string', description: '已有工作目录（绝对路径）；省略用当前会话目录。' },
        mode: { type: 'string', enum: ['independent', 'relay'], description: '协作方式：独立并行用 independent（同题评审首选，成员互不可见）；需要后一步基于前一步成果时用 relay。省略默认 relay。' },
        steps: {
          type: 'array',
          minItems: 1,
          maxItems: 6,
          description: '成员任务；独立并行时同时启动，顺序接力时按此顺序执行。',
          items: {
            type: 'object',
            properties: {
              agent: { type: 'string', enum: Object.keys(AGENT_LABEL), description: 'claude 为官方 Claude Code，dsh 是当前会话的独立子代理。' },
              backend: { type: 'string', enum: ['cli', 'official'], description: 'codex 默认 cli，可选 official。claude 仅 official。其他执行者请省略。官方后端不接受 model、effort。' },
              instruction: { type: 'string', description: '自包含的完整任务、边界与交付物。' },
              model: { type: 'string', description: '可选：执行器模型 id（Codex/Antigravity/WorkBuddy 有效，例如 gpt-6-luna、gemini-helium-low、custom-local:deepseek-v4-flash 或 glm-5.1）；DSH 子代理沿用当前默认模型。' },
              effort: { type: 'string', description: '可选：推理强度，例如 low / medium / high；轻量任务用 low。' },
            },
            required: ['agent', 'instruction'],
            additionalProperties: false,
          },
        },
      },
      required: ['steps'],
      additionalProperties: false,
    },
    output,
    async execute(args, exec) {
      if (isSubagentCaller(ctx, exec?.agent)) {
        throw new Error('执行子代理不能调用 ai_workbench_create 派工。只有发起工作流的顶层项目总监助手可以使用工作台派工。');
      }
      const agent = exec?.agent;
      const sessionCwd = agent?.session?.header?.cwd;
      const permission = captureSessionPermission(ctx, agent);
      if (!permission) throw new Error('无法读取当前对话的权限快照，未派工。请先在主对话中继续后再试。');
      const needsLocal = args.steps.some((step) => step.agent !== 'dsh' && step.agent !== 'claude' && step.backend !== 'official');
      if (needsLocal && !engine.providersReady) await engine.waitForProviders(20000);
      if (needsLocal && !engine.providersReady) {
        throw new Error('本机 Codex / Antigravity / WorkBuddy 仍在检测中（首次启动可能较慢），尚未派工。请稍后重试。');
      }
      for (const [index, step] of args.steps.entries()) {
        if (step.agent === 'claude' || step.backend === 'official') {
          if (!['codex', 'claude'].includes(step.agent) || (step.agent === 'claude' && step.backend === 'cli')) {
            throw new Error('官方 backend 仅适用于 codex 和 claude，claude 仅支持 official。');
          }
          if (!agent?.id) throw new Error('官方后端需要在线的发起会话。');
          if (!engine.officialBackend(step.agent).available) throw new Error(officialUnavailable(step.agent));
          continue;
        }
        const provider = engine.providers?.[step.agent];
        if (step.agent !== 'dsh' && !provider?.available) {
          throw new Error(`第 ${index + 1} 位成员 ${AGENT_LABEL[step.agent]} 当前不可用：${provider?.error ?? '未检测到'}`);
        }
        if (step.agent === 'dsh' && !agent?.id) {
          throw new Error('当前对话没有可用的 DSH 会话，不能派发 DSH 子代理。请改用 Codex / Antigravity / WorkBuddy。');
        }
      }
      const workflow = engine.createWorkflow({
        ...args,
        permission,
        ...(agent?.id ? { originSessionId: agent.id } : {}),
        ...(!args.cwd && sessionCwd ? { cwd: sessionCwd } : {}),
      });
      return {
        report: [
          `已开始「${workflow.title}」（${workflow.id}）。`,
          `${MODE_LABEL[workflow.mode]} · ${workflow.steps.length} 位：${workflow.steps.map((step) => AGENT_LABEL[step.agent] + (step.backend.provider ? '（官方）' : '')).join('、')}`,
          workflowPermissions(workflow),
          workflow.mode === 'independent'
            ? '成员同时开始，各自只收到原始任务，互不可见。'
            : '按顺序接力，后位收到前位的交接摘要。',
          '群聊看板会在本轮结束后出现在对话里并自动更新；请结束本轮，不要轮询，完成后会自动回传。',
        ].join('\n'),
        workflowId: workflow.id,
        status: workflow.status,
        mode: workflow.mode,
      };
    },
  }), 'ai-workbench: create tool');

  ctx.effect(() => ctx.tools.register({
    name: 'ai_workbench_read',
    description: '读取本会话工作流的状态、Token 用量、各成员结论摘要、文件清单摘要（路径、动作、报告状态）与结果长度。用 step（从 1 开始）+ offset + limit 读完整原文。',
    parameters: {
      type: 'object',
      properties: {
        workflow_id: { type: 'string', description: '工作流编号，如 wf-ab12cd34。' },
        include_logs: { type: 'boolean', description: '附上最近日志；默认 false。' },
        step: { type: 'integer', minimum: 1, description: '只读第 step 位成员（从 1 开始）。' },
        offset: { type: 'integer', minimum: 0, description: '配合 step：起始字符偏移，默认 0。' },
        limit: { type: 'integer', minimum: 500, maximum: 30000, description: '配合 step：分段字符数；默认 8000。读概览时的默认摘录上限为 2500。' },
      },
      required: ['workflow_id'],
      additionalProperties: false,
    },
    output,
    async execute(args, exec) {
      if (isSubagentCaller(ctx, exec?.agent)) {
        throw new Error('执行子代理不能读取工作台结果；只有顶层项目总监助手可以读取并汇总。');
      }
      const id = String(args.workflow_id ?? '').trim();
      if (!id) throw new Error('请提供 workflow_id。');
      const workflow = engine.getWorkflow(id);
      if (!canAccessWorkflow(workflow, exec?.agent?.id)) {
        throw new Error('这个工作流属于其他对话或手动工作台，当前会话无权读取。');
      }
      const result = workflowReadResult(workflow, {
        includeLogs: args.include_logs === true,
        step: args.step,
        offset: args.offset,
        limit: args.limit,
      });
      return {
        report: result.report,
        workflowId: workflow.id,
        status: workflow.status,
        mode: workflow.mode,
        ...(result.nextOffset != null ? { nextOffset: result.nextOffset } : {}),
      };
    },
  }), 'ai-workbench: read tool');

  ctx.effect(() => ctx.tools.register({
    name: 'ai_workbench_control',
    description: '控制本会话工作流：cancel / resume / retry / deliver / delete / refresh_quotas。resume 保留已成功成员并刷新权限快照；retry 全部重跑并再次消耗额度；deliver 重发回传。取消、删除、重跑由用户决定，不要为绕过失败而删除历史。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['cancel', 'resume', 'retry', 'deliver', 'delete', 'refresh_quotas'] },
        workflow_id: { type: 'string', description: '目标编号；refresh_quotas 时省略。' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output,
    async execute(args, exec) {
      if (isSubagentCaller(ctx, exec?.agent)) {
        throw new Error('执行子代理不能控制工作台。只有顶层项目总监助手可以取消、重试或修改工作流。');
      }
      if (args.action === 'refresh_quotas') {
        await engine.refreshQuotas(true);
        return { report: '已刷新额度和重置时间。\n' + stateReport(engine, { sessionId: exec?.agent?.id ?? null, detailed: true }) };
      }
      const id = String(args.workflow_id ?? '').trim();
      if (!id) throw new Error('请提供 workflow_id。');
      const workflow = engine.getWorkflow(id);
      if (!canAccessWorkflow(workflow, exec?.agent?.id)) {
        throw new Error('这个工作流属于其他对话或手动工作台，当前会话无权控制。');
      }
      if (args.action === 'cancel') {
        engine.cancelWorkflow(id);
        return { report: `已请求取消工作流 ${id}。` };
      }
      if (args.action === 'retry') {
        engine.retryWorkflow(id, { permission: captureSessionPermission(ctx, exec?.agent) });
        return { report: `已从头重新开始工作流 ${id} 的全部步骤，会重新消耗这些步骤的额度。` };
      }
      if (args.action === 'resume') {
        engine.resumeWorkflow(id, { permission: captureSessionPermission(ctx, exec?.agent) });
        return { report: `工作流 ${id} 已从失败或取消的步骤处继续；之前成功的步骤不会重跑。` };
      }
      if (args.action === 'deliver') {
        const delivery = await engine.deliverWorkflow(id, { force: true });
        return {
          report: delivery.status === 'sent'
            ? `已重新请求项目总监回传工作流 ${id} 的汇总。`
            : `回传未送达（${delivery.error ?? '未知原因'}）。可在工作台查看已保存的结果。`,
          status: workflow.status,
          workflowId: workflow.id,
        };
      }
      if (args.action === 'delete') {
        engine.deleteWorkflow(id);
        return { report: `已删除工作流 ${id} 的记录。` };
      }
      throw new Error(`未知操作：${args.action}`);
    },
  }), 'ai-workbench: control tool');
}

/** Load only the concise core skill. REFERENCE.md stays opt-in to save context. */
function loadSkillContent() {
  return fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
}

function registerSkill(ctx) {
  const content = loadSkillContent();
  ctx.effect(() => ctx.skills.register({
    name: SKILL_NAME,
    description: SKILL_DESCRIPTION,
    whenToUse: '用户要多个 AI 独立评审、分工协作、接力实现或复核时。',
    content,
    source: 'bundled',
    invocation: { modelInvocable: true, userInvocable: true },
    resourceBase: { kind: 'directory', path: SKILL_DIR },
  }), 'ai-workbench: multi-ai skill');
}

/** Run one DSH worker step as a separate in-process subagent. */
export function installDshRunner(ctx, engine, { heartbeatMs = 15000 } = {}) {
  const intervalMs = Number.isFinite(heartbeatMs) && heartbeatMs >= 10 ? heartbeatMs : 15000;
  engine.dshRunner = async ({ workflow, step, prompt, cwd, parentSessionId, signal, onEvent }) => {
    if (!parentSessionId) {
      return { status: 'failed', error: 'DSH 子代理只能由对话里发起的工作流使用（这个工作流没有发起会话）。可在工作台把这位成员改派给 Codex / Antigravity / WorkBuddy，或在对话里用 /multi-ai 重新启动。', text: '', usage: null };
    }
    const parent = ctx.get('agents')?.get(parentSessionId);
    if (!parent) {
      return { status: 'failed', error: '发起这个工作流的对话会话已不在线，DSH 子代理无法启动。可在工作台把失败成员改派给 Codex / Antigravity / WorkBuddy 后继续，或在原对话里重新发起。', text: '', usage: null };
    }
    if (!ctx.subagents.getProvider('spawn')) {
      return { status: 'failed', error: '当前 DSH 没有可用的本地子代理后端（spawn），无法运行 DSH 子代理。', text: '', usage: null };
    }
    onEvent({ kind: 'system', text: 'DSH 子代理正在启动（独立会话）' });
    const workerPrompt = [
      '你是 AI 工作台派出的一个独立 DSH 执行子代理，不是项目总监。只完成下面这一步，不要调用 ai_workbench_* 工具，也不要再安排其他 AI。',
      '需要读写文件时使用当前工作目录。完成后用简洁中文给出最终结果。',
      '请优先交付可核验的结论，不要无限展开调研：只读取完成这一步所需的最少文件，不要重复读取，不要整文件通读超大源码；优先关键词检索与片段阅读。若任务范围过大，先完成最关键的部分，并在最终成果中明确说明覆盖范围、未覆盖内容与未验证项。',
      '',
      prompt,
    ].join('\n');
    let activation = null;
    const startedAt = Date.now();
    const heartbeat = setInterval(() => {
      if (signal.aborted) return;
      const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      onEvent({ kind: 'system', text: `DSH 子代理仍在运行，已用 ${elapsed} 秒（独立会话；内部工具步骤暂不展示）` });
    }, intervalMs);
    heartbeat.unref?.();
    const disposeOnAbort = () => {
      if (activation) void activation.dispose().catch(() => {});
    };
    try {
      activation = await ctx.subagents.startActivation({
        provider: 'spawn',
        parent,
        prompt: [{ type: 'text', text: workerPrompt }],
        cwd,
        label: `AI 工作台 · ${workflow.title} · 第 ${step.index + 1} 步`,
        signal,
        delivery: 'caller',
        ...(step.requestedEffort ? { agentOptions: { reasoningEffort: step.requestedEffort } } : {}),
      });
    } catch (error) {
      clearInterval(heartbeat);
      return { status: 'failed', error: `DSH 子代理启动失败：${error.message}`, text: '', usage: null };
    }
    signal.addEventListener('abort', disposeOnAbort, { once: true });
    if (signal.aborted) disposeOnAbort();
    try {
      const subResult = await activation.result;
      const text = (subResult.output ?? [])
        .map((block) => block?.type === 'text' ? block.text : '')
        .filter(Boolean)
        .join('');
      if (subResult.stopReason === 'completed') {
        clearInterval(heartbeat);
        onEvent({ kind: 'system', text: 'DSH 子代理完成' });
        return { status: 'success', text, usage: null };
      }
      clearInterval(heartbeat);
      return { status: 'failed', error: subResult.diagnostic || `DSH 子代理结束：${subResult.stopReason}`, text, usage: null };
    } catch (error) {
      clearInterval(heartbeat);
      return { status: 'failed', error: `DSH 子代理运行失败：${error.message}`, text: '', usage: null };
    } finally {
      clearInterval(heartbeat);
      signal.removeEventListener('abort', disposeOnAbort);
      try { await activation.dispose(); } catch {}
    }
  };
}

/** Resolve providers at dispatch time so plugin reloads never require a workbench restart. */
export function installOfficialRunner(ctx, engine) {
  engine.hasOfficialProvider = (name) => {
    try { return Boolean(ctx.subagents?.getProvider?.(name)); } catch { return false; }
  };
  engine.officialRunner = async ({ workflow, step, prompt, cwd, parentSessionId, signal, onEvent }) => {
    const fail = (error, text = '') => ({ status: 'failed', error, text, usage: null });
    const offline = '发起会话已不在线，官方后端无法启动。请在原对话重新发起或改派给本地 CLI。';
    if (!parentSessionId) return fail('手动工作流没有发起会话，无法使用官方后端。请在对话里用 /multi-ai 发起。');
    const provider = step.backend.provider;
    if (!engine.hasOfficialProvider(provider)) return fail(officialUnavailable(step.agent));
    let activation;
    let disposal;
    const dispose = () => {
      disposal ??= Promise.resolve().then(() => activation.dispose()).catch(() => {});
      return disposal;
    };
    try {
      const parent = (ctx.get?.('agents') ?? ctx.agents)?.get(parentSessionId);
      if (!parent) return fail(offline);
      onEvent({ kind: 'system', text: `${AGENT_LABEL[step.agent]} 官方后端启动中。${OFFICIAL_NOTICE}` });
      activation = await ctx.subagents.startActivation({
        provider, parent, prompt: [{ type: 'text', text: prompt }], cwd, signal,
        delivery: 'caller', label: `AI 工作台 · ${workflow.title} · 第 ${step.index + 1} 步`,
      });
      signal.addEventListener('abort', dispose, { once: true });
      if (signal.aborted) dispose();
      const result = await activation.result;
      if (signal.aborted) return fail(signal.reason?.message ?? '官方后端执行已取消');
      const text = (result.output ?? []).filter((block) => block?.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text).join('').trim();
      if (result.stopReason === 'completed') {
        return text ? { status: 'success', text, usage: null } : fail('官方后端没有返回文本结果。');
      }
      const reason = /^[a-zA-Z0-9_-]{1,48}$/.test(result.stopReason) ? result.stopReason : 'unknown';
      const diagnostic = redactProgress(result.diagnostic).slice(0, 400);
      return fail(`官方后端结束（${reason}）${diagnostic ? '：' + diagnostic : ''}`, text);
    } catch (error) {
      if (signal.aborted) return fail(signal.reason?.message ?? '官方后端执行已取消');
      if (['NO_PROVIDER', 'PROVIDER_CHANGED'].includes(error?.code)) return fail(officialUnavailable(step.agent));
      if (error?.code === 'UNAUTHORIZED') return fail(offline);
      if (error?.code === 'UNSUPPORTED_CAPABILITY') return fail('官方后端不支持此次调用所需的能力。');
      return fail('官方后端执行失败，请检查 DSH 插件配置、登录状态及工作目录。');
    } finally {
      signal.removeEventListener('abort', dispose);
      if (activation) await dispose();
    }
  };
}

/** Wake the originating conversation once a workflow reaches a terminal state. */
function installCompletionWake(ctx, engine) {
  engine.onWorkflowFinished = async (workflow) => {
    if (!workflow.originSessionId || engine.disposed) {
      return { delivered: false, error: '发起对话不在线或插件正在停止' };
    }
    const agent = ctx.get('agents')?.get(workflow.originSessionId);
    if (!agent) {
      return { delivered: false, error: '原对话已不在线；重新打开该对话后可在群聊看板点“重新请求汇总”' };
    }
    const statusText = workflow.status === 'success'
      ? '全部成员已完成'
      : workflow.status === 'cancelled'
        ? `被取消${workflow.error ? `：${workflow.error}` : ''}`
        : `失败${workflow.error ? `：${workflow.error}` : ''}`;
    const text = [
      '【AI 工作台自动回传】',
      `《${workflow.title}》（${workflow.id}）已结束：${statusText}（${MODE_LABEL[workflow.mode] ?? '顺序接力'}）。`,
      `请以项目总监身份调用 ai_workbench_read(workflow_id="${workflow.id}")。默认返回各成员结论摘要与 Token 用量；仅当 next_offset、摘要不足或需要核验证据时，再按 step/offset/limit 读原文。`,
      '用简洁中文汇总：结论、按成员及共同/独有发现与分歧、已证实证据、待实测项、下一步。不要把独立评审说成互相认可；失败或取消要说明卡点与继续方式；不要重新创建同一工作流。',
    ].join('\n');
    try {
      // followup() takes a complete UserMessage ({ id, role, content, source }).
      // A bare { content, source } is persisted as-is and later fails the
      // provider request with "messages[n]: missing field `role`".
      await agent.followup({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: 'ai-workbench' },
      });
      return { delivered: true };
    } catch (error) {
      console.warn('[ai-workbench] Could not wake originating conversation:', error);
      return { delivered: false, error: `回传失败：${error?.message ?? String(error)}` };
    }
  };
}

function readDshVersion() {
  try {
    const dir = process.env.DSH_INSTALL_DIR;
    if (!dir) return '0.4.0';
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version : '0.4.0';
  } catch {
    return '0.4.0';
  }
}

/** Read DeepSeek Platform wallet balances through DSH's own account service. */
function createDeepSeekBalanceReader(ctx) {
  return async () => {
    const account = ctx.get('deepseekAccount') ?? ctx.deepseekAccount;
    if (!account || typeof account.getBalance !== 'function') {
      throw new Error('当前 DSH 未提供 DeepSeek 账户服务，无法读取余额');
    }
    if (typeof account.getState === 'function') {
      const state = await account.getState();
      if (state?.status === 'signed-out') return { signedOut: true };
    }
    const balance = await account.getBalance({
      version: readDshVersion(),
      locale: 'zh-CN',
      timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
    });
    if (!balance) return { signedOut: true };
    if (balance.status !== 'ready') throw new Error('DeepSeek 账户余额读取失败');
    return {
      wallets: Array.isArray(balance.value) ? balance.value : [],
      bonusWallets: Array.isArray(balance.bonusWallets) ? balance.bonusWallets : [],
    };
  };
}

export function apply(ctx, config = {}) {
  const options = config && typeof config === 'object' ? config : {};
  const maxConcurrentWorkflows = Number.isInteger(options.maxConcurrentWorkflows)
    ? options.maxConcurrentWorkflows
    : undefined;
  const dshHeartbeatMs = Number.isFinite(options.dshHeartbeatMs)
    ? Math.max(1000, Math.min(60000, Math.trunc(options.dshHeartbeatMs)))
    : undefined;
  const engine = new WorkbenchEngine({
    dataDir: typeof options.dataDir === 'string' && options.dataDir.trim() ? options.dataDir : undefined,
    defaultCwd: typeof options.defaultCwd === 'string' && options.defaultCwd.trim() ? options.defaultCwd : undefined,
    defaultPermission: captureDefaultPermission(ctx),
    deepSeekBalanceReader: createDeepSeekBalanceReader(ctx),
    ...(maxConcurrentWorkflows !== undefined ? { maxConcurrentWorkflows } : {}),
  });
  installDshRunner(ctx, engine, dshHeartbeatMs ? { heartbeatMs: dshHeartbeatMs } : {});
  installOfficialRunner(ctx, engine);
  installCompletionWake(ctx, engine);
  ctx.effect(() => {
    engine.start();
    return () => engine.dispose();
  }, 'ai-workbench: engine');
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    auth: 'required',
    handler: createApiHandler(engine),
  }), 'ai-workbench: API routes');
  registerSkill(ctx);
  registerTools(ctx, engine);
}
