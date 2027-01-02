import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { WorkbenchEngine, normalizeQuotaCache } from '../lib/engine.js';
import { installDshRunner, stateReport } from '../index.js';

const writePermission = {
  preset: 'danger-full-access', sandbox: 'danger-full-access', approval: 'never', source: 'session', capturedAt: 1,
};

function tempEnv() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiwb-quota-test-'));
  const cwd = path.join(dataDir, 'cwd');
  fs.mkdirSync(cwd, { recursive: true });
  return { dataDir, cwd, cleanup() { fs.rmSync(dataDir, { recursive: true, force: true }); } };
}

test('legacy quota cache drops retired Claude/GPT groups and fills new credit keys', () => {
  const cache = normalizeQuotaCache({
    codex: { ok: true, groups: [{ name: 'Codex', windows: [{ remainingPercent: 80 }] }] },
    antigravity: {
      ok: true,
      groups: [
        { name: 'Gemini Models', windows: [{ remainingPercent: 84 }] },
        { name: 'Claude and GPT models', windows: [{ remainingPercent: 72 }] },
      ],
    },
  });
  assert.equal(cache.antigravity.groups.length, 1);
  assert.equal(cache.antigravity.groups[0].name, 'Gemini Models');
  assert.equal(cache.workbuddy, null);
  assert.equal(cache.deepseek, null);
  const onlyRetired = normalizeQuotaCache({
    antigravity: { ok: true, groups: [{ name: 'Claude and GPT models', windows: [{ remainingPercent: 72 }] }] },
  });
  assert.equal(onlyRetired.antigravity.ok, false);
  assert.match(onlyRetired.antigravity.error, /Claude\/GPT/);
});

test('quota refresh reads WorkBuddy credits and DeepSeek wallets independently and keeps prior data on failure', async () => {
  const env = tempEnv();
  const engine = new WorkbenchEngine({
    dataDir: env.dataDir,
    defaultCwd: env.cwd,
    defaultPermission: writePermission,
    log: { warn() {} },
    detectProvidersImpl: async () => ({
      codex: { available: false, exe: null, version: null, error: '未找到 Codex' },
      antigravity: { available: false, exe: null, version: null, error: '未找到 Antigravity' },
      workbuddy: {
        available: true, exe: 'node', nodeExe: 'node', cliPath: 'codebuddy', configDir: 'C:/wb',
        version: '2.185.0', desktopVersion: '5.13.2', defaultModel: 'custom-local:deepseek-v4-flash',
        defaultModelName: 'DeepSeek-V4 Flash', localModels: [], error: null,
      },
    }),
    workBuddyCreditsReader: async () => ({
      remaining: 3465.1, total: 14917, percent: 23.23, planName: '高级版', isPaidUser: true,
      groups: [{ id: 'benefit', name: '平台奖励积分', total: 5917, remaining: 1708, percent: 28.87 }],
    }),
    deepSeekBalanceReader: async () => ({
      wallets: [{ currency: 'CNY', balance: '12.30' }],
      bonusWallets: [{ currency: 'CNY', balance: '5.00' }],
    }),
  });
  engine.refreshQuotas = async () => {};
  try {
    engine.start();
    await engine.performQuotaRefresh();
    assert.equal(engine.providersReady, true);
    assert.equal(engine.providers.workbuddy.defaultModel, 'custom-local:deepseek-v4-flash');
    assert.equal(engine.state.quotaCache.workbuddy.ok, true);
    assert.equal(engine.state.quotaCache.workbuddy.remaining, 3465.1);
    assert.equal(engine.state.quotaCache.workbuddy.planName, '高级版');
    assert.equal(engine.state.quotaCache.deepseek.ok, true);
    assert.deepEqual(engine.state.quotaCache.deepseek.wallets, [{ currency: 'CNY', balance: '12.30' }]);
    assert.deepEqual(engine.state.quotaCache.deepseek.bonusWallets, [{ currency: 'CNY', balance: '5.00' }]);
    assert.equal(engine.state.quotaCache.codex.ok, false);
    assert.equal(engine.state.quotaCache.antigravity.ok, false);

    engine.workBuddyCreditsReader = async () => { throw new Error('WBIPC offline'); };
    await engine.refreshWorkBuddyCredits();
    assert.equal(engine.state.quotaCache.workbuddy.ok, false);
    assert.equal(engine.state.quotaCache.workbuddy.remaining, 3465.1, 'last good credits are preserved for stale display');
    assert.match(engine.state.quotaCache.workbuddy.error, /WBIPC offline/);
  } finally {
    engine.dispose();
    env.cleanup();
  }
});

test('state report includes WorkBuddy credits, DeepSeek balance, expected resets, and no Claude/GPT group', () => {
  const now = Date.now();
  const state = {
    version: '1.4.0',
    providers: {
      codex: { available: true, version: '0.180.0-alpha.5.1' },
      antigravity: { available: true, version: '1.6.6' },
      workbuddy: {
        available: true, version: '2.185.0', desktopVersion: '5.13.2',
        defaultModel: 'custom-local:deepseek-v4-flash', defaultModelName: 'DeepSeek-V4 Flash',
      },
    },
    defaultPermission: writePermission,
    workflows: [],
    quotas: {
      codex: { ok: true, groups: [{ name: 'Codex', windows: [{ label: '5 小时额度', remainingPercent: 72, resetAt: now + 3600000 }] }] },
      antigravity: {
        ok: true,
        groups: [
          { name: 'Gemini Models', windows: [{ label: '每周额度', remainingPercent: 81.1, resetAt: now + 7200000 }] },
          { name: 'Claude and GPT models', windows: [{ label: '每周额度', remainingPercent: 71.7, resetAt: now + 7200000 }] },
        ],
      },
      workbuddy: { ok: true, remaining: 3465.1, total: 14917, percent: 23.23, planName: '高级版' },
      deepseek: {
        ok: true,
        wallets: [{ currency: 'CNY', balance: '12.30' }],
        bonusWallets: [{ currency: 'CNY', balance: '5.00' }],
      },
    },
  };
  const engine = { getState: () => state, getStorageStatus: () => ({ ok: true }) };
  const detail = stateReport(engine, { detailed: true });
  assert.match(detail, /WorkBuddy：可用，版本 2\.185\.0（桌面版 5\.13\.2）；默认本地模型 DeepSeek-V4 Flash（不消耗 WorkBuddy credits）/);
  assert.match(detail, /WorkBuddy credits：剩余 3,465\.1 \/ 14,917 credits（23\.23%），套餐 高级版/);
  assert.match(detail, /DeepSeek 账户余额：充值 ¥12\.30；赠金 ¥5\.00/);
  assert.match(detail, /Gemini Models 每周额度 剩余 81\.1%（预计重置：/);
  assert.ok(!detail.includes('Claude and GPT models'));
  assert.ok(!detail.includes('71.7%'));
  assert.match(stateReport(engine, {}), /WorkBuddy credits：剩余 3,465\.1/);
});

test('DSH runner emits bounded-progress heartbeats and a scope-limited worker prompt', async () => {
  let release;
  let captured;
  let disposed = false;
  const events = [];
  const parent = { id: 'session-root' };
  const ctx = {
    get(name) { return name === 'agents' ? { get: (id) => (id === 'session-root' ? parent : undefined) } : undefined; },
    subagents: {
      getProvider: () => ({}),
      async startActivation(spec) {
        captured = spec;
        return {
          result: new Promise((resolve) => { release = resolve; }),
          dispose: async () => { disposed = true; },
        };
      },
    },
  };
  const engine = { dshRunner: null };
  installDshRunner(ctx, engine, { heartbeatMs: 20 });
  const pending = engine.dshRunner({
    workflow: { title: '心跳测试' },
    step: { index: 0, requestedEffort: null },
    prompt: '只做最小检查',
    cwd: 'C:/project',
    parentSessionId: 'session-root',
    signal: new AbortController().signal,
    onEvent: (event) => events.push(event),
  });
  await new Promise((resolve) => setTimeout(resolve, 75));
  assert.ok(events.some((event) => /DSH 子代理仍在运行，已用 \d+ 秒/.test(event.text)), 'heartbeat is visible while the child is running');
  assert.match(captured.prompt[0].text, /不要无限展开调研/);
  assert.match(captured.prompt[0].text, /最少文件/);
  release({ stopReason: 'completed', output: [{ type: 'text', text: 'DONE' }] });
  const result = await pending;
  assert.equal(result.status, 'success');
  assert.equal(result.text, 'DONE');
  assert.equal(disposed, true);
  const heartbeatCount = events.filter((event) => /仍在运行/.test(event.text)).length;
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(events.filter((event) => /仍在运行/.test(event.text)).length, heartbeatCount, 'heartbeat stops after completion');
});
