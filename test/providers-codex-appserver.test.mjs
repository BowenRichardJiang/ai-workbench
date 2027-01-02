import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { runCodexTask } from '../lib/providers.js';

const THREAD_ID = '01a2d1b0-0894-7d62-b1bf-48f0dabedf46';
const TURN_ID = 'turn-1';
const provider = { available: true, exe: 'fake-codex', version: '0.180.0' };
const fullPermission = { sandbox: 'danger-full-access', approval: 'never' };

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

function start(options = {}) {
  const child = new EventEmitter();
  child.pid = 61000;
  child.exitCode = null;
  child.signalCode = null;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  const sent = [];
  const stdin = new EventEmitter();
  stdin.destroyed = false;
  stdin.writable = true;
  stdin.write = (chunk) => {
    for (const line of String(chunk).split('\n')) {
      if (line.trim()) sent.push(JSON.parse(line));
    }
    return true;
  };
  stdin.end = () => { stdin.ended = true; };
  child.stdin = stdin;
  const events = [];
  const answered = new Set();
  let kills = 0;
  let spawnInfo = null;
  const result = runCodexTask({
    provider,
    cwd: 'C:/project',
    prompt: '测试任务',
    timeoutMs: 2000,
    permission: fullPermission,
    forceSettleMs: 10,
    onEvent: (event) => events.push(event),
    spawnImpl: (exe, args, opts) => { spawnInfo = { exe, args, opts }; return child; },
    killImpl: () => { kills += 1; },
    ...options,
  });
  const emitToClient = (message) => { child.stdout.write(`${JSON.stringify(message)}\n`); };
  return {
    child, sent, events, result,
    get kills() { return kills; },
    get spawnInfo() { return spawnInfo; },
    reply(method, resultValue) {
      const message = [...sent].reverse().find((item) => item.method === method && item.id != null && !answered.has(item.id));
      assert.ok(message, `no pending ${method} request`);
      answered.add(message.id);
      emitToClient({ id: message.id, result: resultValue });
      return message;
    },
    fail(method, error) {
      const message = [...sent].reverse().find((item) => item.method === method && item.id != null && !answered.has(item.id));
      assert.ok(message, `no pending ${method} request`);
      answered.add(message.id);
      emitToClient({ id: message.id, error });
      return message;
    },
    notify(method, params) { emitToClient({ method, params }); },
    request(id, method, params) { emitToClient({ id, method, params }); },
    write(message) { emitToClient(message); },
    close(code = 0) { child.exitCode = code; child.emit('close', code); return result; },
  };
}

async function startTurn(h) {
  const init = h.sent.find((message) => message.method === 'initialize');
  assert.ok(init, 'initialize must be sent immediately');
  h.reply('initialize', { userAgent: 'Codex Desktop/0.180.0' });
  await tick();
  assert.ok(h.sent.some((message) => message.method === 'initialized'), 'initialized notification is required');
  const startReq = h.reply('thread/start', {
    thread: { id: THREAD_ID, source: 'vscode', model: 'gpt-actual', originator: 'dsh-ai-workbench' },
    model: 'gpt-actual',
  });
  await tick();
  const turnReq = h.reply('turn/start', { turn: { id: TURN_ID, status: 'inProgress' } });
  await tick();
  h.notify('turn/started', { threadId: THREAD_ID, turn: { id: TURN_ID, status: 'inProgress' } });
  return { startReq, turnReq };
}

function completeTurn(h, turn = {}) {
  h.notify('turn/completed', {
    threadId: THREAD_ID,
    turn: { id: TURN_ID, status: 'completed', items: [], ...turn },
  });
}

test('Codex app-server requests a persistent workbench thread and streams answer, usage and model', async () => {
  const h = start({ permission: { sandbox: 'workspace-write', approval: 'ask' }, model: 'gpt-test', effort: 'low' });
  const { startReq, turnReq } = await startTurn(h);

  assert.deepEqual(h.spawnInfo.args, ['app-server']);
  assert.equal(h.spawnInfo.exe, provider.exe);
  assert.equal(h.spawnInfo.opts.cwd, 'C:/project');
  assert.equal(h.sent.find((message) => message.method === 'initialize').params.clientInfo.name, 'dsh-ai-workbench');
  assert.equal(startReq.params.ephemeral, false);
  assert.equal(startReq.params.cwd, 'C:/project');
  assert.equal(startReq.params.sandbox, 'workspace-write');
  assert.equal(startReq.params.approvalPolicy, 'on-request');
  assert.equal(startReq.params.model, 'gpt-test');
  assert.equal(turnReq.params.threadId, THREAD_ID);
  assert.equal(turnReq.params.effort, 'low');
  assert.equal(turnReq.params.model, 'gpt-test');
  assert.deepEqual(turnReq.params.input, [{ type: 'text', text: '测试任务' }]);

  h.notify('item/started', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'm1', type: 'agentMessage', text: '', phase: 'commentary' } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'm1', type: 'agentMessage', text: '进度文本', phase: 'commentary' } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'm2', type: 'agentMessage', text: 'OK', phase: 'final_answer' } });
  h.notify('thread/tokenUsage/updated', {
    threadId: THREAD_ID,
    turnId: TURN_ID,
    tokenUsage: {
      total: { inputTokens: 100, outputTokens: 20, cachedInputTokens: 40, reasoningOutputTokens: 5, totalTokens: 120 },
      last: { inputTokens: 50, outputTokens: 5, cachedInputTokens: 10, reasoningOutputTokens: 1, totalTokens: 55 },
    },
  });
  completeTurn(h, { items: [{ id: 'm2', type: 'agentMessage', text: 'OK', phase: 'final_answer' }] });

  const result = await h.result;
  assert.equal(result.status, 'success');
  assert.equal(result.text, 'OK');
  assert.equal(result.model, 'gpt-actual');
  assert.deepEqual(result.usage, {
    inputTokens: 100,
    outputTokens: 20,
    cachedInputTokens: 40,
    reasoningTokens: 5,
    totalTokens: 120,
  });
  assert.ok(h.events.some((event) => event.kind === 'system' && /Codex 会话已创建/.test(event.text)));
  assert.ok(h.events.some((event) => event.kind === 'system' && /Codex 开始执行/.test(event.text)));
  assert.ok(h.events.some((event) => event.kind === 'system' && /Codex 回合完成/.test(event.text)));
  assert.ok(h.events.some((event) => event.kind === 'assistant' && /进度/.test(event.text)));
  assert.ok(!h.events.some((event) => /进度文本/.test(event.text)));
  assert.ok(h.kills >= 1, 'the app-server process must not outlive the task');
});

test('Codex app-server maps inherited permission snapshot and model defaults', async () => {
  const h = start({});
  const { startReq, turnReq } = await startTurn(h);
  assert.equal(startReq.params.sandbox, 'danger-full-access');
  assert.equal(startReq.params.approvalPolicy, 'never');
  assert.equal(startReq.params.model, null);
  assert.equal('effort' in turnReq.params, false);
  assert.equal('model' in turnReq.params, false);
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'm', type: 'agentMessage', text: 'DONE', phase: 'final_answer' } });
  completeTurn(h);
  const result = await h.result;
  assert.equal(result.status, 'success');
  assert.equal(result.text, 'DONE');
});

test('Codex app-server answers every interactive server request fail-closed', async () => {
  const h = start();
  await startTurn(h);
  h.request(101, 'item/commandExecution/requestApproval', { threadId: THREAD_ID, turnId: TURN_ID, itemId: 'c1', command: 'rm -rf tmp' });
  h.request(102, 'item/fileChange/requestApproval', { threadId: THREAD_ID, turnId: TURN_ID, itemId: 'f1' });
  h.request(103, 'item/permissions/requestApproval', { threadId: THREAD_ID, turnId: TURN_ID, itemId: 'p1', permissions: {} });
  h.request(104, 'item/tool/requestUserInput', { threadId: THREAD_ID, turnId: TURN_ID, itemId: 'q1', questions: [] });
  h.request(105, 'mcpServer/elicitation/request', { threadId: THREAD_ID, turnId: TURN_ID, serverName: 'demo' });
  h.request(106, 'item/tool/call', { threadId: THREAD_ID, turnId: TURN_ID, callId: 'd1', tool: 'dynamic' });
  h.request(107, 'execCommandApproval', { command: ['echo', 'hi'] });
  h.request(108, 'future/unknownRequest', {});
  await tick();
  const response = (id) => h.sent.find((message) => message.id === id && !message.method);
  assert.deepEqual(response(101)?.result, { decision: 'decline' });
  assert.deepEqual(response(102)?.result, { decision: 'decline' });
  assert.deepEqual(response(103)?.result, { permissions: {}, scope: 'turn' });
  assert.deepEqual(response(104)?.result, { answers: {} });
  assert.deepEqual(response(105)?.result, { action: 'decline', content: null });
  assert.equal(response(106)?.result?.success, false);
  assert.equal(response(107)?.result?.decision?.denied?.rejection, '工作台没有交互审批界面');
  assert.equal(response(108)?.error?.code, -32601);
  assert.ok(h.events.some((event) => event.kind === 'tool' && /自动拒绝/.test(event.text)));
  assert.ok(h.events.some((event) => event.kind === 'tool' && /未授予/.test(event.text)));
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'm', type: 'agentMessage', text: 'OK', phase: 'final_answer' } });
  completeTurn(h);
  assert.equal((await h.result).status, 'success');
});

test('Codex app-server ranks answer phases and rejects commentary-only or empty results', async () => {
  const progress = { id: 'c', type: 'agentMessage', text: 'private progress', phase: 'commentary' };
  for (const [messages, expected] of [
    [[{ id: 'f', type: 'agentMessage', text: 'final', phase: 'final_answer' }, { id: 'p', type: 'agentMessage', text: 'partial', phase: 'partial_answer' }, { id: 'l', type: 'agentMessage', text: 'legacy' }], 'final'],
    [[{ id: 'l', type: 'agentMessage', text: 'legacy' }, progress, { id: 'p', type: 'agentMessage', text: 'partial', phase: 'partial_answer' }, { id: 'f', type: 'agentMessage', text: '  ', phase: 'final_answer' }], 'partial'],
    [[{ id: 'n', type: 'agentMessage', text: 'null phase', phase: null }], 'null phase'],
  ]) {
    const h = start();
    await startTurn(h);
    for (const item of messages) h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item });
    completeTurn(h);
    const result = await h.result;
    assert.equal(result.status, 'success');
    assert.equal(result.text, expected);
  }

  const onlyProgress = start();
  await startTurn(onlyProgress);
  onlyProgress.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: progress });
  completeTurn(onlyProgress);
  const failed = await onlyProgress.result;
  assert.equal(failed.status, 'failed');
  assert.equal(failed.text, '');
  assert.match(failed.error, /commentary/);
  assert.doesNotMatch(JSON.stringify(onlyProgress.events), /private progress/);

  const empty = start();
  await startTurn(empty);
  empty.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'e', type: 'agentMessage', text: '   ', phase: 'final_answer' } });
  completeTurn(empty);
  assert.match((await empty.result).error, /有效文本/);
});

test('Codex app-server reports tool, reasoning, artifacts and subagent lifecycle safely', async () => {
  const events = [];
  const h = start({ onEvent(event) { events.push(event); throw new Error('listener failed'); } });
  await startTurn(h);
  const secret = 'sk-private-test-key Bearer shortSecret';
  const id1 = '01a2d1b0-1111-7000-8000-000000000001';
  const id2 = '01a2d1b0-2222-7000-8000-000000000002';
  const changes = [
    { path: 'a.js', kind: { type: 'add' }, diff: '' },
    { path: 'b.js', kind: { type: 'update' }, diff: '' },
    { path: 'c.js', kind: { type: 'delete' }, diff: '' },
    { path: '   ', kind: { type: 'add' }, diff: '' },
  ];
  h.notify('item/started', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'r1', type: 'reasoning' } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'r1', type: 'reasoning' } });
  h.notify('item/started', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'c1', type: 'commandExecution', command: `echo ${secret}`, status: 'inProgress' } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'c1', type: 'commandExecution', command: `echo ${secret}`, status: 'completed', exitCode: 0 } });
  h.notify('item/started', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'f1', type: 'fileChange', status: 'inProgress', changes } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'f1', type: 'fileChange', status: 'completed', changes } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'f2', type: 'fileChange', status: 'failed', changes: [{ path: 'nope.js', kind: { type: 'add' } }] } });
  h.notify('item/started', {
    threadId: THREAD_ID, turnId: TURN_ID,
    item: { id: 's1', type: 'collabAgentToolCall', tool: 'spawnAgent', status: 'inProgress', receiverThreadIds: [id1, id2], agentsStates: { [id1]: { status: 'running' }, [id2]: { status: 'running' } }, prompt: 'child task' },
  });
  h.notify('item/completed', {
    threadId: THREAD_ID, turnId: TURN_ID,
    item: { id: 's1', type: 'collabAgentToolCall', tool: 'spawnAgent', status: 'completed', receiverThreadIds: [id1, id2], agentsStates: { [id1]: { status: 'completed', message: 'child done' }, [id2]: { status: 'running' } } },
  });
  h.notify('item/started', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 's2', type: 'collabAgentToolCall', tool: 'wait', status: 'inProgress', receiverThreadIds: [] } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 's3', type: 'subAgentActivity', kind: 'completed', agentThreadId: id2 } });
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'm', type: 'agentMessage', text: 'ok', phase: 'final_answer' } });
  completeTurn(h);

  const result = await h.result;
  assert.equal(result.status, 'success');
  assert.ok(events.some((event) => event.kind === 'reasoning' && /思考/.test(event.text)));
  assert.ok(events.some((event) => event.kind === 'tool' && /正在运行命令/.test(event.text)));
  assert.ok(events.some((event) => event.kind === 'tool' && /命令结束（退出码 0）/.test(event.text)));
  assert.equal(events.filter((event) => event.text.startsWith('文件修改完成')).length, 1);
  assert.deepEqual(events.filter((event) => event.kind === 'artifact').map((e) => [e.path, e.changeType, e.status]), [
    ['a.js', 'add', 'completed'], ['b.js', 'update', 'completed'], ['c.js', 'delete', 'completed'],
  ]);
  const subagents = events.filter((event) => event.kind === 'subagent');
  assert.deepEqual(subagents.map((e) => [e.key, e.status, e.nativeId, e.tool]), [
    [`codex:${id1}`, 'starting', id1, 'spawn_agent'],
    [`codex:${id2}`, 'starting', id2, 'spawn_agent'],
    [`codex:${id1}`, 'running', id1, 'spawn_agent'],
    [`codex:${id2}`, 'running', id2, 'spawn_agent'],
    [`codex:${id1}`, 'completed', id1, 'spawn_agent'],
  ]);
  for (const event of subagents) {
    assert.equal(event.role, null);
    assert.match(event.name, /^Codex 子代理 /);
    assert.ok(event.text.length > 0);
  }
  assert.equal(subagents.some((event) => event.status === 'cancelled' || event.status === 'failed'), false);
  for (const event of events) {
    assert.doesNotMatch(event.text, /sk-private|shortSecret/);
  }
});

test('Codex app-server errors stay classified and redacted', async () => {
  const secret = 'sk-private-test-key Bearer shortSecret 429 ' + 'detail '.repeat(100);
  const h = start();
  await startTurn(h);
  h.notify('error', { threadId: THREAD_ID, turnId: TURN_ID, willRetry: false, error: { message: secret } });
  completeTurn(h, { status: 'failed', error: { message: secret } });
  const result = await h.result;
  assert.equal(result.status, 'failed');
  assert.equal(result.text, '');
  assert.match(result.error, /额度/);
  assert.doesNotMatch(result.error, /sk-private|shortSecret|detail/);
  assert.ok(result.error.length > 0 && result.error.length <= 240);
  for (const event of h.events) assert.doesNotMatch(event.text, /sk-private|shortSecret|detail/);
});

test('Codex app-server RPC failures, exit and spawn errors settle safely', async () => {
  const secret = 'sk-private-test-key Bearer shortSecret 429 ' + 'detail '.repeat(100);

  const initFail = start();
  initFail.fail('initialize', { message: secret });
  const failedInit = await initFail.result;
  assert.equal(failedInit.status, 'failed');
  assert.doesNotMatch(failedInit.error, /sk-private|shortSecret|detail/);

  const startFail = start();
  startFail.reply('initialize', {});
  await tick();
  startFail.fail('thread/start', { message: secret });
  const failedStart = await startFail.result;
  assert.equal(failedStart.status, 'failed');
  assert.match(failedStart.error, /Codex app-server/);
  assert.doesNotMatch(failedStart.error, /sk-private|shortSecret|detail/);

  const exited = start();
  exited.write({ method: 'thread/started', params: {} });
  const closed = await exited.close(0);
  assert.equal(closed.status, 'failed');
  assert.match(closed.error, /回合结束事件/);

  const thrown = start({ spawnImpl: () => { throw new Error(secret); } });
  const spawnFailed = await thrown.result;
  assert.equal(spawnFailed.status, 'failed');
  assert.match(spawnFailed.error, /无法启动 Codex/);
  assert.doesNotMatch(spawnFailed.error, /sk-private|shortSecret|detail/);
});

test('Codex app-server timeout and abort interrupt the turn, kill the process and settle quickly', async () => {
  const started = Date.now();
  const timedOut = start({ timeoutMs: 15, forceSettleMs: 25 });
  const timeoutResult = await timedOut.result;
  assert.equal(timeoutResult.status, 'failed');
  assert.match(timeoutResult.error, /超时/);
  assert.ok(timedOut.kills >= 1);
  assert.ok(Date.now() - started < 1000);

  const controller = new AbortController();
  const aborted = start({ signal: controller.signal, forceSettleMs: 20 });
  await startTurn(aborted);
  controller.abort();
  await tick();
  const interrupt = aborted.sent.find((message) => message.method === 'turn/interrupt');
  assert.ok(interrupt, 'abort must ask the app-server to interrupt the active turn');
  assert.equal(interrupt.params.threadId, THREAD_ID);
  assert.equal(interrupt.params.turnId, TURN_ID);
  const abortResult = await aborted.result;
  assert.equal(abortResult.status, 'failed');
  assert.match(abortResult.error, /取消/);
  assert.ok(aborted.kills >= 1);
});

test('Codex app-server ignores child-thread notifications and keeps the parent answer', async () => {
  const h = start();
  await startTurn(h);
  const childThread = '01a2d1b0-3333-7000-8000-000000000003';
  h.notify('item/completed', { threadId: childThread, turnId: 'child-turn', item: { id: 'cm', type: 'agentMessage', text: 'child answer', phase: 'final_answer' } });
  h.notify('turn/completed', { threadId: childThread, turn: { id: 'child-turn', status: 'failed', error: { message: 'child failed' } } });
  h.notify('thread/tokenUsage/updated', { threadId: childThread, turnId: 'child-turn', tokenUsage: { total: { inputTokens: 1, outputTokens: 1, cachedInputTokens: 0, reasoningOutputTokens: 0, totalTokens: 2 } } });
  await tick();
  h.notify('item/completed', { threadId: THREAD_ID, turnId: TURN_ID, item: { id: 'pm', type: 'agentMessage', text: 'parent answer', phase: 'final_answer' } });
  completeTurn(h);
  const result = await h.result;
  assert.equal(result.status, 'success');
  assert.equal(result.text, 'parent answer');
  assert.equal(result.usage, null);
});
