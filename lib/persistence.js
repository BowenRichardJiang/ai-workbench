/**
 * Durable JSON state for AI Workbench.
 *
 * Writes go to a sibling temporary file, are flushed, and are then renamed
 * over the previous state. A last-known-good backup is kept beside the state
 * file so a torn or externally corrupted write never costs the whole history.
 */

import fs from 'node:fs';
import path from 'node:path';

export const CURRENT_STATE_VERSION = 3;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {}
}

function parseStateFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) throw new Error('不是一个普通文件');
    const text = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(text);
    if (!isPlainObject(data)) throw new Error('顶层内容不是 JSON 对象');
    return { ok: true, data, mtimeMs: stat.mtimeMs };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error(String(error)), mtimeMs: null };
  }
}

export class JsonStateStore {
  constructor({ filePath, logger = console, now = () => Date.now(), backupIntervalMs = 60_000 } = {}) {
    if (typeof filePath !== 'string' || !filePath.trim()) throw new TypeError('JsonStateStore needs a filePath');
    this.filePath = path.resolve(filePath);
    this.backupPath = `${this.filePath}.bak`;
    this.logger = logger;
    this.now = now;
    this.backupIntervalMs = backupIntervalMs;
    this.backupAt = 0;
    this.lastSavedAt = null;
    this.lastError = null;
    this.lastKnownValidPrimary = false;
    this.tempSequence = 0;
  }

  /** Copy an unreadable state file aside instead of overwriting the only copy. */
  quarantineUnreadable(filePath = this.filePath) {
    if (!fs.existsSync(filePath)) return null;
    let stamp;
    try {
      stamp = new Date(this.now()).toISOString().replace(/[:.]/g, '-');
    } catch {
      stamp = String(this.now());
    }
    let target = `${filePath}.corrupt-${stamp}`;
    let suffix = 1;
    while (fs.existsSync(target)) {
      suffix += 1;
      target = `${filePath}.corrupt-${stamp}-${suffix}`;
    }
    try {
      fs.copyFileSync(filePath, target);
      return target;
    } catch (error) {
      this.logger?.warn?.(`[ai-workbench] Could not preserve unreadable state: ${error.message}`);
      return null;
    }
  }

  /**
   * Load the newest readable state: the primary file first, then its backup.
   * Never throws for missing or corrupt files; the caller receives warnings.
   */
  load() {
    const warnings = [];
    if (fs.existsSync(this.filePath)) {
      const primary = parseStateFile(this.filePath);
      if (primary.ok) {
        this.lastKnownValidPrimary = true;
        this.lastSavedAt = primary.mtimeMs;
        return { data: primary.data, source: 'primary', warnings };
      }
      this.lastKnownValidPrimary = false;
      const kept = this.quarantineUnreadable();
      warnings.push(
        `主状态文件无法读取：${primary.error.message}${kept ? `；已保留副本 ${path.basename(kept)}` : ''}`,
      );
    } else {
      this.lastKnownValidPrimary = false;
    }

    if (fs.existsSync(this.backupPath)) {
      const backup = parseStateFile(this.backupPath);
      if (backup.ok) {
        warnings.push('已从最近一次有效备份恢复工作流状态。');
        this.lastSavedAt = backup.mtimeMs;
        // The primary is missing/corrupt, so do not copy it over the good backup.
        this.lastKnownValidPrimary = false;
        return { data: backup.data, source: 'backup', warnings };
      }
      warnings.push(`备份状态文件也无法读取：${backup.error.message}`);
    }

    return { data: null, source: 'none', warnings };
  }

  /** Keep the pre-migration file beside the new schema before upgrading it. */
  preserveLegacy(rawVersion) {
    if (!fs.existsSync(this.filePath)) return null;
    const label = Number.isFinite(Number(rawVersion)) ? `v${Number(rawVersion)}` : 'legacy';
    let stamp;
    try {
      stamp = new Date(this.now()).toISOString().replace(/[:.]/g, '-');
    } catch {
      stamp = String(this.now());
    }
    let target = `${this.filePath}.${label}-${stamp}.backup.json`;
    let suffix = 1;
    while (fs.existsSync(target)) {
      suffix += 1;
      target = `${this.filePath}.${label}-${stamp}-${suffix}.backup.json`;
    }
    try {
      fs.copyFileSync(this.filePath, target);
      return target;
    } catch (error) {
      this.logger?.warn?.(`[ai-workbench] Could not back up legacy state: ${error.message}`);
      return null;
    }
  }

  write(state, { forceBackup = false } = {}) {
    const now = this.now();
    let temp = null;
    try {
      if (!isPlainObject(state)) throw new Error('state must be a JSON object');
      const serialized = JSON.stringify(state);
      if (typeof serialized !== 'string') throw new Error('state is not serializable');

      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });

      // Rotate a known-good previous primary to .bak at most once per interval.
      if (this.lastKnownValidPrimary && fs.existsSync(this.filePath)) {
        const due = forceBackup || !fs.existsSync(this.backupPath) || now - this.backupAt >= this.backupIntervalMs;
        if (due) {
          try {
            fs.copyFileSync(this.filePath, this.backupPath);
            this.backupAt = now;
          } catch (error) {
            this.logger?.warn?.(`[ai-workbench] Could not refresh state backup: ${error.message}`);
          }
        }
      }

      this.tempSequence += 1;
      temp = `${this.filePath}.tmp-${process.pid}-${this.tempSequence}`;
      fs.writeFileSync(temp, serialized, { encoding: 'utf8', flush: true });

      let renameError = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          fs.renameSync(temp, this.filePath);
          renameError = null;
          break;
        } catch (error) {
          renameError = error;
          if (attempt < 2) sleepSync(25 * (attempt + 1));
        }
      }
      if (renameError) {
        // Windows can transiently lock a just-replaced file. Keep the atomic
        // path as the default; only use a direct copy as a last resort.
        try {
          fs.copyFileSync(temp, this.filePath);
          renameError = null;
        } catch {}
        try { fs.unlinkSync(temp); } catch {}
        temp = null;
        if (renameError) throw renameError;
      }

      this.lastKnownValidPrimary = true;
      this.lastSavedAt = now;
      this.lastError = null;
      return { ok: true, savedAt: now, bytes: Buffer.byteLength(serialized) };
    } catch (error) {
      if (temp) {
        try { fs.unlinkSync(temp); } catch {}
      }
      const message = error instanceof Error ? error.message : String(error);
      this.lastError = message;
      this.logger?.warn?.(`[ai-workbench] Could not save state: ${message}`);
      return { ok: false, error: message };
    }
  }
}
