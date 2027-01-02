import assert from 'node:assert/strict';
import test from 'node:test';
import {
  antigravityAcpArgs,
  antigravityTaskArgs,
  buildWorkBuddyCliEnv,
  codexTaskArgs,
  isWorkBuddyLocalModel,
  resolveWorkBuddyModel,
  sanitizeChildEnv,
  workbuddyTaskArgs,
} from '../lib/providers.js';

const full = { sandbox: 'danger-full-access', approval: 'never' };
const workspace = { sandbox: 'workspace-write', approval: 'ask' };
const readonly = { sandbox: 'read-only', approval: 'ask' };

test('Codex sandbox and approval follow the inherited permission snapshot', () => {
  const fullArgs = codexTaskArgs({ cwd: 'C:/project', permission: full });
  assert.equal(fullArgs[fullArgs.indexOf('--sandbox') + 1], 'danger-full-access');
  assert.ok(fullArgs.includes('approval_policy="never"'));

  const readonlyArgs = codexTaskArgs({ cwd: 'C:/project', permission: readonly });
  assert.equal(readonlyArgs[readonlyArgs.indexOf('--sandbox') + 1], 'read-only');
  assert.ok(readonlyArgs.includes('approval_policy="on-request"'));
  assert.ok(!readonlyArgs.includes('danger-full-access'));
  assert.ok(!readonlyArgs.includes('approval_policy="never"'));

  const missing = codexTaskArgs({ cwd: 'C:/project', permission: undefined });
  assert.equal(missing[missing.indexOf('--sandbox') + 1], 'workspace-write');
  assert.ok(missing.includes('approval_policy="on-request"'));
});

test('Antigravity bypass is emitted only for inherited full access', () => {
  assert.deepEqual(
    antigravityTaskArgs(full).slice(0, 1),
    ['--dangerously-skip-permissions'],
  );
  assert.ok(!antigravityTaskArgs(workspace).includes('--dangerously-skip-permissions'));
  assert.ok(antigravityTaskArgs(workspace).includes('--sandbox'));
  assert.ok(antigravityTaskArgs(readonly).includes('--sandbox'));
  assert.ok(!antigravityTaskArgs(undefined).includes('--dangerously-skip-permissions'));

  assert.deepEqual(
    antigravityAcpArgs(full),
    ['acp', '--stdio', '--app-data-dir', 'antigravity', '--dangerously-skip-permissions'],
  );
  assert.deepEqual(
    antigravityAcpArgs(workspace),
    ['acp', '--stdio', '--app-data-dir', 'antigravity', '--sandbox'],
  );
  assert.deepEqual(
    antigravityAcpArgs(readonly),
    ['acp', '--stdio', '--app-data-dir', 'antigravity', '--sandbox'],
  );
  assert.deepEqual(
    antigravityAcpArgs(undefined),
    ['acp', '--stdio', '--app-data-dir', 'antigravity'],
  );
  assert.ok(!antigravityAcpArgs({ sandbox: 'danger-full-access', approval: 'ask' }).includes('--dangerously-skip-permissions'));
});

test('per-step lightweight model and effort flags are forwarded to both CLIs', () => {
  const codexArgs = codexTaskArgs({ cwd: 'C:/project', permission: full, model: 'gpt-6-luna', effort: 'low' });
  assert.equal(codexArgs[codexArgs.indexOf('--model') + 1], 'gpt-6-luna');
  assert.equal(codexArgs[codexArgs.indexOf('--effort') + 1], 'low');
  assert.equal(codexArgs[codexArgs.length - 1], '-');

  const agyArgs = antigravityTaskArgs(full, { model: 'gemini-helium-low', effort: 'low' });
  assert.equal(agyArgs[agyArgs.indexOf('--model') + 1], 'gemini-helium-low');
  assert.equal(agyArgs[agyArgs.indexOf('--effort') + 1], 'low');
  assert.ok(agyArgs.includes('--dangerously-skip-permissions'));
});

test('WorkBuddy permission flags never bypass restricted presets', () => {
  const sessionId = '01a2ffff-0000-7000-8000-000000000001';
  const fullArgs = workbuddyTaskArgs(full, { model: 'custom-local:deepseek-v4-flash', effort: 'low', sessionId });
  assert.ok(fullArgs.includes('-p'));
  assert.equal(fullArgs[fullArgs.indexOf('--output-format') + 1], 'stream-json');
  assert.ok(!fullArgs.includes('--no-session-persistence'), 'WorkBuddy tasks must persist so the desktop history can show them');
  assert.equal(fullArgs[fullArgs.indexOf('--session-id') + 1], sessionId);
  assert.equal(fullArgs[fullArgs.indexOf('--model') + 1], 'custom-local:deepseek-v4-flash');
  assert.equal(fullArgs[fullArgs.indexOf('--effort') + 1], 'low');
  assert.ok(fullArgs.includes('--dangerously-skip-permissions'));

  const workspaceArgs = workbuddyTaskArgs(workspace, { model: 'custom-local:deepseek-v4-flash' });
  assert.ok(!workspaceArgs.includes('--dangerously-skip-permissions'));
  assert.equal(workspaceArgs[workspaceArgs.indexOf('--permission-mode') + 1], 'acceptEdits');
  const readonlyArgs = workbuddyTaskArgs(readonly);
  assert.ok(!readonlyArgs.includes('--dangerously-skip-permissions'));
  assert.equal(readonlyArgs[readonlyArgs.indexOf('--permission-mode') + 1], 'plan');
  const askFullArgs = workbuddyTaskArgs({ sandbox: 'danger-full-access', approval: 'ask' });
  assert.ok(!askFullArgs.includes('--dangerously-skip-permissions'), 'approval=ask must not be silently bypassed');
});

test('WorkBuddy defaults to its configured local model and isolates cloud CLI login', () => {
  const provider = {
    configDir: 'C:/Users/demo/.workbuddy',
    localModels: [
      { id: 'deepseek-v4-flash', model: 'custom-local:deepseek-v4-flash', name: 'DeepSeek-V4 Flash' },
      { id: 'deepseek-v4-pro', model: 'custom-local:deepseek-v4-pro', name: 'DeepSeek-V4 Pro' },
    ],
    defaultModel: 'custom-local:deepseek-v4-flash',
  };
  assert.equal(resolveWorkBuddyModel(provider, null), 'custom-local:deepseek-v4-flash');
  assert.equal(resolveWorkBuddyModel(provider, 'deepseek-v4-pro'), 'custom-local:deepseek-v4-pro');
  assert.equal(resolveWorkBuddyModel(provider, 'glm-5.1'), 'glm-5.1');
  assert.equal(isWorkBuddyLocalModel(provider, null), true);
  assert.equal(isWorkBuddyLocalModel(provider, 'glm-5.1'), false);

  const localEnv = buildWorkBuddyCliEnv(provider, null, {
    PATH: 'C:/bin',
    CODEBUDDY_AUTH_FILE_PATH: 'C:/secret-auth.info',
    CODEBUDDY_HOST: 'cli',
  });
  assert.equal(localEnv.CODEBUDDY_CONFIG_DIR, 'C:/Users/demo/.workbuddy');
  assert.equal(localEnv.WORKBUDDY_CONFIG_DIR, 'C:/Users/demo/.workbuddy');
  assert.equal(localEnv.CODEBUDDY_HOST, 'workbuddy-desktop');
  assert.equal(localEnv.CODEBUDDY_FORCE_HEADLESS_BUNDLE, '1');
  assert.equal(localEnv.CODEBUDDY_AUTH_FILE_PATH, undefined);
  assert.equal(localEnv.PATH, 'C:/bin');

  const cloudEnv = buildWorkBuddyCliEnv(provider, 'glm-5.1', { HOME: 'C:/Users/demo' });
  assert.equal(cloudEnv.CODEBUDDY_HOST, undefined);
  assert.equal(cloudEnv.WORKBUDDY_CONFIG_DIR, undefined);
  assert.equal(cloudEnv.CODEBUDDY_CONFIG_DIR.endsWith('.codebuddy'), true);
  assert.equal(cloudEnv.CODEBUDDY_FORCE_HEADLESS_BUNDLE, '1');
});

test('child environments retain runtime settings and only native credentials without mutating the source', () => {
  const runtime = {
    Path: 'C:/bin', HOME: '/home/demo', USERPROFILE: 'C:/demo', APPDATA: 'roaming',
    LOCALAPPDATA: 'local', SystemRoot: 'C:/Windows', HTTPS_PROXY: 'http://proxy', NO_PROXY: 'localhost',
    CODEX_HOME: '/codex', LANG: 'zh_CN.UTF-8',
  };
  const credentials = {
    codex: { OPENAI_API_KEY: 'openai', CODEX_AUTH_TOKEN: 'codex' },
    antigravity: { GOOGLE_API_KEY: 'google', GEMINI_API_KEY: 'gemini', GOOGLE_APPLICATION_CREDENTIALS: '/adc.json' },
    workbuddy: { CODEBUDDY_API_KEY: 'codebuddy', CODEBUDDY_AUTH_TOKEN: 'session', WORKBUDDY_TOKEN: 'wb' },
  };
  const base = Object.freeze({
    ...runtime, ...credentials.codex, ...credentials.antigravity, ...credentials.workbuddy,
    OTHER_API_KEY: 'a', github_token: 'b', Client_Secret: 'c', DB_PASSWORD: 'd',
    AUTHORIZATION: 'e', AuthHeader: 'f', AWS_SECRET_ACCESS_KEY: 'g', CODEBUDDY_AUTH_FILE_PATH: 'h',
    codebuddy_auth_token_file_descriptor: 'i',
  });
  for (const [provider, native] of Object.entries(credentials)) {
    assert.deepEqual(sanitizeChildEnv(provider, base), { ...runtime, ...native });
  }
  assert.deepEqual(sanitizeChildEnv(undefined, base), runtime);
  const env = buildWorkBuddyCliEnv({}, 'glm-5.1', base);
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.CODEBUDDY_AUTH_TOKEN, 'session');
  assert.equal(env.codebuddy_auth_token_file_descriptor, undefined);
});
