#!/usr/bin/env node
/**
 * Zero-dependency release check for the local DSH bundle.
 * Run with `npm run check` (or directly with Node 24).
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const exists = (relative) => fs.existsSync(path.join(root, relative));
const pkg = JSON.parse(read('package.json'));

assert.equal(pkg.name, '@local/dsh-ai-workbench');
assert.equal(pkg.version, '1.0.1');
assert.equal(pkg.private, true);
assert.equal(pkg.license, 'MIT');
assert.equal(pkg.type, 'module');
assert.equal(pkg.engines?.dsh, '^0.4.0-rc.1');
assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml');
assert.equal(pkg.dsh?.client?.platform, 'web');
assert.equal(pkg.dsh?.client?.immediately, true);
assert.deepEqual(pkg.dsh?.client?.inject, [
  '@deepseek-ai/dsh-client-ui-layout',
  '@deepseek-ai/dsh-client-ui-sidebar',
  '@deepseek-ai/dsh-client-ui-conversation',
]);

for (const [exportName, target] of Object.entries(pkg.exports ?? {})) {
  assert.ok(typeof target === 'string', `${exportName} export should be a path`);
  if (target.includes('*')) {
    const directory = path.dirname(target);
    assert.ok(exists(directory), `${exportName} export targets a missing directory`);
  } else {
    assert.ok(exists(target), `${exportName} export target is missing: ${target}`);
  }
}

for (const entry of pkg.files ?? []) {
  if (entry.includes('*')) {
    const directory = path.dirname(entry);
    assert.ok(exists(directory), `files entry directory is missing: ${entry}`);
  } else {
    assert.ok(exists(entry), `files entry is missing: ${entry}`);
  }
}

const patch = read('cordis.patch.yml');
assert.match(patch, /id:\s*ai-workbench/);
assert.match(patch, /name:\s*['"]?@local\/dsh-ai-workbench['"]?/);

const required = [
  'index.js',
  'client.js',
  'cordis.patch.yml',
  'icon.svg',
  'locale/zh.json',
  'locale/en.json',
  'skills/multi-ai/SKILL.md',
  'skills/multi-ai/REFERENCE.md',
  'lib/engine.js',
  'lib/providers.js',
  'lib/api.js',
  'lib/persistence.js',
  'README.md',
  'CHANGELOG.md',
  'LICENSE',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'docs/ARCHITECTURE.md',
  'scripts/check-bundle.mjs',
  '.github/workflows/ci.yml',
];
for (const file of required) assert.ok(exists(file), `required project file is missing: ${file}`);

for (const relative of ['locale/zh.json', 'locale/en.json']) {
  const locale = JSON.parse(read(relative));
  assert.ok(locale.meta?.title, `${relative} needs meta.title`);
  assert.ok(locale.meta?.description, `${relative} needs meta.description`);
}

const icon = read('icon.svg');
assert.ok(Buffer.byteLength(icon) <= 256 * 1024, 'icon exceeds 256 KiB');
assert.match(icon, /<svg\b/);
assert.ok(!/<script\b/i.test(icon), 'icon must not contain scripts');
assert.ok(!/(?:href|src)\s*=\s*["']https?:/i.test(icon), 'icon must be self-contained');

const client = read('client.js');
assert.match(client, /window\.__ModuleLoader__\.load\(/);
assert.match(client, /id:\s*['"]@local\/dsh-ai-workbench['"]/);
assert.ok(!/require\(\s*['"]@deepseek-ai\//.test(client), 'client must not import Harness Client packages');
assert.ok(!/(?:^|\n)\s*import\s+[^;]*['"]@deepseek-ai\//.test(client), 'client must not statically import Harness packages');
for (const slot of ['sidebar.panellist', 'conversation.chat.turnTail']) {
  assert.ok(client.includes(slot), `client is missing slot registration: ${slot}`);
}
assert.ok(client.includes("name: 'main'") || client.includes('name: "main"'), 'client is missing main panel registration');
assert.ok(client.includes("ai-workbench-created"), 'client is missing turn-tail board registration');
assert.ok(client.includes('ai-workbench-created') && client.includes('events.register'), 'client is missing the turn definition');

const cssMatch = client.match(/const CSS = `([\s\S]*?)`;/);
assert.ok(cssMatch, 'client CSS block was not found');
const css = cssMatch[1];
assert.equal(css.split('{').length, css.split('}').length, 'CSS braces are unbalanced');
assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'CSS must not use raw hex colors; use DSH theme tokens');
assert.ok(!/\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(css), 'CSS must not use raw rgb/hsl colors; use DSH theme tokens');

const allowedThemeTokens = new Set([
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-brand-primary',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-idle-primary',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-warn-primary',
  '--dsw-alias-bg-mask-1',
  '--dsw-alias-border-l3',
  '--dsw-alias-card-fill',
  '--dsw-alias-card-fill-hover',
  '--dsw-alias-label-tertiary',
  '--dsw-alias-state-business-primary',
  '--dsw-alias-state-warn-label',
  '--dsw-specific-sidebar-fill',
]);
const locallyDefined = new Set([...css.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)].map((match) => match[1]));
const usedTokens = new Set([...css.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)].map((match) => match[1]));
for (const token of usedTokens) {
  assert.ok(
    allowedThemeTokens.has(token) || locallyDefined.has(token),
    `CSS uses an unknown theme token: ${token}`,
  );
}
const inlineVars = new Set([...client.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)].map((match) => match[1]));
for (const token of inlineVars) {
  assert.ok(
    allowedThemeTokens.has(token) || locallyDefined.has(token) || token.startsWith('--dsh-chat-'),
    `client uses an unknown theme token: ${token}`,
  );
}

const jsFiles = [
  'index.js',
  'client.js',
  'lib/engine.js',
  'lib/providers.js',
  'lib/api.js',
  'lib/persistence.js',
  'scripts/check-bundle.mjs',
  ...fs.readdirSync(path.join(root, 'test')).filter((name) => name.endsWith('.mjs')).map((name) => `test/${name}`),
];
for (const relative of jsFiles) {
  const checked = spawnSync(process.execPath, ['--check', path.join(root, relative)], { encoding: 'utf8' });
  assert.equal(checked.status, 0, `syntax check failed for ${relative}:\n${checked.stderr}`);
}

const skill = read('skills/multi-ai/SKILL.md');
assert.ok(skill.length < 2400, `core skill should stay concise (${skill.length} characters)`);
assert.match(skill, /\/multi-ai/);
assert.match(skill, /independent/);
assert.match(skill, /relay/);
for (const relative of ['index.js', 'client.js', 'lib/engine.js', 'lib/providers.js', 'lib/api.js', 'lib/persistence.js']) {
  assert.ok(!read(relative).includes('multi-ai-review'), `${relative} contains the retired invocation name`);
}

const changelog = read('CHANGELOG.md');
assert.match(changelog, /## 1\.0\.0/);
const readme = read('README.md');
assert.match(readme, /AI 工作台 v1\.0/);
assert.match(readme, /\/multi-ai/);
assert.ok(!readme.includes('C:\\Users\\'), 'README must not contain maintainer-specific absolute paths');

console.log(`Bundle check passed: ${pkg.name}@${pkg.version}, ${jsFiles.length} JS files, ${usedTokens.size} theme tokens.`);
