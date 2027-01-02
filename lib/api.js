/** Same-origin HTTP API used by the DSH Client half. */

import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { WorkbenchError, normalizeArtifactPath } from './engine.js';

export const API_PREFIX = '/ai-workbench/api';
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_PREVIEW = 64 * 1024;
const SAFE_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; sandbox",
  'cross-origin-resource-policy': 'same-origin',
};

function sendJson(response, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    ...SAFE_HEADERS,
    'content-length': body.length,
  });
  response.end(body);
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new WorkbenchError('请求内容过大。', 413);
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed;
  } catch {
    throw new WorkbenchError('请求内容不是有效的 JSON 对象。', 400);
  }
}

function checkArtifactRequest(request, url, action) {
  const { origin, host, 'sec-fetch-site': site } = request.headers;
  const protocol = request.socket?.encrypted ? 'https:' : 'http:';
  if ((site && site !== 'same-origin') || (origin && origin !== `${protocol}//${host}`)) {
    throw new WorkbenchError('只接受同源文件请求。', 403);
  }
  for (const key of url.searchParams.keys()) {
    if (action !== 'preview' || !['offset', 'limit'].includes(key) || url.searchParams.getAll(key).length !== 1) {
      throw new WorkbenchError('只允许按产出编号访问文件，禁止传入路径或其他参数。');
    }
  }
  const number = (name, fallback) => {
    const value = url.searchParams.get(name);
    if (value == null) return fallback;
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || (name === 'limit' && !Number(value))) {
      throw new WorkbenchError(`无效的 ${name} 字节参数。`);
    }
    return Number(value);
  };
  return { offset: number('offset', 0), limit: Math.min(MAX_PREVIEW, number('limit', MAX_PREVIEW)) };
}

function checkInside(root, candidate) {
  const rel = path.relative(root, candidate);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new WorkbenchError('产出路径超出工作目录。', 403);
  }
}

async function resolveArtifact(cwd, file) {
  const relative = normalizeArtifactPath(file);
  if (!relative || typeof cwd !== 'string' || !path.isAbsolute(cwd)) throw new WorkbenchError('产出路径无效或越界。', 403);
  const root = await fs.realpath(cwd);
  let candidate = root;
  let stat;
  for (const part of relative.split('/')) {
    candidate = path.resolve(candidate, part);
    checkInside(root, candidate);
    stat = await fs.lstat(candidate);
    if (stat.isSymbolicLink()) throw new WorkbenchError('不能访问符号链接或目录联接。', 403);
  }
  if (!stat.isFile()) throw new WorkbenchError('该产出不是常规文件。', 403);
  const resolved = await fs.realpath(candidate);
  checkInside(root, resolved);
  return { resolved, stat };
}

const runFile = promisify(execFile);
async function openDefault(file) {
  const options = { windowsHide: true, timeout: 10000, shell: false };
  if (process.platform === 'win32') {
    // Only fixed source reaches PowerShell. The path is one literal .NET property,
    // never a command, an expression, a wildcard or an option.
    const exe = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const script = "$ErrorActionPreference='Stop'; $p=New-Object System.Diagnostics.ProcessStartInfo; $p.UseShellExecute=$true; $p.FileName=$env:AIWB_DOCUMENT; [void][System.Diagnostics.Process]::Start($p)";
    await runFile(exe, ['-NoProfile', '-NonInteractive', '-Command', script], {
      ...options, env: { ...process.env, AIWB_DOCUMENT: file },
    });
  } else {
    await runFile(process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open', [file], options);
  }
}

async function readBytes(handle, position, count) {
  const buffer = Buffer.alloc(count);
  const { bytesRead } = await handle.read(buffer, 0, count, position);
  return buffer.subarray(0, bytesRead);
}

// Streaming decode tolerates a split UTF-8 character only at the page boundary.
function decodeText(bytes, partial) {
  if (bytes.includes(0)) return null;
  let controls = 0;
  for (const byte of bytes) if ((byte < 32 && ![9, 10, 13].includes(byte)) || byte === 127) controls++;
  if (controls > bytes.length * 0.1) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes, { stream: partial });
  } catch { return null; }
}

async function artifactRequest(engine, request, response, url, route, opener) {
  const action = route[4];
  const { offset, limit } = checkArtifactRequest(request, url, action);
  if (action === 'open' && Object.keys(await readJsonBody(request)).length) {
    throw new WorkbenchError('打开文件时禁止传入路径或其他参数。');
  }
  let ids;
  try { ids = route.slice(1, 4).map(decodeURIComponent); } catch { throw new WorkbenchError('产出编号编码无效。'); }
  const [workflowId, stepId, artifactId] = ids;
  const workflow = engine.getWorkflow(workflowId);
  const step = workflow.steps.find((item) => item.id === stepId);
  const artifact = step?.artifacts?.find((item) => item.id === artifactId);
  if (!artifact || workflow.id !== workflowId) throw new WorkbenchError('未找到该步骤的文件产出。', 404);
  let handle;
  try {
    const { resolved, stat } = await resolveArtifact(workflow.cwd, artifact.path);
    handle = await fs.open(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const current = await handle.stat();
    if (!current.isFile() || current.dev !== stat.dev || current.ino !== stat.ino) {
      throw new WorkbenchError('文件已被替换，请重新请求。', 403);
    }
    if (action === 'open') {
      // A default association can execute programs and shortcuts.
      if (/\.(exe|com|cmd|bat|msi|msp|scr|ps1|psm1|vbs?|vbe|js[e]?|w[ds]f|wsh|hta|lnk|url|scf|pif|cpl|reg|jar|desktop|command|appref-ms)$/i.test(resolved)
          || (process.platform !== 'win32' && (current.mode & 0o111))) {
        throw new WorkbenchError('出于安全考虑，不能直接打开可执行文件、脚本或快捷方式。', 403);
      }
      try { await opener(resolved); } catch { throw new WorkbenchError('系统默认应用未能打开此文件，请检查文件关联。', 502); }
      return sendJson(response, 200, { ok: true, opened: true });
    }
    const totalBytes = current.size;
    const ceiling = totalBytes > 256 * 1024 ? MAX_PREVIEW : totalBytes;
    if (offset > ceiling || (offset === ceiling && ceiling < totalBytes)) throw new WorkbenchError('偏移量超出可预览范围。');
    const length = Math.min(limit, ceiling - offset);
    const initial = action === 'preview' && offset === 0 ? Math.max(8192, length) : 8192;
    const sample = await readBytes(handle, 0, Math.min(totalBytes, initial));
    const prefix = sample.subarray(0, 8192);
    const binary = decodeText(prefix, prefix.length < totalBytes) === null;
    const meta = { ok: true, path: artifact.path, totalBytes, bytes: totalBytes, mtimeMs: current.mtimeMs,
      binary, kind: binary ? 'binary' : 'text', mime: binary ? 'application/octet-stream' : 'text/plain' };
    if (action === 'meta') return sendJson(response, 200, meta);
    if (binary) return sendJson(response, 415, { ...meta, ok: false, error: '二进制文件不支持文本预览。' });
    const bytes = offset === 0 ? sample.subarray(0, length) : await readBytes(handle, offset, length);
    if ((bytes[0] & 0xc0) === 0x80) throw new WorkbenchError('offset 必须指向 UTF-8 字符起始字节。');
    const text = decodeText(bytes, offset + bytes.length < totalBytes);
    if (text === null) return sendJson(response, 415, { ...meta, ok: false, kind: 'binary', binary: true,
      mime: 'application/octet-stream', error: '该段不是有效的 UTF-8 文本。' });
    const size = Buffer.byteLength(text);
    if (!size && bytes.length) throw new WorkbenchError('limit 太小，无法容纳完整字符。');
    const end = offset + size;
    const truncated = end < totalBytes;
    const nextOffset = end < ceiling && size ? end : null;
    if (request.headers.accept?.startsWith('text/plain')) {
      response.writeHead(200, { ...SAFE_HEADERS, 'content-type': 'text/plain; charset=utf-8',
        'content-length': size, 'x-total-bytes': totalBytes, 'x-truncated': String(truncated), 'x-next-offset': nextOffset ?? '' });
      return response.end(text);
    }
    return sendJson(response, 200, { ...meta, text, offset, truncated, nextOffset });
  } catch (error) {
    if (error instanceof WorkbenchError) throw error;
    if (['ENOENT', 'ENOTDIR'].includes(error?.code)) throw new WorkbenchError('文件或工作目录不存在，可能已删除。', 404);
    throw new WorkbenchError('无法安全访问该文件，请检查路径及读取权限。', 403);
  } finally {
    await handle?.close().catch(() => {});
  }
}

/**
 * The route handler passed to ctx.webServer.register. It is deliberately
 * separate from the Cordis integration so it can be exercised with node:http
 * in tests.
 */
export function createApiHandler(engine, { opener = openDefault } = {}) {
  return async function handleAiWorkbenchApi(request, response, peer) {
    try {
      if (peer?.principal?.kind !== 'owner') {
        sendJson(response, 403, { ok: false, error: '只允许本机 DSH 的所有者访问 AI 工作台。' });
        return;
      }
      const url = new URL(String(request.url ?? '/'), 'http://localhost');
      const pathname = url.pathname.startsWith(API_PREFIX)
        ? url.pathname.slice(API_PREFIX.length) || '/'
        : url.pathname;
      const method = String(request.method ?? 'GET').toUpperCase();

      if (method === 'GET' && pathname === '/state') {
        sendJson(response, 200, engine.getState());
        return;
      }

      const artifactRoute = pathname.match(/^\/workflows\/([^/]+)\/steps\/([^/]+)\/artifacts\/([^/]+)\/(meta|preview|open)$/);
      if (artifactRoute && method === (artifactRoute[4] === 'open' ? 'POST' : 'GET')) {
        await artifactRequest(engine, request, response, url, artifactRoute, opener);
        return;
      }

      const workflowMatch = pathname.match(/^\/workflows\/([^/]+)(?:\/(cancel|resume|retry|deliver))?$/);
      if (workflowMatch) {
        const id = decodeURIComponent(workflowMatch[1]);
        const action = workflowMatch[2];
        if (method === 'GET' && !action) {
          sendJson(response, 200, {
            ok: true,
            workflow: engine.getWorkflow(id),
            now: Date.now(),
            storage: engine.getStorageStatus?.() ?? null,
          });
          return;
        }
        if (method === 'POST' && action === 'cancel') {
          sendJson(response, 200, { ok: true, workflow: engine.cancelWorkflow(id) });
          return;
        }
        if (method === 'POST' && action === 'retry') {
          sendJson(response, 200, { ok: true, workflow: engine.retryWorkflow(id) });
          return;
        }
        if (method === 'POST' && action === 'resume') {
          const body = await readJsonBody(request);
          sendJson(response, 200, { ok: true, workflow: engine.resumeWorkflow(id, { stepOverrides: body.stepOverrides }) });
          return;
        }
        if (method === 'POST' && action === 'deliver') {
          const delivery = await engine.deliverWorkflow(id, { force: true });
          sendJson(response, 200, { ok: true, workflow: engine.getWorkflow(id), delivery });
          return;
        }
        if (method === 'DELETE' && !action) {
          sendJson(response, 200, { ok: true, ...engine.deleteWorkflow(id) });
          return;
        }
      }

      if (method === 'POST' && pathname === '/workflows') {
        const body = await readJsonBody(request);
        // Origin session and permission snapshots come only from the trusted
        // Host tool. A browser request may create a manual workflow, but it
        // cannot impersonate another conversation or inject its own policy.
        const { originSessionId: _origin, permission: _permission, ...manualInput } = body;
        const workflow = engine.createWorkflow(manualInput);
        sendJson(response, 201, { ok: true, workflow });
        return;
      }

      if (method === 'POST' && pathname === '/quotas/refresh') {
        await engine.refreshQuotas(true);
        sendJson(response, 200, {
          ok: true,
          revision: engine.state.revision,
          now: Date.now(),
          providers: engine.providers,
          quotas: engine.state.quotaCache,
          quotaRefreshing: false,
        });
        return;
      }

      sendJson(response, 404, { ok: false, error: '未知的 AI 工作台接口。' });
    } catch (error) {
      const status = error instanceof WorkbenchError ? error.status : 500;
      if (status >= 500) console.warn('[ai-workbench] API error:', error);
      if (!response.headersSent) {
        sendJson(response, status, { ok: false, error: error?.message ?? String(error) });
      } else {
        try { response.end(); } catch {}
      }
    }
  };
}
