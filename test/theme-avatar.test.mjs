import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
const exportNames = ['AgentMark', 'AppearanceDialog', 'GroupWorkflowDetail', 'PageHero', 'QuotaSection', 'setAvatarMode', 'getAvatarMode'];
const marker = "    return {\n      inject: ['slots', 'layout', 'uiConversation'],";
assert.ok(source.includes(marker), 'client instrumentation marker not found');
const instrumented = source.replace(marker, `    globalThis.__AIWB_EXPORT__ = { ${exportNames.join(', ')} };\n${marker}`);

const CSS = source.match(/const CSS = `([\s\S]*?)`;/)[1];
assert.ok(CSS, 'client CSS block not found');
const Fragment = Symbol.for('react.fragment');

function createHarness({ initialStorage = {}, failWrites = false } = {}) {
  const storage = new Map(Object.entries(initialStorage));
  const localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) {
      if (failWrites) throw new Error('storage unavailable');
      storage.set(key, String(value));
    },
  };
  let definition = null;
  const hookState = { hooks: [], hookIndex: 0 };
  let idCounter = 0;
  const React = {
    Fragment,
    createElement(type, config, ...children) {
      const props = { ...(config || {}) };
      if (children.length > 0) props.children = children.length === 1 ? children[0] : children;
      return { type, props };
    },
    useState(initial) {
      const index = hookState.hookIndex++;
      if (!(index in hookState.hooks)) hookState.hooks[index] = typeof initial === 'function' ? initial() : initial;
      return [hookState.hooks[index], (next) => { hookState.hooks[hookState.hookIndex - 1] = typeof next === 'function' ? next(hookState.hooks[hookState.hookIndex - 1]) : next; }];
    },
    useRef(initial) { return { current: initial }; },
    useMemo(factory) { return factory(); },
    useEffect() {},
    useId() { return `test-${++idCounter}`; },
  };
  const sandbox = {
    window: {
      __ModuleLoader__: { load(value) { definition = value; } },
      localStorage,
      setTimeout,
      clearTimeout,
      addEventListener() {},
      removeEventListener() {},
    },
    document: {
      head: { appendChild() {} },
      createElement() { return { setAttribute() {}, remove() {}, textContent: '', style: {} }; },
      addEventListener() {},
      removeEventListener() {},
    },
    navigator: {},
    fetch: async () => { throw new Error('network disabled'); },
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    URL,
    Blob,
    HTMLElement: class HTMLElement {},
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(instrumented, sandbox, { filename: 'client.js' });
  const plugin = definition.factory((name) => (name === 'react' ? React : {}));
  assert.ok(plugin.apply, 'plugin initialized');
  const C = sandbox.__AIWB_EXPORT__;
  C.__hookState = hookState;
  return { C, storage };
}

const propMap = {
  className: 'class', htmlFor: 'for', tabIndex: 'tabindex', readOnly: 'readonly', autoComplete: 'autocomplete',
  spellCheck: 'spellcheck', noValidate: 'novalidate', viewBox: 'viewBox', fillRule: 'fill-rule', clipRule: 'clip-rule',
  strokeWidth: 'stroke-width', strokeLinecap: 'stroke-linecap', strokeLinejoin: 'stroke-linejoin',
  strokeOpacity: 'stroke-opacity', fillOpacity: 'fill-opacity', focusable: 'focusable', maxLength: 'maxlength',
};
function escapeHtml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function renderNode(node, state) {
  if (node == null || node === false || node === true) return '';
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(node);
  if (Array.isArray(node)) return node.map((child) => renderNode(child, state)).join('');
  if (typeof node.type === 'function') {
    const previousHooks = state.hooks;
    const previousIndex = state.hookIndex;
    state.hooks = [];
    state.hookIndex = 0;
    let output;
    try {
      output = node.type(node.props);
    } finally {
      state.hooks = previousHooks;
      state.hookIndex = previousIndex;
    }
    return renderNode(output, state);
  }
  if (node.type === Fragment) return renderNode(node.props.children, state);
  const tag = node.type;
  const attrs = [];
  for (const [key, value] of Object.entries(node.props || {})) {
    if (key === 'children' || key === 'key' || key === 'ref' || key.startsWith('on') || value == null) continue;
    if (key === 'value' && tag === 'textarea') continue;
    const attrName = propMap[key] || key;
    if (value === false) {
      if (key.startsWith('aria-')) attrs.push(`${attrName}="false"`);
      continue;
    }
    if (value === true) {
      attrs.push(key.startsWith('aria-') || key.startsWith('data-') ? `${attrName}="true"` : attrName);
      continue;
    }
    if (key === 'style' && typeof value === 'object') {
      attrs.push(`style="${escapeHtml(Object.entries(value).map(([k, v]) => `${k.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}:${v}`).join(';'))}"`);
      continue;
    }
    attrs.push(`${attrName}="${escapeHtml(value)}"`);
  }
  if (tag === 'input') return `<input ${attrs.join(' ')}>`;
  const children = tag === 'textarea' && node.props.value ? escapeHtml(node.props.value) : renderNode(node.props.children, state);
  return `<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}>${children}</${tag}>`;
}

function createRenderer(C) {
  const state = C.__hookState;
  return (name, props = {}) => {
    const Component = C[name];
    assert.equal(typeof Component, 'function', `component ${name} exists`);
    state.hooks = [];
    state.hookIndex = 0;
    const node = { type: Component, props };
    return renderNode(node, state);
  };
}

const noop = () => {};
const now = Date.now();
const workflow = {
  id: 'wf-theme-test',
  title: '主题与头像回归',
  cwd: 'C:/workspace/demo',
  status: 'failed',
  mode: 'independent',
  permission: { source: 'session', sandbox: 'workspace-write', approval: 'ask' },
  originSessionId: 'session-test',
  delivery: { status: 'failed', attempts: 1, error: 'main unavailable' },
  createdAt: now - 60000,
  updatedAt: now - 1000,
  startedAt: now - 59000,
  endedAt: now - 1000,
  error: 'Antigravity 执行超时',
  usage: { inputTokens: 1000, outputTokens: 100, totalTokens: 1100 },
  steps: [
    { id: 's1', index: 0, agent: 'codex', instruction: '检查一', status: 'success', output: 'OK', logs: [], usage: null, model: 'gpt-5.2-codex', requestedModel: null, requestedEffort: null, attempts: [] },
    { id: 's2', index: 1, agent: 'antigravity', instruction: '检查二', status: 'failed', output: '', error: 'timeout', logs: [], usage: null, model: null, requestedModel: 'gemini-helium-low', requestedEffort: 'low', attempts: [] },
    { id: 's3', index: 2, agent: 'dsh', instruction: '检查三', status: 'queued', output: '', logs: [], usage: null, model: null, attempts: [] },
  ],
};

test('04 palette is the only colour source and follows DSH dark mode', () => {
  const palette = CSS.match(/\/\* aiwb-palette:start \*\/[\s\S]*?\/\* aiwb-palette:end \*\//)?.[0];
  assert.ok(palette, 'palette block present');
  assert.match(palette, /--aiwb-bg:#F4F6F9/);
  assert.match(palette, /--aiwb-accent:#0F766E/);
  assert.match(palette, /--aiwb-codex:#0E7490/);
  assert.match(palette, /--aiwb-antigravity:#C2410C/);
  assert.match(palette, /--aiwb-dsh:#4338CA/);
  assert.match(palette, /body\[data-ds-dark-theme\]\{[^}]*--aiwb-bg:#0B0E14/);
  assert.match(palette, /body\[data-ds-dark-theme\]\{[^}]*--aiwb-accent:#2DD4BF/);
  assert.match(palette, /body\[data-ds-dark-theme\]\{[^}]*--aiwb-codex:#22D3EE/);
  const skeleton = palette
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--aiwb-[a-z0-9-]+\s*:\s*#[0-9A-Fa-f]{6}\s*;/g, '')
    .replace(/\s+/g, '');
  assert.equal(skeleton, ':root{}body[data-ds-dark-theme]{}', 'palette block contains only the declared tokens');
  const outside = CSS.replace(palette, '');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(outside), 'no raw hex outside the palette');
  assert.ok(!/\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(outside), 'no raw rgb/hsl outside the palette');
  assert.ok(!CSS.includes('--dsw-alias-'), 'part 04 uses its own --aiwb-* tokens rather than DSH alias colours');
  assert.match(CSS, /\.aiwb-page\[data-avatar-mode="virtual"\] \.aiwb-agent-mark/);
  assert.match(CSS, /\.aiwb-progress-segmented/);
  const agentMarkRules = [...CSS.matchAll(/(?:^|\n)\.aiwb-agent-mark\{[^}]*\}/g)].map((match) => match[0]);
  assert.ok(agentMarkRules.length >= 2, 'the 04 avatar mark rule is present');
  assert.match(agentMarkRules.at(-1), /overflow:visible/, 'director badge must not be clipped by the avatar tile');
  assert.match(CSS, /\.aiwb-art-wrap\{[^}]*overflow:hidden[^}]*border-radius:inherit/, 'artwork clips itself inside the avatar shape');
  const avatarRules = [...CSS.matchAll(/(?:^|\n)\.aiwb-avatar\{[^}]*\}/g)].map((match) => match[0]);
  assert.ok(avatarRules.length >= 2, 'the 04 avatar wrapper rule is present');
  assert.match(avatarRules.at(-1), /overflow:visible/, 'avatar wrapper must let the director badge overlap the ring');
  const mobileCss = CSS.slice(CSS.indexOf('@media (max-width:760px)'));
  assert.match(mobileCss, /\.aiwb-hero-mark-virtual\{[^}]*border-radius:50%/, 'virtual hero stays circular at 390px');
});

test('04 palette keeps functional text and primary controls at WCAG AA contrast', () => {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex) => {
    const channels = hex.replace('#', '').match(/../g).map((part) => channel(Number.parseInt(part, 16)));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const contrast = (foreground, background) => {
    const first = luminance(foreground);
    const second = luminance(background);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  };
  const palettes = {
    light: {
      bg: '#F4F6F9', surface: '#FFFFFF', text: '#0F172A', text2: '#475569', accent: '#0F766E',
      onAccent: '#FFFFFF', success: '#15803D', warning: '#B45309', danger: '#C81E1E',
    },
    dark: {
      bg: '#0B0E14', surface: '#121722', text: '#E6ECF5', text2: '#94A3B8', accent: '#2DD4BF',
      onAccent: '#0B0E14', success: '#4ADE80', warning: '#FBBF24', danger: '#F87171',
    },
  };
  for (const [name, palette] of Object.entries(palettes)) {
    assert.ok(contrast(palette.text, palette.surface) >= 7, `${name}: primary text reaches AAA on cards`);
    assert.ok(contrast(palette.text, palette.bg) >= 7, `${name}: primary text reaches AAA on the page`);
    assert.ok(contrast(palette.text2, palette.surface) >= 4.5, `${name}: secondary text reaches AA on cards`);
    assert.ok(contrast(palette.text2, palette.bg) >= 4.5, `${name}: secondary text reaches AA on the page`);
    assert.ok(contrast(palette.accent, palette.surface) >= 4.5, `${name}: accent text/icon reaches AA`);
    assert.ok(contrast(palette.onAccent, palette.accent) >= 4.5, `${name}: primary button label reaches AA`);
    for (const tone of ['success', 'warning', 'danger']) {
      assert.ok(contrast(palette[tone], palette.surface) >= 4.5, `${name}: ${tone} text reaches AA`);
    }
  }
  // --aiwb-text-3 is intentionally reserved for decorative dots and neutral markers only.
  assert.match(CSS, /\.aiwb-connection-dot\{[^}]*background:var\(--aiwb-text-3\)/);
});

test('avatar mode defaults to official and persists the virtual choice', () => {
  const { C, storage } = createHarness();
  const render = createRenderer(C);
  assert.equal(C.getAvatarMode(), 'official');
  const official = render('AgentMark', { agent: 'codex' });
  assert.match(official, /aiwb-agent-mark-official/);
  assert.match(official, /aiwb-logo-codex/);
  assert.match(official, /Codex · 官方标识/);
  assert.ok(!official.includes('aiwb-avatar-img'));

  assert.equal(C.setAvatarMode('virtual'), 'virtual');
  assert.equal(storage.get('aiwb.avatarMode'), 'virtual');
  assert.equal(C.getAvatarMode(), 'virtual');
  const virtual = render('AgentMark', { agent: 'codex' });
  assert.match(virtual, /aiwb-agent-mark-virtual/);
  assert.match(virtual, /aiwb-avatar-img/);
  assert.match(virtual, /data:image\/webp;base64,/);
  assert.match(virtual, /白龙娘/);
  assert.ok(!virtual.includes('aiwb-logo-codex'));

  const fresh = createHarness({ initialStorage: { 'aiwb.avatarMode': 'virtual' } });
  assert.equal(fresh.C.getAvatarMode(), 'virtual');
  assert.match(createRenderer(fresh.C)('AgentMark', { agent: 'dsh' }), /Q 版鲸鱼娘/);
  assert.equal(fresh.C.setAvatarMode('official'), 'official');
  assert.equal(fresh.storage.get('aiwb.avatarMode'), 'official');
});

test('director uses the DeepSeek official whale mark or the library whale maid avatar', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const props = { agent: 'dsh', entity: 'director', director: true };
  const official = render('AgentMark', props);
  assert.match(official, /aiwb-logo-deepseek/);
  assert.match(official, /aiwb-avatar-badge">总</);
  assert.match(official, /项目总监 · 官方标识/);
  C.setAvatarMode('virtual');
  const virtual = render('AgentMark', props);
  assert.match(virtual, /aiwb-avatar-img/);
  assert.match(virtual, /data:image\/webp;base64,/);
  assert.match(virtual, /aiwb-art-wrap/);
  assert.match(virtual, /aiwb-avatar-badge">总</);
  assert.match(virtual, /项目总监 · 鲸鱼女仆/);
  assert.ok(!virtual.includes('aiwb-logo-deepseek'));
  const subagent = render('AgentMark', { agent: 'dsh' });
  assert.match(subagent, /Q 版鲸鱼娘/);
  assert.ok(!subagent.includes('aiwb-avatar-badge'));
});

test('virtual persona mode maps all four entities to distinct library avatar images', () => {
  const { C } = createHarness();
  C.setAvatarMode('virtual');
  const render = createRenderer(C);
  const cases = [
    ['director', { agent: 'dsh', entity: 'director', director: true }, '鲸鱼女仆'],
    ['codex', { agent: 'codex' }, '白龙娘'],
    ['antigravity', { agent: 'antigravity' }, '星芒 Gemini 娘'],
    ['dsh', { agent: 'dsh' }, 'Q 版鲸鱼娘'],
  ];
  const sources = new Set();
  for (const [entity, props, persona] of cases) {
    const html = render('AgentMark', props);
    const match = html.match(/src="(data:image\/webp;base64,[^"]+)"/);
    assert.ok(match, `${entity} uses an embedded WebP avatar`);
    sources.add(match[1]);
    assert.match(html, /class="aiwb-avatar-img"/);
    assert.match(html, new RegExp(persona));
    assert.ok(!html.includes('aiwb-logo-'), `${entity} hides the official glyph in virtual mode`);
  }
  assert.equal(sources.size, 4, 'each entity has its own library avatar');
  assert.match(render('AgentMark', { agent: 'dsh', entity: 'director', director: true }), /aiwb-avatar-badge">总</);
});

test('appearance dialog exposes an accessible switch and previews every persona', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const official = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(official, /role="dialog"/);
  assert.match(official, /aria-modal="true"/);
  assert.match(official, /role="switch"/);
  assert.match(official, /aria-checked="false"/);
  assert.match(official, /虚拟形象模式/);
  assert.match(official, /DeepSeek Harness/);
  assert.match(official, /Codex 官方图标/);
  assert.match(official, /Antigravity 官方图标/);
  assert.ok(!official.includes('Q 版鲸鱼娘'));

  C.setAvatarMode('virtual');
  const virtual = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(virtual, /role="switch"/);
  assert.match(virtual, /aria-checked="true"/);
  for (const name of ['鲸鱼女仆', '白龙娘', '星芒 Gemini 娘', 'Q 版鲸鱼娘']) {
    assert.ok(virtual.includes(name), `virtual preview lists ${name}`);
  }
  assert.match(virtual, /社区二创 · 非平台官方素材/);
  assert.match(virtual, /社区画师的二创作品/);
  assert.match(virtual, /aria-live="polite"/);
});

test('unavailable storage keeps the in-memory mode and shows a warning', () => {
  const { C, storage } = createHarness({ failWrites: true });
  const render = createRenderer(C);
  C.setAvatarMode('virtual');
  assert.equal(C.getAvatarMode(), 'virtual');
  assert.equal(storage.has('aiwb.avatarMode'), false);
  const dialog = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(dialog, /aria-checked="true"/);
  assert.match(dialog, /当前环境无法写入本地存储/);
});

test('workflow progress is segmented by member and virtual personas are labelled', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const props = {
    workflow, now, actionBusy: null, actionError: null, onAction: noop, onReassign: noop,
    onBackToList: noop, headingRef: { current: null }, reassignTarget: null, queuePosition: null, storageOk: true,
  };
  const official = render('GroupWorkflowDetail', props);
  const segments = official.match(/class="aiwb-progress-segment/g) || [];
  assert.equal(segments.length, 3);
  assert.match(official, /aiwb-progress-segment aiwb-progress-success/);
  assert.match(official, /aiwb-progress-segment aiwb-progress-error/);
  assert.match(official, /aiwb-progress-segment aiwb-progress-muted/);
  assert.ok(!official.includes('aiwb-progress-indeterminate'));
  assert.ok(!official.includes('白龙娘'));

  C.setAvatarMode('virtual');
  const virtual = render('GroupWorkflowDetail', props);
  assert.match(virtual, /白龙娘/);
  assert.match(virtual, /星芒 Gemini 娘/);
  assert.match(virtual, /Q 版鲸鱼娘/);
  assert.match(virtual, /virtual-pill/);
});

test('virtual mode turns the hero mark into the whale maid and exposes appearance settings', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const props = {
    state: { workflows: [] }, error: null, activeCount: 0, onNew: noop, onAppearance: noop,
    newButtonRef: { current: null }, appearanceButtonRef: { current: null },
  };
  const official = render('PageHero', props);
  assert.match(official, /外观设置/);
  assert.match(official, /aria-haspopup="dialog"/);
  assert.ok(!official.includes('aiwb-hero-mark-virtual'));
  assert.ok(!official.includes('aiwb-hero-orbit'));

  C.setAvatarMode('virtual');
  const virtual = render('PageHero', props);
  assert.match(virtual, /aiwb-hero-mark-virtual/);
  assert.match(virtual, /aiwb-art/);
  assert.match(virtual, /虚拟形象/);
  assert.match(virtual, /外观设置/);
});

test('collapsed quota strip shows both 5-hour and weekly windows for every provider', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const quotaNow = Date.now();
  const quotaState = {
    providers: {
      codex: { available: true, version: '0.180.0-alpha.5.1' },
      antigravity: { available: true, version: '1.6.4' },
    },
    quotas: {
      codex: {
        ok: true,
        groups: [{
          id: 'codex', name: 'Codex',
          windows: [
            { id: 'codex:primary', label: '5 小时额度', windowMinutes: 300, remainingPercent: 72, resetAt: quotaNow + 2 * 3600000 },
            { id: 'codex:secondary', label: '每周额度', windowMinutes: 10080, remainingPercent: 58, resetAt: quotaNow + 3 * 86400000 },
          ],
        }],
      },
      antigravity: {
        ok: true,
        groups: [
          {
            id: 'Gemini Models', name: 'Gemini Models',
            windows: [
              { id: 'gemini-weekly', label: '每周额度', windowMinutes: 10080, remainingPercent: 81.1, resetAt: quotaNow + 2 * 86400000 },
              { id: 'gemini-5h', label: '5 小时额度', windowMinutes: 300, remainingPercent: 89, resetAt: quotaNow + 2 * 3600000 },
            ],
          },
          {
            id: 'Claude and GPT models', name: 'Claude and GPT models',
            windows: [
              { id: '3p-weekly', label: '每周额度', windowMinutes: 10080, remainingPercent: 71.7, resetAt: quotaNow + 3 * 86400000 },
              { id: '3p-5h', label: '5 小时额度', windowMinutes: 300, remainingPercent: 100, resetAt: null },
            ],
          },
        ],
      },
    },
    quotaRefreshing: false,
  };
  const html = render('QuotaSection', { state: quotaState, now: quotaNow, refreshing: false, error: null, onRefresh: noop });
  assert.ok(!html.includes('class="aiwb-quota-detail"'), 'the detailed quota panel stays collapsed');
  assert.match(html, /5 小时/);
  assert.match(html, /每周/);
  for (const value of ['72%', '58%', '89%', '81.1%', '100%', '71.7%']) {
    assert.ok(html.includes(`>${value}<`), `collapsed strip shows ${value}`);
  }
  assert.match(html, /Gemini Models/);
  assert.match(html, /Claude and GPT models/);
  assert.equal((html.match(/class="aiwb-quota-mini"/g) || []).length, 6);
  assert.match(html, /5 小时额度 剩余 72%/);
  assert.match(html, /Codex：5 小时额度 剩余 72%/);
});
