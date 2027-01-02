import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { fetchAntigravityQuota, fetchCodexQuota, runAntigravityStreamTask, runAntigravityTask, runCodexExecTask, runWorkBuddyTask } from '../lib/providers.js';

const fullPermission = { sandbox: 'danger-full-access', approval: 'never' };
const provider = { available: true, exe: 'fake-cli', version: 'test' };

function fakeChild(pid = 43210) {
  const child = new EventEmitter();
  child.pid = pid;
  child.exitCode = null;
  child.signalCode = null;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  const stdin = new EventEmitter();
  stdin.ended = false;
  stdin.destroyed = false;
  stdin.writable = true;
  stdin.write = () => true;
  stdin.end = () => { stdin.ended = true; };
  child.stdin = stdin;
  return child;
}

async function tick() {
  await new Promise((resolve) => setImmediate(resolve));
}

test('Codex fails closed when it exits 0 without a completed turn', async () => {
  const child = fakeChild();
  const resultPromise = runCodexExecTask({
    provider,
    cwd: process.cwd(),
    prompt: '只回复 OK',
    timeoutMs: 500,
    permission: fullPermission,
    spawnImpl: () => child,
    killImpl: () => {},
  });
  child.stdout.write('{"type":"turn.started"}\nnot-json\n');
  await tick();
  child.exitCode = 0;
  child.emit('close', 0);
  const result = await resultPromise;
  assert.equal(result.status, 'failed');
  assert.match(result.error, /回合结束事件/);
});

test('Codex accepts a valid completed turn and preserves usage/model', async () => {
  const child = fakeChild();
  const resultPromise = runCodexExecTask({
    provider,
    cwd: process.cwd(),
    prompt: '只回复 OK',
    timeoutMs: 500,
    permission: fullPermission,
    spawnImpl: () => child,
    killImpl: () => {},
  });
  child.stdout.write(`${JSON.stringify({ type: 'thread.started', thread_id: 'thread-123456' })}\n`);
  child.stdout.write(`${JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', phase: 'final_answer', text: 'OK' } })}\n`);
  child.stdout.write(`${JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 12, output_tokens: 3 } })}\n`);
  await tick();
  child.exitCode = 0;
  child.emit('close', 0);
  const result = await resultPromise;
  assert.equal(result.status, 'success');
  assert.equal(result.text, 'OK');
  assert.deepEqual(result.usage, {
    inputTokens: 12,
    outputTokens: 3,
    cachedInputTokens: null,
    reasoningTokens: null,
    totalTokens: null,
  });
});

test('Codex timeout kills the process tree and settles even when close never arrives', async () => {
  const child = fakeChild();
  let kills = 0;
  const started = Date.now();
  const result = await runCodexExecTask({
    provider,
    cwd: process.cwd(),
    prompt: 'hi',
    timeoutMs: 15,
    permission: fullPermission,
    spawnImpl: () => child,
    killImpl: () => { kills += 1; },
    forceSettleMs: 25,
  });
  assert.equal(result.status, 'failed');
  assert.match(result.error, /超时/);
  assert.ok(kills >= 1);
  assert.ok(Date.now() - started < 1000, 'timeout must settle without waiting for a close event');
});

test('Codex abort kills and settles even when the CLI ignores termination', async () => {
  const child = fakeChild();
  let kills = 0;
  const controller = new AbortController();
  const resultPromise = runCodexExecTask({
    provider,
    cwd: process.cwd(),
    prompt: 'hi',
    timeoutMs: 5000,
    permission: fullPermission,
    signal: controller.signal,
    spawnImpl: () => child,
    killImpl: () => { kills += 1; },
    forceSettleMs: 25,
  });
  controller.abort();
  const result = await resultPromise;
  assert.equal(result.status, 'failed');
  assert.match(result.error, /取消/);
  assert.ok(kills >= 1);
});

test('Antigravity abort settles and reports cancellation after timeout escalation', async () => {
  const child = fakeChild();
  let kills = 0;
  const controller = new AbortController();
  const resultPromise = runAntigravityTask({
    provider,
    cwd: process.cwd(),
    prompt: 'hi',
    timeoutMs: 5000,
    permission: fullPermission,
    signal: controller.signal,
    spawnImpl: () => child,
    killImpl: () => { kills += 1; },
    forceSettleMs: 25,
  });
  controller.abort();
  const result = await resultPromise;
  assert.equal(result.status, 'failed');
  assert.match(result.error, /取消/);
  assert.ok(kills >= 1);
});

test('Codex quota query turns an asynchronous stdin error into a rejection', async () => {
  const child = fakeChild();
  let kills = 0;
  const resultPromise = fetchCodexQuota(provider, {
    spawnImpl: () => child,
    killImpl: () => { kills += 1; },
  });
  child.stdin.emit('error', new Error('EPIPE'));
  await assert.rejects(resultPromise, /输入流失败.*EPIPE/);
  assert.ok(kills >= 1);
});

test('WorkBuddy streams assistant/tool events, uses its local model, and normalizes usage', async () => {
  const child = fakeChild();
  let spawnInfo = null;
  const wbProvider = {
    available: true,
    exe: 'fake-node',
    nodeExe: 'fake-node',
    cliPath: 'C:/WorkBuddy/cli/bin/codebuddy',
    configDir: 'C:/Users/demo/.workbuddy',
    localModels: [{ id: 'deepseek-v4-flash', model: 'custom-local:deepseek-v4-flash', name: 'DeepSeek-V4 Flash' }],
    defaultModel: 'custom-local:deepseek-v4-flash',
    defaultModelName: 'DeepSeek-V4 Flash',
    version: '2.185.0',
  };
  const events = [];
  const resultPromise = runWorkBuddyTask({
    provider: wbProvider,
    cwd: 'C:/project',
    prompt: '只回复 OK',
    timeoutMs: 1000,
    permission: fullPermission,
    spawnImpl: (exe, args, options) => {
      spawnInfo = { exe, args, options };
      return child;
    },
    killImpl: () => {},
    onEvent: (event) => events.push(event),
  });
  child.stdout.write(`${JSON.stringify({ type: 'system', subtype: 'init', session_id: 'wb-session-123456' })}\n`);
  child.stdout.write(`${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'Read', input: { path: 'README.md' } }, { type: 'text', text: 'partial' }] } })}\n`);
  child.stdout.write(`${JSON.stringify({
    type: 'result',
    subtype: 'success',
    is_error: false,
    result: 'OK',
    usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 40 },
    modelUsage: { 'custom-local:deepseek-v4-flash': { inputTokens: 100, outputTokens: 20 } },
  })}\n`);
  await tick();
  child.exitCode = 0;
  child.emit('close', 0);
  const result = await resultPromise;
  assert.equal(result.status, 'success');
  assert.equal(result.text, 'OK');
  assert.equal(result.model, 'custom-local:deepseek-v4-flash');
  assert.deepEqual(result.usage, {
    inputTokens: 100,
    outputTokens: 20,
    cachedInputTokens: 40,
    reasoningTokens: null,
    totalTokens: 120,
  });
  assert.equal(spawnInfo.exe, 'fake-node');
  assert.equal(spawnInfo.args[0], wbProvider.cliPath);
  assert.equal(spawnInfo.args[spawnInfo.args.indexOf('--model') + 1], 'custom-local:deepseek-v4-flash');
  assert.ok(!spawnInfo.args.includes('--no-session-persistence'));
  assert.match(spawnInfo.args[spawnInfo.args.indexOf('--session-id') + 1], /^[0-9a-f-]{36}$/);
  assert.ok(spawnInfo.args.includes('--dangerously-skip-permissions'));
  assert.equal(spawnInfo.options.env.CODEBUDDY_CONFIG_DIR, 'C:/Users/demo/.workbuddy');
  assert.equal(spawnInfo.options.env.CODEBUDDY_HOST, 'workbuddy-desktop');
  assert.ok(events.some((event) => /本地模型/.test(event.text)));
  assert.ok(events.some((event) => event.kind === 'tool' && /WorkBuddy|Read/.test(event.text)));
  assert.ok(events.some((event) => /回合完成/.test(event.text)));
});

test('WorkBuddy reports a clear login hint when a cloud model is not authenticated', async () => {
  const child = fakeChild();
  const wbProvider = {
    available: true, exe: 'fake-node', nodeExe: 'fake-node', cliPath: 'C:/WorkBuddy/cli/bin/codebuddy',
    configDir: 'C:/Users/demo/.workbuddy', localModels: [], defaultModel: null, version: '2.185.0',
  };
  const resultPromise = runWorkBuddyTask({
    provider: wbProvider,
    cwd: 'C:/project',
    prompt: '只回复 OK',
    timeoutMs: 1000,
    permission: fullPermission,
    model: 'glm-5.1',
    spawnImpl: () => child,
    killImpl: () => {},
  });
  child.stdout.write(`${JSON.stringify({ type: 'result', subtype: 'error', is_error: true, result: 'Authentication required. Please use /login command to sign in to your account' })}\n`);
  await tick();
  child.exitCode = 1;
  child.emit('close', 1);
  const result = await resultPromise;
  assert.equal(result.status, 'failed');
  assert.match(result.error, /CodeBuddy CLI/);
  assert.match(result.error, /登录/);
  assert.match(result.error, /glm-5\.1/);
});

const runners = [runCodexExecTask, runAntigravityTask, runAntigravityStreamTask, runWorkBuddyTask];
const cli = { ...provider, cliPath: 'fake-codebuddy' };
const secret = 'sk-private-test-key Bearer shortSecret token=shortToken --api-key shortKey https://user:shortPass@proxy ' + 'ABC123'.repeat(10);
const sensitiveError = `private-diagnostic ${secret} ${'detail '.repeat(200)}`;
const completed = { type: 'turn.completed' };
const item = (type, fields = {}) => ({ type: 'item.completed', item: { type, ...fields } });
const answer = (phase, text) => item('agent_message', { phase, text });

function startTask(run, options = {}) {
  const child = fakeChild();
  const events = [];
  let env;
  const result = run({
    provider: cli, cwd: process.cwd(), prompt: 'test', timeoutMs: 1000,
    permission: fullPermission, killImpl: () => {}, forceSettleMs: 10,
    spawnImpl: (_exe, _args, opts) => { env = opts.env; return child; },
    onEvent: (event) => events.push(event),
    ...options,
  });
  function write(...messages) {
    for (const message of messages) child.stdout.write(`${JSON.stringify(message)}\n`);
  }
  function close(code = 0) {
    child.emit('close', code);
    return result;
  }
  return { child, events, env, write, close, result };
}

test('tasks and quota commands use isolated child environments and leave process.env intact', async () => {
  const key = 'WORKBENCH_TEST_UNRELATED_TOKEN';
  const original = process.env[key];
  process.env[key] = 'parent-only';
  try {
    for (const run of runners) {
      const task = startTask(run);
      await task.close(1);
      assert.equal(task.env[key], undefined);
      assert.equal(process.env[key], 'parent-only');
    }
    for (const query of [fetchCodexQuota, fetchAntigravityQuota]) {
      const child = fakeChild();
      let env;
      const result = query(cli, {
        spawnImpl: (_exe, _args, opts) => { env = opts.env; return child; },
        killImpl: () => {},
      });
      child.stderr.write(sensitiveError);
      child.emit('close', 7);
      await assert.rejects(result, (error) => {
        assert.match(error.message, /退出码 7/);
        assertSafe(error.message);
        return true;
      });
      assert.equal(env[key], undefined);
      assert.equal(process.env[key], 'parent-only');
    }
  } finally {
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
});

function assertSafe(text) {
  assert.doesNotMatch(text, /private-diagnostic|sk-private|shortSecret|shortToken|shortKey|shortPass|ABC123|detail /);
  assert.ok(text.length > 0 && text.length <= 240);
}

test('spawn, process, exit and timeout errors never expose raw CLI diagnostics', async () => {
  for (const run of runners) {
    const spawn = startTask(run, { spawnImpl: () => { throw new Error(sensitiveError); } });
    assertSafe((await spawn.result).error);
    const processError = startTask(run);
    processError.child.emit('error', new Error(sensitiveError));
    assertSafe((await processError.result).error);
    const exit = startTask(run);
    exit.child.stderr.write(sensitiveError);
    exit.child.stdout.write(`${sensitiveError}\n`);
    const failed = await exit.close(13);
    assert.match(failed.error, /退出码 13/);
    assertSafe(failed.error);
    for (const event of exit.events) assertSafe(event.text);

    const errors = [];
    const timeout = startTask(run, {
      timeoutMs: 10,
      onEvent(event) {
        if (event.kind === 'error') errors.push(event.text);
        throw new Error('listener failed');
      },
    });
    timeout.child.stderr.write(sensitiveError);
    const result = await timeout.result;
    assert.match(result.error, /超时/);
    assertSafe(result.error);
    assertSafe(errors[0]);
  }
});

test('structured failures expose only safe diagnostics in both results and synchronous error events', async () => {
  const message = `429 ${sensitiveError}`;
  for (const [run, event] of [
    [runCodexExecTask, { type: 'turn.failed', error: { message } }],
    [runCodexExecTask, { type: 'error', message }],
    [runAntigravityStreamTask, { event: 'result', result: { status: 'ERROR', error: message, response: message } }],
    [runAntigravityStreamTask, { event: 'error', error: { message } }],
    [runWorkBuddyTask, { type: 'result', is_error: true, result: message }],
    [runWorkBuddyTask, { type: 'error', message }],
  ]) {
    const task = startTask(run);
    task.write(event);
    assert.equal(task.events[0].kind, 'error');
    assertSafe(task.events[0].text);
    const result = await task.close();
    assert.equal(result.status, 'failed');
    assert.equal(result.text, '');
    assert.equal(result.error, task.events[0].text);
    assert.match(result.error, /额度/);
  }
});

test('quota RPC failures, malformed usage JSON and rejected usage results never echo payloads', async () => {
  for (const [query, input] of [
    [fetchCodexQuota, { id: 1, error: { message: sensitiveError } }],
    [fetchCodexQuota, { id: 2, error: { message: sensitiveError } }],
    [fetchAntigravityQuota, sensitiveError],
    [fetchAntigravityQuota, { status: 'ERROR', error: sensitiveError }],
    [fetchAntigravityQuota, { error: sensitiveError }],
  ]) {
    const child = fakeChild();
    const result = query(cli, { spawnImpl: () => child, killImpl: () => {} });
    child.stdout.write(`${JSON.stringify(input)}\n`);
    child.emit('close', 0);
    await assert.rejects(result, (error) => {
      assertSafe(error.message);
      return true;
    });
  }
});

test('Codex ranks nonempty completed answers by phase and excludes commentary even on failure', async () => {
  const progress = answer('commentary', 'private progress');
  const final = answer('final_answer', 'final');
  const partial = answer('partial_answer', 'partial');
  const legacy = answer(undefined, 'legacy');
  for (const [messages, expected] of [
    [[final, partial, legacy], 'final'],
    [[legacy, partial, answer('final_answer', '  '), legacy], 'partial'],
    [[legacy, answer('other', 'unknown')], 'legacy'],
    [[answer(null, 'null phase')], 'null phase'],
  ]) {
    const task = startTask(runCodexExecTask);
    task.write(...messages, progress, completed);
    const result = await task.close();
    assert.equal(result.status, 'success');
    assert.equal(result.text, expected);
  }
  const onlyProgress = startTask(runCodexExecTask);
  onlyProgress.write({ ...final, type: 'item.started' }, progress, completed);
  const failed = await onlyProgress.close();
  assert.equal(failed.status, 'failed');
  assert.equal(failed.text, '');
  assert.match(failed.error, /commentary/);
  assert.doesNotMatch(JSON.stringify(onlyProgress.events), /private progress/);
  const empty = startTask(runCodexExecTask);
  empty.write(answer('final_answer', '   '), answer('other', 'unknown'), completed);
  assert.match((await empty.close()).error, /有效文本/);
  const nonzero = startTask(runCodexExecTask);
  nonzero.write(answer('final_answer', secret), completed);
  const invalid = await nonzero.close(1);
  assert.equal(invalid.status, 'failed');
  assertSafe(invalid.text);
});

test('Codex emits safe reasoning progress and completed file changes only, even if listeners throw', async () => {
  const events = [];
  const task = startTask(runCodexExecTask, {
    onEvent(event) { events.push(event); throw new Error('listener failed'); },
  });
  const changes = [
    { path: 'a.js', kind: 'add' }, { path: 'b.js', kind: { type: 'update' } },
    { path: 'c.js', kind: 'delete' }, { path: ' ', kind: 'add' },
  ];
  const files = item('file_change', { changes, status: 'completed' });
  task.write(
    item('reasoning', { text: sensitiveError }),
    item('command_execution', { command: `echo ${secret}` }),
    { ...files, type: 'item.started' }, item('file_change', { changes, status: 'failed' }), files,
    answer('final_answer', 'ok'), completed,
  );
  assert.ok(events.some((event) => event.kind === 'reasoning' && /思考/.test(event.text)));
  assert.equal(events.filter((event) => event.text.startsWith('文件修改完成')).length, 1);
  for (const event of events) assertSafe(event.text);
  assert.deepEqual(events.filter((event) => event.kind === 'artifact').map((e) => [e.path, e.changeType, e.status]), [
    ['a.js', 'add', 'completed'], ['b.js', 'update', 'completed'], ['c.js', 'delete', 'completed'],
  ]);
  assert.equal((await task.close()).status, 'success');
});

test('Antigravity reports explicit write/edit targets once across ACTIVE and DONE without guessing from commands', async () => {
  const task = startTask(runAntigravityStreamTask);
  const tool = (step_index, name, parameters, state = 'DONE') => ({
    event: 'step_update', step_update: { step_type: 'tool', state, step_index, tool_info: { name, parameters } },
  });
  task.write(
    tool(1, 'write_to_file', { TargetFile: 'C:/demo/a.js' }, 'ACTIVE'),
    tool(1, 'write_to_file', { TargetFile: 'C:/demo/a.js' }),
    tool(2, 'multi_replace_file_content', { TargetFile: 'lib/b.js' }),
    tool(3, 'view_file', { Path: 'read.md' }),
    tool(4, 'run_command', { CommandLine: 'echo ok > guessed.js' }),
    tool(5, 'write_to_file', { CodeContent: sensitiveError }),
    { event: 'result', result: { status: 'SUCCESS', response: 'ok' } },
  );
  assert.deepEqual(task.events.filter((e) => e.kind === 'artifact').map((e) => [e.path, e.changeType, e.status]), [
    ['C:/demo/a.js', 'write', 'requested'], ['lib/b.js', 'edit', 'requested'],
  ]);
  for (const event of task.events) assertSafe(event.text);
  assert.equal((await task.close()).status, 'success');
});

test('WorkBuddy handles both tool event forms, ignores reads and malformed arguments and isolates listener errors', async () => {
  const artifacts = [];
  const task = startTask(runWorkBuddyTask, {
    onEvent(event) {
      if (event.kind === 'artifact') artifacts.push(event);
      throw new Error('listener failed');
    },
  });
  const write = { type: 'tool_use', name: 'Write', id: '1', input: { file_path: 'file.js' } };
  task.write(
    { type: 'assistant', message: { content: [write] } }, write,
    { type: 'tool_call', name: 'Edit', callId: '2', arguments: '{"path":"file.js"}' },
    { type: 'tool_use', name: 'Read', input: { path: 'read.txt' } },
    { type: 'tool_call', name: 'Edit', arguments: 'edit file.js' },
    { type: 'result', result: 'ok' },
  );
  assert.deepEqual(artifacts.map((e) => [e.path, e.changeType, e.status]), [
    ['file.js', 'write', 'requested'], ['file.js', 'edit', 'requested'],
  ]);
  assert.ok(artifacts.every((e) => e.text.includes(e.path)));
  assert.equal((await task.close()).status, 'success');
});

test('WorkBuddy registers each persisted session for desktop history and never fails on registration errors', async () => {
  const wbProvider = {
    available: true,
    exe: 'fake-node',
    nodeExe: 'fake-node',
    cliPath: 'C:/WorkBuddy/cli/bin/codebuddy',
    configDir: 'C:/Users/demo/.workbuddy',
    localModels: [{ id: 'deepseek-v4-flash', model: 'custom-local:deepseek-v4-flash', name: 'DeepSeek-V4 Flash' }],
    defaultModel: 'custom-local:deepseek-v4-flash',
    version: '2.185.0',
  };
  const calls = [];
  let spawnArgs = null;
  const child = fakeChild();
  const resultPromise = runWorkBuddyTask({
    provider: wbProvider,
    cwd: 'C:/project',
    prompt: '任务标题\n详细要求',
    timeoutMs: 1000,
    permission: fullPermission,
    spawnImpl: (_exe, args) => { spawnArgs = args; return child; },
    killImpl: () => {},
    registerSessionImpl: (info) => { calls.push(info); throw new Error('database is locked'); },
  });
  const sessionId = spawnArgs[spawnArgs.indexOf('--session-id') + 1];
  assert.ok(!spawnArgs.includes('--no-session-persistence'));
  child.stdout.write(`${JSON.stringify({ type: 'system', subtype: 'init', session_id: sessionId, model: 'custom-local:deepseek-v4-flash' })}\n`);
  child.stdout.write(`${JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'OK' })}\n`);
  await tick();
  child.exitCode = 0;
  child.emit('close', 0);
  const result = await resultPromise;
  assert.equal(result.status, 'success');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].sessionId, sessionId);
  assert.equal(calls[0].configDir, 'C:/Users/demo/.workbuddy');
  assert.equal(calls[0].cwd, 'C:/project');
  assert.equal(calls[0].prompt, '任务标题\n详细要求');
  assert.equal(calls[0].model, 'custom-local:deepseek-v4-flash');
  assert.equal(calls[0].status, 'completed');
  assert.deepEqual(calls[0].permission, fullPermission);
  assert.ok(Number.isFinite(calls[0].createdAt) && Number.isFinite(calls[0].updatedAt));

  const failedCalls = [];
  const failedChild = fakeChild();
  const failedPromise = runWorkBuddyTask({
    provider: wbProvider,
    cwd: 'C:/project',
    prompt: '失败任务',
    timeoutMs: 1000,
    permission: fullPermission,
    spawnImpl: () => failedChild,
    killImpl: () => {},
    registerSessionImpl: (info) => failedCalls.push(info),
  });
  failedChild.stdout.write(`${JSON.stringify({ type: 'result', subtype: 'error', is_error: true, result: 'failed' })}\n`);
  await tick();
  failedChild.exitCode = 1;
  failedChild.emit('close', 1);
  const failed = await failedPromise;
  assert.equal(failed.status, 'failed');
  assert.equal(failedCalls.length, 1);
  assert.equal(failedCalls[0].status, 'error');
});
