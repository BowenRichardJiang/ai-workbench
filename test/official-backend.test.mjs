import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { WorkbenchEngine } from '../lib/engine.js';
import { installOfficialRunner, registerTools, stateReport, workflowReadResult } from '../index.js';

function harness(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'aiwb-official-'));
  const engine = new WorkbenchEngine({ dataDir: cwd, defaultCwd: cwd });
  engine.state = engine.normalizeState({ quotaAttemptedAt: Date.now() });
  engine.beginRun = () => {};
  const parent = { id: 'parent', session: { header: { cwd } } };
  const agents = new Map([[parent.id, parent]]);
  const providers = new Set(['codex', 'claude-code']);
  const calls = [];
  const tools = {};
  const ctx = {
    agents,
    get(key) { return this[key]; },
    effect(register) { register(); },
    tools: { register(tool) { tools[tool.name] = tool; } },
    subagents: {
      rootOf: (agent) => agent,
      getProvider: (name) => providers.has(name) ? {} : undefined,
      async startActivation(spec) {
        const call = { spec, disposed: 0 };
        calls.push(call);
        return {
          result: Promise.resolve({ stopReason: 'completed', output: [
            { type: 'text', text: '最终' }, { type: 'tool', text: 'ignore' }, { type: 'text', text: '答复' },
          ], usage: { inputTokens: 123 } }),
          async dispose() { call.disposed++; },
        };
      },
    },
  };
  installOfficialRunner(ctx, engine);
  registerTools(ctx, engine);
  t.after(() => {
    engine.dispose();
    fs.rmSync(cwd, { recursive: true, force: true });
  });
  const create = (step = {}, originSessionId = parent.id) => engine.createWorkflow({
    originSessionId, steps: [{ agent: 'claude', instruction: 'test', ...step }],
  });
  return { engine, ctx, calls, tools, providers, agents, parent, create };
}

test('official steps use caller delivery, keep provider selection on retry and ignore CLI availability and permissions', async (t) => {
  const { engine, calls, tools, parent } = harness(t);
  const tool = tools.ai_workbench_create;
  const schema = tool.parameters.properties.steps.items.properties;
  assert.ok(schema.agent.enum.includes('claude'));
  assert.ok(schema.backend.enum.includes('official'));
  const result = await tool.execute({ steps: [
    { agent: 'claude', instruction: 'first' }, { agent: 'codex', backend: 'official', instruction: 'second' },
  ] }, { agent: parent });
  assert.match(result.report, /不继承工作台权限/);
  assert.doesNotMatch(result.report, /继承主对话/);
  const workflow = engine.findWorkflow(result.workflowId);
  await engine.runWorkflow(workflow.id);
  assert.equal(workflow.status, 'success');
  assert.deepEqual(calls.map((call) => call.spec.provider), ['claude-code', 'codex']);
  for (const [index, step] of workflow.steps.entries()) {
    const { spec, disposed } = calls[index];
    assert.equal(disposed, 1);
    assert.equal(spec.parent, parent);
    assert.equal(spec.delivery, 'caller');
    assert.equal(spec.cwd, workflow.cwd);
    assert.equal(spec.prompt[0].type, 'text');
    assert.ok(spec.prompt[0].text.includes(step.instruction));
    assert.ok(spec.signal instanceof AbortSignal);
    assert.deepEqual(Object.keys(spec).sort(), ['cwd', 'delivery', 'label', 'parent', 'prompt', 'provider', 'signal']);
    assert.equal(step.output, '最终答复');
    assert.equal(step.usage, null);
    assert.equal(step.backend.id, spec.provider + '-official');
    assert.equal(step.backend.streaming, false);
    assert.equal(step.backend.capabilities.artifacts, 'none');
    assert.deepEqual(step.subagents, []);
  }
  assert.match(workflowReadResult(workflow).report, /官方后端 codex/);
  engine.state = engine.loadState();
  const retry = engine.retryWorkflow(workflow.id);
  assert.equal(retry.steps[1].backend.id, 'codex-official');
  await engine.runWorkflow(retry.id);
  assert.equal(calls.at(-1).spec.provider, 'codex');
  const local = engine.createWorkflow({ steps: [{ agent: 'codex', instruction: 'x' }] });
  assert.equal(local.steps[0].backend.id, 'codex-cli');
});

test('dynamic discovery reports missing plugins and never falls back to local Codex or Claude', async (t) => {
  const { engine, providers, calls, parent, tools, ctx, create } = harness(t);
  const official = engine.getState().backends.official;
  assert.equal(official.claudeCode.available, true);
  assert.equal(official.codex.inheritsPermission, false);
  assert.equal(official.codex.capabilities.usage, 'none');
  providers.clear();
  assert.match(stateReport(engine), /@deepseek-ai\/dsh-subagent-claude-code/);
  const state = await tools.ai_workbench_state.execute({}, { agent: parent });
  assert.match(state.report, /@deepseek-ai\/dsh-subagent-codex/);
  assert.match(state.report, /不继承工作台权限/);
  for (const agent of ['codex', 'claude']) {
    const step = { agent, backend: 'official', instruction: 'x' };
    await assert.rejects(tools.ai_workbench_create.execute({ steps: [step] }, { agent: parent }), /DSH 插件页启用/);
    const workflow = create(step);
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'failed');
    assert.match(workflow.error, /DSH 插件页启用/);
  }
  assert.equal(calls.length, 0);
  providers.add('claude-code');
  assert.equal(engine.getState().backends.official.claudeCode.available, true);
  ctx.subagents.getProvider = () => { throw new Error('removed'); };
  assert.equal(engine.getState().backends.official.claudeCode.available, false);
  delete ctx.subagents;
  assert.equal(engine.getState().backends.official.codex.available, false);
});

test('manual, offline, invalid selector and missing-provider races fail explicitly and safely', async (t) => {
  const { engine, agents, calls, create, ctx } = harness(t);
  for (const step of [{ backend: 'cli' }, { agent: 'dsh', backend: 'official' }, { agent: 'codex', backend: 'bogus' },
    { agent: 'codex', backend: 'official', model: 'm' }, { effort: 'low' }]) assert.throws(() => create(step), /backend|官方后端/);
  for (const origin of [null, 'offline']) {
    const workflow = create({}, origin);
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'failed');
    assert.match(workflow.error, origin ? /不在线/ : /手动工作流/);
  }
  assert.equal(calls.length, 0);
  assert.equal(agents.size, 1);
  ctx.subagents.startActivation = async () => { throw Object.assign(new Error('private'), { code: 'PROVIDER_CHANGED' }); };
  const workflow = create();
  await engine.runWorkflow(workflow.id);
  assert.match(workflow.error, /DSH 插件页/);
  assert.doesNotMatch(workflow.error, /private/);
  engine.resumeWorkflow(workflow.id, { stepOverrides: [{ index: 0, agent: 'codex' }] });
  assert.equal(workflow.steps[0].backend.id, 'codex-cli');
});

test('non-completed and empty results fail, with partial text and sanitized diagnostic retained', async (t) => {
  const { engine, ctx, create } = harness(t);
  for (const [stopReason, text] of [['max-tokens', 'partial'], ['aborted', 'partial'], ['completed', '  ']]) {
    ctx.subagents.startActivation = async () => ({
      result: Promise.resolve({ stopReason, diagnostic: 'token=private', output: [{ type: 'text', text }] }),
      async dispose() {},
    });
    const workflow = create();
    await engine.runWorkflow(workflow.id);
    assert.equal(workflow.status, 'failed');
    assert.equal(workflow.steps[0].output, text.trim());
    assert.doesNotMatch(workflow.error, /private/);
    assert.equal(workflow.steps[0].usage, null);
  }
});

test('abort before or after activation publication disposes exactly once and cannot publish success', async (t) => {
  const { engine, ctx, create } = harness(t);
  for (const early of [true, false]) {
    const workflow = create();
    let signal;
    let disposed = 0;
    ctx.subagents.startActivation = async (spec) => {
      signal = spec.signal;
      const { promise, resolve } = Promise.withResolvers();
      return { result: promise, async dispose() {
        disposed++;
        resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'late' }] });
      } };
    };
    const run = engine.runWorkflow(workflow.id);
    if (!early) await new Promise((resolve) => setImmediate(resolve));
    engine.cancelWorkflow(workflow.id);
    await run;
    assert.ok(signal.aborted);
    assert.equal(disposed, 1);
    assert.equal(workflow.steps[0].status, 'cancelled');
    assert.equal(workflow.steps[0].output, '');
  }
});
