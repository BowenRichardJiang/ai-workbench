import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { JsonStateStore } from '../lib/persistence.js';

function tempStore(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiwb-persistence-test-'));
  return {
    dir,
    file: path.join(dir, 'state.json'),
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
    ...options,
  };
}

test('atomic writes keep a last-known-good backup and recover from a corrupt primary', () => {
  const env = tempStore();
  try {
    let now = 10_000;
    const warnings = [];
    const logger = { warn: (message) => warnings.push(message) };
    const store = new JsonStateStore({
      filePath: env.file,
      now: () => now,
      backupIntervalMs: 0,
      logger,
    });
    assert.equal(store.write({ version: 3, generation: 'one' }).ok, true);
    now += 1000;
    assert.equal(store.write({ version: 3, generation: 'two' }).ok, true);
    assert.deepEqual(JSON.parse(fs.readFileSync(env.file, 'utf8')), { version: 3, generation: 'two' });
    assert.deepEqual(JSON.parse(fs.readFileSync(`${env.file}.bak`, 'utf8')), { version: 3, generation: 'one' });

    fs.writeFileSync(env.file, '{ truncated', 'utf8');
    const reopened = new JsonStateStore({ filePath: env.file, logger });
    const loaded = reopened.load();
    assert.equal(loaded.source, 'backup');
    assert.equal(loaded.data.generation, 'one');
    assert.match(loaded.warnings.join('\n'), /保留副本/);
    assert.match(loaded.warnings.join('\n'), /从最近一次有效备份恢复/);
    const quarantined = fs.readdirSync(env.dir).filter((name) => name.includes('.corrupt-'));
    assert.equal(quarantined.length, 1);
    assert.equal(fs.readFileSync(path.join(env.dir, quarantined[0]), 'utf8'), '{ truncated');
  } finally {
    env.cleanup();
  }
});

test('a failed serialization never clobbers the previous state file', () => {
  const env = tempStore();
  try {
    const warnings = [];
    const store = new JsonStateStore({ filePath: env.file, logger: { warn: (message) => warnings.push(message) } });
    assert.equal(store.write({ version: 3, workflows: ['saved'] }).ok, true);
    const circular = { version: 3 };
    circular.self = circular;
    const failed = store.write(circular);
    assert.equal(failed.ok, false);
    assert.match(failed.error, /circular|cyclic/i);
    assert.deepEqual(JSON.parse(fs.readFileSync(env.file, 'utf8')), { version: 3, workflows: ['saved'] });
    assert.equal(warnings.length, 1);
  } finally {
    env.cleanup();
  }
});

test('legacy migrations preserve the original file under a versioned backup name', () => {
  const env = tempStore();
  try {
    const original = JSON.stringify({ version: 2, revision: 7, workflows: [{ id: 'wf-legacy' }] });
    fs.writeFileSync(env.file, original, 'utf8');
    let now = Date.parse('2026-12-28T00:00:00.000Z');
    const store = new JsonStateStore({ filePath: env.file, now: () => now });
    const loaded = store.load();
    assert.equal(loaded.source, 'primary');
    assert.equal(loaded.data.version, 2);
    const kept = store.preserveLegacy(loaded.data.version);
    assert.ok(kept);
    assert.match(path.basename(kept), /^state\.json\.v2-.*\.backup\.json$/);
    assert.equal(fs.readFileSync(kept, 'utf8'), original);
    assert.equal(fs.readFileSync(env.file, 'utf8'), original);
  } finally {
    env.cleanup();
  }
});
