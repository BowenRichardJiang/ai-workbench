import assert from 'node:assert/strict';
import test from 'node:test';
import { antigravityTaskArgs, codexTaskArgs } from '../lib/providers.js';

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
