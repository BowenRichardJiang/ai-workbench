import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { runAntigravityStreamTask, runCodexExecTask } from '../lib/providers.js';

const fullPermission = { sandbox: 'danger-full-access', approval: 'never' };
const provider = { available: true, exe: 'fake-cli', version: 'test' };

function fakeChild(pid = 54321) {
  const child = new EventEmitter();
  child.pid = pid;
  child.exitCode = null;
  child.signalCode = null;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  const stdin = new EventEmitter();
  stdin.destroyed = false;
  stdin.writable = true;
  stdin.write = () => true;
  stdin.end = () => {};
  child.stdin = stdin;
  return child;
}

function startTask(run, options = {}) {
  const child = fakeChild();
  const events = [];
  const result = run({
    provider,
    cwd: process.cwd(),
    prompt: 'test',
    timeoutMs: 1000,
    permission: fullPermission,
    killImpl: () => {},
    forceSettleMs: 10,
    spawnImpl: () => child,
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
  return { child, events, write, close, result };
}

test('Codex emits starting/running subagent events for spawn_agent with receiver_thread_ids and does not fabricate completion', async () => {
  const id1 = '01a2cb35-bbbe-7612-9ee4-7eef81f534c2';
  const id2 = '01a2cb35-cccc-7612-9ee4-7eef81f534c3';
  const task = startTask(runCodexExecTask);

  task.write(
    { type: 'thread.started', thread_id: '01a2cb35-9086-7122-90ca-667fc3ed7d77' },
    {
      type: 'item.started',
      item: {
        id: 'item_1',
        type: 'collab_tool_call',
        tool: 'spawn_agent',
        receiver_thread_ids: [id1, id2],
        prompt: null,
        status: 'in_progress',
      },
    },
    {
      type: 'item.completed',
      item: {
        id: 'item_1',
        type: 'collab_tool_call',
        tool: 'spawn_agent',
        receiver_thread_ids: [id1, id2],
        prompt: null,
        status: 'completed',
      },
    },
    { type: 'item.completed', item: { id: 'item_4', type: 'agent_message', phase: 'final_answer', text: 'DONE CHILD-STEP-OK' } },
    { type: 'turn.completed', usage: { input_tokens: 100, output_tokens: 20 } },
  );

  const result = await task.close(0);
  assert.equal(result.status, 'success');
  assert.equal(result.text, 'DONE CHILD-STEP-OK');

  const subagents = task.events.filter((event) => event.kind === 'subagent');
  assert.equal(subagents.length, 4);
  assert.deepEqual(subagents.map((e) => [e.key, e.status, e.nativeId, e.tool]), [
    [`codex:${id1}`, 'starting', id1, 'spawn_agent'],
    [`codex:${id2}`, 'starting', id2, 'spawn_agent'],
    [`codex:${id1}`, 'running', id1, 'spawn_agent'],
    [`codex:${id2}`, 'running', id2, 'spawn_agent'],
  ]);
  for (const event of subagents) {
    assert.equal(event.role, null);
    assert.match(event.name, /^Codex 子代理 /);
    assert.ok(event.text.length > 0);
    assert.equal('detail' in event, false);
    assert.equal('durationMs' in event, false);
  }
});

test('Codex ignores spawn_agent without receiver ids, wait does not create subagents, and sub_agent_activity completed does not change terminal status', async () => {
  const id = '01a2cb35-bbbe-7612-9ee4-7eef81f534c2';
  const task = startTask(runCodexExecTask);

  task.write(
    {
      type: 'item.started',
      item: { id: 'i0', type: 'collab_tool_call', tool: 'spawn_agent', receiver_thread_ids: [], status: 'in_progress' },
    },
    {
      type: 'item.completed',
      item: { id: 'i0', type: 'collab_tool_call', tool: 'spawn_agent', receiver_thread_ids: ['  ', null], status: 'completed' },
    },
    {
      type: 'item.completed',
      item: { id: 'i1', type: 'collab_tool_call', tool: 'spawn_agent', receiver_thread_ids: [id], status: 'completed' },
    },
    {
      type: 'item.started',
      item: { id: 'i2', type: 'collab_tool_call', tool: 'wait', receiver_thread_ids: [], status: 'in_progress' },
    },
    {
      type: 'item.completed',
      item: { id: 'i2', type: 'collab_tool_call', tool: 'wait', receiver_thread_ids: [id], status: 'completed' },
    },
    { type: 'item.started', item: { id: 'i3', type: 'sub_agent_activity', kind: 'completed' } },
    { type: 'item.completed', item: { id: 'i3', type: 'sub_agent_activity', kind: 'completed' } },
    { type: 'item.completed', item: { id: 'i4', type: 'agent_message', phase: 'final_answer', text: 'DONE' } },
    { type: 'turn.completed' },
  );

  const result = await task.close(0);
  assert.equal(result.status, 'success');

  const subagents = task.events.filter((event) => event.kind === 'subagent');
  assert.equal(subagents.length, 1);
  assert.equal(subagents[0].key, `codex:${id}`);
  assert.equal(subagents[0].status, 'running');

  // Original logging for wait / sub_agent_activity stays non-terminal tool activity
  assert.ok(task.events.some((event) => event.kind === 'tool' && /等待子代理/.test(event.text)));
  assert.ok(task.events.some((event) => event.kind === 'tool' && event.text === '活动完成：sub_agent_activity'));
});

test('Antigravity merges ACTIVE and DONE subagent updates with conversation_id, durationMs, and log_uri detail', async () => {
  const convId = '9c9667a0-743b-45c9-aa1c-ba2eb668d63c';
  const logUri = `file:///C:/Users/demo/.gemini/antigravity-cli/brain/${convId}/.system_generated/logs/transcript.jsonl`;
  const prompt = 'Run the shell command "echo CHILD-STEP-OK" and reply with its exact output.';
  const task = startTask(runAntigravityStreamTask);

  task.write(
    { event: 'init', conversation_id: '627bc5a2-1111-45c9-aa1c-ba2eb668d63c' },
    {
      event: 'step_update',
      step_update: {
        step_index: 2,
        state: 'ACTIVE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        subagent_info: {
          subagents: [{ type_name: 'self', role: 'Shell Command Runner', initial_prompt: prompt }],
        },
      },
    },
    // Duplicate ACTIVE update should not spam duplicate running events
    {
      event: 'step_update',
      step_update: {
        step_index: 2,
        state: 'ACTIVE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        subagent_info: {
          subagents: [{ type_name: 'self', role: 'Shell Command Runner', initial_prompt: prompt }],
        },
      },
    },
    {
      event: 'step_update',
      step_update: {
        step_index: 2,
        state: 'DONE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        duration_seconds: 2.4706326,
        subagent_info: {
          subagents: [{
            type_name: 'self',
            role: 'Shell Command Runner',
            initial_prompt: prompt,
            conversation_id: convId,
            log_uri: logUri,
          }],
        },
      },
    },
    // Ensure normal tool & agent_response events do not regress
    {
      event: 'step_update',
      step_update: {
        step_index: 3,
        state: 'DONE',
        step_type: 'tool',
        tool_info: { name: 'write_to_file', parameters: { TargetFile: 'lib/demo.js' } },
      },
    },
    {
      event: 'step_update',
      step_update: { step_index: 4, state: 'DONE', step_type: 'agent_response', text_delta: 'DONE CHILD-STEP-OK' },
    },
    { event: 'result', result: { status: 'SUCCESS', response: 'DONE CHILD-STEP-OK' } },
  );

  const result = await task.close(0);
  assert.equal(result.status, 'success');

  const subagents = task.events.filter((event) => event.kind === 'subagent');
  assert.equal(subagents.length, 2);

  assert.equal(subagents[0].key, 'agy:2:0');
  assert.equal(subagents[0].status, 'running');
  assert.equal(subagents[0].name, 'Shell Command Runner');
  assert.equal(subagents[0].role, 'Shell Command Runner');
  assert.equal(subagents[0].promptPreview, prompt);
  assert.equal(subagents[0].tool, 'invoke_subagent');
  assert.equal('nativeId' in subagents[0], false);
  assert.equal('detail' in subagents[0], false);

  assert.equal(subagents[1].key, 'agy:2:0');
  assert.equal(subagents[1].status, 'completed');
  assert.equal(subagents[1].name, 'Shell Command Runner');
  assert.equal(subagents[1].role, 'Shell Command Runner');
  assert.equal(subagents[1].promptPreview, prompt);
  assert.equal(subagents[1].tool, 'invoke_subagent');
  assert.equal(subagents[1].nativeId, convId);
  assert.equal(subagents[1].durationMs, 2471);
  assert.deepEqual(subagents[1].detail, {
    kind: 'antigravity-transcript',
    uri: logUri,
    available: true,
  });

  // Existing tool/artifact/assistant events still work
  assert.ok(task.events.some((event) => event.kind === 'artifact' && event.path === 'lib/demo.js'));
  assert.ok(task.events.some((event) => event.kind === 'assistant' && /回复/.test(event.text)));
});

test('Antigravity validates role/initial_prompt when merging DONE, supports direct DONE without ACTIVE, and maps unknown state to unknown', async () => {
  const convA = '11111111-2222-3333-4444-555555555555';
  const convB = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const convDirect = '99999999-8888-7777-6666-555555555555';
  const task = startTask(runAntigravityStreamTask);

  task.write(
    // Multi-subagent ACTIVE (second has only type_name, no role)
    {
      event: 'step_update',
      step_update: {
        step_index: 1,
        state: 'ACTIVE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        subagent_info: {
          subagents: [
            { role: 'Researcher', initial_prompt: 'Inspect module A' },
            { type_name: 'research', initial_prompt: 'Inspect module B' },
          ],
        },
      },
    },
    // Reordered DONE: index 0 is B, index 1 is A
    {
      event: 'step_update',
      step_update: {
        step_index: 1,
        state: 'DONE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        duration_seconds: 1.2,
        subagent_info: {
          subagents: [
            { type_name: 'research', initial_prompt: 'Inspect module B', conversation_id: convB },
            { role: 'Researcher', initial_prompt: 'Inspect module A', conversation_id: convA },
          ],
        },
      },
    },
    // Direct DONE without prior ACTIVE
    {
      event: 'step_update',
      step_update: {
        step_index: 5,
        state: 'DONE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        duration_seconds: 0.44,
        subagent_info: {
          subagents: [{
            role: 'Direct Worker',
            initial_prompt: 'Do direct task',
            conversation_id: convDirect,
            log_uri: `file:///C:/logs/${convDirect}/transcript.jsonl`,
          }],
        },
      },
    },
    // Unknown state (even if named FAILED) must map to unknown, never guessed failed
    {
      event: 'step_update',
      step_update: {
        step_index: 6,
        state: 'FAILED',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        subagent_info: {
          subagents: [{ role: 'Mystery Worker', initial_prompt: 'Check status' }],
        },
      },
    },
    { event: 'result', result: { status: 'SUCCESS', response: 'ALL OK' } },
  );

  const result = await task.close(0);
  assert.equal(result.status, 'success');

  const subagents = task.events.filter((event) => event.kind === 'subagent');
  assert.deepEqual(subagents.map((e) => [e.key, e.status, e.name, e.nativeId ?? null, e.durationMs ?? null]), [
    ['agy:1:0', 'running', 'Researcher', null, null],
    ['agy:1:1', 'running', 'research', null, null],
    ['agy:1:1', 'completed', 'research', convB, 1200],
    ['agy:1:0', 'completed', 'Researcher', convA, 1200],
    ['agy:5:0', 'completed', 'Direct Worker', convDirect, 440],
    ['agy:6:0', 'unknown', 'Mystery Worker', null, null],
  ]);
  assert.equal(subagents[4].detail?.uri, `file:///C:/logs/${convDirect}/transcript.jsonl`);
});

test('Subagent fields are truncated to contract limits, redacted for secrets, and isolated from listener errors', async () => {
  const secret = 'sk-private-key-999 Bearer topSecretToken token=leakPass https://admin:secretPw@host ' + 'XYZ789'.repeat(10);
  const longRole = `${'role-word '.repeat(25)} ${secret}`;
  const longPrompt = `${'prompt-word '.repeat(60)} ${secret}`;
  const longUri = `file:///C:/brain/${'seg/'.repeat(300)}transcript.jsonl?token=secretQuery`;
  const longId = `id:${'seg.'.repeat(40)}`;

  const agyEvents = [];
  const agyTask = startTask(runAntigravityStreamTask, {
    onEvent(event) {
      agyEvents.push(event);
      throw new Error('listener boom');
    },
  });
  agyTask.write(
    {
      event: 'step_update',
      step_update: {
        step_index: 9,
        state: 'DONE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        duration_seconds: 1,
        subagent_info: {
          subagents: [
            { role: longRole, initial_prompt: longPrompt, conversation_id: longId, log_uri: longUri },
            { role: 'Bad URI', initial_prompt: 'ok', log_uri: 'file:///bad\npath' },
            { role: `Secret ${secret}`, initial_prompt: `Run ${secret}`, log_uri: `file:///C:/brain/log.jsonl?token=secretQuery` },
          ],
        },
      },
    },
    { event: 'result', result: { status: 'SUCCESS', response: 'OK' } },
  );
  assert.equal((await agyTask.close(0)).status, 'success');

  const subagents = agyEvents.filter((event) => event.kind === 'subagent');
  assert.equal(subagents.length, 3);
  const first = subagents[0];
  assert.equal(first.name.length, 120);
  assert.equal(first.role.length, 120);
  assert.equal(first.promptPreview.length, 300);
  assert.equal(first.nativeId.length, 128);
  assert.equal(first.detail.uri.length, 1024);
  assert.equal(first.detail.kind, 'antigravity-transcript');
  assert.equal(first.detail.available, true);
  assert.doesNotMatch(JSON.stringify(subagents), /sk-private-key-999|topSecretToken|leakPass|secretPw|XYZ789|secretQuery/);

  // Control characters in log_uri must be rejected (no detail emitted)
  assert.equal('detail' in subagents[1], false);
  // Secrets inside shorter role/prompt/log_uri are redacted
  assert.match(subagents[2].role, /\[redacted\]/);
  assert.match(subagents[2].promptPreview, /\[redacted\]/);
  assert.match(subagents[2].detail.uri, /token=\[redacted\]/);

  // Mismatched role/initial_prompt in DONE must not overwrite an existing ACTIVE key
  const mismatchTask = startTask(runAntigravityStreamTask);
  mismatchTask.write(
    {
      event: 'step_update',
      step_update: {
        step_index: 3,
        state: 'ACTIVE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        subagent_info: { subagents: [{ role: 'Alpha', initial_prompt: 'Task A' }] },
      },
    },
    {
      event: 'step_update',
      step_update: {
        step_index: 3,
        state: 'DONE',
        step_type: 'subagent',
        tool_name: 'invoke_subagent',
        duration_seconds: 0.5,
        subagent_info: { subagents: [{ role: 'Beta', initial_prompt: 'Task B', conversation_id: '22222222-3333-4444-5555-666666666666' }] },
      },
    },
    { event: 'result', result: { status: 'SUCCESS', response: 'OK' } },
  );
  assert.equal((await mismatchTask.close(0)).status, 'success');
  const mismatchSubs = mismatchTask.events.filter((e) => e.kind === 'subagent');
  assert.deepEqual(mismatchSubs.map((e) => [e.key, e.name, e.status]), [
    ['agy:3:0', 'Alpha', 'running'],
    ['agy:3:1', 'Beta', 'completed'],
  ]);
});
