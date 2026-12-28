/** Same-origin HTTP API used by the DSH Client half. */

import { WorkbenchError } from './engine.js';

export const API_PREFIX = '/ai-workbench/api';
const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(response, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': body.length,
    'x-content-type-options': 'nosniff',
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

/**
 * The route handler passed to ctx.webServer.register. It is deliberately
 * separate from the Cordis integration so it can be exercised with node:http
 * in tests.
 */
export function createApiHandler(engine) {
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
