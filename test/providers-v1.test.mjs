import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { fetchCodexQuota, runAntigravityTask, runCodexTask } from '../lib/providers.js';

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
  const resultPromise = runCodexTask({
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
  const resultPromise = runCodexTask({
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
  const result = await runCodexTask({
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
  const resultPromise = runCodexTask({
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
