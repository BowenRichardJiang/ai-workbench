/**
 * Local Codex and Antigravity adapters.
 *
 * Everything here talks to the command-line entry points that ship with the
 * installed apps. Codex uses its headless exec JSON stream for work and its
 * app-server JSON-RPC for account limits. Antigravity uses the official `agy`
 * CLI for both work and limits.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const IS_WINDOWS = process.platform === 'win32';
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Shorten text for a log row. */
export function clipLog(value, max = 220) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Kill a child and everything it started. */
export function killChildTree(child) {
  if (!child || child.pid == null) return;
  const pid = child.pid;
  if (IS_WINDOWS) {
    try {
      // Wait for taskkill: the parent must still exist while its tree is found.
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 5000,
      });
    } catch {}
    try {
      if (child.exitCode === null && child.signalCode === null) child.kill();
    } catch {}
    return;
  }
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch {}
  }
  const force = setTimeout(() => {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
    }
  }, 1200);
  force.unref?.();
}

function isFile(file) {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

function findOnPath(fileNames) {
  const dirs = String(process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of fileNames) {
      const candidate = path.join(dir, name);
      if (isFile(candidate)) return candidate;
    }
  }
  return null;
}

function envCandidate(name) {
  const value = process.env[name];
  return value && isFile(value) ? value : null;
}

function runCapture(exe, args, { cwd = os.homedir(), timeoutMs = 15000, maxBytes = 2 * 1024 * 1024 } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(exe, args, {
        cwd,
        windowsHide: true,
        detached: !IS_WINDOWS,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: process.env,
      });
    } catch (error) {
      resolve({ code: null, stdout: '', stderr: '', error: error?.message ?? String(error), timedOut: false });
      return;
    }
    let stdout = '';
    let stderr = '';
    let done = false;
    let timedOut = false;
    const finish = (code, error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr, error: error ?? null, timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killChildTree(child);
      finish(null, '命令执行超时');
    }, timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (stdout.length > maxBytes) stdout = stdout.slice(-maxBytes);
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (stderr.length > maxBytes) stderr = stderr.slice(-maxBytes);
    });
    child.on('error', (error) => finish(null, error.message));
    child.on('close', (code) => {
      if (timedOut) return;
      finish(code, code === 0 ? null : `退出码 ${code}`);
    });
  });
}

async function findCodex() {
  const explicit = envCandidate('CODEX_EXE');
  if (explicit) return explicit;
  const fromPath = findOnPath(IS_WINDOWS ? ['codex.exe'] : ['codex']);
  if (fromPath) return fromPath;

  if (IS_WINDOWS) {
    // The Codex desktop app is a Windows Store package. Its CLI lives inside
    // the app package's resources directory and is not added to PATH.
    const query = await runCapture('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      "$p = Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1; if ($p) { Join-Path $p.InstallLocation 'app\\resources\\codex.exe' }",
    ], { timeoutMs: 12000 });
    const candidate = query.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (candidate && isFile(candidate)) return candidate;
  }
  return null;
}

async function findAgy() {
  const explicit = envCandidate('AGY_EXE');
  if (explicit) return explicit;
  const fromPath = findOnPath(IS_WINDOWS ? ['agy.exe'] : ['agy']);
  if (fromPath) return fromPath;

  if (IS_WINDOWS) {
    const local = process.env.LOCALAPPDATA;
    if (local) {
      for (const candidate of [
        path.join(local, 'agy', 'bin', 'agy.exe'),
        path.join(local, 'Antigravity', 'agy.exe'),
        path.join(local, 'Programs', 'Antigravity', 'agy.exe'),
      ]) {
        if (isFile(candidate)) return candidate;
      }
    }
  }
  return null;
}

function parseVersion(stdout) {
  const match = String(stdout).match(/\d+\.\d+(?:[.-][0-9A-Za-z.-]+)?/);
  return match?.[0] ?? null;
}

async function describeProvider(exe, missingMessage) {
  if (!exe) return { available: false, exe: null, version: null, error: missingMessage };
  const result = await runCapture(exe, ['--version'], { timeoutMs: 10000 });
  const ok = result.code === 0 && !result.error && !result.timedOut;
  return {
    available: ok,
    exe,
    version: parseVersion(`${result.stdout}\n${result.stderr}`),
    error: ok ? null : `无法执行 --version：${result.error ?? `退出码 ${result.code ?? '未知'}`}`,
  };
}

/** Locate both tools and ask each for its version. */
export async function detectProviders() {
  const [codexExe, agyExe] = await Promise.all([findCodex(), findAgy()]);
  const [codex, antigravity] = await Promise.all([
    describeProvider(codexExe, '未找到 Codex。可在环境变量 CODEX_EXE 中指定 codex.exe 的完整路径。'),
    describeProvider(agyExe, '未找到 Antigravity CLI（agy）。请先运行官方 Antigravity CLI 安装脚本；也可以设置环境变量 AGY_EXE。'),
  ]);
  return { codex, antigravity };
}

function remainingPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
}

function codexWindowLabel(minutes) {
  if (minutes === 300) return '5 小时额度';
  if (minutes === 10080) return '每周额度';
  if (Number.isFinite(minutes) && minutes >= 40000 && minutes <= 45000) return '每月额度';
  if (Number.isFinite(minutes) && minutes % 1440 === 0) return `${minutes / 1440} 天额度`;
  if (Number.isFinite(minutes) && minutes % 60 === 0) return `${minutes / 60} 小时额度`;
  if (Number.isFinite(minutes) && minutes > 0) return `${minutes} 分钟额度`;
  return '额度窗口';
}

function normalizeCodexQuota(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('Codex 没有返回额度信息');
  const byId = payload.rateLimitsByLimitId && Object.keys(payload.rateLimitsByLimitId).length > 0
    ? payload.rateLimitsByLimitId
    : (payload.rateLimits ? { codex: payload.rateLimits } : {});
  const groups = [];
  for (const [limitId, snapshot] of Object.entries(byId)) {
    if (!snapshot) continue;
    const windows = [];
    for (const [slot, fallbackLabel] of [['primary', '主额度'], ['secondary', '次额度']]) {
      const window = snapshot[slot];
      if (!window || typeof window.usedPercent !== 'number') continue;
      windows.push({
        id: `${limitId}:${slot}`,
        label: codexWindowLabel(window.windowDurationMins) || fallbackLabel,
        windowMinutes: window.windowDurationMins ?? null,
        remainingPercent: remainingPercent(100 - window.usedPercent),
        resetAt: window.resetsAt ? window.resetsAt * 1000 : null,
      });
    }
    if (windows.length === 0) continue;
    groups.push({
      id: limitId,
      name: snapshot.limitName || (limitId === 'codex' ? 'Codex' : limitId),
      planType: snapshot.planType ?? null,
      windows,
    });
  }
  if (groups.length === 0) throw new Error('Codex 返回中没有可识别的额度窗口');
  const primary = payload.rateLimitsByLimitId?.codex ?? payload.rateLimits
    ?? Object.values(payload.rateLimitsByLimitId ?? {})[0] ?? null;
  const credits = payload.rateLimitResetCredits;
  return {
    planType: primary?.planType ?? null,
    groups,
    ordinaryUsageAllowed: typeof payload.ordinaryUsageAllowed === 'boolean' ? payload.ordinaryUsageAllowed : null,
    resetCredits: credits && typeof credits.availableCount === 'number'
      ? { availableCount: credits.availableCount }
      : null,
  };
}

/** Read Codex account windows through the local app-server JSON-RPC endpoint. */
export function fetchCodexQuota(provider, { spawnImpl = spawn, killImpl = killChildTree } = {}) {
  if (!provider?.available || !provider.exe) {
    return Promise.reject(new Error(provider?.error ?? 'Codex 不可用'));
  }
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawnImpl(provider.exe, ['app-server'], {
        cwd: os.tmpdir(),
        windowsHide: true,
        detached: !IS_WINDOWS,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: process.env,
      });
    } catch (error) {
      reject(new Error(`无法启动 Codex：${error.message}`));
      return;
    }
    let settled = false;
    let stderr = '';
    let timer;
    let lines = null;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { lines?.close(); } catch {}
      try { child.stdin.end(); } catch {}
      killImpl(child);
      if (error) reject(error); else resolve(value);
    };
    timer = setTimeout(() => finish(new Error('读取 Codex 额度超时（20 秒）')), 20000);
    child.on('error', (error) => finish(new Error(`无法启动 Codex：${error.message}`)));
    child.stdin.on('error', (error) => finish(new Error(`Codex 额度查询的输入流失败：${error.message}`)));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (stderr.length > 5000) stderr = stderr.slice(-5000);
    });
    const send = (message) => {
      if (settled || child.stdin.destroyed || !child.stdin.writable) return;
      try { child.stdin.write(`${JSON.stringify(message)}\n`); } catch {}
    };
    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.id === 1) {
        if (message.error) {
          finish(new Error(message.error.message || 'Codex app-server 初始化失败'));
          return;
        }
        send({ method: 'initialized', params: {} });
        send({ method: 'account/rateLimits/read', id: 2, params: {} });
      } else if (message.id === 2) {
        if (message.error) {
          finish(new Error(message.error.message || '读取 Codex 额度失败'));
          return;
        }
        try {
          finish(null, normalizeCodexQuota(message.result));
        } catch (error) {
          finish(error);
        }
      }
    });
    child.on('close', (code) => {
      if (!settled) {
        const tail = clipLog(stderr, 400);
        finish(new Error(`Codex 额度进程提前退出（${code ?? '未知'}）${tail ? `：${tail}` : ''}`));
      }
    });
    send({
      method: 'initialize',
      id: 1,
      params: {
        clientInfo: { name: 'dsh-ai-workbench', title: 'DSH AI Workbench', version: '1.0.1' },
        capabilities: { experimentalApi: true },
      },
    });
  });
}

/** Read Antigravity's grouped model limits through the official `agy usage --json` command. */
export async function fetchAntigravityQuota(provider) {
  if (!provider?.available || !provider.exe) throw new Error(provider?.error ?? 'Antigravity CLI 不可用');
  const result = await runCapture(provider.exe, ['usage', '--json'], { timeoutMs: 25000, cwd: os.homedir() });
  if (result.error) {
    throw new Error(`读取 Antigravity 额度失败：${result.error}${result.stderr ? `；${clipLog(result.stderr, 240)}` : ''}`);
  }
  let payload;
  const start = result.stdout.indexOf('{');
  const end = result.stdout.lastIndexOf('}');
  try {
    payload = JSON.parse(result.stdout.slice(start, end + 1));
  } catch {
    throw new Error(`无法解析 agy usage 的输出：${clipLog(result.stdout, 200)}`);
  }
  if (payload.status && payload.status !== 'SUCCESS') {
    throw new Error(payload.error || `Antigravity 额度查询失败（${payload.status}）`);
  }
  const groups = payload.command?.data?.groups;
  if (!Array.isArray(groups)) {
    throw new Error(payload.error || 'agy usage 未返回额度分组');
  }
  const normalized = [];
  for (const group of groups) {
    const windows = [];
    for (const bucket of group.buckets ?? []) {
      if (typeof bucket.remaining_fraction !== 'number') continue;
      const resetMs = bucket.reset_time ? Date.parse(bucket.reset_time) : NaN;
      const label = bucket.window === 'weekly'
        ? '每周额度'
        : bucket.window === '5h'
          ? '5 小时额度'
          : (bucket.name || bucket.id || '额度窗口');
      windows.push({
        id: bucket.id || `${group.name}:${label}`,
        label,
        windowMinutes: bucket.window === 'weekly' ? 10080 : bucket.window === '5h' ? 300 : null,
        remainingPercent: remainingPercent(bucket.remaining_fraction * 100),
        resetAt: Number.isFinite(resetMs) ? resetMs : null,
      });
    }
    if (windows.length > 0) normalized.push({ id: group.name, name: group.name, windows });
  }
  if (normalized.length === 0) throw new Error('Antigravity 当前计划没有可显示的额度窗口');
  return { groups: normalized };
}

function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const n = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  return {
    inputTokens: n(usage.input_tokens),
    outputTokens: n(usage.output_tokens),
    cachedInputTokens: n(usage.cached_input_tokens ?? usage.cache_read_tokens),
    reasoningTokens: n(usage.reasoning_output_tokens ?? usage.thinking_tokens),
    totalTokens: n(usage.total_tokens),
  };
}

function describeCodexCommand(item) {
  const command = Array.isArray(item.command) ? item.command.join(' ') : (item.command ?? '');
  return clipLog(command || '命令', 170);
}

function summarizeCodexItem(item) {
  switch (item?.type) {
    case 'command_execution':
      return { started: `正在运行命令：${describeCodexCommand(item)}`, completed: `命令结束${typeof item.exit_code === 'number' ? `（退出码 ${item.exit_code}）` : ''}：${describeCodexCommand(item)}` };
    case 'file_change': {
      const paths = Array.isArray(item.changes)
        ? item.changes.map((change) => change?.path).filter(Boolean)
        : [];
      const suffix = paths.length ? `：${paths.slice(0, 4).join('、')}${paths.length > 4 ? ' 等' : ''}` : '';
      return { started: '准备修改文件', completed: `文件修改完成${suffix}` };
    }
    case 'mcp_tool_call':
      return { started: `调用工具 ${item.server ?? ''}/${item.tool ?? ''}`, completed: `工具调用结束：${item.tool ?? 'MCP 工具'}` };
    case 'web_search':
      return { started: `搜索：${clipLog(item.query ?? '', 150)}`, completed: `搜索完成：${clipLog(item.query ?? '', 150)}` };
    case 'todo_list':
      return { started: null, completed: null };
    case 'reasoning':
      return { started: null, completed: null };
    case 'agent_message':
      return { started: null, completed: null };
    default:
      return { started: null, completed: item?.type ? `活动完成：${item.type}` : null };
  }
}

/**
 * Run one Codex task with `codex exec`. The prompt goes over stdin so any
 * Unicode or long prompt stays out of Windows command-line quoting.
 */
export function codexTaskArgs({ cwd, permission, model = null, effort = null }) {
  const sandbox = ['read-only', 'workspace-write', 'danger-full-access'].includes(permission?.sandbox)
    ? permission.sandbox
    : 'workspace-write';
  // DSH approval=never maps directly to Codex's never. In non-interactive exec
  // there is no UI to relay an ask; on-request is the closest fail-closed mode
  // (Codex can refuse instead of silently escalating).
  const approval = permission?.approval === 'never' ? 'never' : 'on-request';
  const args = [
    'exec', '--json', '--skip-git-repo-check', '--color', 'never',
    '--sandbox', sandbox,
    '--config', `approval_policy="${approval}"`,
  ];
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  args.push('-C', cwd, '-');
  return args;
}

export function runCodexTask({
  provider,
  cwd,
  prompt,
  timeoutMs,
  permission,
  signal,
  model = null,
  effort = null,
  onEvent,
  onSpawn,
  spawnImpl = spawn,
  killImpl = killChildTree,
  forceSettleMs = 2500,
}) {
  if (!provider?.available || !provider.exe) return Promise.reject(new Error(provider?.error ?? 'Codex 不可用'));
  return new Promise((resolve) => {
    const args = codexTaskArgs({ cwd, permission, model, effort });
    let child;
    try {
      child = spawnImpl(provider.exe, args, { cwd, windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env: process.env });
    } catch (error) {
      resolve({ status: 'failed', error: `无法启动 Codex：${error.message}`, text: '', usage: null });
      return;
    }
    onSpawn?.(child);
    let settled = false;
    let stderr = '';
    let lastText = '';
    let finalAnswer = '';
    let usage = null;
    let actualModel = null;
    let failure = null;
    let timedOut = false;
    let aborted = false;
    let sawTurnCompleted = false;
    let timer;
    let forceSettleTimer = null;
    let lines = null;
    let abortHandler = null;
    child.stdin.on('error', () => {});
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (stderr.length > 12000) stderr = stderr.slice(-12000);
    });
    const done = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(forceSettleTimer);
      if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
      try { lines?.close(); } catch {}
      const text = finalAnswer || lastText;
      if (aborted) {
        resolve({ status: 'failed', error: 'Codex 任务已取消', text, usage: normalizeUsage(usage), model: actualModel });
      } else if (failure) {
        resolve({ status: 'failed', error: failure, text, usage: normalizeUsage(usage), model: actualModel });
      } else if (timedOut) {
        resolve({ status: 'failed', error: 'Codex 执行超时', text, usage: normalizeUsage(usage), model: actualModel });
      } else if (code !== 0) {
        const tail = clipLog(stderr, 500);
        resolve({ status: 'failed', error: `Codex 退出（${code ?? '未知'}）${tail ? `：${tail}` : ''}`, text, usage: normalizeUsage(usage), model: actualModel });
      } else if (!sawTurnCompleted) {
        resolve({ status: 'failed', error: 'Codex 已退出但没有返回完整的回合结束事件', text, usage: normalizeUsage(usage), model: actualModel });
      } else if (!text.trim()) {
        resolve({ status: 'failed', error: 'Codex 已退出但没有返回有效文本结果', text, usage: normalizeUsage(usage), model: actualModel });
      } else {
        resolve({ status: 'success', text, usage: normalizeUsage(usage), model: actualModel });
      }
    };
    timer = setTimeout(() => {
      timedOut = true;
      onEvent?.({ kind: 'error', text: '执行超时，正在停止 Codex' });
      killImpl(child);
      forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
    }, timeoutMs);
    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (!event || typeof event !== 'object') return;
      const model = event.model ?? event.thread?.model ?? event.thread_model;
      if (typeof model === 'string' && model.trim()) actualModel = model.trim();
      if (event.type === 'thread.started') {
        onEvent?.({ kind: 'system', text: `Codex 会话已创建${event.thread_id ? `：${String(event.thread_id).slice(0, 8)}…` : ''}` });
      } else if (event.type === 'turn.started') {
        onEvent?.({ kind: 'system', text: 'Codex 开始执行' });
      } else if (event.type === 'item.started' || event.type === 'item.completed') {
        const item = event.item ?? {};
        if (item.type === 'agent_message') {
          const text = typeof item.text === 'string' ? item.text : '';
          if (text) {
            lastText = text;
            if (item.phase === 'final_answer') finalAnswer = text;
          }
          return;
        }
        const summary = summarizeCodexItem(item);
        const text = event.type === 'item.started' ? summary.started : summary.completed;
        if (text) onEvent?.({ kind: 'tool', text });
      } else if (event.type === 'turn.completed') {
        sawTurnCompleted = true;
        usage = event.usage ?? null;
        onEvent?.({ kind: 'system', text: 'Codex 回合完成' });
      } else if (event.type === 'turn.failed') {
        failure = event.error?.message || 'Codex 执行失败';
        onEvent?.({ kind: 'error', text: failure });
      } else if (event.type === 'error') {
        failure = event.message || event.error?.message || 'Codex 执行错误';
        onEvent?.({ kind: 'error', text: failure });
      }
    });
    child.on('error', (error) => {
      failure = `Codex 进程错误：${error.message}`;
      done(null);
    });
    child.on('close', (code) => {
      if (!settled && failure == null && code !== 0 && !timedOut) {
        const tail = clipLog(stderr, 400);
        onEvent?.({ kind: 'error', text: `Codex 退出：${tail || code}` });
      }
      done(code);
    });
    if (signal) {
      abortHandler = () => {
        if (settled) return;
        aborted = true;
        killImpl(child);
        forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
      };
      if (signal.aborted) abortHandler();
      else signal.addEventListener('abort', abortHandler, { once: true });
    }
    try { child.stdin.end(prompt, 'utf8'); } catch {}
  });
}

function describeAgyTool(step) {
  const name = step.tool_name || step.tool_info?.name || '工具';
  const parameters = step.tool_info?.parameters;
  if (parameters && typeof parameters === 'object') {
    const preferred = parameters.CommandLine || parameters.command || parameters.path || parameters.Path;
    if (preferred) return `${name}：${clipLog(preferred, 150)}`;
    const firstString = Object.values(parameters).find((value) => typeof value === 'string');
    if (firstString) return `${name}：${clipLog(firstString, 150)}`;
  }
  return name;
}

export function antigravityTaskArgs(permission, { model = null, effort = null } = {}) {
  const args = ['--input-format', 'stream-json', '--output-format', 'stream-json'];
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  // Full access in DSH maps to agy's explicit non-interactive full-access flag.
  // Restricted presets stay sandboxed and never receive the bypass flag.
  if (permission?.sandbox === 'danger-full-access' && permission?.approval === 'never') {
    args.unshift('--dangerously-skip-permissions');
  } else if (permission?.sandbox === 'read-only' || permission?.sandbox === 'workspace-write') {
    args.unshift('--sandbox');
  }
  return args;
}

/** Run one Antigravity task via its official streaming headless protocol. */
export function runAntigravityTask({
  provider,
  cwd,
  prompt,
  timeoutMs,
  permission,
  signal,
  model = null,
  effort = null,
  onEvent,
  onSpawn,
  spawnImpl = spawn,
  killImpl = killChildTree,
  forceSettleMs = 2500,
}) {
  if (!provider?.available || !provider.exe) return Promise.reject(new Error(provider?.error ?? 'Antigravity CLI 不可用'));
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(provider.exe, antigravityTaskArgs(permission, { model, effort }), {
        cwd, windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env: process.env,
      });
    } catch (error) {
      resolve({ status: 'failed', error: `无法启动 Antigravity：${error.message}`, text: '', usage: null });
      return;
    }
    onSpawn?.(child);
    let settled = false;
    let stderr = '';
    let finalText = '';
    let usage = null;
    let actualModel = null;
    let failure = null;
    let timedOut = false;
    let aborted = false;
    let sawResult = false;
    let timer;
    let forceSettleTimer = null;
    let lines = null;
    let abortHandler = null;
    const seenTools = new Set();
    let sawTextActivity = false;
    child.stdin.on('error', () => {});
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (stderr.length > 12000) stderr = stderr.slice(-12000);
    });
    const done = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(forceSettleTimer);
      if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
      try { lines?.close(); } catch {}
      if (aborted) {
        resolve({ status: 'failed', error: 'Antigravity 任务已取消', text: finalText, usage: normalizeUsage(usage), model: actualModel });
      } else if (failure) {
        resolve({ status: 'failed', error: failure, text: finalText, usage: normalizeUsage(usage), model: actualModel });
      } else if (timedOut) {
        resolve({ status: 'failed', error: 'Antigravity 执行超时', text: finalText, usage: normalizeUsage(usage), model: actualModel });
      } else if (!sawResult) {
        const tail = clipLog(stderr, 500);
        resolve({ status: 'failed', error: `Antigravity 未返回结果${tail ? `：${tail}` : `（退出码 ${code ?? '未知'}）`}`, text: finalText, usage: normalizeUsage(usage), model: actualModel });
      } else if (code !== 0) {
        const tail = clipLog(stderr, 500);
        resolve({ status: 'failed', error: `Antigravity 退出（${code ?? '未知'}）${tail ? `：${tail}` : ''}`, text: finalText, usage: normalizeUsage(usage), model: actualModel });
      } else if (!finalText.trim()) {
        resolve({ status: 'failed', error: 'Antigravity 已结束但没有返回有效文本结果', text: finalText, usage: normalizeUsage(usage), model: actualModel });
      } else {
        resolve({ status: 'success', text: finalText, usage: normalizeUsage(usage), model: actualModel });
      }
    };
    timer = setTimeout(() => {
      timedOut = true;
      onEvent?.({ kind: 'error', text: '执行超时，正在停止 Antigravity' });
      killImpl(child);
      forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
    }, timeoutMs);
    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (!event || typeof event !== 'object') return;
      const model = event.model ?? event.result?.model;
      if (typeof model === 'string' && model.trim()) actualModel = model.trim();
      if (event.event === 'init') {
        onEvent?.({ kind: 'system', text: 'Antigravity 会话已创建' });
      } else if (event.event === 'step_update') {
        const step = event.step_update ?? {};
        if (step.step_type === 'tool') {
          const key = `${step.step_index ?? ''}:${step.tool_name ?? step.tool_info?.name ?? ''}`;
          if (step.state === 'ACTIVE' && !seenTools.has(`a:${key}`)) {
            seenTools.add(`a:${key}`);
            onEvent?.({ kind: 'tool', text: `正在调用 ${describeAgyTool(step)}` });
          } else if (step.state === 'DONE' && !seenTools.has(`d:${key}`)) {
            seenTools.add(`d:${key}`);
            onEvent?.({ kind: 'tool', text: `工具完成：${describeAgyTool(step)}` });
          }
        } else if (step.step_type === 'agent_response') {
          if (step.state === 'DONE' && typeof step.text_delta === 'string' && step.text_delta && !sawTextActivity) {
            sawTextActivity = true;
            onEvent?.({ kind: 'assistant', text: 'Antigravity 正在生成回复…' });
          }
        }
      } else if (event.event === 'result') {
        sawResult = true;
        const result = event.result ?? {};
        finalText = typeof result.response === 'string' ? result.response : '';
        usage = result.usage ?? null;
        if (result.status !== 'SUCCESS') {
          failure = result.error || `Antigravity 执行失败（${result.status || '未知状态'}）`;
          onEvent?.({ kind: 'error', text: failure });
        } else {
          onEvent?.({ kind: 'system', text: 'Antigravity 回合完成' });
        }
      }
    });
    child.on('error', (error) => {
      failure = `Antigravity 进程错误：${error.message}`;
      done(null);
    });
    child.on('close', (code) => done(code));
    if (signal) {
      abortHandler = () => {
        if (settled) return;
        aborted = true;
        killImpl(child);
        forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
      };
      if (signal.aborted) abortHandler();
      else signal.addEventListener('abort', abortHandler, { once: true });
    }
    try {
      child.stdin.end(`${JSON.stringify({ event: 'user', message: { content: prompt } })}\n`, 'utf8');
    } catch {}
  });
}

/** Absolute path of the tiny built-in CLI (kept so the engine can report it). */
export const projectRoot = PROJECT_ROOT;
