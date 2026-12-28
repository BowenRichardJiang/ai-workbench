import assert from 'node:assert/strict';
import test from 'node:test';
import { canAccessWorkflow, stateReport } from '../index.js';

const makeSummary = (id, originSessionId) => ({
  id,
  title: id,
  status: 'success',
  mode: 'independent',
  delivery: { status: 'sent' },
  originSessionId,
  steps: [{ status: 'success' }],
});

test('conversation tools only see workflows created by that exact conversation, never manual or foreign records', () => {
  const own = makeSummary('wf-own', 'session-a');
  const foreign = makeSummary('wf-foreign', 'session-b');
  const manual = makeSummary('wf-manual', null);
  assert.equal(canAccessWorkflow(own, 'session-a'), true);
  assert.equal(canAccessWorkflow(own, 'session-b'), false);
  assert.equal(canAccessWorkflow(manual, 'session-a'), false);
  assert.equal(canAccessWorkflow(own, null), false);

  const engine = {
    getState: () => ({
      providers: null,
      defaultPermission: { preset: 'workspace-write', sandbox: 'workspace-write', approval: 'ask', source: 'default' },
      quotas: { codex: null, antigravity: null },
      workflows: [own, foreign, manual],
    }),
  };
  const reportA = stateReport(engine, { sessionId: 'session-a' });
  assert.match(reportA, /wf-own/);
  assert.ok(!reportA.includes('wf-foreign'));
  assert.ok(!reportA.includes('wf-manual'));
  const reportB = stateReport(engine, { sessionId: 'session-b' });
  assert.match(reportB, /wf-foreign/);
  assert.ok(!reportB.includes('wf-own'));
  assert.ok(!reportB.includes('wf-manual'));
});
