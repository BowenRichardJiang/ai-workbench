import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  computeWbipcProof,
  fetchWorkBuddyCredits,
  normalizeWorkBuddyCredits,
  readWorkBuddyEndpoint,
  workBuddyDiscoveryPath,
} from '../lib/workbuddy-ipc.js';

const TICKET = 'test-ticket-for-wbipc-mutual-proof';
const PAYLOAD = {
  code: 0,
  msg: 'OK',
  data: {
    TotalCredits: '3465.10000258',
    SubscriptionPackageCode: 'plan-pro',
    SubscriptionPackageName: '高级版',
    IsPaidUser: true,
    Packages: [
      { PackageCode: 'a', CycleTotalCapacity: '4000', CycleRemainCapacity: '0' },
      { PackageCode: 'b', CycleTotalCapacity: '10917', CycleRemainCapacity: '3465.10000258' },
    ],
    CreditGroups: [
      { Kind: 'plan_base', Name: '套餐基础积分', CycleTotalCapacity: '4000', CycleRemainCapacity: '0' },
      { Kind: 'plan_bonus', Name: '套餐赠送积分', CycleTotalCapacity: '5000', CycleRemainCapacity: '1757.10000258' },
      { Kind: 'benefit', Name: '平台奖励积分', CycleTotalCapacity: '5917', CycleRemainCapacity: '1708' },
    ],
  },
};

function endpointForTest() {
  const suffix = `${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  return process.platform === 'win32'
    ? `\\\\.\\pipe\\wbipc-aiwb-test-${suffix}`
    : path.join(os.tmpdir(), `wbipc-aiwb-test-${suffix}.sock`);
}

function startMockServer({ endpoint, ticket = TICKET, payload = PAYLOAD, badServerProof = false }) {
  const state = { hello: null, proof: null, getPipe: null, fetch: null, clientProofVerified: false };
  const server = net.createServer((socket) => {
    socket.setEncoding('utf8');
    let buffer = '';
    let serverNonce = null;
    let clientNonce = null;
    const send = (frame) => socket.write(`${JSON.stringify(frame)}\n`);
    const handle = (frame) => {
      if (frame.type === 'session_hello') {
        state.hello = frame;
        clientNonce = frame.client_nonce;
        serverNonce = crypto.randomBytes(16).toString('base64url');
        send({
          type: 'session_challenge',
          server_nonce: serverNonce,
          server_proof: computeWbipcProof(badServerProof ? 'wrong-ticket' : ticket, 'server', 1, endpoint, clientNonce, serverNonce),
        });
      } else if (frame.type === 'session_prove') {
        state.proof = frame;
        state.clientProofVerified = frame.client_proof === computeWbipcProof(ticket, 'client', 1, endpoint, clientNonce, serverNonce);
        if (!state.clientProofVerified) {
          send({ type: 'session_hello_error', code: 'bad_proof' });
          return;
        }
        send({ type: 'session_hello_ack', pipes: ['wb.request'], connection_epoch: 'epoch-test' });
      } else if (frame.method === 'broker/GetPipe') {
        state.getPipe = frame;
        send({ jsonrpc: '2.0', id: frame.id, result: { channel: 'c:wb.request', methods: ['http.fetch'] } });
      } else if (frame.method === 'c:wb.request/http.fetch') {
        state.fetch = frame;
        send({
          jsonrpc: '2.0',
          id: frame.id,
          result: { status: 200, headers: {}, body_b64: Buffer.from(JSON.stringify(payload)).toString('base64') },
        });
      }
    };
    socket.on('data', (chunk) => {
      buffer += chunk;
      for (;;) {
        const newline = buffer.indexOf('\n');
        if (newline < 0) break;
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line) handle(JSON.parse(line));
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(endpoint, () => resolve({
      state,
      close: () => new Promise((done) => server.close(() => {
        if (process.platform !== 'win32') {
          try { fs.unlinkSync(endpoint); } catch {}
        }
        done();
      })),
    }));
  });
}

test('WBIPC handshake verifies the server, invokes http.fetch in call mode, and reads credits', async (t) => {
  const endpoint = endpointForTest();
  const mock = await startMockServer({ endpoint });
  t.after(async () => { await mock.close(); });
  const credits = await fetchWorkBuddyCredits({ endpoint, ticket: TICKET, timeoutMs: 3000 });
  assert.equal(mock.state.clientProofVerified, true);
  assert.equal(mock.state.hello.protocol_min, 1);
  assert.equal(mock.state.hello.ticket_id, crypto.createHash('sha256').update(TICKET).digest('hex').slice(0, 16));
  assert.equal(mock.state.fetch.method, 'c:wb.request/http.fetch');
  assert.equal(mock.state.fetch.mode, 'call');
  assert.equal(mock.state.fetch.params.method, 'POST');
  assert.equal(mock.state.fetch.params.path, '/billing/meter/get-user-resource-summary');
  assert.equal(credits.remaining, 3465.1);
  assert.equal(credits.total, 14917);
  assert.equal(credits.percent, 23.23);
  assert.equal(credits.planName, '高级版');
  assert.equal(credits.isPaidUser, true);
  assert.deepEqual(credits.groups.map((group) => group.name), ['套餐基础积分', '套餐赠送积分', '平台奖励积分']);
});

test('WBIPC aborts when the endpoint cannot prove ticket possession', async (t) => {
  const endpoint = endpointForTest();
  const mock = await startMockServer({ endpoint, badServerProof: true });
  t.after(async () => { await mock.close(); });
  await assert.rejects(
    fetchWorkBuddyCredits({ endpoint, ticket: TICKET, timeoutMs: 2000 }),
    /无法验证对端身份/,
  );
  assert.equal(mock.state.proof, null, 'the client must not send its proof to an untrusted endpoint');
});

test('WorkBuddy credit normalization keeps aggregate totals and only non-empty groups', () => {
  const normalized = normalizeWorkBuddyCredits({ data: { ...PAYLOAD.data, CreditGroups: [...PAYLOAD.data.CreditGroups, { Kind: 'addon', Name: '空加量包', CycleTotalCapacity: '0', CycleRemainCapacity: '0' }] } });
  assert.equal(normalized.remaining, 3465.1);
  assert.equal(normalized.total, 14917);
  assert.equal(normalized.groups.length, 3);
  assert.deepEqual(normalized.groups[1], { id: 'plan_bonus', name: '套餐赠送积分', total: 5000, remaining: 1757.1, percent: 35.14 });
  assert.throws(() => normalizeWorkBuddyCredits({ data: {} }), /没有返回可识别的 credits/);
  const zero = normalizeWorkBuddyCredits({ data: { TotalCredits: '0', CreditGroups: [{ Kind: 'x', Name: '空', CycleTotalCapacity: '10', CycleRemainCapacity: '0' }] } });
  assert.equal(zero.percent, 0);
});

test('WorkBuddy discovery failure explains that the desktop app is not connected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiwb-wbipc-'));
  try {
    assert.equal(workBuddyDiscoveryPath(dir), path.join(dir, 'wbipc', 'endpoint.json'));
    assert.throws(() => readWorkBuddyEndpoint({ configDir: dir }), /未找到 WorkBuddy 桌面端/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
