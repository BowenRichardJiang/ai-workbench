import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { WorkbenchEngine, WorkbenchError } from '../lib/engine.js';

const writePermission = {
  preset: 'danger-full-access',
  sandbox: 'danger-full-access',
  approval: 'never',
  source: 'session',
  capturedAt: 123,
};

const readOnlyPermission = {
  preset: 'read-only',
  sandbox: 'read-only',
  approval: 'ask',
  source: 'session',
  capturedAt: 123,
};

function createLiveEngine(options = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiwb-v1-test-'));
  const cwd = path.join(dataDir, 'cwd');
  fs.mkdirSync(cwd, { recursive: true });
  const warnings = [];
  const engine = new WorkbenchEngine({
    dataDir,
    defaultCwd: cwd,
    defaultPermission: writePermission,
    maxConcurrentWorkflows: options.maxConcurrentWorkflows ?? 4,
    log: { warn: (message) => warnings.push(message) },
  });
  engine.refreshQuotas = async () => {};
  engine.start();
  engine.providersReady = true;
  engine.providers = {
    codex: { available: true, exe: 'codex', version: 'test' },
    antigravity: { available: true, exe: 'agy', version: 'test' },
  };
  return {
    engine,
    dataDir,
    cwd,
    warnings,
    cleanup() {
      try { engine.dispose(); } catch {}
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

async function waitFor(fn, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('waitFor timed out');
}

test('v2 state migrates to v3 in place while both original backups stay on disk', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiwb-migrate-test-'));
  const cwd = path.join(dataDir, 'cwd');
  fs.mkdirSync(cwd, { recursive: true });
  const legacy = {
    version: 2,
    revision: 42,
    workflows: [{
      id: 'wf-legacy-1',
      title: '旧版评审',
      cwd,
      status: 'success',
      mode: 'independent',
      permission: writePermission,
      delivery: { status: 'sent', attempts: 1, lastAttemptAt: 1000, error: null },
      createdAt: 100,
      updatedAt: 200,
      endedAt: 200,
      originSessionId: 'session-old',
      steps: [{
        id: 's1-legacy',
        index: 0,
        agent: 'codex',
        instruction: '独立评审',
        status: 'success',
        output: '## 结论摘要\n旧结果仍可读',
        digest: '旧结果仍可读',
        logs: [{ t: 150, kind: 'system', text: '完成' }],
        attempts: [],
      }],
    }],
    quotaCache: { codex: null, antigravity: null },
    quotaAttemptedAt: 0,
  };
  const stateFile = path.join(dataDir, 'state.json');
  fs.writeFileSync(stateFile, JSON.stringify(legacy), 'utf8');
  const engine = new WorkbenchEngine({ dataDir, defaultCwd: cwd, defaultPermission: writePermission, log: { warn() {} } });
  engine.refreshQuotas = async () => {};
  try {
    engine.start();
    assert.equal(engine.state.version, 3);
    assert.equal(engine.state.workflows.length, 1);
    const workflow = engine.getWorkflow('wf-legacy-1');
    assert.equal(workflow.title, '旧版评审');
    assert.equal(workflow.steps[0].output, '## 结论摘要\n旧结果仍可读');
    assert.equal(workflow.cancelRequestedAt, null);
    const migrated = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    assert.equal(migrated.version, 3);
    assert.equal(migrated.workflows[0].id, 'wf-legacy-1');
    const backup = JSON.parse(fs.readFileSync(`${stateFile}.bak`, 'utf8'));
    assert.equal(backup.version, 2);
    const legacyFiles = fs.readdirSync(dataDir).filter((name) => /^state\.json\.v2-.*\.backup\.json$/.test(name));
    assert.equal(legacyFiles.length, 1);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, legacyFiles[0]), 'utf8')).revision, 42);
    assert.ok(engine.getStorageStatus().warnings.some((line) => line.includes('旧版状态备份')));
  } finally {
    engine.dispose();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('a failed initial persistence blocks dispatch and leaves no ghost workflow', () => {
  const env = createLiveEngine();
  try {
    let dispatchCount = 0;
    env.engine.beginRun = () => { dispatchCount += 1; };
    env.engine.store.write = () => ({ ok: false, error: 'disk full' });
    assert.throws(
      () => env.engine.createWorkflow({ title: '不能开始', steps: [{ agent: 'dsh', instruction: '做点事' }] }),
      (error) => error instanceof WorkbenchError && error.status === 503 && /disk full/.test(error.message),
    );
    assert.equal(dispatchCount, 0);
    assert.equal(env.engine.state.workflows.length, 0);
    assert.equal(env.engine.getStorageStatus().ok, false);
    assert.equal(env.engine.getStorageStatus().lastError, 'disk full');
  } finally {
    env.cleanup();
  }
});

test('dispose prevents a late finishing step from overwriting durable running state', async () => {
  const env = createLiveEngine();
  try {
    let startedResolve;
    const started = new Promise((resolve) => { startedResolve = resolve; });
    let finish;
    const gate = new Promise((resolve) => { finish = resolve; });
    env.engine.dshRunner = async ({ onEvent }) => {
      onEvent?.({ kind: 'system', text: '开始处理' });
      startedResolve();
      return gate;
    };
    const workflow = env.engine.createWorkflow({
      title: '卸载竞态',
      steps: [{ agent: 'dsh', instruction: '慢任务' }],
      permission: writePermission,
    });
    await started;
    assert.equal(JSON.parse(fs.readFileSync(env.engine.stateFile, 'utf8')).workflows[0].status, 'running');
    env.engine.dispose();
    const afterDispose = JSON.parse(fs.readFileSync(env.engine.stateFile, 'utf8'));
    assert.equal(afterDispose.workflows[0].id, workflow.id);
    assert.equal(afterDispose.workflows[0].status, 'running');
    assert.equal(afterDispose.workflows[0].steps[0].status, 'running');

    finish({ status: 'success', text: '## 结论摘要\n迟到结果不应落盘', usage: null });
    await new Promise((resolve) => setTimeout(resolve, 40));
    const final = JSON.parse(fs.readFileSync(env.engine.stateFile, 'utf8'));
    assert.equal(final.workflows[0].status, 'running');
    assert.equal(final.workflows[0].steps[0].status, 'running');
    assert.equal(env.engine.markDirty(true).ok, false);
  } finally {
    env.cleanup();
  }
});

test('same-directory write workflows queue, read-only peers share, and queued cancel never dispatches', async () => {
  const env = createLiveEngine();
  try {
    const otherCwd = path.join(env.dataDir, 'other-cwd');
    fs.mkdirSync(otherCwd, { recursive: true });
    const started = [];
    let releaseFirst;
    const firstGate = new Promise((resolve) => { releaseFirst = resolve; });
    let firstStartedResolve;
    const firstStarted = new Promise((resolve) => { firstStartedResolve = resolve; });
    env.engine.dshRunner = async ({ workflow }) => {
      started.push(workflow.title);
      if (workflow.title === 'A-写入') {
        firstStartedResolve();
        await firstGate;
      } else {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      return { status: 'success', text: '## 结论摘要\n完成', usage: null };
    };

    const a = env.engine.createWorkflow({
      title: 'A-写入', cwd: env.cwd, permission: writePermission,
      steps: [{ agent: 'dsh', instruction: 'A' }],
    });
    await firstStarted;
    const b = env.engine.createWorkflow({
      title: 'B-写入', cwd: env.cwd, permission: writePermission,
      steps: [{ agent: 'dsh', instruction: 'B' }],
    });
    const c = env.engine.createWorkflow({
      title: 'C-只读', cwd: env.cwd, permission: readOnlyPermission,
      steps: [{ agent: 'dsh', instruction: 'C' }],
    });
    const d = env.engine.createWorkflow({
      title: 'D-只读', cwd: otherCwd, permission: readOnlyPermission,
      steps: [{ agent: 'dsh', instruction: 'D' }],
    });
    assert.equal(b.status, 'queued');
    assert.equal(c.status, 'queued');
    await waitFor(() => env.engine.getWorkflow(d.id).status === 'success');
    assert.deepEqual(started.slice().sort(), ['A-写入', 'D-只读']);
    assert.equal(env.engine.cancelWorkflow(b.id).status, 'cancelled');
    assert.equal(env.engine.getWorkflow(b.id).steps[0].status, 'skipped');
    assert.ok(!started.includes('B-写入'));

    releaseFirst();
    await waitFor(() => env.engine.getWorkflow(a.id).status === 'success' && env.engine.getWorkflow(c.id).status === 'success');
    assert.deepEqual(started, ['A-写入', 'D-只读', 'C-只读']);
    assert.ok(!started.includes('B-写入'));
  } finally {
    env.cleanup();
  }
});

test('two read-only workflows in the same directory run concurrently', async () => {
  const env = createLiveEngine();
  try {
    const started = [];
    const releases = [];
    env.engine.dshRunner = async ({ workflow }) => {
      started.push(workflow.title);
      await new Promise((resolve) => releases.push(resolve));
      return { status: 'success', text: '## 结论摘要\n完成', usage: null };
    };
    const first = env.engine.createWorkflow({
      title: '只读一', permission: readOnlyPermission,
      steps: [{ agent: 'dsh', instruction: '一' }],
    });
    const second = env.engine.createWorkflow({
      title: '只读二', permission: readOnlyPermission,
      steps: [{ agent: 'dsh', instruction: '二' }],
    });
    await waitFor(() => started.length === 2);
    assert.deepEqual(started.slice().sort(), ['只读一', '只读二']);
    for (const release of releases) release();
    await waitFor(() => env.engine.getWorkflow(first.id).status === 'success' && env.engine.getWorkflow(second.id).status === 'success');
  } finally {
    env.cleanup();
  }
});

test('a terminal workflow with an interrupted pending delivery becomes explicitly retryable', () => {
  const env = createLiveEngine();
  try {
    const now = Date.now();
    env.engine.state.workflows = [{
      id: 'wf-pending-delivery',
      title: '回传中断',
      cwd: env.cwd,
      status: 'success',
      mode: 'independent',
      permission: writePermission,
      delivery: { status: 'pending', attempts: 1, lastAttemptAt: now - 1000, error: null },
      createdAt: now - 5000,
      updatedAt: now - 1000,
      startedAt: now - 5000,
      endedAt: now - 1000,
      error: null,
      originSessionId: 'session-1',
      cancelRequestedAt: null,
      steps: [{ id: 's1', index: 0, agent: 'codex', instruction: 'x', status: 'success', output: 'ok', logs: [], attempts: [] }],
    }];
    assert.equal(env.engine.recoverInterrupted(), true);
    const workflow = env.engine.getWorkflow('wf-pending-delivery');
    assert.equal(workflow.status, 'success');
    assert.equal(workflow.delivery.status, 'failed');
    assert.match(workflow.delivery.error, /上次回传未完成/);
    assert.equal(workflow.delivery.attempts, 1);
  } finally {
    env.cleanup();
  }
});

test('step model and effort are validated and kept as requested selectors', () => {
  const env = createLiveEngine();
  try {
    const validated = env.engine.validateCreateInput({
      steps: [
        { agent: 'codex', instruction: '轻量方案', model: 'gpt-6-luna', effort: 'low' },
        { agent: 'antigravity', instruction: '配色方案', effort: 'low' },
        { agent: 'dsh', instruction: '交互评审', effort: 'low' },
      ],
    });
    assert.equal(validated.steps[0].model, 'gpt-6-luna');
    assert.equal(validated.steps[0].effort, 'low');
    assert.equal(validated.steps[1].model, null);
    assert.equal(validated.steps[2].effort, 'low');
    assert.throws(
      () => env.engine.validateCreateInput({ steps: [{ agent: 'dsh', instruction: 'x', model: 'gpt-6-luna' }] }),
      (error) => error instanceof WorkbenchError && /DSH 子代理.*model/.test(error.message),
    );
    assert.throws(
      () => env.engine.validateCreateInput({ steps: [{ agent: 'codex', instruction: 'x', model: 'bad model!' }] }),
      (error) => error instanceof WorkbenchError && /模型格式无效/.test(error.message),
    );
  } finally {
    env.cleanup();
  }
});
