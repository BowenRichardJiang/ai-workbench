import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { API_PREFIX, createApiHandler } from '../lib/api.js';
import { WorkbenchError } from '../lib/engine.js';

const calls = [];
const workflow = {
  id: 'wf-demo',
  title: 'demo',
  status: 'success',
  steps: [],
  originSessionId: null,
};
let deliveredStatus = 'failed';
const fakeEngine = {
  state: { revision: 7 },
  providers: { codex: { available: true }, antigravity: { available: true } },
  quotaCache: {},
  getStorageStatus() { return { ok: true, lastError: null, lastSavedAt: 123, warnings: [] }; },
  getState() { return { ok: true, workflows: [], providers: this.providers, quotas: this.quotaCache, revision: 7 }; },
  getWorkflow(id) {
    if (id === 'missing') throw new WorkbenchError('找不到', 404);
    return workflow;
  },
  createWorkflow(body) {
    if (!Array.isArray(body?.steps) || body.steps.length === 0) throw new WorkbenchError('请至少添加一个步骤。');
    calls.push(['create', body]);
    return { id: 'created-1', title: body.title ?? 'demo', steps: body.steps };
  },
  cancelWorkflow(id) { calls.push(['cancel', id]); return { id, status: 'cancelled' }; },
  resumeWorkflow(id, options) { calls.push(['resume', id, options]); return { id, status: 'running' }; },
  retryWorkflow(id) { calls.push(['retry', id]); return { id, status: 'running' }; },
  async deliverWorkflow(id, options) {
    calls.push(['deliver', id, options]);
    if (options?.force) deliveredStatus = 'sent';
    return { status: deliveredStatus, attempts: 2, error: null };
  },
  deleteWorkflow(id) { calls.push(['delete', id]); return { id }; },
  async refreshQuotas() { calls.push(['refresh']); return true; },
};

test('same-origin API enforces owner scope, validation, delivery, and strips spoofed provenance', async () => {
  let peerToUse = { principal: { kind: 'owner' } };
  const handler = createApiHandler(fakeEngine);
  const server = http.createServer((req, res) => handler(req, res, peerToUse));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}${API_PREFIX}`;
  async function call(method, path, body, peer = { principal: { kind: 'owner' } }) {
    peerToUse = peer;
    const response = await fetch(base + path, {
      method,
      headers: body !== undefined ? { 'content-type': 'application/json' } : {},
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    let json = null;
    try { json = await response.json(); } catch {}
    return { status: response.status, json, cache: response.headers.get('cache-control') };
  }
  try {
    let r = await call('GET', '/state', undefined, { principal: { kind: 'browser' } });
    assert.equal(r.status, 403);
    r = await call('GET', '/state');
    assert.equal(r.status, 200);
    assert.equal(r.cache, 'no-store');

    r = await call('GET', '/workflows/wf-demo');
    assert.equal(r.status, 200);
    assert.equal(r.json.workflow.id, 'wf-demo');
    assert.equal(r.json.storage.ok, true);
    r = await call('GET', '/workflows/missing');
    assert.equal(r.status, 404);

    r = await call('POST', '/workflows', { steps: [] });
    assert.equal(r.status, 400);
    r = await call('POST', '/workflows', {
      title: 'manual create',
      originSessionId: 'session-spoofed',
      permission: { sandbox: 'danger-full-access', approval: 'never' },
      steps: [{ agent: 'codex', instruction: 'hi' }],
    });
    assert.equal(r.status, 201);
    const created = calls.find((entry) => entry[0] === 'create');
    assert.ok(created);
    assert.equal('originSessionId' in created[1], false);
    assert.equal('permission' in created[1], false);

    for (const action of ['cancel', 'retry', 'resume', 'deliver']) {
      r = await call('POST', `/workflows/wf-demo/${action}`);
      assert.equal(r.status, 200, action);
    }
    const deliver = calls.find((entry) => entry[0] === 'deliver');
    assert.deepEqual(deliver, ['deliver', 'wf-demo', { force: true }]);
    assert.equal(r.json.delivery.status, 'sent');
    r = await call('POST', '/workflows/wf-demo/resume', { stepOverrides: [{ index: 0, agent: 'codex' }] });
    assert.equal(r.status, 200);
    const resume = calls.findLast((entry) => entry[0] === 'resume');
    assert.deepEqual(resume[2], { stepOverrides: [{ index: 0, agent: 'codex' }] });

    r = await call('POST', '/workflows', '{bad json');
    assert.equal(r.status, 400);
    r = await call('GET', '/nope');
    assert.equal(r.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
