import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { runAntigravityTask } from '../lib/providers.js';

const SESSION_ID = '5ba5e63d-58bc-4593-8204-f2fe4307f972';
const provider = { available: true, exe: 'fake-agy', version: '1.6.7' };
const fullPermission = { sandbox: 'danger-full-access', approval: 'never' };

const DEFAULT_SESSION_NEW = {
  sessionId: SESSION_ID,
  models: {
    currentModelId: 'gemini-4-neon-high',
    availableModels: [
      { modelId: 'gemini-4-neon-high', name: 'Gemini Neon (High)' },
      { modelId: 'gemini-helium-low', name: 'Gemini Helium (Low)' },
      { modelId: 'gemini-helium-high', name: 'Gemini Helium (High)' },
      { modelId: 'gemini-helium-xhigh', name: 'Gemini Helium (XHigh)' },
      { modelId: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
    ],
  },
  modes: {
    currentModeId: 'default',
    availableModes: [
      { id: 'default', name: 'Default' },
      { id: 'accept-edits', name: 'Accept edits' },
      { id: 'auto', name: 'Auto' },
      { id: 'plan', name: 'Plan' },
    ],
  },
  configOptions: [
    {
      id: 'model',
      category: 'model',
      type: 'select',
      currentValue: 'gemini-4-neon',
      options: [
        { value: 'gemini-4-neon', name: 'Gemini Neon' },
        { value: 'gemini-helium', name: 'Gemini Helium' },
        { value: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
      ],
    },
    {
      id: 'thought_level',
      category: 'thought_level',
      type: 'select',
      currentValue: 'high',
      options: [
        { value: 'low', name: 'Low' },
        { value: 'medium', name: 'Medium' },
        { value: 'high', name: 'High' },
        { value: 'xhigh', name: 'Extra' },
      ],
    },
    {
      id: 'mode',
      category: 'mode',
      type: 'select',
      currentValue: 'default',
      options: [
        { value: 'default', name: 'Default' },
        { value: 'accept-edits', name: 'Accept edits' },
        { value: 'auto', name: 'Auto' },
        { value: 'plan', name: 'Plan' },
      ],
    },
  ],
};

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

function start(options = {}) {
  const child = new EventEmitter();
  child.pid = 62000;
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
  const result = runAntigravityTask({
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
  const emitToClient = (message) => { child.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`); };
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
    update(update, sid = SESSION_ID) { emitToClient({ method: 'session/update', params: { sessionId: sid, update } }); },
    request(id, method, params) { emitToClient({ id, method, params }); },
    close(code = 0) { child.exitCode = code; child.emit('close', code); return result; },
  };
}

async function openSession(h, newResult = DEFAULT_SESSION_NEW) {
  const initReq = h.sent.find((message) => message.method === 'initialize');
  assert.ok(initReq, 'initialize must be sent immediately');
  h.reply('initialize', { protocolVersion: 1, agentCapabilities: { sessionCapabilities: { list: {}, load: {}, close: {} } } });
  await tick();
  const newReq = h.reply('session/new', newResult);
  await tick();
  return { initReq, newReq };
}

test('Antigravity ACP targets native antigravity app-data-dir and streams answer, usage and model', async () => {
  const h = start({ model: 'gemini-helium-low', effort: 'low' });
  const { initReq, newReq } = await openSession(h);

  assert.deepEqual(h.spawnInfo.args, ['acp', '--stdio', '--app-data-dir', 'antigravity', '--dangerously-skip-permissions']);
  assert.equal(h.spawnInfo.exe, provider.exe);
  assert.equal(h.spawnInfo.opts.cwd, 'C:/project');
  assert.equal(initReq.params.clientInfo.name, 'dsh-ai-workbench');
  assert.deepEqual(newReq.params, { cwd: 'C:/project', mcpServers: [] });

  const setModelReq = h.reply('session/set_model', {});
  assert.deepEqual(setModelReq.params, { sessionId: SESSION_ID, modelId: 'gemini-helium-low' });
  await tick();

  const setEffortReq = h.reply('session/set_config_option', { configOptions: [] });
  assert.deepEqual(setEffortReq.params, { sessionId: SESSION_ID, configId: 'thought_level', value: 'low' });
  await tick();

  const promptReq = h.sent.find((m) => m.method === 'session/prompt');
  assert.deepEqual(promptReq.params, { sessionId: SESSION_ID, prompt: [{ type: 'text', text: '测试任务' }] });

  h.update({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'internal secret thought' } });
  h.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'O' }, messageId: 'step-1' });
  h.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'K' }, messageId: 'step-1' });
  // Foreign session updates must be ignored
  h.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'FOREIGN' } }, 'other-session-id');
  h.update({
    sessionUpdate: 'usage_update',
    used: 120,
    size: 1048576,
    _meta: { antigravity: { turnUsage: { inputTokens: 80, outputTokens: 10, cachedReadTokens: 20, thoughtTokens: 5, totalTokens: 90 } } },
  });
  h.reply('session/prompt', {
    stopReason: 'end_turn',
    usage: { inputTokens: 100, outputTokens: 20, cachedReadTokens: 40, thoughtTokens: 7, totalTokens: 120 },
  });
  await tick();
  const closeReq = h.reply('session/close', {});
  assert.deepEqual(closeReq.params, { sessionId: SESSION_ID });
  const result = await h.close(0);

  assert.equal(result.status, 'success');
  assert.equal(result.text, 'OK');
  assert.equal(result.model, 'gemini-helium-low');
  assert.deepEqual(result.usage, {
    inputTokens: 100,
    outputTokens: 20,
    cachedInputTokens: 40,
    reasoningTokens: 7,
    totalTokens: 120,
  });
  assert.ok(h.events.some((e) => e.kind === 'system' && /Antigravity 会话已创建/.test(e.text)));
  assert.ok(h.events.some((e) => e.kind === 'reasoning' && /思考/.test(e.text)));
  assert.ok(!h.events.some((e) => /internal secret thought/.test(e.text)));
  assert.ok(h.events.some((e) => e.kind === 'assistant' && /回复/.test(e.text)));
  assert.ok(h.events.some((e) => e.kind === 'system' && /Antigravity 回合完成/.test(e.text)));
  assert.equal(h.child.stdin.ended, true);
});

test('Antigravity ACP maps base model configOption, max effort fallback, and read-only plan mode', async () => {
  const h = start({
    permission: { sandbox: 'read-only', approval: 'ask' },
    model: 'gemini-helium',
    effort: 'max',
  });
  await openSession(h);

  assert.deepEqual(h.spawnInfo.args, ['acp', '--stdio', '--app-data-dir', 'antigravity', '--sandbox']);

  const modeReq = h.reply('session/set_config_option', { configOptions: [] });
  assert.deepEqual(modeReq.params, { sessionId: SESSION_ID, configId: 'mode', value: 'plan' });
  await tick();

  const modelReq = h.reply('session/set_config_option', { configOptions: [] });
  assert.deepEqual(modelReq.params, { sessionId: SESSION_ID, configId: 'model', value: 'gemini-helium' });
  await tick();

  const effortReq = h.reply('session/set_config_option', { configOptions: [] });
  assert.deepEqual(effortReq.params, { sessionId: SESSION_ID, configId: 'thought_level', value: 'xhigh' });
  await tick();

  h.update({
    sessionUpdate: 'config_option_update',
    configOptions: [
      { id: 'model', currentValue: 'gemini-helium' },
      { id: 'thought_level', currentValue: 'xhigh' },
    ],
  });
  h.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'PLAN_OK' } });
  h.reply('session/prompt', { stopReason: 'end_turn' });
  const result = await h.result;

  assert.equal(result.status, 'success');
  assert.equal(result.text, 'PLAN_OK');
  assert.equal(result.model, 'gemini-helium-xhigh');
  assert.ok(h.kills >= 1, 'process must be cleaned up if it does not exit after close');
});

test('Antigravity ACP answers permission and unsupported server requests fail-closed', async () => {
  const h = start({ permission: { sandbox: 'workspace-write', approval: 'ask' } });
  await openSession(h);

  h.request('perm-1', 'session/request_permission', {
    sessionId: SESSION_ID,
    toolCall: { name: 'run_command', args: { CommandLine: 'rm -rf tmp' } },
    options: [
      { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
      { optionId: 'deny', name: 'Deny', kind: 'reject_once' },
    ],
  });
  h.request('perm-2', 'session/request_permission', {
    sessionId: SESSION_ID,
    options: [{ optionId: 'allow', name: 'Allow', kind: 'allow_once' }],
  });
  h.request('unknown-3', 'fs/write_text_file', { path: 'x.txt', content: 'hi' });
  await tick();

  const replyFor = (id) => h.sent.find((m) => m.id === id && !m.method);
  assert.deepEqual(replyFor('perm-1')?.result, { outcome: { outcome: 'selected', optionId: 'deny' } });
  assert.deepEqual(replyFor('perm-2')?.result, { outcome: { outcome: 'cancelled' } });
  assert.equal(replyFor('unknown-3')?.error?.code, -32601);
  assert.ok(h.events.some((e) => e.kind === 'tool' && /自动拒绝/.test(e.text)));

  h.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'DENIED_OK' } });
  h.reply('session/prompt', { stopReason: 'end_turn' });
  assert.equal((await h.result).status, 'success');
});

test('Antigravity ACP reports tools, explicit file artifacts, and subagent lifecycle safely', async () => {
  const events = [];
  const secret = 'sk-private-test-key Bearer shortSecret token=shortToken';
  const convId = '9c9667a0-743b-45c9-aa1c-ba2eb668d63c';
  const logUri = `file:///C:/Users/demo/.gemini/antigravity/brain/${convId}/transcript.jsonl`;
  const h = start({
    onEvent(event) {
      events.push(event);
      throw new Error('listener boom');
    },
  });
  await openSession(h);

  // Explicit write/edit tool calls report artifacts once; read & command do not guess files
  h.update({
    sessionUpdate: 'tool_call',
    toolCallId: 'c-write',
    name: 'write_file',
    args: { Path: 'C:/project/a.js', Content: secret },
    status: 'in_progress',
  });
  h.update({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'c-write',
    name: 'write_file',
    args: { Path: 'C:/project/a.js', Content: secret },
    status: 'completed',
  });
  h.update({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'c-edit',
    name: 'edit_file',
    args: { Path: 'lib/b.js' },
    status: 'completed',
  });
  h.update({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'c-read',
    name: 'read_file',
    args: { Path: 'README.md' },
    status: 'completed',
  });
  h.update({
    sessionUpdate: 'tool_call',
    toolCallId: 'c-cmd',
    name: 'run_command',
    args: { CommandLine: `echo ${secret} > guessed.js` },
    status: 'in_progress',
  });

  // Subagent lifecycle via invoke_subagent
  h.update({
    sessionUpdate: 'tool_call',
    toolCallId: 'c-sub-1',
    name: 'invoke_subagent',
    args: { TypeName: 'research', Role: 'Code Reviewer', Prompt: `Inspect ${secret}` },
    status: 'in_progress',
  });
  // Duplicate in_progress does not spam
  h.update({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'c-sub-1',
    name: 'invoke_subagent',
    args: { TypeName: 'research', Role: 'Code Reviewer', Prompt: `Inspect ${secret}` },
    status: 'in_progress',
  });
  h.update({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'c-sub-1',
    name: 'invoke_subagent',
    args: { TypeName: 'research', Role: 'Code Reviewer', Prompt: `Inspect ${secret}` },
    status: 'completed',
    rawOutput: { conversation_id: convId, log_uri: logUri, duration_seconds: 1.5 },
  });

  h.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ALL_OK' } });
  h.reply('session/prompt', { stopReason: 'end_turn' });
  const result = await h.result;
  assert.equal(result.status, 'success');

  const artifacts = events.filter((e) => e.kind === 'artifact');
  assert.deepEqual(artifacts.map((e) => [e.path, e.changeType, e.status]), [
    ['C:/project/a.js', 'write', 'requested'],
    ['lib/b.js', 'edit', 'requested'],
  ]);

  const subagents = events.filter((e) => e.kind === 'subagent');
  assert.equal(subagents.length, 2);
  assert.equal(subagents[0].key, 'agy:c-sub-1');
  assert.equal(subagents[0].status, 'running');
  assert.equal(subagents[0].name, 'Code Reviewer');
  assert.equal(subagents[0].tool, 'invoke_subagent');
  assert.equal(subagents[1].key, 'agy:c-sub-1');
  assert.equal(subagents[1].status, 'completed');
  assert.equal(subagents[1].nativeId, convId);
  assert.equal(subagents[1].durationMs, 1500);
  assert.deepEqual(subagents[1].detail, { kind: 'antigravity-transcript', uri: logUri, available: true });
  assert.doesNotMatch(JSON.stringify(events), /sk-private-test-key|shortSecret|shortToken/);
});

test('Antigravity ACP sends session/cancel on abort and timeout, and sanitizes RPC errors', async () => {
  const controller = new AbortController();
  const abortRun = start({ signal: controller.signal });
  await openSession(abortRun);
  controller.abort();
  const aborted = await abortRun.result;
  assert.equal(aborted.status, 'failed');
  assert.match(aborted.error, /取消/);
  assert.ok(abortRun.sent.some((m) => m.method === 'session/cancel' && m.params?.sessionId === SESSION_ID));
  assert.ok(abortRun.kills >= 1);

  const errRun = start();
  await openSession(errRun);
  errRun.fail('session/prompt', { code: -32000, message: '429 rate limit sk-secret-123 Bearer tok' });
  const failed = await errRun.result;
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /额度/);
  assert.doesNotMatch(failed.error, /sk-secret-123|Bearer|tok/);

  const emptyRun = start();
  await openSession(emptyRun);
  emptyRun.reply('session/prompt', { stopReason: 'end_turn' });
  const empty = await emptyRun.result;
  assert.equal(empty.status, 'failed');
  assert.match(empty.error, /有效文本/);
});
