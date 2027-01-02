import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('v1.4.0 package exposes only the renamed multi-ai skill with progressive disclosure', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '1.4.0');
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.1');
  assert.equal(pkg.license, 'MIT');
  assert.equal(fs.existsSync(path.join(root, 'LICENSE')), true);
  assert.equal(fs.existsSync(path.join(root, 'CHANGELOG.md')), true);
  const skillDir = path.join(root, 'skills', 'multi-ai');
  assert.equal(fs.existsSync(path.join(skillDir, 'SKILL.md')), true);
  assert.equal(fs.existsSync(path.join(skillDir, 'REFERENCE.md')), true);
  assert.equal(fs.existsSync(path.join(root, 'skills', 'multi-ai-review')), false);

  const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  assert.match(skill, /\/multi-ai/);
  assert.ok(skill.length < 2400, `core skill stayed concise (${skill.length} characters)`);
  assert.ok(!skill.includes('/multi-ai-review'));
  assert.match(skill, /independent/);
  assert.match(skill, /relay/);
  assert.match(skill, /REFERENCE\.md/);

  for (const relative of ['index.js', 'client.js', 'lib/engine.js', 'lib/providers.js', 'lib/api.js', 'lib/persistence.js', 'lib/workbuddy-ipc.js']) {
    const text = fs.readFileSync(path.join(root, relative), 'utf8');
    assert.ok(!text.includes('multi-ai-review'), `${relative} has no stale invocation name`);
  }
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.match(readme, /# AI 工作台 v1\.4 · multi-ai/);
  assert.match(readme, /原生会话历史/);
  assert.match(readme, /\/multi-ai 让 Codex 和 Antigravity 独立评审/);
  assert.match(readme, /HANDOFF/);
  assert.match(readme, /验收记录/);
  assert.match(readme, /真实双模型工作流/);
  assert.match(readme, /WorkBuddy/);
  assert.match(readme, /credits/);
  assert.equal(fs.existsSync(path.join(root, 'assets', 'workbuddy-logo.png')), true);
  assert.ok(!readme.includes('C:\\Users\\'), 'README contains no maintainer-specific absolute path');
});

test('legacy v0.2 UI components are gone from the shipped client', () => {
  const client = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
  for (const symbol of ['function ChatWorkflowBoard(', 'function StepCard(', 'function WorkflowDetail(']) {
    assert.ok(!client.includes(symbol), `${symbol} should have been removed`);
  }
  assert.match(client, /function GroupChatWorkflowBoard\(/);
  assert.match(client, /function GroupWorkflowDetail\(/);
});

test('client CSS has no selectors that are unreachable from its own components', () => {
  const client = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
  const start = client.indexOf('const CSS = `') + 'const CSS = `'.length;
  const end = client.indexOf('`;\n', start);
  const css = client.slice(start, end);
  const code = client.slice(0, start) + client.slice(end);
  const classes = [...new Set([...css.matchAll(/\.(aiwb-[a-z0-9-]+)/g)].map((match) => match[1]))];
  const dynamicPrefixes = ['aiwb-fill-', 'aiwb-pill-', 'aiwb-group-log-', 'aiwb-mark-', 'aiwb-meter-'];
  const isReferenced = (name) => new RegExp(`(?<![a-z0-9-])${name}(?![a-z0-9-])`).test(code);
  const dead = classes.filter((name) => !isReferenced(name) && !dynamicPrefixes.some((prefix) => name.startsWith(prefix)));
  assert.deepEqual(dead, []);
  assert.equal(css.split('{').length, css.split('}').length, 'CSS braces stay balanced');
});
