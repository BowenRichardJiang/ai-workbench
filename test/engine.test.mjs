import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  WorkbenchEngine,
  WorkbenchError,
  buildStepPrompt,
  buildOutputProtocol,
  extractDigest,
  extractHandoff,
  summarizeUsage,
} from '../lib/engine.js';
import { workflowReadResult } from '../index.js';

function createHarness() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiwb-engine-test-'));
  const cwd = path.join(dataDir, 'cwd');
  fs.mkdirSync(cwd, { recursive: true });
  const engine = new WorkbenchEngine({
    dataDir,
    defaultCwd: cwd,
    log: { warn() {} },
  });
  engine.state = {
    version: 2,
    revision: 0,
    workflows: [],
    quotaCache: { codex: null, antigravity: null },
    quotaAttemptedAt: Date.now(),
  };
  engine.providersReady = true;
  engine.providers = {
    codex: { available: true, exe: 'codex', version: 'test' },
    antigravity: { available: true, exe: 'agy', version: 'test' },
  };
  engine.beginRun = () => {};
  return {
    engine,
    cwd,
    cleanup() {
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

const fullPermission = {
  preset: 'danger-full-access',
  sandbox: 'danger-full-access',
  approval: 'never',
  source: 'session',
  capturedAt: 123,
};

test('v3 progress survives save/load, deduplicates, redacts, and is cleared only for rerun steps', async (t) => {
  const { engine, cleanup } = createHarness();
  t.after(cleanup);
  engine.state.version = 3;
  const wf = engine.createWorkflow({ steps: [{ agent: 'dsh', instruction: 'A' }, { agent: 'dsh', instruction: 'B' }] });
  const [first, second] = wf.steps;
  let late;
  engine.dshRunner = async ({ step, onEvent }) => {
    late = onEvent;
    onEvent(null);
    onEvent({ get kind() { throw new Error('bad event'); } });
    onEvent({ kind: 'reasoning', text: '思考 token=sensitive' });
    onEvent({ kind: 'reasoning', text: '思考 token=sensitive' });
    onEvent({ kind: 'reasoning', id: 'update', text: '第一版' });
    onEvent({ kind: 'reasoning', id: 'update', text: '思'.repeat(2300) });
    onEvent({ kind: 'artifact', path: './dir\\report.md', changeType: 'write', status: 'requested', text: '写入请求' });
    onEvent({ kind: 'artifact', path: 'dir/report.md', changeType: 'update', status: 'completed', text: '报告变更' });
    onEvent({ kind: 'artifact', path: 'deleted', changeType: 'delete', status: 'completed' });
    for (const file of ['/outside', '../outside', 'a/../b', 'C:out', 'a\0b', '\\\\host\\dir', 'a'.repeat(513)]) {
      onEvent({ kind: 'artifact', path: file, text: '无效路径' });
    }
    onEvent({ kind: 'subagent', key: 'agent', role: '审'.repeat(140), name: 'N'.repeat(10),
      promptPreview: 'password=sensitive ' + '等'.repeat(500), status: 'running', tool: 'invoke_subagent', text: '子代理运行中' });
    assert.equal(step.activity, '子代理运行中');
    const detail = { kind: 'antigravity-transcript', uri: 'file:///test/log', available: true };
    onEvent({ kind: 'subagent', key: 'agent', nativeId: 'c123', status: 'completed', durationMs: 230, detail, text: '已完成' });
    onEvent({ kind: 'subagent', key: 'alias', nativeId: 'c123', status: 'completed' });
    onEvent({ kind: 'subagent', key: 'pending', status: 'waiting', text: '等待' });
    onEvent({ kind: 'subagent', key: 'invalid', status: 'fake' });
    return step === first ? { status: 'success', text: 'done' } : { status: 'failed', error: 'fail' };
  };
  await engine.runWorkflow(wf.id);
  late({ kind: 'reasoning', text: 'late' });
  for (const step of wf.steps) {
    assert.equal(step.backend.id, 'dsh-subagent');
    assert.equal(step.backend.startedAt, step.startedAt);
    assert.deepEqual(step.reasoning.map((item) => item.seq), [1, 2]);
    assert.equal(step.reasoning[1].truncated, true);
    assert.ok(step.reasoning[1].text.length <= 2000);
    assert.doesNotMatch(JSON.stringify(step), /sensitive/);
    assert.deepEqual(step.artifacts.map((item) => [item.path, item.action, item.status, item.exists]), [
      ['dir/report.md', 'modified', 'completed', null], ['deleted', 'deleted', 'completed', null],
    ]);
    assert.ok(step.artifacts[0].lastSeenAt >= step.artifacts[0].firstSeenAt);
    assert.deepEqual(step.subagents.map((item) => item.status), ['completed', 'unknown', 'unknown']);
    const child = step.subagents[0];
    assert.equal(child.nativeId, 'c123');
    assert.equal(child.durationMs, 230);
    assert.equal(child.detail.uri, 'file:///test/log');
    assert.equal(child.promptPreview.length, 300);
    assert.equal(child.role.length, 120);
    assert.ok(step.logs.some((log) => log.text === '写入请求'));
  }
  for (const opts of [{}, { step: 2 }]) assert.match(workflowReadResult(wf, opts).report, /dir\/report.md · modified · completed/);
  const loaded = engine.loadState();
  assert.equal(loaded.version, 3);
  assert.deepEqual(loaded.workflows[0].steps, wf.steps);
  engine.resumeWorkflow(wf.id);
  assert.equal(first.artifacts.length, 2);
  assert.equal(second.attempts[0].subagents.length, 3);
  assert.equal(second.backend.startedAt, undefined);
  for (const key of ['reasoning', 'subagents', 'artifacts']) assert.deepEqual(second[key], []);
});

test('legacy and malformed v3 state use unknown capabilities, bounded data and safe recovery', (t) => {
  const { engine, cleanup } = createHarness();
  t.after(cleanup);
  const state = { version: 3, workflows: [{ status: 'running', steps: [
    { agent: 'codex', status: 'success' },
    { agent: 'antigravity', status: 'running', backend: { id: 'bad' },
      reasoning: [null, { text: {} }, { text: 'ok' }], artifacts: [null, { path: '../x' }, { path: 'ok' }],
      subagents: [null, { status: 'completed' }, { id: 'a', status: 'running', source: 'invalid', parentId: 'missing' }] },
  ] }] };
  engine.state = engine.normalizeState(state);
  const [old, bad] = engine.state.workflows[0].steps;
  assert.equal(old.backend.id, 'legacy');
  assert.equal(old.backend.capabilities.subagents, 'unknown');
  for (const key of ['reasoning', 'subagents', 'artifacts']) assert.deepEqual(old[key], []);
  assert.equal(bad.backend.id, 'unknown');
  assert.equal(bad.reasoning.length, 1);
  assert.equal(bad.artifacts[0].action, 'referenced');
  assert.equal(bad.subagents.length, 1);
  assert.equal(bad.subagents[0].source, 'other');
  assert.equal(bad.subagents[0].parentId, null);
  engine.recoverInterrupted();
  assert.equal(bad.subagents[0].status, 'unknown');
  assert.deepEqual(engine.normalizeState(engine.state), engine.state);
});

test('progress stays within byte and count budgets and retains active subagents on cancellation', async (t) => {
  const { engine, cleanup } = createHarness();
  t.after(cleanup);
  const workflow = engine.createWorkflow({ steps: [{ agent: 'dsh', instruction: 'x' }] });
  engine.dshRunner = async ({ onEvent }) => {
    onEvent({ kind: 'subagent', key: 'active', status: 'starting' });
    for (let i = 0; i < 340; i++) {
      onEvent({ kind: 'reasoning', text: i + '长'.repeat(1800) });
      onEvent({ kind: 'subagent', key: String(i), status: 'failed', promptPreview: '长'.repeat(300) });
      onEvent({ kind: 'artifact', path: i + '长'.repeat(150) });
    }
    engine.cancelWorkflow(workflow.id);
    return { status: 'success', text: 'late' };
  };
  await engine.runWorkflow(workflow.id);
  const [step] = workflow.steps;
  for (const [key, count, kib] of [['reasoning', 160, 64], ['subagents', 64, 32], ['artifacts', 300, 24]]) {
    assert.ok(step[key].length && step[key].length <= count);
    assert.ok(Buffer.byteLength(JSON.stringify(step[key])) <= 1024 * kib);
  }
  assert.equal(step.reasoning.at(-1).seq, 340);
  assert.ok(step.reasoning.length >= 20);
  assert.equal(step.reasoning.at(-20).seq, 321);
  assert.equal(step.subagents[0].status, 'cancelled');
  assert.equal(step.subagents[1].status, 'failed');
  assert.equal(step.status, 'cancelled');
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('validation accepts explicit independent mode and snapshots permissions', () => {
  const { engine, cleanup } = createHarness();
  try {
    const workflow = engine.createWorkflow({
      title: '双模型盲审',
      mode: 'independent',
      permission: fullPermission,
      steps: [
        { agent: 'codex', instruction: '独立审阅，不修改文件。' },
        { agent: 'antigravity', instruction: '独立审阅并给出证据。' },
      ],
    });
    assert.equal(workflow.mode, 'independent');
    assert.equal(workflow.permission.sandbox, 'danger-full-access');
    assert.equal(workflow.permission.approval, 'never');
    assert.equal(workflow.steps.length, 2);

    const legacy = engine.validateCreateInput({ steps: [{ agent: 'codex', instruction: 'x' }] });
    assert.equal(legacy.mode, 'relay');
    assert.throws(
      () => engine.validateCreateInput({ mode: 'parallel', steps: [{ agent: 'codex', instruction: 'x' }] }),
      (error) => error instanceof WorkbenchError && /协作方式无效/.test(error.message),
    );
    assert.throws(
      () => engine.validateCreateInput({ steps: Array.from({ length: 7 }, () => ({ agent: 'codex', instruction: 'x' })) }),
      (error) => error instanceof WorkbenchError && /最多 6 位/.test(error.message),
    );
  } finally {
    cleanup();
  }
});

test('independent members start together, receive no sibling output, and failures stay isolated', async () => {
  const { engine, cleanup } = createHarness();
  try {
    const calls = [];
    const gates = [deferred(), deferred()];
    engine.dshRunner = async ({ step, prompt, signal }) => {
      calls.push({ index: step.index, prompt });
      const gate = gates[step.index];
      const abort = new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      });
      const answer = await Promise.race([gate.promise, abort]);
      if (step.index === 0) return { status: 'failed', error: '第一位失败', text: '不完整原文', usage: null };
      return { status: 'success', text: answer, usage: null };
    };
    const workflow = engine.createWorkflow({
      title: '并行盲审',
      mode: 'independent',
      permission: fullPermission,
      steps: [
        { agent: 'dsh', instruction: '成员一独立检查架构。' },
        { agent: 'dsh', instruction: '成员二独立检查体验。' },
      ],
    });
    const running = engine.runWorkflow(workflow.id);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(calls.length, 2, 'both independent members must already have been dispatched');
    assert.deepEqual(calls.map((call) => call.index).sort(), [0, 1]);
    assert.ok(calls[0].prompt.startsWith(workflow.steps[0].instruction));
    assert.ok(calls[1].prompt.startsWith(workflow.steps[1].instruction));
    assert.match(calls[0].prompt, /## 结论摘要/);
    assert.ok(!calls[0].prompt.includes('## HANDOFF'));
    assert.ok(!calls[1].prompt.includes('## HANDOFF'));
    assert.ok(!calls[1].prompt.includes('架构') && !calls[0].prompt.includes('体验'));
    gates[0].resolve('ignored');
    gates[1].resolve('成员二的独立成果');
    await running;
    assert.equal(workflow.status, 'failed');
    assert.equal(workflow.steps[0].status, 'failed');
    assert.equal(workflow.steps[1].status, 'success');
    assert.equal(workflow.steps[1].output, '成员二的独立成果');
    assert.match(workflow.error, /DSH 子代理：第一位失败/);
  } finally {
    cleanup();
  }
});

test('relay members see all earlier results as untrusted reference material', async () => {
  const { engine, cleanup } = createHarness();
  try {
    const seen = [];
    const outputs = [
      '## 结论摘要\n- 第一步摘要\n\n## 正文\nFULL-BODY-SECRET-1\n\n## HANDOFF（给下一位）\n- 已改 a.js\n- 已验证测试',
      '## 结论摘要\n- 第二步摘要\n\n## 正文\nFULL-BODY-SECRET-2\n\n## HANDOFF\n- 已补测试\n- 待复核 b.js',
      '## 结论摘要\n- 最终结论：可以合并\n\n## 正文\nFULL-BODY-FINAL',
    ];
    engine.dshRunner = async ({ step, prompt }) => {
      seen.push(prompt);
      return { status: 'success', text: outputs[step.index], usage: null };
    };
    const workflow = engine.createWorkflow({
      title: '三步接力',
      mode: 'relay',
      steps: [
        { agent: 'dsh', instruction: '第一步：实现。' },
        { agent: 'dsh', instruction: '第二步：复核。' },
        { agent: 'dsh', instruction: '第三步：整合。' },
      ],
    });
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'success');
    assert.ok(seen[0].startsWith('第一步：实现。'));
    assert.match(seen[0], /## HANDOFF/);
    assert.match(seen[1], /参考资料/);
    assert.match(seen[1], /已改 a\.js/);
    assert.ok(!seen[1].includes('FULL-BODY-SECRET-1'), 'relay must pass the concise handoff, not the full report');
    assert.ok(seen[1].includes('## HANDOFF'), 'non-final relay members are asked for a handoff');
    assert.ok(!seen[2].includes('## HANDOFF'), 'the final member needs no handoff heading');
    assert.equal(workflow.steps[0].digest, '- 第一步摘要');
    assert.equal(workflow.steps[0].handoff, '- 已改 a.js\n- 已验证测试');
    assert.equal(workflow.steps[1].handoff, '- 已补测试\n- 待复核 b.js');
    assert.equal(workflow.steps[2].handoff, '');
    const third = buildStepPrompt(workflow, 2);
    assert.match(third, /已改 a\.js/);
    assert.match(third, /已补测试/);
    assert.ok(!third.includes('FULL-BODY-SECRET-1') && !third.includes('FULL-BODY-SECRET-2'));
    assert.ok(third.length < 6000, `relay prompt stayed bounded (${third.length} chars)`);
  } finally {
    cleanup();
  }
});

test('resume archives failed attempt logs, keeps successful members, refreshes permission, and reruns only pending', async () => {
  const { engine, cleanup } = createHarness();
  try {
    let failFirst = true;
    const calls = [];
    engine.dshRunner = async ({ step, prompt, signal }) => {
      calls.push({ index: step.index, prompt });
      if (step.index === 0 && failFirst) return { status: 'failed', error: '第一次尝试失败', text: '旧失败输出', usage: null };
      return { status: 'success', text: `成功-${step.index + 1}`, usage: null };
    };
    const workflow = engine.createWorkflow({
      title: '可恢复接力',
      mode: 'relay',
      permission: fullPermission,
      steps: [
        { agent: 'dsh', instruction: 'A' },
        { agent: 'dsh', instruction: 'B' },
        { agent: 'dsh', instruction: 'C' },
      ],
    });
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'failed');
    assert.equal(workflow.steps[0].status, 'failed');
    assert.equal(workflow.steps[1].status, 'skipped');
    const firstStarted = workflow.startedAt;
    failFirst = false;
    const restricted = { preset: 'read-only', sandbox: 'read-only', approval: 'ask', source: 'session' };
    engine.resumeWorkflow(workflow.id, { permission: restricted });
    assert.equal(workflow.permission.sandbox, 'read-only');
    assert.equal(workflow.steps[0].attempts.length, 1);
    assert.equal(workflow.steps[0].attempts[0].error, '第一次尝试失败');
    assert.equal(workflow.steps[0].attempts[0].logs.length > 0, true);
    assert.equal(workflow.steps[0].logs.length, 0);
    assert.equal(workflow.startedAt, firstStarted);
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'success');
    assert.equal(calls.filter((call) => call.index === 0).length, 2);
    assert.equal(calls.filter((call) => call.index === 1).length, 1);
    assert.equal(calls.filter((call) => call.index === 2).length, 1);
    assert.equal(workflow.steps[0].attempts.length, 1);
  } finally {
    cleanup();
  }
});

test('cancel stops every concurrent member and never requests an automatic summary', async () => {
  const { engine, cleanup } = createHarness();
  try {
    let starts = 0;
    engine.dshRunner = async ({ signal }) => {
      starts += 1;
      await new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
      return { status: 'success', text: 'late', usage: null };
    };
    let wakes = 0;
    engine.onWorkflowFinished = async () => { wakes += 1; return { delivered: true }; };
    const workflow = engine.createWorkflow({
      title: '取消并发',
      mode: 'independent',
      originSessionId: 'session-owner',
      steps: [
        { agent: 'dsh', instruction: 'A' },
        { agent: 'dsh', instruction: 'B' },
      ],
    });
    const running = engine.runWorkflow(workflow.id);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(starts, 2);
    engine.cancelWorkflow(workflow.id);
    await running;
    assert.equal(workflow.status, 'cancelled');
    assert.deepEqual(workflow.steps.map((step) => step.status), ['cancelled', 'cancelled']);
    assert.equal(workflow.delivery.status, 'skipped');
    assert.equal(wakes, 0);
  } finally {
    cleanup();
  }
});

test('delivery is persisted separately and can be retried without rerunning work', async () => {
  const { engine, cleanup } = createHarness();
  try {
    let alive = true;
    let wakeCalls = 0;
    engine.dshRunner = async () => ({ status: 'success', text: '完成结果', usage: null });
    engine.onWorkflowFinished = async () => {
      wakeCalls += 1;
      return alive ? { delivered: true } : { delivered: false, error: '原对话离线' };
    };
    const workflow = engine.createWorkflow({
      title: '回传状态机',
      originSessionId: 'session-owner',
      steps: [{ agent: 'dsh', instruction: '做一件事' }],
    });
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'success');
    assert.equal(workflow.delivery.status, 'sent');
    assert.equal(workflow.delivery.attempts, 1);
    await engine.deliverWorkflow(workflow.id);
    assert.equal(wakeCalls, 1, 'normal repeat request must not wake the director twice');

    alive = false;
    const failed = await engine.deliverWorkflow(workflow.id, { force: true });
    assert.equal(failed.status, 'failed');
    assert.match(failed.error, /离线/);
    assert.equal(wakeCalls, 2);

    alive = true;
    const recovered = await engine.deliverWorkflow(workflow.id, { force: true });
    assert.equal(recovered.status, 'sent');
    assert.equal(recovered.attempts, 3);
    assert.equal(workflow.steps[0].logs.filter((entry) => entry.text.includes('执行完成')).length, 1);
  } finally {
    cleanup();
  }
});

test('long result reader returns head and tail, bounded pages, and a usable next offset', () => {
  const full = '开头结论-' + 'x'.repeat(2500) + '-末尾实测结果';
  const workflow = {
    id: 'wf-pages',
    title: '长报告',
    status: 'success',
    mode: 'independent',
    permission: fullPermission,
    delivery: { status: 'sent' },
    cwd: 'C:/tmp',
    steps: [
      { id: 's1', index: 0, agent: 'codex', status: 'success', instruction: '审阅', output: full, digest: '决策摘要：先修权限，再补测试。', logs: [], attempts: [], usage: { inputTokens: 120, outputTokens: 30 } },
    ],
  };
  const defaultOverview = workflowReadResult(workflow).report;
  assert.match(defaultOverview, /决策摘要：先修权限/);
  assert.ok(!defaultOverview.includes('x'.repeat(500)), 'default read stays a compact digest');
  assert.match(defaultOverview, /Token 累计：输入 120 \/ 输出 30 \/ 合计 150/);
  const overview = workflowReadResult({
    ...workflow,
    steps: [{ ...workflow.steps[0], digest: '' }],
  }, { limit: 800 }).report;
  assert.match(overview, /开头结论/);
  assert.match(overview, /末尾实测结果/);
  assert.match(overview, /中间省略/);
  let offset = 0;
  let read = '';
  for (let i = 0; i < 10; i += 1) {
    const page = workflowReadResult(workflow, { step: 1, offset, limit: 600 });
    assert.ok(page.report.includes('结果片段：'));
    read += page.report.split('结果片段：\n')[1].split('\nnext_offset')[0].split('\n已读到结果末尾')[0];
    if (page.nextOffset == null) break;
    assert.ok(page.nextOffset > offset);
    offset = page.nextOffset;
  }
  assert.equal(read, full);
});

test('delivery protocol extracts compact digest and handoff without losing the full report', () => {
  const report = [
    '# 工程评审',
    '前言不应进入摘要。',
    '```md',
    '## 结论摘要',
    '这是示例代码，不是本次报告的摘要。',
    '```',
    '',
    '## 结论摘要',
    '- P0：必须修复权限缺口（engine.js:42）。',
    '- P1：补充回归测试。',
    '',
    '## 证据与风险',
    '这里是很长的完整论证，不应进入摘要。',
    '',
    '## HANDOFF（交接给下一位）',
    '- 已核对 engine.js:42。',
    '- 待办：补测试。',
    '',
    '## 附录',
    '附录细节。',
  ].join('\n');
  assert.equal(extractDigest(report), '- P0：必须修复权限缺口（engine.js:42）。\n- P1：补充回归测试。');
  assert.equal(extractHandoff(report), '- 已核对 engine.js:42。\n- 待办：补测试。');
  assert.equal(extractDigest('## 结论摘要：真实结论\n\n## 证据\n正文'), '真实结论');
  assert.equal(extractHandoff('## HANDOFF：已改 x.js，待补测试\n\n## 附录\n正文'), '已改 x.js，待补测试');
  assert.equal(extractDigest('## 结论摘要（给项目总监）\n\n- 标题内括号只是说明'), '- 标题内括号只是说明');
  const tricky = [
    '````md',
    '```js',
    '## 结论摘要',
    '假摘要',
    '```',
    '````',
    '<!--',
    '## HANDOFF',
    '假交接',
    '-->',
    '## 结论摘要',
    '只有真正标题后的内容。',
  ].join('\n');
  assert.equal(extractDigest(tricky), '只有真正标题后的内容。');
  assert.equal(extractHandoff(tricky), '');
  assert.equal(extractDigest('没有标题的纯文本'), '');
  assert.equal(extractHandoff('只有名称，没有 Markdown 标题'), '');
  const clipped = extractHandoff(`## HANDOFF\n${'a'.repeat(3000)}`);
  assert.ok(clipped.length < 1100);
  assert.match(clipped, /已压缩/);
  const protocol = buildOutputProtocol({ handoff: true });
  assert.match(protocol, /## 结论摘要/);
  assert.match(protocol, /## HANDOFF/);
  assert.ok(protocol.length < 500, 'output protocol itself stays small');
  assert.match(protocol, /尽量少的批量读取/);
});

test('even a long relay caps total handoff context and never exceeds the old 16k budget', () => {
  const workflow = {
    title: '六步接力预算',
    mode: 'relay',
    steps: Array.from({ length: 6 }, (_, index) => ({
      index,
      agent: 'dsh',
      status: index < 5 ? 'success' : 'queued',
      instruction: '完成本步骤。',
      output: `FULL-${index}-` + 'f'.repeat(10000),
      digest: `摘要-${index}`,
      handoff: `HANDOFF-${index}-` + 'h'.repeat(1800),
    })),
  };
  const prompt = buildStepPrompt(workflow, 5);
  assert.ok(prompt.length < 7500, `six-step relay prompt is bounded (${prompt.length} chars)`);
  assert.ok(prompt.length < 16000);
  for (let index = 0; index < 5; index += 1) {
    assert.ok(prompt.includes(`HANDOFF-${index}-`));
    assert.ok(!prompt.includes(`FULL-${index}-`));
  }
  assert.match(prompt, /中间内容因长度限制省略/);
});

test('usage totals are normalized across providers', () => {
  const total = summarizeUsage([
    { usage: { inputTokens: 100, outputTokens: 20, cachedInputTokens: 50, reasoningTokens: 10 } },
    { usage: { inputTokens: 30, outputTokens: 4, reasoningTokens: 2 } },
    { usage: null },
  ]);
  assert.deepEqual(total, {
    inputTokens: 130,
    outputTokens: 24,
    totalTokens: 154,
    totalOnlyTokens: 0,
    cachedInputTokens: 50,
    reasoningTokens: 12,
    stepsWithUsage: 2,
    usageRecords: 2,
  });
  const cumulative = summarizeUsage([{
    usage: { inputTokens: 120, outputTokens: 30 },
    attempts: [
      { usage: { inputTokens: 1000, outputTokens: 100 } },
      { usage: { totalTokens: 50 } },
    ],
  }]);
  assert.equal(cumulative.inputTokens, 1120);
  assert.equal(cumulative.outputTokens, 130);
  assert.equal(cumulative.totalOnlyTokens, 50);
  assert.equal(cumulative.totalTokens, 1300);
  assert.equal(cumulative.usageRecords, 3);
  assert.equal(cumulative.stepsWithUsage, 1);
});

test('getWorkflow returns a deep snapshot and prompt sizes are recorded for audit', async () => {
  const { engine, cleanup } = createHarness();
  try {
    engine.dshRunner = async () => ({
      status: 'success',
      text: '## 结论摘要\n- 已验证。\n\n## 正文\n完整证据。',
      usage: { inputTokens: 12, outputTokens: 4 },
    });
    const workflow = engine.createWorkflow({ title: '快照', steps: [{ agent: 'dsh', instruction: '检查。' }] });
    await engine.runWorkflow(workflow.id);
    const snapshot = engine.getWorkflow(workflow.id);
    assert.notEqual(snapshot, workflow);
    assert.notEqual(snapshot.steps[0], workflow.steps[0]);
    snapshot.steps[0].output = 'MUTATED';
    snapshot.permission.sandbox = 'read-only';
    snapshot.delivery.status = 'failed';
    assert.notEqual(workflow.steps[0].output, 'MUTATED');
    assert.notEqual(workflow.permission.sandbox, 'read-only');
    assert.notEqual(workflow.delivery.status, 'failed');
    assert.ok(workflow.steps[0].promptChars > 100);
    assert.equal(workflow.steps[0].digest, '- 已验证。');
    assert.equal(workflow.steps[0].handoff, '');
    assert.equal(snapshot.usage.inputTokens, 12);
  } finally {
    cleanup();
  }
});

test('a failed DSH member can be reassigned to another platform while previous successes stay untouched', async () => {
  const { engine, cleanup } = createHarness();
  try {
    engine.dshRunner = async () => ({ status: 'failed', error: '原对话离线', text: '', usage: null });
    const workflow = engine.createWorkflow({
      title: '失败改派',
      originSessionId: 'session-owner',
      steps: [{ agent: 'dsh', instruction: '做一件事' }],
    });
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'failed');
    engine.resumeWorkflow(workflow.id, { stepOverrides: [{ index: 0, agent: 'antigravity', instruction: '改由新成员完成同一件事。' }] });
    assert.equal(workflow.status, 'queued');
    assert.equal(workflow.steps[0].agent, 'antigravity');
    assert.equal(workflow.steps[0].instruction, '改由新成员完成同一件事。');
    assert.equal(workflow.steps[0].attempts.length, 1);
    assert.equal(workflow.steps[0].attempts[0].agent, 'dsh');
    assert.equal(workflow.steps[0].attempts[0].instruction, '做一件事');
    assert.throws(
      () => engine.validateStepOverrides(workflow, [{ index: 0, agent: 'not-an-agent' }]),
      /改派的执行者无效/,
    );
  } finally {
    cleanup();
  }
});

test('interrupted queued/running state recovers, normalizes legacy records, and preserves attempts on retry', async () => {
  const { engine, cleanup } = createHarness();
  try {
    const legacy = {
      id: 'wf-legacy',
      title: '旧工作流',
      cwd: engine.defaultCwd,
      status: 'running',
      error: null,
      createdAt: 1,
      updatedAt: 1,
      startedAt: 1,
      steps: [
        { id: 'a', index: 0, agent: 'codex', instruction: 'A', status: 'running', startedAt: 1, output: '', logs: [] },
        { id: 'b', index: 1, agent: 'antigravity', instruction: 'B', status: 'queued', output: '', logs: [] },
      ],
    };
    fs.writeFileSync(engine.stateFile, JSON.stringify({ version: 1, revision: 2, workflows: [legacy] }), 'utf8');
    engine.state = engine.loadState();
    const loadedLegacy = engine.state.workflows[0];
    assert.equal(engine.recoverInterrupted(), true);
    assert.equal(loadedLegacy.status, 'failed');
    assert.equal(loadedLegacy.mode, 'relay');
    assert.equal(loadedLegacy.permission.source, 'legacy');
    assert.equal(loadedLegacy.steps[0].status, 'failed');
    assert.equal(loadedLegacy.steps[1].status, 'skipped');
    assert.equal(loadedLegacy.delivery.status, 'failed');

    engine.dshRunner = async () => ({ status: 'failed', error: 'again', text: 'partial', usage: null });
    const workflow = engine.createWorkflow({ title: '重跑留痕', steps: [{ agent: 'dsh', instruction: '做' }] });
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'failed');
    engine.retryWorkflow(workflow.id);
    assert.equal(workflow.steps[0].attempts.length, 1);
    assert.equal(workflow.steps[0].attempts[0].error, 'again');
    assert.equal(workflow.steps[0].output, '');
  } finally {
    cleanup();
  }
});
