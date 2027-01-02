/**
 * Read-only WorkBuddy credits through the desktop app's official WBIPC bridge.
 *
 * WorkBuddy desktop exposes a per-login local broker (`wbipc/endpoint.json`)
 * whose `wb.request/http.fetch` pipe forwards allow-listed requests with the
 * desktop session's own credentials. The plugin never sees the login token:
 * it only asks the billing summary endpoint for aggregate credits. The
 * handshake mirrors WorkBuddy's bundled `workbuddy_ipc` Python client
 * (protocol v1, mutual HMAC proof) and is intentionally one-shot.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export const WBIPC_PROTOCOL_VERSION = 1;
export const WBIPC_MAX_FRAME_BYTES = 1024 * 1024;
export const WBIPC_DEFAULT_TIMEOUT_MS = 15000;

export function workBuddyConfigDir(env = process.env) {
  const explicit = String(env.WORKBUDDY_CONFIG_DIR ?? '').trim();
  return explicit || path.join(os.homedir(), '.workbuddy');
}

export function workBuddyDiscoveryPath(configDir = workBuddyConfigDir()) {
  return path.join(configDir, 'wbipc', 'endpoint.json');
}

/** Read `{ endpoint, ticket }`; setup details stay in memory and are never logged. */
export function readWorkBuddyEndpoint({ configDir = workBuddyConfigDir(), endpoint = null, ticket = null } = {}) {
  let foundEndpoint = String(endpoint ?? '').trim();
  let foundTicket = String(ticket ?? '').trim();
  if (!foundEndpoint || !foundTicket) {
    const discovery = workBuddyDiscoveryPath(configDir);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(discovery, 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new Error('未找到 WorkBuddy 桌面端（WBIPC 通道未启动）。请先打开并登录 WorkBuddy，再刷新额度。');
      }
      throw new Error('WorkBuddy 的本地通道文件无法读取或格式异常，请重启 WorkBuddy 后重试。');
    }
    foundEndpoint = String(parsed?.endpoint ?? '').trim();
    foundTicket = String(parsed?.ticket ?? '').trim();
  }
  if (!foundEndpoint || !foundTicket) {
    throw new Error('WorkBuddy 的本地通道缺少端点或票据，请重新登录 WorkBuddy。');
  }
  return { endpoint: foundEndpoint, ticket: foundTicket };
}

/** Length-prefixed transcript shared with WorkBuddy's WBIPC client/server. */
export function encodeWbipcTranscript(role, protocol, endpoint, clientNonce, serverNonce) {
  const parts = [
    role === 'server' ? 'wbipc-s' : 'wbipc-c',
    String(protocol),
    endpoint,
    clientNonce,
    serverNonce,
  ];
  const chunks = parts.map((part) => {
    const bytes = Buffer.from(part, 'utf8');
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length, 0);
    return Buffer.concat([length, bytes]);
  });
  return Buffer.concat(chunks);
}

export function computeWbipcProof(ticket, role, protocol, endpoint, clientNonce, serverNonce) {
  return crypto
    .createHmac('sha256', Buffer.from(ticket, 'utf8'))
    .update(encodeWbipcTranscript(role, protocol, endpoint, clientNonce, serverNonce))
    .digest('base64url');
}

export function normalizeWorkBuddyCredits(payload) {
  const data = payload?.data ?? payload;
  if (!data || typeof data !== 'object') throw new Error('WorkBuddy 额度接口没有返回数据');
  const numeric = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };
  const round = (value) => Math.round(value * 100) / 100;
  const packages = Array.isArray(data.Packages) ? data.Packages : [];
  const rawGroups = Array.isArray(data.CreditGroups) ? data.CreditGroups : [];
  const groups = rawGroups.map((group, index) => {
    const total = numeric(group?.CycleTotalCapacity);
    const remaining = numeric(group?.CycleRemainCapacity);
    const percent = total != null && total > 0 && remaining != null
      ? round(Math.max(0, Math.min(100, (remaining / total) * 100)))
      : null;
    return {
      id: String(group?.Kind ?? `group-${index}`),
      name: String(group?.Name ?? group?.Kind ?? 'credits'),
      total: round(total ?? 0),
      remaining: round(remaining ?? 0),
      percent,
    };
  }).filter((group) => group.total > 0);
  const packageTotal = packages.reduce((sum, item) => sum + (numeric(item?.CycleTotalCapacity) ?? 0), 0);
  const packageRemaining = packages.reduce((sum, item) => sum + (numeric(item?.CycleRemainCapacity) ?? 0), 0);
  const total = groups.length > 0
    ? groups.reduce((sum, group) => sum + group.total, 0)
    : packageTotal;
  const remaining = numeric(data.TotalCredits) ?? packageRemaining;
  if (!Number.isFinite(total) || !Number.isFinite(remaining) || (total === 0 && remaining === 0 && packages.length === 0 && groups.length === 0)) {
    throw new Error('WorkBuddy 额度接口没有返回可识别的 credits');
  }
  return {
    remaining: round(remaining),
    total: round(total),
    percent: total > 0 ? round(Math.max(0, Math.min(100, (remaining / total) * 100))) : null,
    planName: typeof data.SubscriptionPackageName === 'string' && data.SubscriptionPackageName.trim()
      ? data.SubscriptionPackageName.trim()
      : null,
    planCode: typeof data.SubscriptionPackageCode === 'string' && data.SubscriptionPackageCode.trim()
      ? data.SubscriptionPackageCode.trim()
      : null,
    isPaidUser: data.IsPaidUser === true,
    groups,
  };
}

function connectSocket(endpoint, timeoutMs) {
  return new Promise((resolve, reject) => {
    const pipePath = endpoint.startsWith('unix:') ? endpoint.slice(5) : endpoint;
    let socket;
    try {
      socket = net.createConnection(pipePath);
    } catch (error) {
      reject(new Error(`无法连接 WorkBuddy 本地通道：${error.message}`));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch {}
      reject(new Error('连接 WorkBuddy 本地通道超时，请确认桌面端正在运行。'));
    }, timeoutMs);
    socket.once('connect', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`无法连接 WorkBuddy 本地通道：${error.code === 'ENOENT' || error.code === 'ECONNREFUSED' ? '端点不存在或桌面端未运行' : error.message}`));
    });
  });
}

/** Buffered newline JSON reader used only for the short WBIPC handshake/call. */
function createFrameReader(socket, timeoutMs) {
  let buffer = Buffer.alloc(0);
  const frames = [];
  const waiters = [];
  let failure = null;
  let closed = false;
  const timer = setTimeout(() => {
    failure = failure ?? new Error('读取 WorkBuddy credits 超时');
    try { socket.destroy(); } catch {}
    wakeAll();
  }, timeoutMs);
  const wakeAll = () => {
    while (waiters.length > 0) {
      const waiter = waiters.shift();
      if (failure) waiter.reject(failure);
      else if (frames.length > 0) waiter.resolve(frames.shift());
      else waiter.reject(new Error('WorkBuddy 本地通道已关闭'));
    }
  };
  const onData = (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const newline = buffer.indexOf(0x0a);
      if (newline < 0) break;
      const line = buffer.subarray(0, newline);
      buffer = buffer.subarray(newline + 1);
      if (line.length === 0 || line.length > WBIPC_MAX_FRAME_BYTES) continue;
      try { frames.push(JSON.parse(line.toString('utf8'))); } catch {
        failure = new Error('WorkBuddy 本地通道返回了无法解析的数据');
        try { socket.destroy(); } catch {}
        break;
      }
      wakeAll();
    }
    if (buffer.length > WBIPC_MAX_FRAME_BYTES) {
      failure = failure ?? new Error('WorkBuddy 本地通道帧过大');
      try { socket.destroy(); } catch {}
      wakeAll();
    }
  };
  const onError = (error) => {
    failure = failure ?? new Error(`WorkBuddy 本地通道错误：${error.message}`);
    wakeAll();
  };
  const onClose = () => {
    closed = true;
    failure = failure ?? new Error('WorkBuddy 本地通道在返回结果前关闭');
    wakeAll();
  };
  socket.on('data', onData);
  socket.on('error', onError);
  socket.on('close', onClose);
  return {
    next() {
      if (frames.length > 0) return Promise.resolve(frames.shift());
      if (failure) return Promise.reject(failure);
      if (closed) return Promise.reject(new Error('WorkBuddy 本地通道已关闭'));
      return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
    },
    dispose() {
      clearTimeout(timer);
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('close', onClose);
    },
  };
}

function writeFrame(socket, frame) {
  const line = `${JSON.stringify(frame)}\n`;
  if (Buffer.byteLength(line, 'utf8') > WBIPC_MAX_FRAME_BYTES) throw new Error('WorkBuddy 请求过大');
  return new Promise((resolve, reject) => {
    const onError = (error) => { socket.off('error', onError); reject(error); };
    socket.once('error', onError);
    socket.write(line, 'utf8', (error) => {
      socket.off('error', onError);
      if (error) reject(error);
      else resolve();
    });
  });
}

async function invoke(pipeClient, method, params, mode = null) {
  const requestId = pipeClient.nextId++;
  const frame = { jsonrpc: '2.0', id: requestId, method, params };
  if (mode) frame.mode = mode;
  await writeFrame(pipeClient.socket, frame);
  for (;;) {
    const frame = await pipeClient.reader.next();
    if (frame?.id !== requestId) continue;
    if (frame.error) {
      const code = frame.error.code ?? 'E_INTERNAL';
      const hint = frame.error.data?.hint || frame.error.message || '请求被 WorkBuddy 拒绝';
      throw new Error(`WorkBuddy 本地通道拒绝请求（${code}）：${hint}`);
    }
    return frame.result;
  }
}

/**
 * Fetch aggregate WorkBuddy credits via the desktop bridge.
 * @param {{configDir?: string, endpoint?: string, ticket?: string, timeoutMs?: number, clientId?: string}} options
 */
export async function fetchWorkBuddyCredits({
  configDir = workBuddyConfigDir(),
  endpoint = null,
  ticket = null,
  timeoutMs = WBIPC_DEFAULT_TIMEOUT_MS,
  clientId = 'dsh-ai-workbench',
} = {}) {
  const { endpoint: resolvedEndpoint, ticket: resolvedTicket } = readWorkBuddyEndpoint({ configDir, endpoint, ticket });
  const socket = await connectSocket(resolvedEndpoint, timeoutMs);
  const reader = createFrameReader(socket, timeoutMs);
  const pipeClient = { socket, reader, nextId: 1 };
  try {
    const clientNonce = crypto.randomBytes(16).toString('base64url');
    const ticketId = crypto.createHash('sha256').update(resolvedTicket, 'utf8').digest('hex').slice(0, 16);
    await writeFrame(socket, {
      type: 'session_hello',
      protocol_min: WBIPC_PROTOCOL_VERSION,
      protocol_max: WBIPC_PROTOCOL_VERSION,
      client_nonce: clientNonce,
      ticket_id: ticketId,
  client: { kind: 'skill', id: clientId, version: '1.4.0' },
    });
    const challenge = await reader.next();
    if (challenge?.type === 'session_hello_error') {
      throw new Error(`WorkBuddy 本地通道握手被拒绝（${challenge.code ?? 'rejected'}）`);
    }
    if (challenge?.type !== 'session_challenge') {
      throw new Error('WorkBuddy 本地通道握手响应异常');
    }
    const serverNonce = String(challenge.server_nonce ?? '');
    const expected = computeWbipcProof(resolvedTicket, 'server', WBIPC_PROTOCOL_VERSION, resolvedEndpoint, clientNonce, serverNonce);
    const provided = String(challenge.server_proof ?? '');
    const expectedBytes = Buffer.from(expected, 'utf8');
    const providedBytes = Buffer.from(provided, 'utf8');
    if (!serverNonce || expectedBytes.length !== providedBytes.length
      || !crypto.timingSafeEqual(expectedBytes, providedBytes)) {
      throw new Error('WorkBuddy 本地通道无法验证对端身份，已中止读取');
    }
    await writeFrame(socket, {
      type: 'session_prove',
      client_proof: computeWbipcProof(resolvedTicket, 'client', WBIPC_PROTOCOL_VERSION, resolvedEndpoint, clientNonce, serverNonce),
    });
    const ack = await reader.next();
    if (ack?.type !== 'session_hello_ack') {
      throw new Error(`WorkBuddy 本地通道握手未通过（${ack?.code ?? 'rejected'}）`);
    }
    const pipes = Array.isArray(ack.pipes) ? ack.pipes : [];
    if (!pipes.includes('wb.request')) {
      throw new Error('WorkBuddy 未开放本地请求通道（wb.request），请确认已登录且版本受支持');
    }
    const pipe = await invoke(pipeClient, 'broker/GetPipe', { pipe: 'wb.request' });
    const channel = pipe?.channel;
    const methods = Array.isArray(pipe?.methods) ? pipe.methods : [];
    if (!channel || !methods.includes('http.fetch')) {
      throw new Error('WorkBuddy 的本地请求通道不支持 http.fetch，请升级 WorkBuddy');
    }
    const response = await invoke(pipeClient, `${channel}/http.fetch`, {
      method: 'POST',
      path: '/billing/meter/get-user-resource-summary',
      headers: { 'content-type': 'application/json', accept: '*/*' },
      body_b64: Buffer.from('{}', 'utf8').toString('base64'),
    }, 'call');
    const status = Number(response?.status);
    let payload;
    try {
      payload = response?.body_b64 ? JSON.parse(Buffer.from(response.body_b64, 'base64').toString('utf8')) : null;
    } catch {
      throw new Error('WorkBuddy credits 接口返回了无法解析的数据');
    }
    if (status !== 200) {
      throw new Error(`WorkBuddy credits 接口返回 HTTP ${Number.isFinite(status) ? status : '未知'}`);
    }
    if (!payload || (payload.code != null && payload.code !== 0)) {
      throw new Error(`WorkBuddy credits 查询失败：${payload?.msg || `业务码 ${payload?.code ?? '未知'}`}`);
    }
    return normalizeWorkBuddyCredits(payload);
  } finally {
    reader.dispose();
    try { socket.destroy(); } catch {}
  }
}
