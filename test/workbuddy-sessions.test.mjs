import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  createWorkBuddySessionId,
  deriveWorkBuddySessionTitle,
  findWorkBuddyTranscript,
  isWorkBuddySessionId,
  readWorkBuddyDesktopUid,
  registerWorkBuddySession,
  workBuddyProjectDirSlug,
  workBuddySessionUrl,
} from '../lib/workbuddy-sessions.js';

const SESSION_SCHEMA = `
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  cwd TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT,
  custom_title TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  is_playground INTEGER NOT NULL DEFAULT 0,
  source_mode TEXT,
  is_background_automation INTEGER,
  model TEXT,
  permission_mode TEXT,
  last_activity_at INTEGER,
  use_sandbox_cli INTEGER,
  mode TEXT,
  project_id TEXT,
  addon_selection TEXT,
  session_settings TEXT,
  buddy_snapshot_id TEXT,
  transport TEXT NOT NULL DEFAULT 'local',
  unread INTEGER NOT NULL DEFAULT 0,
  pin_order INTEGER NOT NULL DEFAULT 0
);
`;

function makeConfigDir(t, { uid = 'test-user-uid' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sessions-test-'));
  t.after(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  if (uid) {
    fs.mkdirSync(path.join(dir, 'auth'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'auth', 'workbuddy-desktop.info'), JSON.stringify({
      account: { uid },
      auth: { accessToken: 'secret-token-must-not-be-read' },
    }));
  }
  const db = new DatabaseSync(path.join(dir, 'workbuddy.db'));
  db.exec(SESSION_SCHEMA);
  db.close();
  return dir;
}

function writeTranscript(configDir, cwd, sessionId) {
  const dir = path.join(configDir, 'projects', workBuddyProjectDirSlug(cwd));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${sessionId}.jsonl`);
  fs.writeFileSync(file, `${JSON.stringify({ type: 'message', role: 'user', content: [{ type: 'input_text', text: 'hi' }] })}\n`);
  return file;
}

test('WorkBuddy session helpers derive native slugs, titles and deep links', () => {
  assert.equal(workBuddyProjectDirSlug('C:\\Users\\demo\\ai-workbench'), 'c-Users-demo-ai-workbench');
  assert.equal(workBuddyProjectDirSlug('C:/Users/demo/ai-workbench/'), 'c-Users-demo-ai-workbench');
  assert.equal(workBuddyProjectDirSlug('/home/demo/repo'), 'home-demo-repo');

  assert.equal(
    deriveWorkBuddySessionTitle('你正在参与多成员协作工作流「三平台原生会话显示改造（各自适配器）」的第 3/3 位。请完成下面的要求，不要复述或确认。\n\n本步骤要求：'),
    '三平台原生会话显示改造（各自适配器） · 第3/3位',
  );
  assert.equal(deriveWorkBuddySessionTitle('\n# 修复登录问题\n详细说明'), '修复登录问题');
  assert.equal(deriveWorkBuddySessionTitle('   '), 'WorkBuddy 任务');
  assert.ok(deriveWorkBuddySessionTitle('x'.repeat(120)).length <= 60);

  const id = createWorkBuddySessionId();
  assert.equal(isWorkBuddySessionId(id), true);
  assert.equal(isWorkBuddySessionId('../bad'), false);
  assert.equal(workBuddySessionUrl(id), `workbuddy://chat/${encodeURIComponent(id)}`);
  assert.equal(workBuddySessionUrl('bad id'), null);
});

test('WorkBuddy registration upserts a desktop-visible session row only for a persisted transcript', (t) => {
  const configDir = makeConfigDir(t);
  const sessionId = '01a2ffff-0000-7000-8000-0000000000aa';
  const cwd = 'C:/Users/demo/ai-workbench';
  assert.equal(readWorkBuddyDesktopUid(configDir), 'test-user-uid');
  assert.equal(readWorkBuddyDesktopUid(path.join(configDir, 'missing')), null);

  const missing = registerWorkBuddySession({ configDir, sessionId, cwd, prompt: 'hello' });
  assert.equal(missing.registered, false);
  assert.equal(missing.reason, 'transcript-missing');

  const emptyDir = path.join(configDir, 'projects', workBuddyProjectDirSlug(cwd));
  fs.mkdirSync(emptyDir, { recursive: true });
  fs.writeFileSync(path.join(emptyDir, `${sessionId}.jsonl`), '');
  assert.equal(findWorkBuddyTranscript(configDir, cwd, sessionId), null);
  assert.equal(registerWorkBuddySession({ configDir, sessionId, cwd, prompt: 'hello' }).reason, 'transcript-missing');

  const transcript = writeTranscript(configDir, cwd, sessionId);
  assert.equal(findWorkBuddyTranscript(configDir, cwd, sessionId), transcript);

  const full = { sandbox: 'danger-full-access', approval: 'never' };
  const registered = registerWorkBuddySession({
    configDir,
    sessionId,
    cwd,
    prompt: '工作流「原生会话显示」的第 1/1 位。\n\n任务',
    model: 'custom-local:deepseek-v4-flash',
    permission: full,
    status: 'completed',
    createdAt: 1000,
    updatedAt: 2000,
  });
  assert.equal(registered.registered, true);
  assert.equal(registered.reason, 'registered');
  assert.equal(registered.url, `workbuddy://chat/${sessionId}`);

  const db = new DatabaseSync(path.join(configDir, 'workbuddy.db'));
  try {
    const visible = db.prepare(`
      SELECT id, cwd, user_id, title, status, source_mode, mode, model, permission_mode,
             transport, project_id, deleted_at, buddy_snapshot_id, session_settings
      FROM sessions
      WHERE user_id = ? AND deleted_at IS NULL AND transport != 'cloud'
        AND project_id IS NULL AND buddy_snapshot_id IS NULL AND session_settings IS NULL
      ORDER BY updated_at DESC
    `).all('test-user-uid');
    assert.equal(visible.length, 1);
    assert.equal(visible[0].id, sessionId);
    assert.equal(visible[0].cwd, cwd);
    assert.equal(visible[0].title, '原生会话显示 · 第1/1位');
    assert.equal(visible[0].status, 'completed');
    assert.equal(visible[0].source_mode, 'craft');
    assert.equal(visible[0].mode, 'craft');
    assert.equal(visible[0].model, 'custom-local:deepseek-v4-flash');
    assert.equal(visible[0].permission_mode, 'fullAccess');
    assert.equal(visible[0].transport, 'local');

    const updated = registerWorkBuddySession({
      configDir, sessionId, cwd, prompt: '任务', permission: { sandbox: 'read-only', approval: 'ask' },
      status: 'error', createdAt: 1000, updatedAt: 3000,
    });
    assert.equal(updated.registered, true);
    const rows = db.prepare('SELECT status, permission_mode, updated_at, created_at FROM sessions WHERE id = ?').all(sessionId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, 'error');
    assert.equal(rows[0].permission_mode, 'plan');
    assert.equal(rows[0].updated_at, 3000);
    assert.equal(rows[0].created_at, 1000);
  } finally {
    db.close();
  }
});

test('WorkBuddy registration skips cleanly when account metadata or transcript is unavailable', (t) => {
  const configDir = makeConfigDir(t, { uid: null });
  const sessionId = '01a2ffff-0000-7000-8000-0000000000bb';
  const cwd = 'C:/Users/demo/ai-workbench';
  assert.equal(findWorkBuddyTranscript(configDir, cwd, sessionId), null);
  writeTranscript(configDir, cwd, sessionId);
  const result = registerWorkBuddySession({ configDir, sessionId, cwd, prompt: 'hi' });
  assert.equal(result.registered, false);
  assert.equal(result.reason, 'account-missing');

  const invalid = registerWorkBuddySession({ configDir, sessionId: '../escape', cwd, prompt: 'hi' });
  assert.equal(invalid.registered, false);
  assert.equal(invalid.reason, 'invalid-arguments');
  assert.equal(invalid.url, null);

  const missingDbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sessions-nodb-'));
  t.after(() => { fs.rmSync(missingDbDir, { recursive: true, force: true }); });
  fs.mkdirSync(path.join(missingDbDir, 'auth'), { recursive: true });
  fs.writeFileSync(path.join(missingDbDir, 'auth', 'workbuddy-desktop.info'), JSON.stringify({ account: { uid: 'u' } }));
  writeTranscript(missingDbDir, cwd, sessionId);
  assert.equal(registerWorkBuddySession({ configDir: missingDbDir, sessionId, cwd, prompt: 'hi' }).reason, 'database-missing');
});
