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
