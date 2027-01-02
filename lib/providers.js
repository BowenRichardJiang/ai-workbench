/**
 * Local Codex and Antigravity adapters.
 *
 * Everything here talks to the command-line entry points that ship with the
 * installed apps. Codex tasks run through its app-server JSON-RPC session
 * channel (`thread/start` + `turn/start`, the same channel the desktop app
 * uses) so the dispatched task is also visible in the native Codex app;
 * `codex exec` remains available as the legacy headless runner. Antigravity
 * tasks run through its official ACP stdio server (`agy acp --stdio
 * --app-data-dir antigravity`) so dispatched tasks are stored in the desktop
 * app's native session store and visible in the Antigravity app; the legacy
 * `agy --input-format stream-json` runner remains available as
 * `runAntigravityStreamTask`, and `agy usage --json` is used for quota limits.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createWorkBuddySessionId, isWorkBuddySessionId, registerWorkBuddySession } from './workbuddy-sessions.js';

const IS_WINDOWS = process.platform === 'win32';
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKBUDDY_CLOUD_MODEL_HINT = '如需 WorkBuddy 云端模型，请在成员 model 中指定 auto / glm-* 等，并先在 CodeBuddy CLI 的独立配置中完成登录。';

/** Shorten text for a log row. */
export function clipLog(value, max = 220) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const NATIVE_ENV = {
  codex: /^(?:OPENAI|CODEX)_/,
  antigravity: /^(?:GOOGLE|GEMINI|CLOUDSDK|ANTIGRAVITY|AGY)_/,
  workbuddy: /^(?:CODEBUDDY|WORKBUDDY)_/,
};
const CREDENTIAL_ENV = /^AUTH|(?:^|_)(?:API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH|AUTHORIZATION|CREDENTIALS?|PRIVATE_KEY|ACCESS_KEY(?:_ID)?|SECRET_ACCESS_KEY|PAT)(?:_|$)/;
const WORKBUDDY_SESSION_ENV = new Set([
  'CODEBUDDY_AUTH_FILE_PATH',
  'CODEBUDDY_AUTH_SESSION_FILE_DESCRIPTOR',
  'CODEBUDDY_API_KEY_FILE_DESCRIPTOR',
  'CODEBUDDY_AUTH_TOKEN_FILE_DESCRIPTOR',
  'CODEBUDDY_AUTH_SNAPSHOT_PATH',
]);

// Keep original casing (notably Windows Path) and never mutate the parent.
// System utilities have no provider and inherit no provider credentials.
export function sanitizeChildEnv(provider, base = process.env) {
  return Object.fromEntries(Object.entries(base).filter(([key]) => {
    const name = key.toUpperCase();
    if (provider === 'workbuddy' && WORKBUDDY_SESSION_ENV.has(name)) return false;
    return !CREDENTIAL_ENV.test(name) || NATIVE_ENV[provider]?.test(name);
  }));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function redactSecrets(value) {
  return String(value ?? '')
    .replace(/\b(?:Bearer|Basic)\s+[^\s"',;]+/gi, '[redacted]')
    .replace(/\bsk-[\w.-]+/gi, '[redacted]')
    .replace(/(https?:\/\/)[^\s/@]+@/gi, '$1[redacted]@')
    .replace(/(--(?:api[-_]?key|token|secret|password)\s+)(?:"[^"]*"|'[^']*'|\S+)/gi, '$1[redacted]')
    .replace(/((?:api[_-]?key|token|secret|password|authorization)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[redacted]')
    .replace(/[A-Za-z0-9_+-]{32,}={0,2}/g, (match) => (UUID_RE.test(match) ? match : '[redacted]'));
}

const AUTH_FAILURE = /authentication (?:required|failed)|please use \/login|not logged in|unauthori[sz]ed|invalid api key|\b401\b/i;

// Untrusted CLI errors may contain prompts, headers or whole response bodies.
// Only return recognized categories and OS codes, never excerpts of that data.
function diagnostic(context, error) {
  const raw = error?.message ?? error;
  const text = typeof raw === 'string' ? raw : '';
  const code = text.match(/\b(?:EPIPE|ENOENT|EACCES|EPERM|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND)\b/)?.[0];
  let reason = code;
  if (AUTH_FAILURE.test(text)) reason = '需要登录或鉴权失败';
  else if (/quota|rate.?limit|too many requests|\b429\b/i.test(text)) reason = '额度不足或请求受限';
  else if (/permission denied|forbidden|\b403\b/i.test(text)) reason = '权限不足';
  else if (/timed? ?out|超时/i.test(text)) reason = '执行超时';
  return clipLog(redactSecrets(reason ? context + '：' + reason : context), 240);
}

function eventReporter(onEvent) {
  return (event) => {
    if (!onEvent) return;
    try {
      const result = onEvent({ ...event, text: clipLog(redactSecrets(event.text), 240) });
      result?.catch?.(() => {});
    } catch {} // A progress listener cannot interrupt the CLI or timeout handling.
  };
}

/** Kill a child and everything it started. */
export function killChildTree(child) {
  if (!child || child.pid == null) return;
  const pid = child.pid;
  if (IS_WINDOWS) {
    try {
      // Wait for taskkill: the parent must still exist while its tree is found.
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        env: sanitizeChildEnv(),
        windowsHide: true,
        stdio: 'ignore',
        timeout: 5000,
      });
    } catch {}
    try {
      if (child.exitCode === null && child.signalCode === null) child.kill();
    } catch {}
    return;
  }
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch {}
  }
  const force = setTimeout(() => {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
    }
  }, 1200);
  force.unref?.();
}

function isFile(file) {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

function findOnPath(fileNames) {
  const dirs = String(process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of fileNames) {
      const candidate = path.join(dir, name);
      if (isFile(candidate)) return candidate;
    }
  }
  return null;
}

function envCandidate(name) {
  const value = process.env[name];
  return value && isFile(value) ? value : null;
}

function runCapture(exe, args, { cwd = os.homedir(), timeoutMs = 15000, maxBytes = 2 * 1024 * 1024, provider, env, spawnImpl = spawn } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(exe, args, {
        cwd,
        windowsHide: true,
        detached: !IS_WINDOWS,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: sanitizeChildEnv(provider, env),
      });
    } catch (error) {
      resolve({ code: null, stdout: '', stderr: '', error: diagnostic('启动失败', error), timedOut: false });
      return;
    }
    let stdout = '';
    let stderr = '';
    let done = false;
    let timedOut = false;
    const finish = (code, error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr, error: error ?? null, timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killChildTree(child);
      finish(null, '命令执行超时');
    }, timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (stdout.length > maxBytes) stdout = stdout.slice(-maxBytes);
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (stderr.length > maxBytes) stderr = stderr.slice(-maxBytes);
    });
    child.on('error', (error) => finish(null, diagnostic('进程错误', error)));
    child.on('close', (code) => {
      if (timedOut) return;
      finish(code, code === 0 ? null : `退出码 ${code}`);
    });
  });
}

async function findCodex() {
  const explicit = envCandidate('CODEX_EXE');
  if (explicit) return explicit;
  const fromPath = findOnPath(IS_WINDOWS ? ['codex.exe'] : ['codex']);
  if (fromPath) return fromPath;

  if (IS_WINDOWS) {
    // The Codex desktop app is a Windows Store package. Its CLI lives inside
    // the app package's resources directory and is not added to PATH.
    const query = await runCapture('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      "$p = Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1; if ($p) { Join-Path $p.InstallLocation 'app\\resources\\codex.exe' }",
    ], { timeoutMs: 12000 });
    const candidate = query.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (candidate && isFile(candidate)) return candidate;
  }
  return null;
}

async function findAgy() {
  const explicit = envCandidate('AGY_EXE');
  if (explicit) return explicit;
  const fromPath = findOnPath(IS_WINDOWS ? ['agy.exe'] : ['agy']);
  if (fromPath) return fromPath;

  if (IS_WINDOWS) {
    const local = process.env.LOCALAPPDATA;
    if (local) {
      for (const candidate of [
        path.join(local, 'agy', 'bin', 'agy.exe'),
        path.join(local, 'Antigravity', 'agy.exe'),
        path.join(local, 'Programs', 'Antigravity', 'agy.exe'),
      ]) {
        if (isFile(candidate)) return candidate;
      }
    }
  }
  return null;
}

function workBuddyCliFromPath(candidate) {
  if (!candidate) return null;
  let stat;
  try { stat = fs.statSync(candidate); } catch { return null; }
  if (stat.isDirectory()) {
    for (const relative of [
      path.join('cli', 'bin', 'codebuddy'),
      path.join('cli', 'dist', 'codebuddy-lite-wb.mjs'),
      path.join('resources', 'app.asar.unpacked', 'cli', 'bin', 'codebuddy'),
      path.join('resources', 'app.asar.unpacked', 'cli', 'dist', 'codebuddy-lite-wb.mjs'),
    ]) {
      const nested = path.join(candidate, relative);
      if (isFile(nested)) return nested;
    }
    return null;
  }
  return stat.isFile() ? candidate : null;
}

/** Locate WorkBuddy desktop's bundled agent CLI (or an explicit override). */
function findWorkBuddyCli() {
  const explicit = envCandidate('WORKBUDDY_CLI') || envCandidate('WORKBUDDY_EXE');
  if (explicit) {
    const resolved = workBuddyCliFromPath(explicit);
    if (resolved) return resolved;
  }
  const candidates = [];
  if (IS_WINDOWS) {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const root = path.join(local, 'Programs', 'WorkBuddy');
    const versionsDir = path.join(root, 'versions');
    let versions = [];
    try {
      versions = fs.readdirSync(versionsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    } catch {}
    for (const version of versions) {
      const base = path.join(versionsDir, version, 'resources', 'app.asar.unpacked', 'cli');
      candidates.push(path.join(base, 'bin', 'codebuddy'), path.join(base, 'dist', 'codebuddy-lite-wb.mjs'));
    }
    candidates.push(path.join(root, 'resources', 'app.asar.unpacked', 'cli', 'bin', 'codebuddy'));
  } else {
    for (const base of [
      '/Applications/WorkBuddy.app/Contents/Resources/app.asar.unpacked/cli',
      path.join(os.homedir(), '.workbuddy', 'cli'),
      path.join(os.homedir(), 'Applications', 'WorkBuddy.app', 'Contents', 'Resources', 'app.asar.unpacked', 'cli'),
    ]) {
      candidates.push(path.join(base, 'bin', 'codebuddy'), path.join(base, 'dist', 'codebuddy-lite-wb.mjs'));
    }
  }
  return candidates.find(isFile) ?? null;
}

function findWorkBuddyNode() {
  const explicit = envCandidate('WORKBUDDY_NODE_EXE');
  if (explicit) return explicit;
  if (!IS_WINDOWS) return null;
  const versionsDir = path.join(os.homedir(), '.workbuddy', 'binaries', 'node', 'versions');
  let versions = [];
  try {
    versions = fs.readdirSync(versionsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  } catch {}
  for (const version of versions) {
    const candidate = path.join(versionsDir, version, 'node.exe');
    if (isFile(candidate)) return candidate;
  }
  return null;
}

function workBuddyDesktopVersion(cliPath) {
  const match = String(cliPath ?? '').match(/[\\/]versions[\\/]([^\\/]+)[\\/]/i);
  return match?.[1] ?? null;
}

/** Read model ids/names only; API keys stay on disk and are consumed by WorkBuddy itself. */
function readWorkBuddyLocalModels(configDir) {
  let entries;
  try {
    entries = JSON.parse(fs.readFileSync(path.join(configDir, 'models.json'), 'utf8'));
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((entry) => entry && typeof entry.id === 'string' && entry.id.trim() && entry.supportsToolCall !== false)
    .map((entry) => {
      const id = entry.id.trim();
      const model = id.startsWith('custom-local:') ? id : `custom-local:${id}`;
      return {
        id,
        model,
        name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : id,
        vendor: typeof entry.vendor === 'string' && entry.vendor.trim() ? entry.vendor.trim() : null,
      };
    });
}

async function describeWorkBuddy() {
  const cliPath = findWorkBuddyCli();
  if (!cliPath) {
    return {
      available: false,
      exe: null,
      nodeExe: null,
      cliPath: null,
      version: null,
      desktopVersion: null,
      configDir: process.env.WORKBUDDY_CONFIG_DIR?.trim() || path.join(os.homedir(), '.workbuddy'),
      localModels: [],
      defaultModel: null,
      defaultModelName: null,
      error: '未找到 WorkBuddy。请安装 WorkBuddy 桌面版，或在环境变量 WORKBUDDY_CLI 中指定其内置 codebuddy 启动器。',
    };
  }
  const configDir = process.env.WORKBUDDY_CONFIG_DIR?.trim() || path.join(os.homedir(), '.workbuddy');
  const nodeExe = findWorkBuddyNode() || process.execPath;
  const env = {
    ...process.env,
    ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
    CODEBUDDY_FORCE_LITE_WB_BUNDLE: '1',
    CODEBUDDY_FORCE_HEADLESS_BUNDLE: '1',
  };
  const result = await runCapture(nodeExe, [cliPath, '--version'], { timeoutMs: 12000, provider: 'workbuddy', env });
  const ok = result.code === 0 && !result.error && !result.timedOut;
  const localModels = readWorkBuddyLocalModels(configDir);
  return {
    available: ok,
    exe: nodeExe,
    nodeExe,
    cliPath,
    version: parseVersion(`${result.stdout}\n${result.stderr}`),
    desktopVersion: workBuddyDesktopVersion(cliPath),
    configDir,
    localModels,
    defaultModel: localModels[0]?.model ?? null,
    defaultModelName: localModels[0]?.name ?? null,
    error: ok ? null : `无法执行 WorkBuddy CLI --version：${result.error ?? `退出码 ${result.code ?? '未知'}`}`,
  };
}

function parseVersion(stdout) {
  const match = redactSecrets(stdout).match(/\d+\.\d+(?:[.-][0-9A-Za-z.-]+)?/);
  return match?.[0] ?? null;
}

async function describeProvider(provider, exe, missingMessage) {
  if (!exe) return { available: false, exe: null, version: null, error: missingMessage };
  const result = await runCapture(exe, ['--version'], { timeoutMs: 10000, provider });
  const ok = result.code === 0 && !result.error && !result.timedOut;
  return {
    available: ok,
    exe,
    version: parseVersion(`${result.stdout}\n${result.stderr}`),
    error: ok ? null : `无法执行 --version：${result.error ?? `退出码 ${result.code ?? '未知'}`}`,
  };
}

/** Locate every local executor and ask each for its version. */
export async function detectProviders() {
  const [codexExe, agyExe] = await Promise.all([findCodex(), findAgy()]);
  const [codex, antigravity, workbuddy] = await Promise.all([
    describeProvider('codex', codexExe, '未找到 Codex。可在环境变量 CODEX_EXE 中指定 codex.exe 的完整路径。'),
    describeProvider('antigravity', agyExe, '未找到 Antigravity CLI（agy）。请先运行官方 Antigravity CLI 安装脚本；也可以设置环境变量 AGY_EXE。'),
    describeWorkBuddy(),
  ]);
  return { codex, antigravity, workbuddy };
}

function remainingPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
}

function codexWindowLabel(minutes) {
  if (minutes === 300) return '5 小时额度';
  if (minutes === 10080) return '每周额度';
  if (Number.isFinite(minutes) && minutes >= 40000 && minutes <= 45000) return '每月额度';
  if (Number.isFinite(minutes) && minutes % 1440 === 0) return `${minutes / 1440} 天额度`;
  if (Number.isFinite(minutes) && minutes % 60 === 0) return `${minutes / 60} 小时额度`;
  if (Number.isFinite(minutes) && minutes > 0) return `${minutes} 分钟额度`;
  return '额度窗口';
}

function normalizeCodexQuota(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('Codex 没有返回额度信息');
  const byId = payload.rateLimitsByLimitId && Object.keys(payload.rateLimitsByLimitId).length > 0
    ? payload.rateLimitsByLimitId
    : (payload.rateLimits ? { codex: payload.rateLimits } : {});
  const groups = [];
  for (const [limitId, snapshot] of Object.entries(byId)) {
    if (!snapshot) continue;
    const windows = [];
    for (const [slot, fallbackLabel] of [['primary', '主额度'], ['secondary', '次额度']]) {
      const window = snapshot[slot];
      if (!window || typeof window.usedPercent !== 'number') continue;
      windows.push({
        id: `${limitId}:${slot}`,
        label: codexWindowLabel(window.windowDurationMins) || fallbackLabel,
        windowMinutes: window.windowDurationMins ?? null,
        remainingPercent: remainingPercent(100 - window.usedPercent),
        resetAt: window.resetsAt ? window.resetsAt * 1000 : null,
      });
    }
    if (windows.length === 0) continue;
    groups.push({
      id: limitId,
      name: snapshot.limitName || (limitId === 'codex' ? 'Codex' : limitId),
      planType: snapshot.planType ?? null,
      windows,
    });
  }
  if (groups.length === 0) throw new Error('Codex 返回中没有可识别的额度窗口');
  const primary = payload.rateLimitsByLimitId?.codex ?? payload.rateLimits
    ?? Object.values(payload.rateLimitsByLimitId ?? {})[0] ?? null;
  const credits = payload.rateLimitResetCredits;
  return {
    planType: primary?.planType ?? null,
    groups,
    ordinaryUsageAllowed: typeof payload.ordinaryUsageAllowed === 'boolean' ? payload.ordinaryUsageAllowed : null,
    resetCredits: credits && typeof credits.availableCount === 'number'
      ? { availableCount: credits.availableCount }
      : null,
  };
}

/** Read Codex account windows through the local app-server JSON-RPC endpoint. */
export function fetchCodexQuota(provider, { spawnImpl = spawn, killImpl = killChildTree } = {}) {
  if (!provider?.available || !provider.exe) {
    return Promise.reject(new Error(diagnostic('Codex 不可用', provider?.error)));
  }
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawnImpl(provider.exe, ['app-server'], {
        cwd: os.tmpdir(),
        windowsHide: true,
        detached: !IS_WINDOWS,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: sanitizeChildEnv('codex'),
      });
    } catch (error) {
      reject(new Error(diagnostic('无法启动 Codex', error)));
      return;
    }
    let settled = false;
    let timer;
    let lines = null;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { lines?.close(); } catch {}
      try { child.stdin.end(); } catch {}
      killImpl(child);
      if (error) reject(error); else resolve(value);
    };
    timer = setTimeout(() => finish(new Error('读取 Codex 额度超时（20 秒）')), 20000);
    child.on('error', (error) => finish(new Error(diagnostic('无法启动 Codex', error))));
    const inputFailed = (error) => finish(new Error(diagnostic('Codex 额度查询的输入流失败', error)));
    child.stdin.on('error', inputFailed);
    child.stderr.resume();
    const send = (message) => {
      if (settled || child.stdin.destroyed || !child.stdin.writable) return;
      try { child.stdin.write(`${JSON.stringify(message)}\n`); } catch (error) { inputFailed(error); }
    };
    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message?.id === 1) {
        if (message.error) {
          finish(new Error(diagnostic('Codex app-server 初始化失败', message.error)));
          return;
        }
        send({ method: 'initialized', params: {} });
        send({ method: 'account/rateLimits/read', id: 2, params: {} });
      } else if (message?.id === 2) {
        if (message.error) {
          finish(new Error(diagnostic('读取 Codex 额度失败', message.error)));
          return;
        }
        try {
          finish(null, normalizeCodexQuota(message.result));
        } catch (error) {
          finish(error);
        }
      }
    });
    child.on('close', (code) => {
      if (!settled) {
        finish(new Error(`Codex 额度进程提前退出（退出码 ${code ?? '未知'}）`));
      }
    });
    send({
      method: 'initialize',
      id: 1,
      params: {
        clientInfo: { name: 'dsh-ai-workbench', title: 'DSH AI Workbench', version: '1.2.0' },
        capabilities: { experimentalApi: true },
      },
    });
  });
}

/** Antigravity groups for third-party Claude/GPT models are intentionally hidden. */
export function isRetiredAntigravityGroup(groupName) {
  return /claude|gpt/i.test(String(groupName ?? ''));
}

/** Read Antigravity's grouped model limits through the official `agy usage --json` command. */
export async function fetchAntigravityQuota(provider, { spawnImpl = spawn } = {}) {
  if (!provider?.available || !provider.exe) throw new Error(diagnostic('Antigravity CLI 不可用', provider?.error));
  const result = await runCapture(provider.exe, ['usage', '--json'], { timeoutMs: 25000, provider: 'antigravity', spawnImpl });
  if (result.error) {
    throw new Error(diagnostic(`读取 Antigravity 额度失败：${result.error}`, result.stderr));
  }
  let payload;
  const start = result.stdout.indexOf('{');
  const end = result.stdout.lastIndexOf('}');
  try {
    payload = JSON.parse(result.stdout.slice(start, end + 1));
  } catch {
    throw new Error('无法解析 agy usage 的输出');
  }
  if (payload.status && payload.status !== 'SUCCESS') {
    throw new Error(diagnostic('Antigravity 额度查询失败', payload.error || payload.status));
  }
  const groups = payload.command?.data?.groups;
  if (!Array.isArray(groups)) {
    throw new Error(diagnostic('agy usage 未返回额度分组', payload.error));
  }
  const normalized = [];
  for (const group of groups) {
    // The workbench only covers Antigravity's Gemini models. Do not surface the
    // separate Claude/GPT windows in cached data, tool output, or the UI.
    if (isRetiredAntigravityGroup(group?.name)) continue;
    const windows = [];
    for (const bucket of group.buckets ?? []) {
      if (typeof bucket.remaining_fraction !== 'number') continue;
      const resetMs = bucket.reset_time ? Date.parse(bucket.reset_time) : NaN;
      const label = bucket.window === 'weekly'
        ? '每周额度'
        : bucket.window === '5h'
          ? '5 小时额度'
          : (bucket.name || bucket.id || '额度窗口');
      windows.push({
        id: bucket.id || `${group.name}:${label}`,
        label,
        windowMinutes: bucket.window === 'weekly' ? 10080 : bucket.window === '5h' ? 300 : null,
        remainingPercent: remainingPercent(bucket.remaining_fraction * 100),
        resetAt: Number.isFinite(resetMs) ? resetMs : null,
      });
    }
    if (windows.length > 0) normalized.push({ id: group.name, name: group.name, windows });
  }
  if (normalized.length === 0) throw new Error('Antigravity 当前计划没有可显示的 Gemini 额度窗口');
  return { groups: normalized };
}

function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const n = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  return {
    inputTokens: n(usage.input_tokens),
    outputTokens: n(usage.output_tokens),
    cachedInputTokens: n(usage.cached_input_tokens ?? usage.cache_read_tokens),
    reasoningTokens: n(usage.reasoning_output_tokens ?? usage.thinking_tokens),
    totalTokens: n(usage.total_tokens),
  };
}

function taskFailure(error, text, usage, model) {
  return { status: 'failed', error: clipLog(redactSecrets(error), 240), text: redactSecrets(text), usage, model };
}

const SUBAGENT_STATUSES = new Set(['starting', 'running', 'waiting', 'completed', 'failed', 'cancelled', 'unknown']);

function cleanSubagentField(value, max) {
  if (typeof value !== 'string') return null;
  const stripped = value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
  const cleaned = clipLog(redactSecrets(stripped), max);
  return cleaned || null;
}

function buildAgySubagentDetail(logUri) {
  if (typeof logUri !== 'string' || !logUri.trim() || /[\x00-\x1f\x7f]/.test(logUri)) return null;
  const uri = clipLog(redactSecrets(logUri), 1024);
  if (!uri) return null;
  return { kind: 'antigravity-transcript', uri, available: true };
}

function emitSubagent(emit, {
  key,
  name,
  role = null,
  status,
  text,
  nativeId = null,
  promptPreview = null,
  tool = null,
  durationMs = null,
  detail = null,
}) {
  if (typeof key !== 'string' || !key.trim()) return;
  const safeStatus = SUBAGENT_STATUSES.has(status) ? status : 'unknown';
  const safeRole = cleanSubagentField(role, 120);
  const safeName = cleanSubagentField(name, 120) ?? safeRole ?? '子代理';
  const safeNativeId = cleanSubagentField(nativeId, 128);
  const safePromptPreview = cleanSubagentField(promptPreview, 300);
  const safeTool = cleanSubagentField(tool, 120);
  const event = {
    kind: 'subagent',
    key: key.trim(),
    name: safeName,
    role: safeRole,
    status: safeStatus,
    text,
  };
  if (safeNativeId) event.nativeId = safeNativeId;
  if (safePromptPreview) event.promptPreview = safePromptPreview;
  if (safeTool) event.tool = safeTool;
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0) {
    event.durationMs = Math.round(durationMs);
  }
  if (detail && typeof detail === 'object' && typeof detail.uri === 'string' && detail.uri) {
    event.detail = detail;
  }
  emit(event);
}

function agySubagentMatches(tracked, explicitRole, typeName, promptPreview) {
  if (tracked.explicitRole && explicitRole && tracked.explicitRole !== explicitRole) return false;
  if (!tracked.explicitRole && !explicitRole && tracked.typeName && typeName && tracked.typeName !== typeName) return false;
  if (tracked.promptPreview && promptPreview && tracked.promptPreview !== promptPreview) return false;
  return true;
}

function findMatchingAgySubagent(trackedList, index, explicitRole, typeName, promptPreview, matchedInBatch) {
  const byIndex = trackedList.find((item) => item.index === index && !matchedInBatch.has(item.key));
  if (byIndex && agySubagentMatches(byIndex, explicitRole, typeName, promptPreview)) return byIndex;
  const exact = trackedList.find((item) => (
    !matchedInBatch.has(item.key)
    && !item.emittedDone
    && (
      (explicitRole && item.explicitRole === explicitRole)
      || (promptPreview && item.promptPreview === promptPreview)
      || (!explicitRole && !item.explicitRole && typeName && item.typeName === typeName)
    )
    && agySubagentMatches(item, explicitRole, typeName, promptPreview)
  ));
  return exact ?? null;
}

// These are observations of CLI events, not filesystem verification.
function reportArtifact(emit, file, changeType, status) {
  if (typeof file !== 'string' || !file.trim() || /[\x00-\x1f]/.test(file)) return;
  const path = file.trim();
  const label = status === 'completed' ? '文件变更' : '文件操作请求';
  emit({ kind: 'artifact', path, changeType, status, text: `${label}（${changeType}）：${path}` });
}

// Best effort: only named write/edit tools with an explicit path argument.
// Do not infer files from commands, patch bodies, or arbitrary string values.
function reportToolArtifact(emit, name, args, seen, id) {
  if (typeof name !== 'string') return;
  const tool = name.toLowerCase().replace(/[_-]/g, '');
  let changeType;
  if (['write', 'writefile', 'writetofile', 'createfile'].includes(tool)) changeType = 'write';
  else if (['edit', 'editfile', 'multiedit', 'replacefilecontent', 'multireplacefilecontent'].includes(tool)) changeType = 'edit';
  else return;
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch { return; }
  }
  if (!args || typeof args !== 'object') return;
  const file = args.TargetFile ?? args.target_file ?? args.targetFile ?? args.file_path ?? args.filePath ?? args.FilePath ?? args.path ?? args.Path;
  if (typeof file !== 'string' || !file.trim()) return;
  const key = `artifact:${id}:${changeType}:${file}`;
  if (seen.has(key)) return;
  seen.add(key);
  reportArtifact(emit, file, changeType, 'requested');
}

function describeCodexCommand(item) {
  const command = Array.isArray(item.command) ? item.command.join(' ') : (item.command ?? '');
  return clipLog(redactSecrets(command || '命令'), 170);
}

function summarizeCodexItem(item) {
  switch (item?.type) {
    case 'command_execution':
      return { started: `正在运行命令：${describeCodexCommand(item)}`, completed: `命令结束${typeof item.exit_code === 'number' ? `（退出码 ${item.exit_code}）` : ''}：${describeCodexCommand(item)}` };
    case 'file_change': {
      if (item.status && item.status !== 'completed') {
        return { started: '准备修改文件', completed: '文件修改未完成' };
      }
      const paths = Array.isArray(item.changes)
        ? item.changes.map((change) => change?.path).filter((file) => typeof file === 'string' && file.trim())
        : [];
      const suffix = paths.length ? `：${paths.slice(0, 4).join('、')}${paths.length > 4 ? ' 等' : ''}` : '';
      return { started: '准备修改文件', completed: `文件修改完成${suffix}` };
    }
    case 'mcp_tool_call':
      return { started: `调用工具 ${item.server ?? ''}/${item.tool ?? ''}`, completed: `工具调用结束：${item.tool ?? 'MCP 工具'}` };
    case 'web_search':
      return { started: `搜索：${clipLog(redactSecrets(item.query), 150)}`, completed: `搜索完成：${clipLog(redactSecrets(item.query), 150)}` };
    case 'todo_list':
      return { started: null, completed: null };
    default:
      return { started: null, completed: item?.type ? `活动完成：${item.type}` : null };
  }
}

/**
 * Legacy headless Codex runner. The prompt goes over stdin so any Unicode or
 * long prompt stays out of Windows command-line quoting.
 *
 * Threads created by `codex exec` are stored with source `exec`; the Codex
 * desktop app filters those out of its conversation list. It is kept for
 * older CLIs and tests, while the workbench uses `runCodexTask` (app-server).
 */
export function codexTaskArgs({ cwd, permission, model = null, effort = null }) {
  const sandbox = ['read-only', 'workspace-write', 'danger-full-access'].includes(permission?.sandbox)
    ? permission.sandbox
    : 'workspace-write';
  // DSH approval=never maps directly to Codex's never. In non-interactive exec
  // there is no UI to relay an ask; on-request is the closest fail-closed mode
  // (Codex can refuse instead of silently escalating).
  const approval = permission?.approval === 'never' ? 'never' : 'on-request';
  const args = [
    'exec', '--json', '--skip-git-repo-check', '--color', 'never',
    '--sandbox', sandbox,
    '--config', `approval_policy="${approval}"`,
  ];
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  args.push('-C', cwd, '-');
  return args;
}

export function runCodexExecTask({
  provider,
  cwd,
  prompt,
  timeoutMs,
  permission,
  signal,
  model = null,
  effort = null,
  onEvent,
  onSpawn,
  spawnImpl = spawn,
  killImpl = killChildTree,
  forceSettleMs = 2500,
}) {
  if (!provider?.available || !provider.exe) return Promise.reject(new Error(diagnostic('Codex 不可用', provider?.error)));
  const emit = eventReporter(onEvent);
  return new Promise((resolve) => {
    const args = codexTaskArgs({ cwd, permission, model, effort });
    let child;
    try {
      child = spawnImpl(provider.exe, args, { cwd, windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env: sanitizeChildEnv('codex') });
    } catch (error) {
      resolve(taskFailure(diagnostic('无法启动 Codex', error), '', null));
      return;
    }
    onSpawn?.(child);
    let settled = false;
    let legacyAnswer = '';
    let partialAnswer = '';
    let finalAnswer = '';
    let sawCommentary = false;
    let usage = null;
    let actualModel = null;
    let failure = null;
    let timedOut = false;
    let aborted = false;
    let sawTurnCompleted = false;
    let timer;
    let forceSettleTimer = null;
    let lines = null;
    let abortHandler = null;
    child.stdin.on('error', () => {});
    child.stderr.resume();
    const done = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(forceSettleTimer);
      if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
      try { lines?.close(); } catch {}
      const text = finalAnswer || partialAnswer || legacyAnswer;
      let error = failure;
      if (aborted) error = 'Codex 任务已取消';
      else if (timedOut) error = 'Codex 执行超时';
      else if (!failure && code !== 0) error = `Codex 退出（退出码 ${code ?? '未知'}）`;
      else if (!failure && !sawTurnCompleted) error = 'Codex 已退出但没有返回完整的回合结束事件';
      else if (!failure && !text.trim()) {
        error = sawCommentary ? 'Codex 仅返回了进度（commentary），没有有效的最终答复' : 'Codex 已退出但没有返回有效文本结果';
      }
      if (error && !failure && !timedOut && !aborted) emit({ kind: 'error', text: error });
      resolve(error ? taskFailure(error, text, normalizeUsage(usage), actualModel)
        : { status: 'success', text, usage: normalizeUsage(usage), model: actualModel });
    };
    timer = setTimeout(() => {
      timedOut = true;
      emit({ kind: 'error', text: '执行超时，正在停止 Codex' });
      killImpl(child);
      forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
    }, timeoutMs);
    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (!event || typeof event !== 'object') return;
      const model = event.model ?? event.thread?.model ?? event.thread_model;
      if (typeof model === 'string' && model.trim()) actualModel = model.trim();
      if (event.type === 'thread.started') {
        emit({ kind: 'system', text: `Codex 会话已创建${event.thread_id ? `：${String(event.thread_id).slice(0, 8)}…` : ''}` });
      } else if (event.type === 'turn.started') {
        emit({ kind: 'system', text: 'Codex 开始执行' });
      } else if (event.type === 'item.started' || event.type === 'item.completed') {
        const item = event.item ?? {};
        const completed = event.type === 'item.completed';
        if (item.type === 'agent_message') {
          const text = typeof item.text === 'string' ? item.text : '';
          if (!completed || !text.trim()) return;
          if (item.phase === 'final_answer') finalAnswer = text;
          else if (item.phase === 'partial_answer') partialAnswer = text;
          else if (item.phase == null) legacyAnswer = text;
          else if (item.phase === 'commentary') {
            sawCommentary = true;
            emit({ kind: 'assistant', text: 'Codex 更新了执行进度…' });
          }
          return;
        }
        if (item.type === 'reasoning') {
          emit({ kind: 'reasoning', text: completed ? 'Codex 完成了一轮思考' : 'Codex 正在思考…' });
          return;
        }
        if (item.type === 'collab_tool_call') {
          if (item.tool === 'spawn_agent') {
            const ids = Array.isArray(item.receiver_thread_ids) ? item.receiver_thread_ids : [];
            const seenIds = new Set();
            const promptPreview = cleanSubagentField(item.prompt, 300);
            const role = cleanSubagentField(item.role, 120);
            for (const rawId of ids) {
              const nativeId = cleanSubagentField(rawId, 128);
              if (!nativeId || seenIds.has(nativeId)) continue;
              seenIds.add(nativeId);
              const shortId = nativeId.slice(0, 8);
              emitSubagent(emit, {
                key: `codex:${nativeId}`,
                name: `Codex 子代理 ${shortId}`,
                role,
                status: completed ? 'running' : 'starting',
                text: completed ? `Codex 子代理已启动（${shortId}…）` : `正在启动 Codex 子代理（${shortId}…）`,
                nativeId,
                promptPreview,
                tool: 'spawn_agent',
              });
            }
            return;
          }
          if (item.tool === 'wait') {
            if (!completed) emit({ kind: 'tool', text: '正在等待子代理' });
            return;
          }
          return;
        }
        if (item.type === 'file_change' && completed && Array.isArray(item.changes)
          && (item.status == null || item.status === 'completed')) {
          for (const change of item.changes) {
            const type = change?.kind?.type ?? change?.kind ?? change?.type ?? change?.change_type;
            reportArtifact(emit, change?.path, ['add', 'update', 'delete'].includes(type) ? type : 'unknown', 'completed');
          }
        }
        const summary = summarizeCodexItem(item);
        const text = event.type === 'item.started' ? summary.started : summary.completed;
        if (text) emit({ kind: 'tool', text });
      } else if (event.type === 'turn.completed') {
        sawTurnCompleted = true;
        usage = event.usage ?? null;
        emit({ kind: 'system', text: 'Codex 回合完成' });
      } else if (event.type === 'turn.failed') {
        failure = diagnostic('Codex 执行失败', event.error);
        emit({ kind: 'error', text: failure });
      } else if (event.type === 'error') {
        failure = diagnostic('Codex 执行错误', event.message || event.error);
        emit({ kind: 'error', text: failure });
      }
    });
    child.on('error', (error) => {
      failure = diagnostic('Codex 进程错误', error);
      done(null);
    });
    child.on('close', (code) => done(code));
    if (signal) {
      abortHandler = () => {
        if (settled) return;
        aborted = true;
        killImpl(child);
        forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
      };
      if (signal.aborted) abortHandler();
      else signal.addEventListener('abort', abortHandler, { once: true });
    }
    try { child.stdin.end(prompt, 'utf8'); } catch {}
  });
}

/** Run the desktop app's own session channel (`codex app-server`). */
export function codexAppServerArgs() {
  return ['app-server'];
}

const CODEX_APP_SERVER_CLIENT = {
  name: 'dsh-ai-workbench',
  title: 'DSH AI Workbench',
  version: '1.4.0',
};

function normalizeCodexTokenUsage(tokenUsage) {
  const total = tokenUsage?.total;
  if (!total || typeof total !== 'object') return null;
  return {
    input_tokens: total.inputTokens,
    output_tokens: total.outputTokens,
    cached_input_tokens: total.cachedInputTokens,
    reasoning_output_tokens: total.reasoningOutputTokens,
    total_tokens: total.totalTokens,
  };
}

function mapCollabAgentStatus(status) {
  switch (status) {
    case 'completed': return 'completed';
    case 'errored': return 'failed';
    case 'notFound': return 'failed';
    case 'interrupted':
    case 'shutdown': return 'cancelled';
    // pendingInit/running are reported by the spawnAgent item itself.
    default: return null;
  }
}

/**
 * Run one Codex task through the Codex desktop app's own app-server channel.
 *
 * `codex exec` records its threads with source `exec`, which the desktop app
 * filters out of its conversation list. `thread/start` + `turn/start` create a
 * regular interactive (`vscode`) thread in the shared ~/.codex store instead,
 * so the dispatched task and its transcript are visible in the native Codex
 * app. The task still streams progress, usage, artifacts and subagent events
 * back to the workbench.
 */
export function runCodexTask({
  provider,
  cwd,
  prompt,
  timeoutMs,
  permission,
  signal,
  model = null,
  effort = null,
  onEvent,
  onSpawn,
  spawnImpl = spawn,
  killImpl = killChildTree,
  forceSettleMs = 2500,
}) {
  if (!provider?.available || !provider.exe) return Promise.reject(new Error(diagnostic('Codex 不可用', provider?.error)));
  const emit = eventReporter(onEvent);
  const sandbox = ['read-only', 'workspace-write', 'danger-full-access'].includes(permission?.sandbox)
    ? permission.sandbox
    : 'workspace-write';
  // In headless exec there is no UI to relay an ask; on-request keeps the same
  // fail-closed contract here: approval prompts are declined automatically.
  const approvalPolicy = permission?.approval === 'never' ? 'never' : 'on-request';
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(provider.exe, codexAppServerArgs(), {
        cwd, windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env: sanitizeChildEnv('codex'),
      });
    } catch (error) {
      resolve(taskFailure(diagnostic('无法启动 Codex', error), '', null));
      return;
    }
    onSpawn?.(child);
    let settled = false;
    let nextId = 0;
    let threadId = null;
    let turnId = null;
    let finalAnswer = '';
    let partialAnswer = '';
    let legacyAnswer = '';
    let sawCommentary = false;
    let sawTurnCompleted = false;
    let lastErrorNotification = null;
    let usage = null;
    let actualModel = null;
    let failure = null;
    let timedOut = false;
    let aborted = false;
    let timer;
    let graceTimer = null;
    let forceSettleTimer = null;
    let lines = null;
    let abortHandler = null;
    const pending = new Map();
    const seenAgentMessages = new Set();
    const settledError = new Error('Codex 任务已结束');

    child.stdin.on('error', () => {});
    child.stderr.resume();

    const send = (message) => {
      if (settled || child.stdin.destroyed || !child.stdin.writable) return false;
      try { child.stdin.write(`${JSON.stringify(message)}\n`); return true; } catch { return false; }
    };

    const request = (method, params) => new Promise((resolveRequest, rejectRequest) => {
      const id = ++nextId;
      pending.set(id, { resolve: resolveRequest, reject: rejectRequest });
      if (!send({ id, method, params })) {
        pending.delete(id);
        rejectRequest(new Error(`无法写入 Codex app-server 输入流（${method}）`));
      }
    });

    const finish = (code, { kill = true } = {}) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(graceTimer);
      clearTimeout(forceSettleTimer);
      if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
      for (const entry of pending.values()) entry.reject(settledError);
      pending.clear();
      try { lines?.close(); } catch {}
      try { child.stdin.end(); } catch {}
      if (kill) {
        try { killImpl(child); } catch {}
      }
      const text = finalAnswer || partialAnswer || legacyAnswer;
      const normalizedUsage = normalizeUsage(usage);
      let error = failure;
      let reported = Boolean(failure);
      if (aborted) {
        error = 'Codex 任务已取消';
        reported = true;
      } else if (timedOut) {
        error = 'Codex 执行超时';
        reported = true;
      } else if (!failure && !sawTurnCompleted) {
        error = lastErrorNotification
          ?? `Codex 已退出但没有返回完整的回合结束事件${code == null ? '' : `（退出码 ${code}）`}`;
        reported = Boolean(lastErrorNotification);
      } else if (!failure && !text.trim()) {
        error = sawCommentary ? 'Codex 仅返回了进度（commentary），没有有效的最终答复' : 'Codex 已退出但没有返回有效文本结果';
      }
      if (error && !reported) emit({ kind: 'error', text: error });
      resolve(error ? taskFailure(error, text, normalizedUsage, actualModel)
        : { status: 'success', text, usage: normalizedUsage, model: actualModel });
    };

    const considerAgentMessage = (item, fromTurnSummary = false) => {
      const text = typeof item?.text === 'string' ? item.text : '';
      if (!text.trim()) return;
      if (item.phase === 'final_answer') finalAnswer = text;
      else if (item.phase === 'partial_answer') partialAnswer = text;
      else if (item.phase == null) legacyAnswer = text;
      else if (item.phase === 'commentary') {
        // A summary turn payload only repeats item/completed progress we saw.
        if (!fromTurnSummary) {
          sawCommentary = true;
          emit({ kind: 'assistant', text: 'Codex 更新了执行进度…' });
        }
      }
    };

    const handleCollab = (item, completed) => {
      const tool = typeof item?.tool === 'string' ? item.tool : '';
      const reportTool = tool === 'spawnAgent' ? 'spawn_agent' : tool;
      if (tool === 'spawnAgent') {
        const ids = Array.isArray(item.receiverThreadIds) ? item.receiverThreadIds : [];
        const seenIds = new Set();
        const promptPreview = cleanSubagentField(item.prompt, 300);
        for (const rawId of ids) {
          const nativeId = cleanSubagentField(rawId, 128);
          if (!nativeId || seenIds.has(nativeId)) continue;
          seenIds.add(nativeId);
          const shortId = nativeId.slice(0, 8);
          emitSubagent(emit, {
            key: `codex:${nativeId}`,
            name: `Codex 子代理 ${shortId}`,
            status: completed ? 'running' : 'starting',
            text: completed ? `Codex 子代理已启动（${shortId}…）` : `正在启动 Codex 子代理（${shortId}…）`,
            nativeId,
            promptPreview,
            tool: 'spawn_agent',
          });
        }
      } else if (tool === 'wait') {
        if (!completed) emit({ kind: 'tool', text: '正在等待子代理' });
      }
      // Terminal agent states are safe to surface; non-terminal ones would
      // duplicate the spawnAgent starting/running pair above.
      const states = item.agentsStates && typeof item.agentsStates === 'object' ? item.agentsStates : null;
      if (!states) return;
      for (const [threadKey, state] of Object.entries(states)) {
        const mapped = mapCollabAgentStatus(state?.status);
        if (!mapped) continue;
        const nativeId = cleanSubagentField(threadKey, 128);
        if (!nativeId) continue;
        const message = cleanSubagentField(state?.message, 180);
        emitSubagent(emit, {
          key: `codex:${nativeId}`,
          name: `Codex 子代理 ${nativeId.slice(0, 8)}`,
          status: mapped,
          text: message || `Codex 子代理状态：${mapped}`,
          nativeId,
          tool: reportTool || null,
        });
      }
    };

    const handleItem = (item, completed) => {
      const type = item?.type;
      if (type === 'agentMessage') {
        if (!completed) return;
        const key = typeof item.id === 'string' ? item.id : null;
        if (key && seenAgentMessages.has(key)) return;
        if (key) seenAgentMessages.add(key);
        considerAgentMessage(item);
        return;
      }
      if (type === 'reasoning') {
        emit({ kind: 'reasoning', text: completed ? 'Codex 完成了一轮思考' : 'Codex 正在思考…' });
        return;
      }
      if (type === 'commandExecution') {
        const command = clipLog(redactSecrets(typeof item.command === 'string' ? item.command : '命令'), 170);
        if (!completed) {
          emit({ kind: 'tool', text: `正在运行命令：${command}` });
        } else if (item.status === 'completed') {
          const exit = typeof item.exitCode === 'number' ? `（退出码 ${item.exitCode}）` : '';
          emit({ kind: 'tool', text: `命令结束${exit}：${command}` });
        } else {
          emit({ kind: 'tool', text: `命令未完成（${item.status ?? '未知'}）：${command}` });
        }
        return;
      }
      if (type === 'fileChange') {
        const changes = Array.isArray(item.changes) ? item.changes : [];
        const paths = changes.map((change) => change?.path).filter((file) => typeof file === 'string' && file.trim());
        const suffix = paths.length ? `：${paths.slice(0, 4).join('、')}${paths.length > 4 ? ' 等' : ''}` : '';
        if (!completed) {
          emit({ kind: 'tool', text: '准备修改文件' });
        } else if (item.status == null || item.status === 'completed') {
          for (const change of changes) {
            const kind = change?.kind?.type ?? change?.kind ?? change?.type ?? change?.change_type;
            reportArtifact(emit, change?.path, ['add', 'update', 'delete'].includes(kind) ? kind : 'unknown', 'completed');
          }
          emit({ kind: 'tool', text: `文件修改完成${suffix}` });
        } else {
          emit({ kind: 'tool', text: `文件修改未完成（${item.status}）${suffix}` });
        }
        return;
      }
      if (type === 'mcpToolCall' || type === 'dynamicToolCall') {
        const server = type === 'mcpToolCall' && item.server ? `${item.server}/` : '';
        const toolName = item.tool ?? '工具';
        if (!completed) emit({ kind: 'tool', text: `调用工具 ${server}${toolName}` });
        else emit({ kind: 'tool', text: `工具调用结束：${toolName}${item.status && item.status !== 'completed' ? `（${item.status}）` : ''}` });
        return;
      }
      if (type === 'webSearch') {
        const query = clipLog(redactSecrets(typeof item.query === 'string' ? item.query : ''), 150) || '网络搜索';
        emit({ kind: 'tool', text: completed ? `搜索完成：${query}` : `搜索：${query}` });
        return;
      }
      if (type === 'collabAgentToolCall') {
        handleCollab(item, completed);
        return;
      }
      if (type === 'plan' && completed) {
        emit({ kind: 'tool', text: 'Codex 更新了执行计划' });
      }
    };

    const handleTurnCompleted = (turn) => {
      sawTurnCompleted = true;
      for (const item of Array.isArray(turn?.items) ? turn.items : []) {
        if (item?.type !== 'agentMessage') continue;
        const key = typeof item.id === 'string' ? item.id : null;
        if (key && seenAgentMessages.has(key)) continue;
        if (key) seenAgentMessages.add(key);
        considerAgentMessage(item, true);
      }
      if (turn?.status === 'completed') {
        emit({ kind: 'system', text: 'Codex 回合完成' });
      } else if (turn?.status === 'failed') {
        failure = diagnostic('Codex 执行失败', turn?.error ?? lastErrorNotification ?? '回合失败');
        emit({ kind: 'error', text: failure });
      } else if (turn?.status === 'interrupted') {
        if (!aborted && !timedOut) {
          failure = diagnostic('Codex 回合已中断', turn?.error ?? lastErrorNotification ?? '回合被中断');
          emit({ kind: 'error', text: failure });
        }
      } else {
        failure = diagnostic('Codex 回合未正常完成', turn?.error ?? `状态 ${turn?.status ?? '未知'}`);
        emit({ kind: 'error', text: failure });
      }
      finish(0);
    };

    const handleServerRequest = (message) => {
      const method = message.method;
      const respond = (result) => send({ id: message.id, result });
      if (method === 'item/commandExecution/requestApproval') {
        emit({ kind: 'tool', text: 'Codex 请求执行命令审批，工作台无交互审批界面，已自动拒绝' });
        respond({ decision: 'decline' });
      } else if (method === 'item/fileChange/requestApproval') {
        emit({ kind: 'tool', text: 'Codex 请求文件修改审批，工作台无交互审批界面，已自动拒绝' });
        respond({ decision: 'decline' });
      } else if (method === 'applyPatchApproval' || method === 'execCommandApproval') {
        emit({ kind: 'tool', text: 'Codex 请求审批，工作台无交互审批界面，已自动拒绝' });
        respond({ decision: { denied: { rejection: '工作台没有交互审批界面' } } });
      } else if (method === 'item/permissions/requestApproval') {
        emit({ kind: 'tool', text: 'Codex 请求额外权限，工作台未授予' });
        respond({ permissions: {}, scope: 'turn' });
      } else if (method === 'item/tool/requestUserInput') {
        emit({ kind: 'tool', text: 'Codex 请求用户输入，工作台无法交互，已返回空答案' });
        respond({ answers: {} });
      } else if (method === 'mcpServer/elicitation/request') {
        emit({ kind: 'tool', text: 'Codex 请求 MCP 交互输入，已自动拒绝' });
        respond({ action: 'decline', content: null });
      } else if (method === 'item/tool/call') {
        emit({ kind: 'tool', text: 'Codex 调用了工作台未提供的动态工具' });
        respond({ success: false, errorMessage: 'Workbench does not provide dynamic tools' });
      } else {
        send({ id: message.id, error: { code: -32601, message: 'Workbench does not support this server request' } });
      }
    };

    const handleNotification = (message) => {
      const method = message.method;
      const params = message.params ?? {};
      const foreignThread = Boolean(threadId && params.threadId && params.threadId !== threadId);
      if (method === 'turn/started') {
        if (!foreignThread) emit({ kind: 'system', text: 'Codex 开始执行' });
        return;
      }
      if (method === 'item/started' || method === 'item/completed') {
        if (!foreignThread) handleItem(params.item ?? {}, method === 'item/completed');
        return;
      }
      if (method === 'thread/tokenUsage/updated') {
        if (foreignThread) return;
        const next = normalizeCodexTokenUsage(params.tokenUsage);
        if (next) usage = next;
        return;
      }
      if (method === 'turn/completed') {
        if (!foreignThread) handleTurnCompleted(params.turn ?? {});
        return;
      }
      if (method === 'error') {
        if (foreignThread) return;
        const text = diagnostic('Codex 执行错误', params.error);
        if (params.willRetry) {
          emit({ kind: 'tool', text: 'Codex 遇到临时错误，正在重试' });
        } else {
          lastErrorNotification = text;
          emit({ kind: 'error', text });
        }
        return;
      }
      if (method === 'model/rerouted' && !foreignThread) {
        if (typeof params.toModel === 'string' && params.toModel.trim()) actualModel = params.toModel.trim();
      }
    };

    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      if (settled) return;
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (!message || typeof message !== 'object') return;
      // Server-initiated request: id + method. Workbench is headless, so every
      // interactive escalation is answered fail-closed instead of hanging.
      if (message.id != null && typeof message.method === 'string') {
        handleServerRequest(message);
        return;
      }
      if (message.id != null) {
        const entry = pending.get(message.id);
        if (!entry) return;
        pending.delete(message.id);
        if (message.error) {
          const detail = message.error?.message ?? (message.error?.code != null ? `错误码 ${message.error.code}` : '未知错误');
          entry.reject(new Error(typeof detail === 'string' ? detail : '未知错误'));
        } else {
          entry.resolve(message.result);
        }
        return;
      }
      if (typeof message.method === 'string') handleNotification(message);
    });

    const interruptTurn = () => {
      if (!threadId || !turnId) return;
      send({ id: ++nextId, method: 'turn/interrupt', params: { threadId, turnId } });
    };
    // Give the app-server a short window to persist the interrupted turn before
    // the process tree is force-stopped.
    const stopFor = () => {
      if (settled) return;
      const graceMs = Math.min(300, Math.max(0, forceSettleMs));
      interruptTurn();
      clearTimeout(graceTimer);
      clearTimeout(forceSettleTimer);
      graceTimer = setTimeout(() => {
        if (settled) return;
        killImpl(child);
        forceSettleTimer = setTimeout(() => finish(null), forceSettleMs);
      }, graceMs);
    };

    timer = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      emit({ kind: 'error', text: '执行超时，正在停止 Codex' });
      stopFor();
    }, timeoutMs);

    child.on('error', (error) => {
      if (settled) return;
      failure = diagnostic('Codex 进程错误', error);
      emit({ kind: 'error', text: failure });
      finish(null);
    });
    child.on('close', (code) => finish(code, { kill: false }));

    if (signal) {
      abortHandler = () => {
        if (settled) return;
        aborted = true;
        stopFor();
      };
      if (signal.aborted) abortHandler();
      else signal.addEventListener('abort', abortHandler, { once: true });
    }

    void (async () => {
      try {
        await request('initialize', {
          clientInfo: { ...CODEX_APP_SERVER_CLIENT },
          capabilities: { experimentalApi: true },
        });
        if (settled) return;
        send({ method: 'initialized', params: {} });
        const started = await request('thread/start', {
          cwd,
          approvalPolicy,
          sandbox,
          model: model || null,
          ephemeral: false,
        });
        if (settled) return;
        const thread = started?.thread ?? {};
        if (typeof thread.id === 'string' && thread.id.trim()) threadId = thread.id.trim();
        if (!threadId) throw new Error('Codex app-server 没有返回会话 ID');
        if (typeof started?.model === 'string' && started.model.trim()) actualModel = started.model.trim();
        else if (typeof thread.model === 'string' && thread.model.trim()) actualModel = thread.model.trim();
        emit({ kind: 'system', text: `Codex 会话已创建：${threadId.slice(0, 8)}…` });
        const turnParams = { threadId, input: [{ type: 'text', text: prompt }] };
        if (effort) turnParams.effort = effort;
        if (model) turnParams.model = model;
        const turn = await request('turn/start', turnParams);
        if (settled) return;
        if (typeof turn?.turn?.id === 'string' && turn.turn.id.trim()) turnId = turn.turn.id.trim();
      } catch (error) {
        if (settled) return;
        failure = diagnostic('Codex app-server 执行失败', error);
        emit({ kind: 'error', text: failure });
        finish(null);
      }
    })();
  });
}

function describeAgyTool(step) {
  const name = step.tool_name || step.tool_info?.name || '工具';
  const parameters = step.tool_info?.parameters;
  if (parameters && typeof parameters === 'object') {
    const preferred = parameters.CommandLine || parameters.command || parameters.path || parameters.Path || parameters.TargetFile;
    if (preferred) return `${name}：${clipLog(redactSecrets(preferred), 150)}`;
  }
  return name;
}

/** Legacy Antigravity stream-json arguments (kept for older CLIs and tests). */
export function antigravityTaskArgs(permission, { model = null, effort = null } = {}) {
  const args = ['--input-format', 'stream-json', '--output-format', 'stream-json'];
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  // Full access in DSH maps to agy's explicit non-interactive full-access flag.
  // Restricted presets stay sandboxed and never receive the bypass flag.
  if (permission?.sandbox === 'danger-full-access' && permission?.approval === 'never') {
    args.unshift('--dangerously-skip-permissions');
  } else if (permission?.sandbox === 'read-only' || permission?.sandbox === 'workspace-write') {
    args.unshift('--sandbox');
  }
  return args;
}

const ANTIGRAVITY_ACP_APP_DATA_DIR = 'antigravity';
const ANTIGRAVITY_ACP_CLIENT = {
  name: 'dsh-ai-workbench',
  title: 'DSH AI Workbench',
  version: '1.4.0',
};

/**
 * Arguments for Antigravity's official ACP stdio server targeting the desktop
 * app's native `antigravity` app-data store.
 */
export function antigravityAcpArgs(permission) {
  const args = ['acp', '--stdio', '--app-data-dir', ANTIGRAVITY_ACP_APP_DATA_DIR];
  // Full access in DSH maps to agy's explicit non-interactive full-access flag.
  // Restricted presets stay sandboxed and never receive the bypass flag.
  if (permission?.sandbox === 'danger-full-access' && permission?.approval === 'never') {
    args.push('--dangerously-skip-permissions');
  } else if (permission?.sandbox === 'read-only' || permission?.sandbox === 'workspace-write') {
    args.push('--sandbox');
  }
  return args;
}

function normalizeAgyAcpUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  return {
    input_tokens: usage.inputTokens ?? usage.input_tokens,
    output_tokens: usage.outputTokens ?? usage.output_tokens,
    cached_input_tokens: usage.cachedReadTokens ?? usage.cached_read_tokens ?? usage.cachedInputTokens ?? usage.cached_input_tokens,
    reasoning_output_tokens: usage.thoughtTokens ?? usage.thought_tokens ?? usage.reasoningTokens ?? usage.reasoning_output_tokens,
    total_tokens: usage.totalTokens ?? usage.total_tokens,
  };
}

function describeAgyAcpTool(update) {
  const name = update?.name || update?.title || '工具';
  const args = update?.args ?? update?.rawInput;
  if (args && typeof args === 'object') {
    const preferred = args.CommandLine || args.command || args.Path || args.path || args.TargetFile || args.file_path || args.query;
    if (preferred) return `${name}：${clipLog(redactSecrets(preferred), 150)}`;
  }
  if (typeof update?.title === 'string' && update.title.trim() && update.title !== name) {
    return `${name}：${clipLog(redactSecrets(update.title), 150)}`;
  }
  return name;
}

function findAgyAcpConfigOption(created, id) {
  const list = Array.isArray(created?.configOptions) ? created.configOptions : [];
  return list.find((item) => item && item.id === id) ?? null;
}

function resolveAgyAcpMode(created, permission) {
  let target = null;
  if (permission?.sandbox === 'read-only') target = 'plan';
  else if (permission?.sandbox === 'workspace-write' && permission?.approval === 'never') target = 'accept-edits';
  if (!target) return null;
  const modeConfig = findAgyAcpConfigOption(created, 'mode');
  if (Array.isArray(modeConfig?.options) && modeConfig.options.some((opt) => opt?.value === target)) {
    return target;
  }
  const availableModes = Array.isArray(created?.modes?.availableModes) ? created.modes.availableModes : [];
  if (availableModes.some((mode) => mode?.id === target)) {
    return target;
  }
  return null;
}

function resolveAgyAcpModelAction(created, model) {
  const trimmed = typeof model === 'string' ? model.trim() : '';
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const availableModels = Array.isArray(created?.models?.availableModels) ? created.models.availableModels : [];
  const exactModel = availableModels.find((entry) => (
    typeof entry?.modelId === 'string' && entry.modelId.toLowerCase() === lower
  ) || (
    typeof entry?.name === 'string' && entry.name.toLowerCase() === lower
  ));
  if (exactModel?.modelId) {
    return { method: 'session/set_model', modelId: exactModel.modelId };
  }
  const modelConfig = findAgyAcpConfigOption(created, 'model');
  const configOptions = Array.isArray(modelConfig?.options) ? modelConfig.options : [];
  const matchedOption = configOptions.find((entry) => (
    typeof entry?.value === 'string' && entry.value.toLowerCase() === lower
  ) || (
    typeof entry?.name === 'string' && entry.name.toLowerCase() === lower
  ));
  if (matchedOption?.value) {
    return { method: 'session/set_config_option', configId: 'model', value: matchedOption.value };
  }
  return { method: 'session/set_model', modelId: trimmed };
}

function resolveAgyAcpEffortValue(created, effort) {
  const trimmed = typeof effort === 'string' ? effort.trim() : '';
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const thoughtConfig = findAgyAcpConfigOption(created, 'thought_level');
  const options = Array.isArray(thoughtConfig?.options) ? thoughtConfig.options : [];
  const exact = options.find((opt) => typeof opt?.value === 'string' && opt.value.toLowerCase() === lower);
  if (exact?.value) return exact.value;
  if (lower === 'max' && options.some((opt) => opt?.value === 'xhigh')) return 'xhigh';
  return lower;
}

function mapAgyAcpSubagentStatus(status) {
  switch (status) {
    case 'pending':
    case 'in_progress': return 'running';
    case 'completed': return 'completed';
    case 'failed':
    case 'error': return 'failed';
    case 'cancelled':
    case 'canceled': return 'cancelled';
    default: return 'unknown';
  }
}

/**
 * Run one Antigravity task through its official ACP stdio server targeting
 * `~/.gemini/antigravity` (`--app-data-dir antigravity`).
 *
 * Headless `agy --input-format stream-json` writes to `antigravity-cli` with
 * `source=CORTEX_TRAJECTORY_SOURCE_CLI` and `cliInvocationMode=STREAM_JSON`,
 * all three of which are excluded from Antigravity desktop's sidebar. ACP with
 * `--app-data-dir antigravity` stores an interactive native session directly
 * in `~/.gemini/antigravity` with `source=UNSPECIFIED` and no headless hiding
 * flag so the task is visible and openable in the Antigravity desktop app.
 */
export function runAntigravityTask({
  provider,
  cwd,
  prompt,
  timeoutMs,
  permission,
  signal,
  model = null,
  effort = null,
  onEvent,
  onSpawn,
  spawnImpl = spawn,
  killImpl = killChildTree,
  forceSettleMs = 2500,
}) {
  if (!provider?.available || !provider.exe) return Promise.reject(new Error(diagnostic('Antigravity CLI 不可用', provider?.error)));
  const emit = eventReporter(onEvent);
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(provider.exe, antigravityAcpArgs(permission), {
        cwd, windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env: sanitizeChildEnv('antigravity'),
      });
    } catch (error) {
      resolve(taskFailure(diagnostic('无法启动 Antigravity', error), '', null));
      return;
    }
    onSpawn?.(child);
    let settled = false;
    let nextId = 0;
    let sessionId = null;
    let availableModelIds = [];
    let finalText = '';
    let usage = null;
    let actualModel = null;
    let failure = null;
    let timedOut = false;
    let aborted = false;
    let sawResult = false;
    let sawTextActivity = false;
    let sawThoughtActivity = false;
    let timer;
    let graceTimer = null;
    let forceSettleTimer = null;
    let lines = null;
    let abortHandler = null;
    const pending = new Map();
    const seenTools = new Set();
    const acpSubagents = new Map();
    const settledError = new Error('Antigravity 任务已结束');

    child.stdin.on('error', () => {});
    child.stderr.resume();

    const send = (message) => {
      if (settled || child.stdin.destroyed || !child.stdin.writable) return false;
      try { child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`); return true; } catch { return false; }
    };

    const request = (method, params) => new Promise((resolveRequest, rejectRequest) => {
      const id = ++nextId;
      pending.set(id, { resolve: resolveRequest, reject: rejectRequest });
      if (!send({ id, method, params })) {
        pending.delete(id);
        rejectRequest(new Error(`无法写入 Antigravity ACP 输入流（${method}）`));
      }
    });

    const finish = (code, { kill = true } = {}) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(graceTimer);
      clearTimeout(forceSettleTimer);
      if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
      for (const entry of pending.values()) entry.reject(settledError);
      pending.clear();
      try { lines?.close(); } catch {}
      try { child.stdin.end(); } catch {}
      if (kill) {
        try { killImpl(child); } catch {}
      }
      const text = finalText.trim() ? finalText : '';
      const normalizedUsage = normalizeUsage(usage);
      let error = failure;
      let reported = Boolean(failure);
      if (aborted) {
        error = 'Antigravity 任务已取消';
        reported = true;
      } else if (timedOut) {
        error = 'Antigravity 执行超时';
        reported = true;
      } else if (!failure && !sawResult) {
        error = `Antigravity 未返回结果（退出码 ${code ?? '未知'}）`;
      } else if (!failure && code != null && code !== 0) {
        error = `Antigravity 退出（退出码 ${code}）`;
      } else if (!failure && !text) {
        error = 'Antigravity 已结束但没有返回有效文本结果';
      }
      if (error && !reported) emit({ kind: 'error', text: error });
      resolve(error ? taskFailure(error, text, normalizedUsage, actualModel)
        : { status: 'success', text, usage: normalizedUsage, model: actualModel });
    };

    const handleServerRequest = (message) => {
      const method = message.method;
      if (method === 'session/request_permission') {
        emit({ kind: 'tool', text: 'Antigravity 请求操作审批，工作台无交互审批界面，已自动拒绝' });
        const options = Array.isArray(message.params?.options) ? message.params.options : [];
        const rejectOption = options.find((opt) => opt?.kind === 'reject_once' || opt?.kind === 'reject_always');
        const outcome = rejectOption?.optionId
          ? { outcome: 'selected', optionId: rejectOption.optionId }
          : { outcome: 'cancelled' };
        send({ id: message.id, result: { outcome } });
        return;
      }
      send({ id: message.id, error: { code: -32601, message: 'Workbench does not support this ACP request' } });
    };

    const handleAcpToolUpdate = (update) => {
      const name = update.name || update.title || '工具';
      const args = update.args ?? update.rawInput;
      const toolCallId = typeof update.toolCallId === 'string' && update.toolCallId.trim()
        ? update.toolCallId.trim()
        : `${name}:${seenTools.size}`;
      const status = typeof update.status === 'string' ? update.status : '';

      if (name === 'invoke_subagent' || update.kind === 'subagent') {
        const key = `agy:${toolCallId}`;
        const rawRole = cleanSubagentField(args?.Role ?? args?.role, 120);
        const typeName = cleanSubagentField(args?.TypeName ?? args?.type_name, 120);
        const role = rawRole ?? typeName;
        const promptPreview = cleanSubagentField(args?.Prompt ?? args?.prompt ?? args?.initial_prompt, 300);
        const rawOutput = update.rawOutput && typeof update.rawOutput === 'object' ? update.rawOutput : null;
        const nativeId = cleanSubagentField(rawOutput?.conversation_id ?? rawOutput?.conversationId, 128);
        const detail = buildAgySubagentDetail(rawOutput?.log_uri ?? rawOutput?.logUri);
        let tracked = acpSubagents.get(key);
        if (!tracked) {
          tracked = {
            key,
            role,
            name: role ?? 'Antigravity 子代理',
            promptPreview,
            startedAt: Date.now(),
            lastStatus: null,
          };
          acpSubagents.set(key, tracked);
        } else {
          if (role) {
            tracked.role = role;
            tracked.name = role;
          }
          if (promptPreview) tracked.promptPreview = promptPreview;
        }
        const mapped = mapAgyAcpSubagentStatus(status);
        if (tracked.lastStatus === mapped) return;
        tracked.lastStatus = mapped;
        let durationMs = null;
        if (mapped === 'completed' || mapped === 'failed' || mapped === 'cancelled') {
          const rawDuration = typeof rawOutput?.duration_seconds === 'number'
            ? rawOutput.duration_seconds
            : (typeof update.duration_seconds === 'number' ? update.duration_seconds : null);
          durationMs = typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0
            ? Math.round(rawDuration * 1000)
            : Math.max(0, Date.now() - tracked.startedAt);
        }
        const durationText = durationMs != null ? `（${(durationMs / 1000).toFixed(1)}s）` : '';
        const text = mapped === 'running'
          ? `正在运行子代理：${tracked.name}`
          : mapped === 'completed'
            ? `子代理已完成：${tracked.name}${durationText}`
            : mapped === 'failed'
              ? `子代理执行失败：${tracked.name}${durationText}`
              : mapped === 'cancelled'
                ? `子代理已取消：${tracked.name}${durationText}`
                : `子代理状态未知：${tracked.name}`;
        emitSubagent(emit, {
          key: tracked.key,
          name: tracked.name,
          role: tracked.role,
          status: mapped,
          text,
          nativeId,
          promptPreview: tracked.promptPreview,
          tool: 'invoke_subagent',
          durationMs,
          detail,
        });
        return;
      }

      if (status === 'pending' || status === 'in_progress' || status === 'completed') {
        reportToolArtifact(emit, name, args, seenTools, toolCallId);
      }
      if ((status === 'pending' || status === 'in_progress') && !seenTools.has(`a:${toolCallId}`)) {
        seenTools.add(`a:${toolCallId}`);
        emit({ kind: 'tool', text: `正在调用 ${describeAgyAcpTool(update)}` });
      } else if (status === 'completed' && !seenTools.has(`d:${toolCallId}`)) {
        seenTools.add(`d:${toolCallId}`);
        emit({ kind: 'tool', text: `工具完成：${describeAgyAcpTool(update)}` });
      } else if ((status === 'failed' || status === 'cancelled' || status === 'canceled') && !seenTools.has(`f:${toolCallId}`)) {
        seenTools.add(`f:${toolCallId}`);
        emit({ kind: 'tool', text: `工具未完成（${status}）：${describeAgyAcpTool(update)}` });
      }
    };

    const handleNotification = (message) => {
      if (message.method !== 'session/update') return;
      const params = message.params ?? {};
      if (sessionId && params.sessionId && params.sessionId !== sessionId) return;
      const update = params.update;
      if (!update || typeof update !== 'object') return;
      const kind = update.sessionUpdate;
      if (kind === 'agent_message_chunk') {
        const chunk = update.content?.type === 'text' && typeof update.content.text === 'string'
          ? update.content.text
          : '';
        if (chunk) {
          finalText += chunk;
          if (!sawTextActivity && chunk.trim()) {
            sawTextActivity = true;
            emit({ kind: 'assistant', text: 'Antigravity 正在生成回复…' });
          }
        }
        return;
      }
      if (kind === 'agent_thought_chunk') {
        if (!sawThoughtActivity) {
          sawThoughtActivity = true;
          emit({ kind: 'reasoning', text: 'Antigravity 正在思考…' });
        }
        return;
      }
      if (kind === 'tool_call' || kind === 'tool_call_update') {
        handleAcpToolUpdate(update);
        return;
      }
      if (kind === 'usage_update') {
        const turnUsage = update?._meta?.antigravity?.turnUsage;
        const normalized = normalizeAgyAcpUsage(turnUsage);
        if (normalized) usage = normalized;
        return;
      }
      if (kind === 'config_option_update' && Array.isArray(update.configOptions)) {
        const modelOpt = update.configOptions.find((item) => item?.id === 'model');
        const thoughtOpt = update.configOptions.find((item) => item?.id === 'thought_level');
        if (typeof modelOpt?.currentValue === 'string' && modelOpt.currentValue.trim()) {
          const base = modelOpt.currentValue.trim();
          const level = typeof thoughtOpt?.currentValue === 'string' && thoughtOpt.currentValue.trim()
            ? thoughtOpt.currentValue.trim()
            : '';
          const combined = level && !base.endsWith(`-${level}`) ? `${base}-${level}` : base;
          if (availableModelIds.length > 0) {
            actualModel = availableModelIds.includes(combined)
              ? combined
              : (availableModelIds.includes(base) ? base : actualModel || base);
          } else {
            actualModel = combined;
          }
        }
      }
    };

    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      if (settled) return;
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (message.id != null && typeof message.method === 'string') {
        handleServerRequest(message);
        return;
      }
      if (message.id != null) {
        const entry = pending.get(message.id);
        if (!entry) return;
        pending.delete(message.id);
        if (message.error) {
          const detail = message.error?.message ?? (message.error?.code != null ? `错误码 ${message.error.code}` : '未知错误');
          entry.reject(new Error(typeof detail === 'string' ? detail : '未知错误'));
        } else {
          entry.resolve(message.result);
        }
        return;
      }
      if (typeof message.method === 'string') handleNotification(message);
    });

    const cancelSession = () => {
      if (!sessionId) return;
      send({ method: 'session/cancel', params: { sessionId } });
    };

    const stopFor = () => {
      if (settled) return;
      const graceMs = Math.min(300, Math.max(0, forceSettleMs));
      cancelSession();
      clearTimeout(graceTimer);
      clearTimeout(forceSettleTimer);
      graceTimer = setTimeout(() => {
        if (settled) return;
        killImpl(child);
        forceSettleTimer = setTimeout(() => finish(null), forceSettleMs);
      }, graceMs);
    };

    timer = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      emit({ kind: 'error', text: '执行超时，正在停止 Antigravity' });
      stopFor();
    }, timeoutMs);

    child.on('error', (error) => {
      if (settled) return;
      failure = diagnostic('Antigravity 进程错误', error);
      emit({ kind: 'error', text: failure });
      finish(null);
    });
    child.on('close', (code) => finish(code, { kill: false }));

    if (signal) {
      abortHandler = () => {
        if (settled) return;
        aborted = true;
        stopFor();
      };
      if (signal.aborted) abortHandler();
      else signal.addEventListener('abort', abortHandler, { once: true });
    }

    const gracefulExit = () => {
      if (settled) return;
      try { child.stdin.end(); } catch {}
      const exitGraceMs = Math.min(1200, Math.max(0, forceSettleMs));
      clearTimeout(graceTimer);
      graceTimer = setTimeout(() => finish(0, { kill: true }), exitGraceMs);
    };

    void (async () => {
      try {
        await request('initialize', {
          protocolVersion: 1,
          clientCapabilities: {},
          clientInfo: { ...ANTIGRAVITY_ACP_CLIENT },
        });
        if (settled) return;
        const created = await request('session/new', { cwd, mcpServers: [] });
        if (settled) return;
        if (typeof created?.sessionId === 'string' && created.sessionId.trim()) {
          sessionId = created.sessionId.trim();
        }
        if (!sessionId) throw new Error('Antigravity ACP 没有返回会话 ID');
        availableModelIds = Array.isArray(created?.models?.availableModels)
          ? created.models.availableModels
            .map((entry) => (typeof entry?.modelId === 'string' ? entry.modelId.trim() : ''))
            .filter(Boolean)
          : [];
        const initialModel = created?.models?.currentModelId
          ?? findAgyAcpConfigOption(created, 'model')?.currentValue;
        if (typeof initialModel === 'string' && initialModel.trim()) actualModel = initialModel.trim();
        emit({ kind: 'system', text: `Antigravity 会话已创建：${sessionId.slice(0, 8)}…` });

        const targetMode = resolveAgyAcpMode(created, permission);
        if (targetMode) {
          await request('session/set_config_option', { sessionId, configId: 'mode', value: targetMode });
          if (settled) return;
        }
        const modelAction = resolveAgyAcpModelAction(created, model);
        if (modelAction) {
          if (modelAction.method === 'session/set_model') {
            await request('session/set_model', { sessionId, modelId: modelAction.modelId });
            actualModel = modelAction.modelId;
          } else {
            await request('session/set_config_option', { sessionId, configId: 'model', value: modelAction.value });
            actualModel = modelAction.value;
          }
          if (settled) return;
        }
        const effortValue = resolveAgyAcpEffortValue(created, effort);
        if (effortValue) {
          await request('session/set_config_option', { sessionId, configId: 'thought_level', value: effortValue });
          if (settled) return;
        }

        const promptResult = await request('session/prompt', {
          sessionId,
          prompt: [{ type: 'text', text: prompt }],
        });
        if (settled) return;
        sawResult = true;
        const promptUsage = normalizeAgyAcpUsage(promptResult?.usage);
        if (promptUsage) usage = promptUsage;
        const stopReason = promptResult?.stopReason;
        if (stopReason === 'end_turn') {
          emit({ kind: 'system', text: 'Antigravity 回合完成' });
        } else if (stopReason === 'cancelled') {
          if (!aborted && !timedOut) {
            failure = 'Antigravity 回合已中断';
            emit({ kind: 'error', text: failure });
          }
        } else {
          failure = diagnostic('Antigravity 执行失败', stopReason || '未知结束原因');
          emit({ kind: 'error', text: failure });
        }
        // Close the session gracefully so agy flushes CASCADE_RUN_STATUS_IDLE
        // into ~/.gemini/antigravity/conversation_summaries.db before exiting.
        const closeTimeoutMs = Math.min(800, Math.max(0, forceSettleMs));
        await Promise.race([
          request('session/close', { sessionId }).catch(() => {}),
          new Promise((doneClose) => {
            const t = setTimeout(doneClose, closeTimeoutMs);
            t.unref?.();
          }),
        ]);
        gracefulExit();
      } catch (error) {
        if (settled) return;
        failure = diagnostic('Antigravity 执行失败', error);
        emit({ kind: 'error', text: failure });
        finish(null);
      }
    })();
  });
}

/** Legacy headless Antigravity runner (`agy --input-format stream-json`). */
export function runAntigravityStreamTask({
  provider,
  cwd,
  prompt,
  timeoutMs,
  permission,
  signal,
  model = null,
  effort = null,
  onEvent,
  onSpawn,
  spawnImpl = spawn,
  killImpl = killChildTree,
  forceSettleMs = 2500,
}) {
  if (!provider?.available || !provider.exe) return Promise.reject(new Error(diagnostic('Antigravity CLI 不可用', provider?.error)));
  const emit = eventReporter(onEvent);
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(provider.exe, antigravityTaskArgs(permission, { model, effort }), {
        cwd, windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env: sanitizeChildEnv('antigravity'),
      });
    } catch (error) {
      resolve(taskFailure(diagnostic('无法启动 Antigravity', error), '', null));
      return;
    }
    onSpawn?.(child);
    let settled = false;
    let finalText = '';
    let usage = null;
    let actualModel = null;
    let failure = null;
    let timedOut = false;
    let aborted = false;
    let sawResult = false;
    let timer;
    let forceSettleTimer = null;
    let lines = null;
    let abortHandler = null;
    const seenTools = new Set();
    const agySubagents = new Map();
    let sawTextActivity = false;
    child.stdin.on('error', () => {});
    child.stderr.resume();
    const done = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(forceSettleTimer);
      if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
      try { lines?.close(); } catch {}
      let error = failure;
      if (aborted) error = 'Antigravity 任务已取消';
      else if (timedOut) error = 'Antigravity 执行超时';
      else if (!failure && !sawResult) error = `Antigravity 未返回结果（退出码 ${code ?? '未知'}）`;
      else if (!failure && code !== 0) error = `Antigravity 退出（退出码 ${code ?? '未知'}）`;
      else if (!failure && !finalText.trim()) error = 'Antigravity 已结束但没有返回有效文本结果';
      resolve(error ? taskFailure(error, finalText, normalizeUsage(usage), actualModel)
        : { status: 'success', text: finalText, usage: normalizeUsage(usage), model: actualModel });
    };
    timer = setTimeout(() => {
      timedOut = true;
      emit({ kind: 'error', text: '执行超时，正在停止 Antigravity' });
      killImpl(child);
      forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
    }, timeoutMs);
    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (!event || typeof event !== 'object') return;
      const model = event.model ?? event.result?.model;
      if (typeof model === 'string' && model.trim()) actualModel = model.trim();
      if (event.event === 'init') {
        emit({ kind: 'system', text: 'Antigravity 会话已创建' });
      } else if (event.event === 'step_update') {
        const step = event.step_update ?? {};
        if (step.step_type === 'tool') {
          const name = step.tool_name || step.tool_info?.name;
          const key = `${step.step_index ?? ''}:${name ?? ''}`;
          if (step.state === 'ACTIVE' || step.state === 'DONE') {
            reportToolArtifact(emit, name, step.tool_info?.parameters ?? step.parameters, seenTools, key);
          }
          if (step.state === 'ACTIVE' && !seenTools.has(`a:${key}`)) {
            seenTools.add(`a:${key}`);
            emit({ kind: 'tool', text: `正在调用 ${describeAgyTool(step)}` });
          } else if (step.state === 'DONE' && !seenTools.has(`d:${key}`)) {
            seenTools.add(`d:${key}`);
            emit({ kind: 'tool', text: `工具完成：${describeAgyTool(step)}` });
          }
        } else if (step.step_type === 'subagent') {
          const entries = Array.isArray(step.subagent_info?.subagents) ? step.subagent_info.subagents : [];
          const stepIndex = step.step_index ?? 'unknown';
          const stepKey = String(stepIndex);
          let trackedList = agySubagents.get(stepKey);
          if (!trackedList) {
            trackedList = [];
            agySubagents.set(stepKey, trackedList);
          }
          const stepTool = cleanSubagentField(step.tool_name || step.tool_info?.name, 120);
          const matchedInBatch = new Set();

          for (let index = 0; index < entries.length; index += 1) {
            const entry = entries[index];
            if (!entry || typeof entry !== 'object') continue;
            const explicitRole = cleanSubagentField(entry.role, 120);
            const typeName = cleanSubagentField(entry.type_name, 120);
            const rawRole = explicitRole ?? typeName;
            const rawPrompt = cleanSubagentField(entry.initial_prompt, 300);
            const rawNativeId = cleanSubagentField(entry.conversation_id, 128);
            const rawDuration = typeof entry.duration_seconds === 'number' ? entry.duration_seconds : step.duration_seconds;
            const durationMs = typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0
              ? Math.round(rawDuration * 1000)
              : null;
            const detail = buildAgySubagentDetail(entry.log_uri);
            const defaultKey = `agy:${stepKey}:${index}`;

            if (step.state === 'ACTIVE') {
              let tracked = trackedList.find((item) => item.key === defaultKey);
              if (!tracked) {
                tracked = {
                  key: defaultKey,
                  index,
                  explicitRole,
                  typeName,
                  role: rawRole,
                  name: rawRole ?? 'Antigravity 子代理',
                  promptPreview: rawPrompt,
                  tool: stepTool,
                  emittedActive: false,
                  emittedDone: false,
                };
                trackedList.push(tracked);
              } else {
                if (explicitRole) tracked.explicitRole = explicitRole;
                if (typeName) tracked.typeName = typeName;
                if (rawRole) {
                  tracked.role = rawRole;
                  tracked.name = rawRole;
                }
                if (rawPrompt) tracked.promptPreview = rawPrompt;
                if (stepTool) tracked.tool = stepTool;
              }
              if (!tracked.emittedActive) {
                tracked.emittedActive = true;
                emitSubagent(emit, {
                  key: tracked.key,
                  name: tracked.name,
                  role: tracked.role,
                  status: 'running',
                  text: `正在运行子代理：${tracked.name}`,
                  nativeId: rawNativeId,
                  promptPreview: tracked.promptPreview,
                  tool: tracked.tool,
                });
              }
            } else if (step.state === 'DONE') {
              const tracked = findMatchingAgySubagent(trackedList, index, explicitRole, typeName, rawPrompt, matchedInBatch);
              let key = defaultKey;
              let role = rawRole;
              let name = rawRole ?? 'Antigravity 子代理';
              let promptPreview = rawPrompt;
              let tool = stepTool;
              if (tracked) {
                matchedInBatch.add(tracked.key);
                if (tracked.emittedDone) continue;
                tracked.emittedDone = true;
                key = tracked.key;
                role = rawRole ?? tracked.role;
                name = role ?? tracked.name ?? 'Antigravity 子代理';
                promptPreview = rawPrompt ?? tracked.promptPreview;
                tool = stepTool ?? tracked.tool;
              } else {
                if (trackedList.some((item) => item.key === defaultKey)) {
                  let nextIdx = trackedList.length;
                  while (trackedList.some((item) => item.key === `agy:${stepKey}:${nextIdx}`)) nextIdx += 1;
                  key = `agy:${stepKey}:${nextIdx}`;
                }
                matchedInBatch.add(key);
                trackedList.push({
                  key,
                  index,
                  explicitRole,
                  typeName,
                  role,
                  name,
                  promptPreview,
                  tool,
                  emittedActive: false,
                  emittedDone: true,
                });
              }
              const durationText = durationMs != null ? `（${(durationMs / 1000).toFixed(1)}s）` : '';
              emitSubagent(emit, {
                key,
                name,
                role,
                status: 'completed',
                text: `子代理已完成：${name}${durationText}`,
                nativeId: rawNativeId,
                promptPreview,
                tool,
                durationMs,
                detail,
              });
            } else {
              const tracked = findMatchingAgySubagent(trackedList, index, explicitRole, typeName, rawPrompt, matchedInBatch);
              let key = tracked ? tracked.key : defaultKey;
              if (!tracked && trackedList.some((item) => item.key === defaultKey)) {
                let nextIdx = trackedList.length;
                while (trackedList.some((item) => item.key === `agy:${stepKey}:${nextIdx}`)) nextIdx += 1;
                key = `agy:${stepKey}:${nextIdx}`;
              }
              matchedInBatch.add(key);
              const role = rawRole ?? tracked?.role ?? null;
              const name = role ?? tracked?.name ?? 'Antigravity 子代理';
              const promptPreview = rawPrompt ?? tracked?.promptPreview ?? null;
              const tool = stepTool ?? tracked?.tool ?? null;
              emitSubagent(emit, {
                key,
                name,
                role,
                status: 'unknown',
                text: `子代理状态未知：${name}`,
                nativeId: rawNativeId,
                promptPreview,
                tool,
                durationMs,
                detail,
              });
            }
          }
        } else if (step.step_type === 'agent_response') {
          if (step.state === 'DONE' && typeof step.text_delta === 'string' && step.text_delta && !sawTextActivity) {
            sawTextActivity = true;
            emit({ kind: 'assistant', text: 'Antigravity 正在生成回复…' });
          }
        }
      } else if (event.event === 'error') {
        failure = diagnostic('Antigravity 执行错误', event.error || event.message);
        emit({ kind: 'error', text: failure });
      } else if (event.event === 'result') {
        sawResult = true;
        const result = event.result ?? {};
        usage = result.usage ?? null;
        if (result.status !== 'SUCCESS') {
          failure = diagnostic('Antigravity 执行失败', result.error || result.status);
          emit({ kind: 'error', text: failure });
        } else {
          finalText = typeof result.response === 'string' ? result.response : '';
          emit({ kind: 'system', text: 'Antigravity 回合完成' });
        }
      }
    });
    child.on('error', (error) => {
      failure = diagnostic('Antigravity 进程错误', error);
      done(null);
    });
    child.on('close', (code) => done(code));
    if (signal) {
      abortHandler = () => {
        if (settled) return;
        aborted = true;
        killImpl(child);
        forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
      };
      if (signal.aborted) abortHandler();
      else signal.addEventListener('abort', abortHandler, { once: true });
    }
    try {
      child.stdin.end(`${JSON.stringify({ event: 'user', message: { content: prompt } })}\n`, 'utf8');
    } catch {}
  });
}

/** Resolve an explicit member model, or WorkBuddy's configured local model. */
export function resolveWorkBuddyModel(provider, model = null) {
  const raw = typeof model === 'string' ? model.trim() : '';
  if (!raw) return provider?.defaultModel ?? null;
  if (raw.startsWith('custom-local:')) return raw;
  const local = (provider?.localModels ?? []).find((entry) => entry.id === raw || entry.model === raw);
  return local?.model ?? raw;
}

export function isWorkBuddyLocalModel(provider, model = null) {
  const resolved = resolveWorkBuddyModel(provider, model);
  return Boolean(resolved && (
    resolved.startsWith('custom-local:')
    || (provider?.localModels ?? []).some((entry) => entry.model === resolved)
  ));
}

/**
 * Local custom models use WorkBuddy's own `.workbuddy` profile (models.json),
 * while cloud models use a separate CodeBuddy CLI profile so a one-time CLI
 * login can never overwrite the desktop app's encrypted credentials.
 */
export function buildWorkBuddyCliEnv(provider, model = null, base = process.env) {
  const env = sanitizeChildEnv('workbuddy', base);
  env.CODEBUDDY_FORCE_LITE_WB_BUNDLE = '1';
  env.CODEBUDDY_FORCE_HEADLESS_BUNDLE = '1';
  env.CODEBUDDY_DISABLE_PRODUCT_CACHE = '1';
  env.CODEBUDDY_SESSION_HISTORY_CLEANUP = '0';
  env.CODEBUDDY_DISABLE_SESSION_HISTORY_CLEANUP = '1';
  env.DISABLE_AUTOUPDATER = '1';
  if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1';
  if (isWorkBuddyLocalModel(provider, model)) {
    const configDir = provider?.configDir || workBuddyConfigDirFromEnv(base);
    env.CODEBUDDY_CONFIG_DIR = configDir;
    env.WORKBUDDY_CONFIG_DIR = configDir;
    env.WORKBUDDY_DATA_FOLDER_NAME = '.workbuddy';
    env.CODEBUDDY_PROJECT_CONFIG_DIR = '.workbuddy';
    env.CODEBUDDY_HOST = 'workbuddy-desktop';
  } else {
    env.CODEBUDDY_CONFIG_DIR = String(base.WORKBUDDY_CLI_CONFIG_DIR ?? '').trim()
      || path.join(os.homedir(), '.codebuddy');
    delete env.WORKBUDDY_CONFIG_DIR;
    delete env.WORKBUDDY_DATA_FOLDER_NAME;
    delete env.CODEBUDDY_PROJECT_CONFIG_DIR;
    delete env.CODEBUDDY_HOST;
  }
  return env;
}

function workBuddyConfigDirFromEnv(env = process.env) {
  return String(env.WORKBUDDY_CONFIG_DIR ?? '').trim() || path.join(os.homedir(), '.workbuddy');
}

function describeWorkBuddyFailure(message, { localModel = false, resolvedModel = null } = {}, context = 'WorkBuddy 执行失败') {
  const raw = message?.message ?? message;
  if (typeof raw === 'string' && AUTH_FAILURE.test(raw)) {
    const modelHint = resolvedModel ? `当前模型：${redactSecrets(resolvedModel)}。` : '';
    const detail = localModel
      ? '本地模型鉴权失败，请检查 WorkBuddy 的 models.json 中对应模型的 API Key 是否有效。'
      : `WorkBuddy 云端模型需要先在独立的 CodeBuddy CLI 配置中登录（桌面端登录凭证被 WorkBuddy 加密，不能直接被无头 CLI 读取）。${WORKBUDDY_CLOUD_MODEL_HINT}`;
    return clipLog(`${context}：${detail}${modelHint}`, 240);
  }
  return diagnostic(context, message);
}

/**
 * Permission flags for the WorkBuddy/CodeBuddy headless CLI. Only the inherited
 * full-access + never-ask preset receives the bypass flag. Restricted presets
 * stay un-bypassed; without an interactive approver some tools may be refused.
 */
export function workbuddyTaskArgs(permission, { model = null, effort = null, sessionId = null } = {}) {
  // Sessions persist to WorkBuddy's own projects store so the desktop app can
  // list and reopen them; --session-id fixes the id up front for registration.
  const args = ['-p', '--output-format', 'stream-json'];
  if (isWorkBuddySessionId(sessionId)) args.push('--session-id', sessionId);
  if (model) args.push('--model', model);
  if (effort) args.push('--effort', effort);
  if (permission?.sandbox === 'danger-full-access' && permission?.approval === 'never') {
    args.push('--dangerously-skip-permissions');
  } else if (permission?.sandbox === 'read-only') {
    args.push('--permission-mode', 'plan');
  } else {
    args.push('--permission-mode', 'acceptEdits');
  }
  return args;
}

function normalizeWorkBuddyUsage(usage) {
  if (!usage) return null;
  const input = Number(usage.input_tokens) || 0;
  const output = Number(usage.output_tokens) || 0;
  return normalizeUsage({
    ...usage,
    cached_input_tokens: usage.cached_input_tokens ?? usage.cache_read_input_tokens ?? usage.cached_tokens,
    total_tokens: usage.total_tokens ?? input + output,
  });
}

function describeWorkBuddyTool(block) {
  const name = block?.name || block?.tool_name || '工具';
  const input = block?.input ?? block?.arguments ?? null;
  if (input && typeof input === 'object') {
    const preferred = input.command ?? input.path ?? input.file_path ?? input.query ?? input.pattern;
    if (typeof preferred === 'string' && preferred.trim()) return `${name}：${clipLog(redactSecrets(preferred), 150)}`;
  }
  return String(name);
}

/** Run one WorkBuddy task through the bundled agent CLI's streaming headless mode. */
export function runWorkBuddyTask({
  provider,
  cwd,
  prompt,
  timeoutMs,
  permission,
  signal,
  model = null,
  effort = null,
  onEvent,
  onSpawn,
  spawnImpl = spawn,
  killImpl = killChildTree,
  forceSettleMs = 2500,
  sessionId = null,
  registerSessionImpl = registerWorkBuddySession,
}) {
  if (!provider?.available || !provider.cliPath) {
    return Promise.reject(new Error(diagnostic('WorkBuddy CLI 不可用', provider?.error)));
  }
  const emit = eventReporter(onEvent);
  const resolvedModel = resolveWorkBuddyModel(provider, model);
  const localModel = isWorkBuddyLocalModel(provider, resolvedModel);
  const startedAt = Date.now();
  const taskSessionId = isWorkBuddySessionId(sessionId) ? sessionId : createWorkBuddySessionId();
  return new Promise((resolve) => {
    let child;
    let observedSessionId = taskSessionId;
    const env = buildWorkBuddyCliEnv(provider, resolvedModel);
    const args = [provider.cliPath, ...workbuddyTaskArgs(permission, { model: resolvedModel, effort, sessionId: taskSessionId })];
    try {
      child = spawnImpl(provider.nodeExe || process.execPath, args, {
        cwd, windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env,
      });
    } catch (error) {
      resolve(taskFailure(diagnostic('无法启动 WorkBuddy', error), '', null));
      return;
    }
    onSpawn?.(child);
    let settled = false;
    let stderr = '';
    let stdout = '';
    let lastText = '';
    let finalText = '';
    let usage = null;
    let actualModel = resolvedModel;
    let failure = null;
    let timedOut = false;
    let aborted = false;
    let sawResult = false;
    let sawAssistantText = false;
    let timer;
    let forceSettleTimer = null;
    let lines = null;
    let abortHandler = null;
    const seenTools = new Set();
    child.stdin.on('error', () => {});
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (stderr.length > 12000) stderr = stderr.slice(-12000);
    });
    const mapFailure = (message, context) => describeWorkBuddyFailure(message, { localModel, resolvedModel }, context);
    const done = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(forceSettleTimer);
      if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
      try { lines?.close(); } catch {}
      // Fallback for a non-streaming JSON array if a future CLI ignores stream-json.
      if (!sawResult && stdout.trim().startsWith('[')) {
        try {
          const events = JSON.parse(stdout);
          if (Array.isArray(events)) {
            const result = [...events].reverse().find((entry) => entry?.type === 'result');
            if (result) handleEvent(result);
          }
        } catch {}
      }
      const text = finalText || lastText;
      const normalizedUsage = normalizeWorkBuddyUsage(usage);
      let error = failure;
      if (aborted) error = 'WorkBuddy 任务已取消';
      else if (timedOut) error = 'WorkBuddy 执行超时';
      else if (!failure && (!sawResult || code !== 0)) {
        const reason = sawResult ? '退出' : '未返回最终结果';
        error = mapFailure(stderr || stdout, `WorkBuddy ${reason}（退出码 ${code ?? '未知'}）`);
      } else if (!failure && !text.trim()) error = 'WorkBuddy 已结束但没有返回有效文本结果';
      try {
        registerSessionImpl({
          configDir: provider?.configDir || workBuddyConfigDirFromEnv(),
          sessionId: observedSessionId,
          cwd,
          prompt,
          model: actualModel || resolvedModel,
          permission,
          status: error ? 'error' : 'completed',
          createdAt: startedAt,
          updatedAt: Date.now(),
        });
      } catch {}
      resolve(error ? taskFailure(error, text, normalizedUsage, actualModel)
        : { status: 'success', text, usage: normalizedUsage, model: actualModel });
    };
    function handleTool(block) {
      const key = block.id || block.callId || `${block.name ?? 'tool'}:${seenTools.size}`;
      if (!seenTools.has(key)) {
        seenTools.add(key);
        emit({ kind: 'tool', text: `正在调用 ${describeWorkBuddyTool(block)}` });
      }
      reportToolArtifact(emit, block.name || block.tool_name, block.input ?? block.arguments, seenTools, key);
    }
    function handleEvent(event) {
      if (!event || typeof event !== 'object') return;
      const type = event.type;
      if (type === 'system' && event.subtype === 'init') {
        const modelName = typeof event.model === 'string' ? event.model.trim() : '';
        if (modelName) actualModel = resolvedModel || modelName;
        if (isWorkBuddySessionId(event.session_id)) observedSessionId = event.session_id;
        emit({ kind: 'system', text: `WorkBuddy 会话已创建${event.session_id ? `：${String(event.session_id).slice(0, 8)}…` : ''}` });
      } else if (type === 'system' && event.subtype === 'usage_update') {
        // Live usage snapshots are informational only; final usage arrives with result.
      } else if (type === 'assistant') {
        const blocks = Array.isArray(event.message?.content) ? event.message.content : [];
        for (const block of blocks) {
          if (!block || typeof block !== 'object') continue;
          if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
            lastText = block.text;
            if (!sawAssistantText) {
              sawAssistantText = true;
              emit({ kind: 'assistant', text: 'WorkBuddy 正在生成回复…' });
            }
          } else if (block.type === 'tool_use' || block.type === 'tool_call') {
            handleTool(block);
          }
        }
      } else if (type === 'tool_use' || type === 'tool_call') {
        handleTool(event);
      } else if (type === 'result') {
        sawResult = true;
        usage = event.usage ?? usage;
        const modelKeys = event.modelUsage && typeof event.modelUsage === 'object' ? Object.keys(event.modelUsage) : [];
        if (modelKeys.length > 0) actualModel = modelKeys[0];
        if (event.is_error || (event.subtype && event.subtype !== 'success')) {
          failure = mapFailure(event.result || event.error || event.subtype);
          emit({ kind: 'error', text: failure });
        } else {
          finalText = typeof event.result === 'string' ? event.result : lastText;
          emit({ kind: 'system', text: 'WorkBuddy 回合完成' });
        }
      } else if (type === 'error') {
        failure = mapFailure(event.message || event.error, 'WorkBuddy 执行错误');
        emit({ kind: 'error', text: failure });
      }
    }
    timer = setTimeout(() => {
      timedOut = true;
      emit({ kind: 'error', text: '执行超时，正在停止 WorkBuddy' });
      killImpl(child);
      forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
    }, timeoutMs);
    lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      stdout += `${line}\n`;
      if (stdout.length > 2 * 1024 * 1024) stdout = stdout.slice(-2 * 1024 * 1024);
      let event;
      try { event = JSON.parse(line); } catch { return; }
      handleEvent(event);
    });
    child.on('error', (error) => {
      failure = diagnostic('WorkBuddy 进程错误', error);
      done(null);
    });
    child.on('close', (code) => done(code));
    if (signal) {
      abortHandler = () => {
        if (settled) return;
        aborted = true;
        killImpl(child);
        forceSettleTimer = setTimeout(() => done(null), forceSettleMs);
      };
      if (signal.aborted) abortHandler();
      else signal.addEventListener('abort', abortHandler, { once: true });
    }
    if (localModel) {
      const label = provider.localModels?.find((entry) => entry.model === resolvedModel)?.name ?? resolvedModel;
      emit({ kind: 'system', text: `WorkBuddy 使用本地模型 ${label}（不消耗 WorkBuddy credits）` });
    }
    try { child.stdin.end(prompt, 'utf8'); } catch {}
  });
}

/** Absolute path of the tiny built-in CLI (kept so the engine can report it). */
export const projectRoot = PROJECT_ROOT;
