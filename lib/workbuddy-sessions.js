/**
 * Persist WorkBuddy headless sessions so the desktop app's native history can
 * list and open the tasks dispatched by this plugin.
 *
 * The bundled CLI writes a transcript to
 *   <configDir>/projects/<cwd-slug>/<sessionId>.jsonl
 * when `--no-session-persistence` is omitted (a fixed `--session-id` lets us
 * know the id up front). WorkBuddy desktop builds its conversation list from
 * the `sessions` table in <configDir>/workbuddy.db filtered by the logged-in
 * account, then reads the matching transcript JSONL from the same projects
 * directory. This module derives the slug, verifies the transcript exists and
 * non-empty, reads only the account uid from WorkBuddy's own auth metadata
 * (never token fields) and upserts that single session row. All failures are
 * returned as data; a history registration problem must never fail the task.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function createWorkBuddySessionId() {
  return randomUUID();
}

export function isWorkBuddySessionId(value) {
  return typeof value === 'string' && SESSION_ID_RE.test(value);
}

/** Match the CLI/desktop folder slug for a workspace path (e.g. c-Users-name-repo). */
export function workBuddyProjectDirSlug(cwd) {
  const raw = String(cwd ?? '').trim();
  if (!raw) return '';
  const normalized = raw.replace(/\\/g, '/').replace(/\/+$/, '');
  if (/^[A-Za-z]:\//.test(normalized)) {
    const rest = normalized.slice(3).split('/').filter(Boolean).join('-');
    return `${normalized[0].toLowerCase()}-${rest}`;
  }
  return normalized.split('/').filter(Boolean).join('-');
}

/** Return the persisted transcript path, or null when the CLI did not save one. */
export function findWorkBuddyTranscript(configDir, cwd, sessionId) {
  const config = String(configDir ?? '').trim();
  if (!config || !isWorkBuddySessionId(sessionId) || !cwd) return null;
  const projects = path.join(config, 'projects');
  const slug = workBuddyProjectDirSlug(cwd);
  const fileName = `${sessionId}.jsonl`;
  if (slug) {
    const candidates = [
      path.join(projects, slug, fileName),
      path.join(projects, `${slug[0].toUpperCase()}${slug.slice(1)}`, fileName),
    ];
    for (const candidate of new Set(candidates)) {
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size > 0) return candidate;
      } catch {}
    }
  }
  // Fallback for casing/slug differences across platforms: scan bounded project dirs.
  try {
    const entries = fs.readdirSync(projects, { withFileTypes: true });
    let scanned = 0;
    for (const entry of entries) {
      if (!entry.isDirectory() || scanned >= 400) continue;
      scanned += 1;
      const candidate = path.join(projects, entry.name, fileName);
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size > 0) return candidate;
      } catch {}
    }
  } catch {}
  return null;
}

/** Read only the current desktop account uid from WorkBuddy's own auth metadata. */
export function readWorkBuddyDesktopUid(configDir) {
  const config = String(configDir ?? '').trim();
  if (!config) return null;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(path.join(config, 'auth', 'workbuddy-desktop.info'), 'utf8'));
  } catch {
    return null;
  }
  const candidates = [];
  if (parsed?.account && typeof parsed.account === 'object') candidates.push(parsed.account);
  if (Array.isArray(parsed?.accounts)) candidates.push(...parsed.accounts.filter((entry) => entry && typeof entry === 'object'));
  const current = candidates.find((entry) => typeof entry.uid === 'string' && entry.uid.trim()) ?? candidates.find((entry) => typeof entry.userId === 'string' && entry.userId.trim());
  const uid = String(current?.uid ?? current?.userId ?? '').trim();
  return uid && uid.length <= 128 ? uid : null;
}

/** Human-readable conversation title derived from the dispatched prompt. */
export function deriveWorkBuddySessionTitle(prompt, fallback = 'WorkBuddy 任务') {
  const text = String(prompt ?? '').replace(/\r\n?/g, '\n').trim();
  const workflow = text.match(/工作流「([^」\n]{1,120})」的第\s*(\d+)\s*\/\s*(\d+)\s*位/);
  if (workflow) return clipTitle(`${workflow[1]} · 第${workflow[2]}/${workflow[3]}位`);
  const first = text.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
  const cleaned = first.replace(/^[#>*\-\s]+/, '').replace(/\s+/g, ' ').trim();
  return cleaned ? clipTitle(cleaned) : fallback;
}

function clipTitle(value, max = 60) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Native desktop deep link that opens a conversation. */
export function workBuddySessionUrl(sessionId) {
  return isWorkBuddySessionId(sessionId) ? `workbuddy://chat/${encodeURIComponent(sessionId)}` : null;
}

function workBuddyPermissionMode(permission) {
  if (permission?.sandbox === 'danger-full-access' && permission?.approval === 'never') return 'fullAccess';
  if (permission?.sandbox === 'read-only') return 'plan';
  return 'acceptEdits';
}

/**
 * Upsert one WorkBuddy desktop session row for a persisted CLI transcript.
 * @returns {{registered: boolean, reason: string, sessionId: string|null, transcript: string|null, url: string|null}}
 */
export function registerWorkBuddySession({
  configDir = path.join(os.homedir(), '.workbuddy'),
  sessionId = null,
  cwd = '',
  prompt = '',
  model = null,
  permission = null,
  status = 'completed',
  createdAt = Date.now(),
  updatedAt = Date.now(),
  title = null,
} = {}) {
  const result = {
    registered: false,
    reason: null,
    sessionId: isWorkBuddySessionId(sessionId) ? sessionId : null,
    transcript: null,
    url: isWorkBuddySessionId(sessionId) ? workBuddySessionUrl(sessionId) : null,
  };
  try {
    const config = String(configDir ?? '').trim();
    if (!config || !isWorkBuddySessionId(sessionId) || !cwd) {
      result.reason = 'invalid-arguments';
      return result;
    }
    const transcript = findWorkBuddyTranscript(config, cwd, sessionId);
    if (!transcript) {
      result.reason = 'transcript-missing';
      return result;
    }
    result.transcript = transcript;
    const dbPath = path.join(config, 'workbuddy.db');
    if (!fs.existsSync(dbPath)) {
      result.reason = 'database-missing';
      return result;
    }
    const userId = readWorkBuddyDesktopUid(config);
    if (!userId) {
      result.reason = 'account-missing';
      return result;
    }
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA busy_timeout = 3000');
      const columns = new Set(db.prepare('PRAGMA table_info(sessions)').all().map((row) => row.name));
      if (!columns.has('id') || !columns.has('cwd') || !columns.has('user_id')) {
        result.reason = 'schema-missing';
        return result;
      }
      const now = Date.now();
      const created = Number.isFinite(createdAt) ? createdAt : now;
      const updated = Number.isFinite(updatedAt) ? updatedAt : now;
      const row = {
        id: sessionId,
        cwd: String(cwd),
        user_id: userId,
        title: String(title || deriveWorkBuddySessionTitle(prompt)),
        custom_title: null,
        status: String(status || 'completed'),
        created_at: created,
        updated_at: updated,
        deleted_at: null,
        is_playground: 0,
        source_mode: 'craft',
        is_background_automation: 0,
        mode: 'craft',
        model: model ? String(model) : null,
        permission_mode: workBuddyPermissionMode(permission),
        last_activity_at: updated,
        use_sandbox_cli: 0,
        project_id: null,
        transport: 'local',
        unread: 0,
        pin_order: 0,
        addon_selection: null,
        session_settings: null,
      };
      const keys = Object.keys(row).filter((key) => columns.has(key));
      const updates = keys
        .filter((key) => key !== 'id' && key !== 'created_at')
        .map((key) => `${key} = excluded.${key}`)
        .join(', ');
      const sql = `INSERT INTO sessions (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${updates}`;
      db.prepare(sql).run(...keys.map((key) => row[key]));
      result.registered = true;
      result.reason = 'registered';
      return result;
    } finally {
      try { db.close(); } catch {}
    }
  } catch (error) {
    result.reason = error?.code === 'ERR_UNKNOWN_BUILTIN_MODULE'
      ? 'sqlite-unavailable'
      : (error?.code ? `sqlite-${error.code}` : 'error');
    return result;
  }
}
