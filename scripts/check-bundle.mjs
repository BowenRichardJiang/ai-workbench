#!/usr/bin/env node
/**
 * Zero-dependency release check for the local DSH bundle.
 * Run with `npm run check` (or directly with Node 24).
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const exists = (relative) => fs.existsSync(path.join(root, relative));
const pkg = JSON.parse(read('package.json'));

assert.equal(pkg.name, '@local/dsh-ai-workbench');
assert.equal(pkg.version, '1.4.0');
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
  'lib/workbuddy-ipc.js',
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
  'assets/previews/style-a-precision.webp',
  'assets/previews/style-b-mission.webp',
  'assets/previews/style-c-editorial.webp',
  'assets/workbuddy-logo.png',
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
  'docs/assets/quota-v1.3-light.png',
  'docs/assets/quota-v1.3-dark.png',
  'docs/assets/quota-v1.4-light.png',
  'docs/assets/quota-v1.4-dark.png',
  'docs/assets/workbench-mobile-detail.png',
  'docs/assets/workbench-mobile-dark.png',
  'docs/assets/workbench-mobile-quota.png',
  'docs/assets/new-workflow-mobile.png',
  'docs/assets/workbench-empty.png',
  'docs/assets/workbench-running.png',
  'docs/assets/mission-deck-desktop.png',
  'docs/assets/mission-deck-light.png',
  'docs/assets/mission-deck-mobile.png',
  'docs/assets/editorial-light.png',
  'docs/assets/editorial-dark.png',
  'docs/assets/editorial-mobile.png',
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
const base64 = (file) => fs.readFileSync(path.join(root, file), 'base64');
// Inline asset integrity pins. Re-shooting a screenshot or replacing an avatar requires updating
// the asset file, its inlined data URI and this table together.
const embeddedAssetHashes = {
  'assets/avatars/deepseek_anime_avatar.webp': 'afe5699e17ffaa50d32408f0ef99d9c707b4d23014e1b6141bc908adffda11e2',
  'assets/avatars/deepseek_chibi_avatar.webp': '54af9f1fa3db7a23b25b63eb131a812253c36c105e4b1fe2ba57e0442e2ae0d0',
  'assets/avatars/chatgpt_anime_avatar.webp': '2e5871348c175ea9b83c412d8c7c8dffa456ceceaba5e884fbbaa1b3d62ba0a5',
  'assets/avatars/gemini_anime_avatar.webp': 'e095ae777299841479931063a2a22a81ed6cd22aac54584ef9f889cc949d52c9',
  'assets/previews/style-a-precision.webp': 'bf34ce12480feb96097f003731ea97e1b79a69b9e76bb7690504c29b6be617f6',
  'assets/previews/style-b-mission.webp': 'd43a5216321b6c6c3297e3011d914d4bdb3ee2c6badd6660fa2d7b4ca0a474f2',
  'assets/previews/style-c-editorial.webp': '133cf59fa15b02aa76566c50b031239a4f39bfca021fc294b2f6fef2fdfbe798',
  'assets/workbuddy-logo.png': 'faa1f98eca981b7c771954d859f0b69752646faa934133d3199f7eace35198e8',
};
for (const [file, expected] of Object.entries(embeddedAssetHashes)) {
  const actual = createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
  assert.equal(actual, expected, 'embedded asset hash changed: ' + file);
}
const embeddedAvatars = {
  director: 'deepseek_anime_avatar.webp',
  codex: 'chatgpt_anime_avatar.webp',
  antigravity: 'gemini_anime_avatar.webp',
  dsh: 'deepseek_chibi_avatar.webp',
};
for (const [key, file] of Object.entries(embeddedAvatars)) {
  const uri = 'data:image/webp;base64,' + base64('assets/avatars/' + file);
  assert.ok(client.includes(key + ': "' + uri + '"'), 'wrong embedded avatar for ' + key);
  assert.ok(fs.statSync(path.join(root, 'assets/avatars/' + file)).size <= 64 * 1024, 'avatar file is too large: ' + file);
}
const embeddedPreviews = {
  precision: 'style-a-precision.webp',
  mission: 'style-b-mission.webp',
  editorial: 'style-c-editorial.webp',
};
for (const [key, file] of Object.entries(embeddedPreviews)) {
  const filePath = path.join(root, 'assets/previews/' + file);
  const bytes = fs.readFileSync(filePath);
  assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF', 'panel preview must be a WebP: ' + file);
  assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WEBP', 'panel preview must be a WebP: ' + file);
  assert.equal(bytes.toString('ascii', 12, 16), 'VP8 ', file);
  assert.deepEqual([bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff], [480, 300], file);
  assert.ok(bytes.length >= 4 * 1024 && bytes.length <= 64 * 1024, 'panel preview size is out of range: ' + file);
  const uri = 'data:image/webp;base64,' + base64('assets/previews/' + file);
  assert.ok(client.includes(key + ': "' + uri + '"'), 'wrong embedded panel preview for ' + key);
}
assert.equal(client.match(/data:image\/webp;base64,/g)?.length, 7, 'four avatars and three panel previews must be embedded');
assert.ok(client.includes('data:image/png;base64,' + base64('assets/workbuddy-logo.png')), 'wrong WorkBuddy mark');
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
assert.ok(client.includes("PANEL_STYLE_KEY = 'aiwb.panelStyle'"), 'client is missing the persisted panel style key');
assert.ok(client.includes('function useAvatarMode('), 'client is missing the avatar mode hook');
assert.ok(client.includes('function usePanelStyle('), 'client is missing the panel style hook');
assert.ok(client.includes('function AppearanceDialog('), 'client is missing the appearance dialog');
assert.ok(client.includes('虚拟形象模式'), 'client is missing the virtual persona setting');
assert.ok(client.includes('面板风格'), 'client is missing the panel style setting');
assert.ok(client.includes('智核指挥舱'), 'client is missing Scheme B Mission Deck');
assert.ok(client.includes('编辑部画布'), 'client is missing Scheme C Editorial Atelier');
assert.ok(client.includes('function workflowProgressSegments('), 'client is missing segmented workflow progress');
assert.ok(client.includes('const AVATAR_IMAGES = {'), 'client is missing the community avatar image map');
assert.ok(client.includes('const PANEL_STYLE_PREVIEWS = {'), 'client is missing the panel style preview image map');
assert.ok(client.includes('aiwb-avatar-img'), 'client is missing img-based virtual persona rendering');
assert.ok(client.includes('aiwb-style-thumb-img'), 'client is missing real-render panel style thumbnails');
assert.ok(!client.includes('WhaleMaidArt'), 'retired hand-drawn avatar art must not return');
assert.ok(!client.includes('鲸鱼女仆'), 'director must not use the retired whale maid persona');
assert.ok(!client.includes("'总'"), 'director must not show the retired 总 badge');
assert.ok(client.includes("'子'"), 'DSH subagent must show the 子 corner badge');
assert.ok(client.includes('isSubagent && !showPortrait'), 'the 子 badge must be limited to the official-mode DSH subagent mark');
assert.ok(client.includes('const wantsPortrait = virtual && Boolean(avatarSrc);'), 'virtual mode must be the only source of portrait marks');
assert.ok(client.includes('workflowIdsFromContent'), 'client is missing inline board workflow reconstruction');
assert.ok(client.includes('function QuotaRing('), 'client is missing percentage-ring quota rendering');
assert.ok(client.includes('aiwb-logo-claude') && client.includes('Claude Code'), 'client is missing Claude Code');
assert.ok(!client.includes('dangerouslySetInnerHTML'), 'client must render untrusted outputs as text nodes');
assert.ok(client.includes('WORKBUDDY_LOGO_DATA_URI'), 'client is missing the WorkBuddy platform icon');
assert.ok(client.includes('WorkBuddy credits'), 'client is missing WorkBuddy credits hints');
assert.ok(client.includes('DeepSeek 账户余额'), 'client is missing DeepSeek balance hints');
assert.ok(client.includes("function isRetiredAntigravityGroup("), 'client is missing defensive Antigravity group filtering');

for (const feature of [
  'aiwb-topbar', 'aiwb-run-strip', 'aiwb-list-foot', 'data-mobile-view', 'data-panel-style', 'aiwb-director-brief',
  'aiwb-b-shell', 'aiwb-b-topology', 'aiwb-b-compare-grid', 'aiwb-b-inspector', 'aiwb-b-dock', 'aiwb-b-mobile-nav',
  'aiwb-c-shell', 'aiwb-c-topbar', 'aiwb-c-quota-popover', 'aiwb-c-sidebar', 'aiwb-c-dossier',
]) {
  assert.ok(client.includes(feature), `panel component missing: ${feature}`);
}
assert.doesNotMatch(client, /window\.confirm\s*\(|\bOverviewStats\b/);
const cssMatch = client.match(/const CSS = `([\s\S]*?)`;/);
assert.ok(cssMatch, 'client CSS block was not found');
const css = cssMatch[1];
assert.equal(css.split('{').length, css.split('}').length, 'CSS braces are unbalanced');
const paletteMatch = css.match(/\/\* aiwb-palette:start \*\/([\s\S]*?)\/\* aiwb-palette:end \*\//);
assert.ok(paletteMatch, 'the Precision Rail colour palette block is missing');
const paletteCss = paletteMatch[1];
const cssWithoutPalette = css.replace(paletteMatch[0], '');
assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(cssWithoutPalette), 'CSS must not use raw colours outside the A/B/C palettes');
assert.ok(!/\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(cssWithoutPalette), 'CSS must not use raw rgb/hsl colours outside the A/B/C palettes');

const outsideCss = client.replace(cssMatch[0], '');
assert.doesNotMatch(outsideCss, /https?:\/\/|['"\x60]\/\/[a-z0-9.-]+\/|\burl\s*\(|@import\b/i, 'external client resources are forbidden');
assert.doesNotMatch(outsideCss, /#[a-f\d]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk|light-dark)\s*\(/i, 'raw inline colour outside the palettes');
assert.doesNotMatch(css, /\$\{|\bimage-set\s*\(|https?:\/\//i, 'only static, local CSS is allowed');
const expectedPalettes = {
  light: {
    'bg': '#F2F2F7', 'surface': '#FFFFFF', 'surface-subtle': '#F7F7FA', 'elevated': '#EFEFF4',
    'border': '#E5E5EA', 'border-strong': '#D1D1D6', 'border-stronger': '#AEAEB2', 'text': '#1D1D1F',
    'text-2': '#515154', 'text-3': '#6E6E73', 'primary': '#0071E3', 'on-primary': '#FFFFFF',
    'accent': '#0071E3', 'accent-2': '#5856D6', 'info': '#0071E3', 'success': '#177E36',
    'warning': '#B45309', 'warning-fill': '#D97706', 'danger': '#D92D20', 'codex': '#0E7490',
    'antigravity': '#C2410C', 'claude': '#B54427', 'workbuddy': '#15803D', 'dsh': '#4338CA', 'on-accent': '#FFFFFF',
    'mask': '#1D1D1F', 'official-deepseek': '#4D6BFE', 'official-codex': '#3941FF', 'official-antigravity': '#4285F4',
  },
  dark: {
    'bg': '#0C0C0E', 'surface': '#1C1C1E', 'surface-subtle': '#242426', 'elevated': '#2C2C2E',
    'border': '#313136', 'border-strong': '#3E3E44', 'border-stronger': '#52525A', 'text': '#F5F5F7',
    'text-2': '#AEAEB2', 'text-3': '#8E8E93', 'primary': '#0A84FF', 'on-primary': '#08090B',
    'accent': '#0A84FF', 'accent-2': '#9D9BFF', 'info': '#409CFF', 'success': '#30D158',
    'warning': '#FF9F0A', 'warning-fill': '#FF9F0A', 'danger': '#FF6961', 'codex': '#38BDF8',
    'antigravity': '#FB923C', 'claude': '#FF9977', 'workbuddy': '#34D399', 'dsh': '#939BFF', 'on-accent': '#08090B',
    'mask': '#000000', 'official-deepseek': '#8AB4FF', 'official-codex': '#B1A7FF', 'official-antigravity': '#60A5FA',
  },
  missionLight: {
    'bg': '#F5F6F8', 'surface': '#FFFFFF', 'surface-subtle': '#F4F8FC', 'elevated': '#E7F0F7',
    'border': '#DBE4EC', 'border-strong': '#C2D1DF', 'border-stronger': '#93A7BB', 'text': '#101C2B',
    'text-2': '#485D72', 'text-3': '#728399', 'primary': '#075E8A', 'on-primary': '#FFFFFF',
    'accent': '#036894', 'accent-2': '#3357B0', 'info': '#075985', 'success': '#086747',
    'warning': '#92400E', 'warning-fill': '#CB6708', 'danger': '#B91C1C', 'codex': '#036787',
    'antigravity': '#9B4606', 'claude': '#AD4126', 'workbuddy': '#09674E', 'dsh': '#4942BD', 'on-accent': '#FFFFFF',
    'mask': '#091624', 'official-deepseek': '#4D6BFE', 'official-codex': '#3941FF', 'official-antigravity': '#4285F4',
  },
  missionDark: {
    'bg': '#090A0D', 'surface': '#111318', 'surface-subtle': '#151821', 'elevated': '#1E2330',
    'border': '#242A38', 'border-strong': '#323A4E', 'border-stronger': '#465068', 'text': '#F0F4F8',
    'text-2': '#9CA6BA', 'text-3': '#677288', 'primary': '#F0F4F8', 'on-primary': '#090A0D',
    'accent': '#38BDF8', 'accent-2': '#93C5FD', 'info': '#38BDF8', 'success': '#34D399',
    'warning': '#FBBF24', 'warning-fill': '#F59E0B', 'danger': '#F87171', 'codex': '#38BDF8',
    'antigravity': '#FBBF24', 'claude': '#FF9977', 'workbuddy': '#34D399', 'dsh': '#939BFF', 'on-accent': '#090A0D',
    'mask': '#000000', 'official-deepseek': '#7DD3FC', 'official-codex': '#A5B4FC', 'official-antigravity': '#60A5FA',
  },
  editorialLight: {
    'bg': '#FAF9F6', 'surface': '#FFFFFF', 'surface-subtle': '#F4F1EA', 'elevated': '#ECE7DD',
    'border': '#E6E1D6', 'border-strong': '#D4CDC0', 'border-stronger': '#B6ADA0', 'text': '#1C1917',
    'text-2': '#57534E', 'text-3': '#8A8277', 'primary': '#A14607', 'on-primary': '#FFFFFF',
    'accent': '#A14607', 'accent-2': '#7C5832', 'info': '#1D4ED8', 'success': '#157F3D',
    'warning': '#9A4306', 'warning-fill': '#D97706', 'danger': '#B91C1C', 'codex': '#0F6B7A',
    'antigravity': '#A14607', 'claude': '#AD4126', 'workbuddy': '#0F7657', 'dsh': '#4F46E5', 'on-accent': '#FFFFFF',
    'mask': '#1C1917', 'official-deepseek': '#4D6BFE', 'official-codex': '#3941FF', 'official-antigravity': '#4285F4',
  },
  editorialDark: {
    'bg': '#141311', 'surface': '#1C1A17', 'surface-subtle': '#23201C', 'elevated': '#2B2722',
    'border': '#322E28', 'border-strong': '#433D35', 'border-stronger': '#585046', 'text': '#ECE8E1',
    'text-2': '#ACA499', 'text-3': '#7B746A', 'primary': '#E59A46', 'on-primary': '#141311',
    'accent': '#E59A46', 'accent-2': '#D4A574', 'info': '#60A5FA', 'success': '#4ADE80',
    'warning': '#F5B742', 'warning-fill': '#F5B742', 'danger': '#F87171', 'codex': '#22D3EE',
    'antigravity': '#FB923C', 'claude': '#FFA381', 'workbuddy': '#34D399', 'dsh': '#A5B4FC', 'on-accent': '#141311',
    'mask': '#000000', 'official-deepseek': '#8AB4FF', 'official-codex': '#B1A7FF', 'official-antigravity': '#60A5FA',
  },
};
const paletteSelectors = [
  [':root', expectedPalettes.light],
  ['body[data-ds-dark-theme]', expectedPalettes.dark],
  ['[data-panel-style="mission"]', expectedPalettes.missionLight],
  ['body[data-ds-dark-theme] [data-panel-style="mission"]', expectedPalettes.missionDark],
  ['[data-panel-style="editorial"]', expectedPalettes.editorialLight],
  ['body[data-ds-dark-theme] [data-panel-style="editorial"]', expectedPalettes.editorialDark],
];
const parsedBlocks = [...paletteCss.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => [m[1].trim(), m[2]]);
assert.equal(parsedBlocks.length, paletteSelectors.length, 'all 6 A/B/C light/dark palette blocks must be declared');
const parsePalette = (block) => Object.fromEntries(
  [...block.matchAll(/--aiwb-([a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\s*;/g)].map((match) => [match[1], match[2].toUpperCase()]),
);
for (let i = 0; i < paletteSelectors.length; i += 1) {
  const [expectedSel, expectedMap] = paletteSelectors[i];
  const [actualSel, actualBlock] = parsedBlocks[i];
  assert.equal(actualSel, expectedSel, `palette block #${i + 1} selector mismatch`);
  assert.equal((actualBlock.match(/--aiwb-/g) ?? []).length, 29, 'duplicate or missing palette tokens');
  assert.deepEqual(parsePalette(actualBlock), expectedMap, `palette block "${expectedSel}" does not match expected tokens`);
}
const paletteSkeleton = paletteCss
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/--aiwb-[a-z0-9-]+\s*:\s*#[0-9A-Fa-f]{6}\s*;/g, '')
  .replace(/\s+/g, '');
assert.equal(
  paletteSkeleton,
  ':root{}body[data-ds-dark-theme]{}[data-panel-style="mission"]{}body[data-ds-dark-theme][data-panel-style="mission"]{}[data-panel-style="editorial"]{}body[data-ds-dark-theme][data-panel-style="editorial"]{}',
  'palette block must contain only the 6 declared 29-token blocks',
);
assert.ok(css.includes('body[data-ds-dark-theme]'), 'dark palette must follow the DSH body theme attribute');
assert.ok(!/\burl\s*\(/i.test(cssWithoutPalette), 'CSS must not load images, fonts or other remote resources');
assert.ok(!/@import\b/i.test(cssWithoutPalette), 'CSS must not import external stylesheets');
assert.ok(
  !/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk|light-dark)\s*\(/i.test(cssWithoutPalette),
  'CSS must not use raw rgb/hsl or other colour functions outside the A/B/C palettes (color-mix is allowed)',
);

// Named CSS colours are another way to hard-code a palette value. Scan declaration
// values (not selectors or custom-property names) and allow only transparent/currentColor.
const NAMED_COLORS = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/));
for (const [, value] of outsideCss.matchAll(/\b(?:background(?:Color)?|color|fill|stroke|borderColor)\s*:\s*['"]([a-z]+)['"]/gi)) {
  assert.ok(!NAMED_COLORS.has(value.toLowerCase()), 'raw inline named colour: ' + value);
}
const cssDeclarations = [...cssWithoutPalette.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]*)/g)];
for (const declaration of cssDeclarations) {
  const value = declaration[2]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/"[^"]*"|'[^']*'/g, '');
  const found = (value.toLowerCase().match(/[a-z]+/g) ?? []).find((token) => NAMED_COLORS.has(token));
  assert.ok(!found, `CSS property "${declaration[1]}" uses a raw named colour ("${found}") outside the A/B/C palettes`);
}

for (const [, size] of css.matchAll(/font-size:\s*([\d.]+)px/g)) {
  assert.ok(Number(size) >= 11, `font-size below 11px: ${size}px`);
}
const allowedThemeTokens = new Set(Object.keys(expectedPalettes.light).map((token) => `--aiwb-${token}`));
for (const [, token] of cssWithoutPalette.matchAll(/(--aiwb-[\w-]+)\s*:/g)) {
  assert.ok(!allowedThemeTokens.has(token), 'cannot override palette token ' + token);
}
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
  'lib/workbuddy-ipc.js',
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
assert.match(changelog, /## 1\.4\.0/);
assert.match(changelog, /## 1\.3\.0/);
assert.match(changelog, /## 1\.2\.0/);
assert.match(changelog, /## 1\.1\.0/);
assert.match(changelog, /## 1\.0\.0/);
const readme = read('README.md');
assert.match(readme, /AI 工作台 v1\.4/);
assert.match(readme, /\/multi-ai/);
assert.match(readme, /静默精工台/);
assert.match(readme, /智核指挥舱/);
assert.match(readme, /编辑部画布/);
assert.match(readme, /mission-deck-desktop\.png/);
assert.match(readme, /editorial-light\.png/);
assert.match(readme, /quota-v1\.4-light\.png/);
assert.match(readme, /虚拟形象模式/);
assert.match(readme, /THIRD_PARTY_NOTICES\.md/);
assert.match(readme, /WorkBuddy/);
assert.match(readme, /credits/);
assert.match(readme, /推送 GitHub/);
assert.match(readme, /原生会话历史/);
assert.match(readme, /quota-v1\.3-light\.png/);
assert.ok(!readme.includes('C:\\Users\\'), 'README must not contain maintainer-specific absolute paths');
const notices = read('THIRD_PARTY_NOTICES.md');
assert.match(notices, /DeepSeek/);
assert.match(notices, /Codex/);
assert.match(notices, /Antigravity/);
assert.match(notices, /WorkBuddy/);

console.log(`Bundle check passed: ${pkg.name}@${pkg.version}, ${jsFiles.length} JS files, ${usedTokens.size} theme tokens, 6×29-token A/B/C palettes verified.`);
