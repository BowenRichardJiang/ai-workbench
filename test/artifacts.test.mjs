import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { API_PREFIX, createApiHandler } from '../lib/api.js';

async function setup(t) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'aiwb-artifacts-'));
  const cwd = path.join(temp, 'workspace');
  await fs.mkdir(cwd);
  const artifacts = [];
  const opened = [];
  const workflow = { id: 'wf', cwd, steps: [{ id: 'step', artifacts }] };
  const engine = { getWorkflow: () => workflow };
  const handler = createApiHandler(engine, { opener: async (file) => opened.push(file) });
  const server = http.createServer((req, res) => handler(req, res, { principal: { kind: req.headers['x-peer'] ?? 'owner' } }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(temp, { recursive: true, force: true });
  });
  function add(file) {
    const id = 'a-' + artifacts.length;
    artifacts.push({ id, path: file });
    return id;
  }
  function call(id, action = 'preview', options = {}) {
    const base = `http://127.0.0.1:${server.address().port}${API_PREFIX}`;
    const route = `/workflows/${options.wf ?? 'wf'}/steps/${options.step ?? 'step'}/artifacts/${id}/${action}`;
    return fetch(base + route, { method: action.startsWith('open') ? 'POST' : 'GET', ...options });
  }
  return { temp, cwd, add, call, opened };
}

test('only the owner and an exact, server-indexed file can preview or open a document', async (t) => {
  const { cwd, add, call, opened } = await setup(t);
  const filename = "a & b $(echo test) ' x.md";
  const id = add(filename);
  const file = path.join(cwd, filename);
  await fs.writeFile(file, 'hello');
  for (const action of ['meta', 'preview', 'open']) {
    assert.equal((await call(id, action, { headers: { 'x-peer': 'browser' } })).status, 403);
    assert.equal((await call(id, action, { headers: { origin: 'https://other.invalid' } })).status, 403);
    assert.equal((await call('missing', action)).status, 404);
    assert.equal((await call(id, action, { step: 'other' })).status, 404);
    assert.equal((await call(id, action, { wf: 'other' })).status, 404);
    assert.equal((await call(id, action + '?path=elsewhere')).status, 400);
  }
  assert.equal((await call(id, 'open', { body: '{"path":"elsewhere"}' })).status, 400);
  assert.deepEqual(opened, []);
  const meta = await (await call(id, 'meta')).json();
  assert.equal(meta.totalBytes, 5);
  assert.equal(meta.kind, 'text');
  assert.equal(meta.path, filename);
  assert.equal(meta.text, undefined);
  assert.equal((await (await call(id, 'open')).json()).opened, true);
  assert.deepEqual(opened, [await fs.realpath(file)]);
  await fs.unlink(file);
  for (const action of ['meta', 'preview', 'open']) {
    const res = await call(id, action);
    assert.equal(res.status, 404);
    assert.ok(!(await res.json()).error.includes(cwd));
  }
  assert.equal(opened.length, 1);
});

test('traversal, links, directories and executable associations never reach the opener', async (t) => {
  const { cwd, temp, add, call, opened } = await setup(t);
  await fs.writeFile(path.join(temp, 'secret'), 'outside');
  await fs.mkdir(path.join(cwd, 'dir'));
  await fs.symlink(temp, path.join(cwd, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  for (const file of ['../secret', 'dir/../../secret', '..\\secret', path.join(temp, 'secret'), 'link/secret', 'dir', 'C:stream', 'file:stream', '//host/share']) {
    const id = add(file);
    for (const action of ['meta', 'preview', 'open']) assert.equal((await call(id, action)).status, 403, file);
  }
  await fs.writeFile(path.join(cwd, 'unsafe.cmd'), 'echo nope');
  assert.equal((await call(add('unsafe.cmd'), 'open')).status, 403);
  assert.deepEqual(opened, []);
});

test('read-only previews are sandboxed, bounded in bytes and split on UTF-8 boundaries', async (t) => {
  const { cwd, add, call } = await setup(t);
  const id = add('large.html');
  const file = path.join(cwd, 'large.html');
  await fs.writeFile(file, '<script>unsafe</script>' + 'x'.repeat(300000));
  const res = await call(id, 'preview?limit=999999');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'; sandbox/);
  const page = await res.json();
  assert.equal(page.truncated, true);
  assert.equal(page.nextOffset, null);
  assert.equal(page.totalBytes, (await fs.stat(file)).size);
  assert.equal(Buffer.byteLength(page.text), 65536);
  for (const query of ['offset=65536', 'limit=0', 'offset=-1', 'limit=NaN', 'limit=2&limit=3']) {
    assert.equal((await call(id, 'preview?' + query)).status, 400);
  }
  const plain = await call(id, 'preview?limit=8', { headers: { accept: 'text/plain' } });
  assert.match(plain.headers.get('content-type'), /^text\/plain/);
  assert.equal(plain.headers.get('x-truncated'), 'true');
  assert.equal(await plain.text(), '<script>');
  await fs.writeFile(file, '中文测试');
  const start = await (await call(id, 'preview?limit=7')).json();
  assert.equal(start.text, '中文');
  assert.equal(start.nextOffset, 6);
  const end = await (await call(id, 'preview?offset=6')).json();
  assert.equal(end.text, '测试');
  assert.equal(end.truncated, false);
  await fs.writeFile(file, '');
  assert.equal((await (await call(id)).json()).text, '');
});

test('NUL, malformed UTF-8 and control-heavy data return only binary metadata', async (t) => {
  const { cwd, add, call } = await setup(t);
  const id = add('binary.txt');
  for (const bytes of [[97, 0, 98], [255, 254], [1, 2, 3, 4]]) {
    await fs.writeFile(path.join(cwd, 'binary.txt'), Buffer.from(bytes));
    const res = await call(id, 'preview?offset=1&limit=1');
    assert.equal(res.status, 415);
    const body = await res.json();
    assert.equal(body.binary, true);
    assert.equal(body.text, undefined);
    assert.equal((await (await call(id, 'meta')).json()).kind, 'binary');
  }
});
