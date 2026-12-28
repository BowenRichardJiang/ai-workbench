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
assert.equal(pkg.version, '1.2.0');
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
  'THIRD_PARTY_NOTICES.md',
  'assets/avatars/README.md',
  'assets/avatars/deepseek_anime_avatar.webp',
  'assets/avatars/deepseek_chibi_avatar.webp',
  'assets/avatars/chatgpt_anime_avatar.webp',
  'assets/avatars/gemini_anime_avatar.webp',
  'LICENSE',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'docs/ARCHITECTURE.md',
  'docs/assets/workbench-light.png',
  'docs/assets/workbench-dark.png',
  'docs/assets/workbench-virtual-light.png',
  'docs/assets/workbench-virtual-dark.png',
  'docs/assets/avatars-light.png',
  'docs/assets/avatars-dark.png',
  'docs/assets/appearance-virtual.png',
  'docs/assets/appearance-official.png',
  'docs/assets/inline-virtual.png',
  'docs/assets/new-workflow.png',
  'docs/assets/workbench-mobile.png',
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
assert.ok(client.includes("AVATAR_MODE_KEY = 'aiwb.avatarMode'"), 'client is missing the persisted avatar mode key');
assert.ok(client.includes('function useAvatarMode('), 'client is missing the avatar mode hook');
assert.ok(client.includes('function AppearanceDialog('), 'client is missing the appearance dialog');
assert.ok(client.includes('虚拟形象模式'), 'client is missing the virtual persona setting');
assert.ok(client.includes('function workflowProgressSegments('), 'client is missing segmented workflow progress');
assert.ok(client.includes('const AVATAR_IMAGES = {'), 'client is missing the community avatar image map');
assert.ok(client.includes('aiwb-avatar-img'), 'client is missing img-based virtual persona rendering');
assert.ok(!client.includes('WhaleMaidArt'), 'retired hand-drawn avatar art must not return');
assert.ok(client.includes('workflowIdsFromContent'), 'client is missing inline board workflow reconstruction');

const cssMatch = client.match(/const CSS = `([\s\S]*?)`;/);
assert.ok(cssMatch, 'client CSS block was not found');
const css = cssMatch[1];
assert.equal(css.split('{').length, css.split('}').length, 'CSS braces are unbalanced');
const paletteMatch = css.match(/\/\* aiwb-palette:start \*\/([\s\S]*?)\/\* aiwb-palette:end \*\//);
assert.ok(paletteMatch, 'the 04 colour palette block is missing');
const paletteCss = paletteMatch[1];
const cssWithoutPalette = css.replace(paletteMatch[0], '');
assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(cssWithoutPalette), 'CSS must not use raw colours outside the 04 palette');
assert.ok(!/\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(cssWithoutPalette), 'CSS must not use raw rgb/hsl colours outside the 04 palette');

const expectedPalette = {
  light: {
    bg: '#F4F6F9', surface: '#FFFFFF', elevated: '#E9EEF5', border: '#DCE2EA',
    'border-strong': '#C2CCDA', 'border-stronger': '#A6B2C4', text: '#0F172A', 'text-2': '#475569',
    'text-3': '#748198', accent: '#0F766E', 'accent-2': '#4F46E5', info: '#1D4ED8', success: '#15803D',
    warning: '#B45309', 'warning-fill': '#D97706', danger: '#C81E1E', codex: '#0E7490',
    antigravity: '#C2410C', dsh: '#4338CA', 'on-accent': '#FFFFFF', mask: '#0F172A',
    'official-deepseek': '#4D6BFE', 'official-codex': '#3941FF', 'official-antigravity': '#4285F4',
  },
  dark: {
    bg: '#0B0E14', surface: '#121722', elevated: '#1A2230', border: '#232B3B',
    'border-strong': '#2E3A4E', 'border-stronger': '#3D4B62', text: '#E6ECF5', 'text-2': '#94A3B8',
    'text-3': '#6B7A90', accent: '#2DD4BF', 'accent-2': '#818CF8', info: '#60A5FA', success: '#4ADE80',
    warning: '#FBBF24', 'warning-fill': '#FBBF24', danger: '#F87171', codex: '#22D3EE',
    antigravity: '#FB923C', dsh: '#818CF8', 'on-accent': '#0B0E14', mask: '#000000',
    'official-deepseek': '#8AB4FF', 'official-codex': '#B1A7FF', 'official-antigravity': '#60A5FA',
  },
};
const lightPaletteBlock = paletteCss.match(/:root\{([^}]*)\}/);
const darkPaletteBlock = paletteCss.match(/body\[data-ds-dark-theme\]\{([^}]*)\}/);
assert.ok(lightPaletteBlock && darkPaletteBlock, 'the light/dark 04 palette declarations are incomplete');
const parsePalette = (block) => Object.fromEntries(
  [...block.matchAll(/--aiwb-([a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\s*;/g)].map((match) => [match[1], match[2].toUpperCase()]),
);
assert.deepEqual(parsePalette(lightPaletteBlock[1]), expectedPalette.light, 'light palette does not match 04 Teal-Indigo Ops');
assert.deepEqual(parsePalette(darkPaletteBlock[1]), expectedPalette.dark, 'dark palette does not match 04 Teal-Indigo Ops');
const paletteSkeleton = paletteCss
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/--aiwb-[a-z0-9-]+\s*:\s*#[0-9A-Fa-f]{6}\s*;/g, '')
  .replace(/\s+/g, '');
assert.equal(paletteSkeleton, ':root{}body[data-ds-dark-theme]{}', 'palette block must contain only the 24 declared 04 tokens');
assert.ok(css.includes('body[data-ds-dark-theme]'), 'dark palette must follow the DSH body theme attribute');
assert.ok(!/\burl\s*\(/i.test(cssWithoutPalette), 'CSS must not load images, fonts or other remote resources');
assert.ok(!/@import\b/i.test(cssWithoutPalette), 'CSS must not import external stylesheets');
assert.ok(
  !/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk|light-dark)\s*\(/i.test(cssWithoutPalette),
  'CSS must not use raw rgb/hsl or other colour functions outside the 04 palette (color-mix is allowed)',
);

// Named CSS colours are another way to hard-code a palette value. Scan declaration
// values (not selectors or custom-property names) and allow only transparent/currentColor.
const NAMED_COLORS = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/));
const cssDeclarations = [...cssWithoutPalette.matchAll(/(?:^|[;{])\s*([a-zA-Z-]+)\s*:\s*([^;{}]*)/g)];
for (const declaration of cssDeclarations) {
  const value = declaration[2]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/"[^"]*"|'[^']*'/g, '');
  const found = (value.toLowerCase().match(/[a-z]+/g) ?? []).find((token) => NAMED_COLORS.has(token));
  assert.ok(!found, `CSS property "${declaration[1]}" uses a raw named colour ("${found}") outside the 04 palette`);
}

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
assert.match(changelog, /## 1\.2\.0/);
assert.match(changelog, /## 1\.1\.0/);
assert.match(changelog, /## 1\.0\.0/);
const readme = read('README.md');
assert.match(readme, /AI 工作台 v1\.2/);
assert.match(readme, /\/multi-ai/);
assert.match(readme, /青靛协同控制台/);
assert.match(readme, /虚拟形象模式/);
assert.match(readme, /THIRD_PARTY_NOTICES\.md/);
assert.ok(!readme.includes('C:\\Users\\'), 'README must not contain maintainer-specific absolute paths');
const notices = read('THIRD_PARTY_NOTICES.md');
assert.match(notices, /DeepSeek/);
assert.match(notices, /Codex/);
assert.match(notices, /Antigravity/);

console.log(`Bundle check passed: ${pkg.name}@${pkg.version}, ${jsFiles.length} JS files, ${usedTokens.size} theme tokens, 04 palette verified.`);
