import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
const exportNames = [
  'GroupThread', 'GroupMemberBubble', 'ArtifactDialog', 'Artifacts', 'stepProgress',
  'WorkbenchPage', 'InlineConfirm', 'WorkflowPane', 'GroupWorkflowHead', 'GroupChatWorkflowBoard',
  'AgentMark', 'WorkbenchIcon', 'NewWorkflowModal', 'WorkflowItem', 'AppearanceDialog', 'GroupWorkflowDetail', 'PageHero', 'QuotaSection',
  'MissionTopology', 'MissionQuotaDock', 'MissionStage', 'MissionInspector', 'EditorialTopbar',
  'setAvatarMode', 'getAvatarMode', 'setPanelStyle', 'getPanelStyle',
];
const marker = "    return {\n      inject: ['slots', 'layout', 'uiConversation'],";
assert.ok(source.includes(marker), 'client instrumentation marker not found');
const instrumented = source.replace(marker, `    globalThis.__AIWB_EXPORT__ = { ${exportNames.join(', ')} };\n${marker}`);

const CSS = source.match(/const CSS = `([\s\S]*?)`;/)[1];
assert.ok(CSS, 'client CSS block not found');
const Fragment = Symbol.for('react.fragment');
const avatarBase64 = (name) => fs.readFileSync(path.join(root, 'assets', 'avatars', name), 'base64');
const previewBase64 = (name) => fs.readFileSync(path.join(root, 'assets', 'previews', name), 'base64');
const appearanceCard = (html, entity) => html.match(new RegExp(`data-entity="${entity}">([\\s\\S]*?)</div></div>`))?.[1] ?? '';

function createHarness({ initialStorage = {}, failWrites = false, failReads = false, fixture = null, request = null } = {}) {
  const storage = new Map(Object.entries(initialStorage));
  const localStorage = {
    getItem(key) { if (failReads) throw new Error('storage blocked'); return storage.has(key) ? storage.get(key) : null; },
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
      const hooks = hookState.hooks;
      if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial;
      return [hooks[index], (next) => { hooks[index] = typeof next === 'function' ? next(hooks[index]) : next; }];
    },
    useRef(initial) { return { current: initial }; },
    useMemo(factory) { return factory(); },
    useEffect(effect) { hookState.effects?.push(effect); },
    useId() { return `test-${++idCounter}`; },
  };
  const sandbox = {
    window: {
      __ModuleLoader__: { load(value) { definition = value; } },
      localStorage,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      requestAnimationFrame(callback) { callback(); },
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
    fetch: request ?? (async (url) => {
      if (!fixture) throw new Error('network disabled');
      const data = url.endsWith('/state')
        ? { workflows: [fixture], revision: 1, providersReady: true }
        : { workflow: fixture };
      return { ok: true, json: async () => data };
    }),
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

test('A/B/C palettes are the only colour source and follow DSH light/dark modes', () => {
  const palette = CSS.match(/\/\* aiwb-palette:start \*\/[\s\S]*?\/\* aiwb-palette:end \*\//)?.[0];
  assert.ok(palette, 'palette block present');
  const blocks = [...palette.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
  assert.equal(blocks.length, 6, 'all 6 theme blocks (A/B/C × light/dark) are declared');
  for (const block of blocks) {
    assert.equal((block.match(/--aiwb-/g) || []).length, 29);
    assert.match(block, /--aiwb-surface-subtle:/);
    assert.match(block, /--aiwb-workbuddy:/);
  }
  const [aLight, aDark, bLight, bDark, cLight, cDark] = blocks;
  assert.match(aLight, /--aiwb-bg:#F2F2F7/);
  assert.match(aLight, /--aiwb-primary:#0071E3/);
  assert.match(aLight, /--aiwb-accent:#0071E3/);
  assert.match(aDark, /--aiwb-bg:#0C0C0E/);
  assert.match(aDark, /--aiwb-surface:#1C1C1E/);
  assert.match(aDark, /--aiwb-primary:#0A84FF/);
  assert.match(aDark, /--aiwb-accent:#0A84FF/);
  assert.match(bLight, /--aiwb-bg:#F5F6F8/);
  assert.match(bLight, /--aiwb-accent:#036894/);
  assert.match(bDark, /--aiwb-bg:#090A0D/);
  assert.match(cLight, /--aiwb-bg:#FAF9F6/);
  assert.match(cLight, /--aiwb-accent:#A14607/);
  assert.match(cDark, /--aiwb-bg:#141311/);
  assert.match(cDark, /--aiwb-accent:#E59A46/);
  const skeleton = palette
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--aiwb-[a-z0-9-]+\s*:\s*#[0-9A-Fa-f]{6}\s*;/g, '')
    .replace(/\s+/g, '');
  assert.equal(
    skeleton,
    ':root{}body[data-ds-dark-theme]{}[data-panel-style="mission"]{}body[data-ds-dark-theme][data-panel-style="mission"]{}[data-panel-style="editorial"]{}body[data-ds-dark-theme][data-panel-style="editorial"]{}',
    'palette block contains only the 6 declared 29-token blocks',
  );
  const outside = CSS.replace(palette, '');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(outside), 'no raw hex outside the palette');
  assert.ok(!/\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(outside), 'no raw rgb/hsl outside the palette');
  assert.ok(!CSS.includes('--dsw-alias-'), 'all styles use --aiwb-* tokens rather than DSH alias colours');
  assert.match(CSS, /\.aiwb-page\[data-avatar-mode="virtual"\] \.aiwb-agent-mark-virtual/);
  assert.match(CSS, /\.aiwb-progress-segmented/);
  const agentMarkRules = [...CSS.matchAll(/(?:^|\n)\.aiwb-agent-mark\{[^}]*\}/g)].map((match) => match[0]);
  assert.equal(agentMarkRules.length, 1, 'one base rule for avatar marks');
  assert.match(agentMarkRules.at(-1), /overflow:visible/, 'subagent badge must not be clipped by the avatar tile');
  assert.match(CSS, /\.aiwb-art-wrap\{[^}]*overflow:hidden[^}]*border-radius:inherit/, 'artwork clips itself inside the avatar shape');
  const avatarRules = [...CSS.matchAll(/(?:^|\n)\.aiwb-avatar\{[^}]*\}/g)].map((match) => match[0]);
  assert.equal(avatarRules.length, 1, 'one base rule for avatar wrappers');
  assert.match(avatarRules.at(-1), /overflow:visible/, 'avatar wrapper must let the subagent badge overlap the edge');
  const badgeRule = CSS.match(/(?:^|\n)\.aiwb-avatar-badge\{[^}]*\}/)?.[0];
  assert.ok(badgeRule, 'avatar badge rule exists');
  assert.match(badgeRule, /bottom:-4px;left:-4px/, 'subagent badge sits at bottom-left');
  assert.doesNotMatch(badgeRule, /right:/, 'subagent badge is not on the right');
  assert.match(CSS, /@media \(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(CSS, /font-size:(?:[0-9]|10)(?:\.\d+)?px/);
});

test('Floating Mica visual language unifies concentric corner scale, layering and motion across A/B/C', () => {
  const radii = {
    '--aiwb-r-window': 20,
    '--aiwb-r-island': 18,
    '--aiwb-r-card': 14,
    '--aiwb-r-inner': 10,
    '--aiwb-r-control': 8,
    '--aiwb-r-chip': 6,
  };
  let prev = Infinity;
  for (const [token, expectedPx] of Object.entries(radii)) {
    const match = CSS.match(new RegExp(`${token}:(\\d+)px`));
    assert.ok(match, `concentric radius token ${token} is declared`);
    const px = Number(match[1]);
    assert.equal(px, expectedPx, `${token} matches the concentric step`);
    assert.ok(px < prev, `${token} strictly steps down from outer container`);
    prev = px;
  }
  assert.match(CSS, /\.aiwb-modal\{[^}]*border-radius:var\(--aiwb-r-window\)/, 'modals use window radius');
  assert.match(CSS, /\.aiwb-c-quota-popover\{[^}]*border-radius:var\(--aiwb-r-window\)/, 'C quota popover uses window radius');
  assert.match(CSS, /\.aiwb-list-pane\{[^}]*border-radius:var\(--aiwb-r-island\)/, 'A rail uses island radius');
  assert.match(CSS, /\.aiwb-main\{[^}]*border-radius:var\(--aiwb-r-island\)/, 'A stage uses island radius');
  assert.match(CSS, /\.aiwb-b-rail\{[^}]*border-radius:var\(--aiwb-r-island\)/, 'B rail uses island radius');
  assert.match(CSS, /\.aiwb-b-stage\{[^}]*border-radius:var\(--aiwb-r-island\)/, 'B stage uses island radius');
  assert.match(CSS, /\.aiwb-b-inspector\{[^}]*border-radius:var\(--aiwb-r-island\)/, 'B inspector uses island radius');
  assert.match(CSS, /\.aiwb-c-sidebar\{[^}]*border-radius:var\(--aiwb-r-island\)/, 'C sidebar uses island radius');
  assert.match(CSS, /\.aiwb-board\{[^}]*border-radius:var\(--aiwb-r-island\)/, 'inline board uses island radius');
  assert.match(CSS, /\.aiwb-page\[data-panel-style="precision"\] \.aiwb-member\{[^}]*border-radius:var\(--aiwb-r-card\)/, 'A member cards use card radius');
  assert.match(CSS, /\.aiwb-quota-card\{[^}]*border-radius:var\(--aiwb-r-card\)/, 'quota cards use card radius');
  assert.match(CSS, /\.aiwb-b-compare-pane\{[^}]*border-radius:var\(--aiwb-r-card\)/, 'B compare panes use card radius');
  assert.match(CSS, /\.aiwb-wf-item\{[^}]*border-radius:var\(--aiwb-r-inner\)/, 'workflow items use inner radius');
  assert.match(CSS, /\.aiwb-btn,[^}]*border-radius:var\(--aiwb-r-control\)/, 'controls use control radius');
  assert.match(CSS, /\.aiwb-badge,[^}]*border-radius:var\(--aiwb-r-chip\)/, 'chips use chip radius');
  assert.match(CSS, /--aiwb-ease:cubic-bezier\(\.22,1,\.36,1\)/, 'unified Apple easing curve is declared');
  assert.match(CSS, /--aiwb-font-sans:-apple-system/, 'system sans font stack is declared');
  assert.match(CSS, /body\[data-ds-dark-theme\] :is\(\.aiwb-page,\.aiwb-board\)\{[^}]*--aiwb-rim:inset 0 1px 0/, 'dark theme uses subtle top inner rim highlight');
  assert.match(CSS, /@container aiwb \(max-width:900px\)\{[^}]*\.aiwb-workspace-wrap\{padding:0\}/, 'narrow screens drop outer island padding to avoid overflow');
});

test('all six A/B/C light/dark palettes keep functional text and controls at WCAG AA contrast', () => {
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
  const blocks = CSS.match(/\/\* aiwb-palette:start \*\/([\s\S]*?)\/\* aiwb-palette:end \*\//)[1];
  const palettes = [...blocks.matchAll(/([^{}]+)\{([^}]+)\}/g)];
  assert.equal(palettes.length, 6);
  for (const [, name, declarations] of palettes) {
    const palette = Object.fromEntries([...declarations.matchAll(/--aiwb-([\w-]+):(#[0-9A-F]{6});/g)]
      .map(([, key, hex]) => [key, hex]));
    assert.equal(Object.keys(palette).length, 29);
    assert.ok(contrast(palette['on-primary'], palette.primary) >= 4.5, `${name}: primary button label`);
    assert.ok(contrast(palette['text-2'], palette.elevated) >= 4.5, `${name}: secondary text on hover`);
    assert.ok(contrast(palette.text, palette.surface) >= 7, `${name}: primary text reaches AAA on cards`);
    assert.ok(contrast(palette.text, palette.bg) >= 7, `${name}: primary text reaches AAA on the page`);
    assert.ok(contrast(palette['text-2'], palette.surface) >= 4.5, `${name}: secondary text reaches AA on cards`);
    assert.ok(contrast(palette['text-2'], palette.bg) >= 4.5, `${name}: secondary text reaches AA on the page`);
    assert.ok(contrast(palette.accent, palette.surface) >= 4.5, `${name}: accent text/icon reaches AA`);
    assert.ok(contrast(palette['on-accent'], palette.accent) >= 4.5, `${name}: accent badge label reaches AA`);
    assert.ok(contrast(palette['on-accent'], palette.dsh) >= 4.5, `${name}: subagent badge label reaches AA`);
    for (const tone of ['success', 'warning', 'danger', 'codex', 'antigravity', 'workbuddy', 'claude', 'dsh', 'info', 'accent-2']) {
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

test('six roles × two avatar modes render the expected mark, label and badge', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const roleProps = {
    director: { agent: 'dsh', entity: 'director', director: true },
    dsh: { agent: 'dsh' },
    codex: { agent: 'codex' },
    antigravity: { agent: 'antigravity' },
    claude: { agent: 'claude' },
    workbuddy: { agent: 'workbuddy' },
  };
  const avatarUris = {
    director: 'data:image/webp;base64,' + avatarBase64('deepseek_anime_avatar.webp'),
    dsh: 'data:image/webp;base64,' + avatarBase64('deepseek_chibi_avatar.webp'),
    codex: 'data:image/webp;base64,' + avatarBase64('chatgpt_anime_avatar.webp'),
    antigravity: 'data:image/webp;base64,' + avatarBase64('gemini_anime_avatar.webp'),
  };
  assert.equal(new Set(Object.values(avatarUris)).size, 4, 'four distinct inlined virtual portraits');
  assert.notEqual(avatarUris.director, avatarUris.dsh, 'director whale girl and subagent chibi are different assets');
  const officialSpecs = {
    director: { logo: 'aiwb-logo-deepseek', label: '项目总监 · DeepSeek 官方鲸鱼标识' },
    dsh: { logo: 'aiwb-logo-deepseek', label: 'DSH 子代理 · DeepSeek 官方鲸鱼标识 · 子徽标', badge: true },
    codex: { logo: 'aiwb-logo-codex', label: 'Codex · 官方标识' },
    antigravity: { logo: 'aiwb-logo-antigravity', label: 'Antigravity · 官方标识' },
    claude: { logo: 'aiwb-logo-claude', label: 'Claude Code · 官方标识' },
    workbuddy: { logo: 'aiwb-logo-workbuddy', label: 'WorkBuddy · 官方标识', png: true },
  };
  const virtualSpecs = {
    director: { file: 'deepseek_anime_avatar.webp', label: '项目总监 · 鲸鱼娘' },
    dsh: { file: 'deepseek_chibi_avatar.webp', label: 'DSH 子代理 · Q 版鲸鱼娘' },
    codex: { file: 'chatgpt_anime_avatar.webp', label: 'Codex · 白龙娘' },
    antigravity: { file: 'gemini_anime_avatar.webp', label: 'Antigravity · 星芒 Gemini 娘' },
    claude: { label: 'Claude Code · 官方标识' },
    workbuddy: { label: 'WorkBuddy · 官方标识' },
  };
  for (const mode of ['official', 'virtual']) {
    C.setAvatarMode(mode);
    for (const [role, props] of Object.entries(roleProps)) {
      const html = render('AgentMark', props);
      assert.match(html, /role="img"/, `${mode}/${role}: exposes an image role`);
      assert.ok(!html.includes('>总<'), `${mode}/${role}: no retired 总 badge`);
      assert.ok(!html.includes('鲸鱼女仆'), `${mode}/${role}: no retired whale maid label`);
      if (mode === 'official') {
        const spec = officialSpecs[role];
        assert.ok(html.includes(spec.logo), `${mode}/${role}: uses ${spec.logo}`);
        assert.ok(!html.includes('aiwb-avatar-img'), `${mode}/${role}: uses no portrait in official mode`);
        assert.ok(!html.includes('aiwb-agent-mark-virtual'), `${mode}/${role}: official mark is not round`);
        assert.equal(html.includes('aiwb-avatar-badge'), Boolean(spec.badge), `${mode}/${role}: badge presence`);
        if (spec.badge) assert.match(html, /aiwb-avatar-badge[^>]*>子</, `${mode}/${role}: 子 badge label`);
        if (spec.png) assert.match(html, /data:image\/png;base64,/, `${mode}/${role}: WorkBuddy platform icon`);
        assert.ok(html.includes(`aria-label="${spec.label}"`), `${mode}/${role}: aria-label is ${spec.label}`);
        assert.ok(html.includes(`title="${spec.label}"`), `${mode}/${role}: title is ${spec.label}`);
      } else {
        const spec = virtualSpecs[role];
        if (spec.file) {
          assert.ok(html.includes(`src="${avatarUris[role]}"`), `${mode}/${role}: uses ${spec.file}`);
          assert.match(html, /class="aiwb-avatar-img"/, `${mode}/${role}: img portrait`);
          assert.match(html, /alt=""/, `${mode}/${role}: inner portrait is decorative beside the labelled mark`);
          assert.match(html, /aiwb-agent-mark-virtual/, `${mode}/${role}: round virtual mark`);
          assert.ok(!html.includes('aiwb-logo-'), `${mode}/${role}: hides the official glyph`);
          assert.ok(!html.includes('aiwb-avatar-badge'), `${mode}/${role}: no 子 badge in virtual mode`);
        } else {
          assert.ok(html.includes(officialSpecs[role].logo), `${mode}/${role}: keeps the platform icon`);
          assert.ok(!html.includes('aiwb-avatar-img'), `${mode}/${role}: platform icon has no virtual portrait`);
          assert.ok(!html.includes('aiwb-avatar-badge'), `${mode}/${role}: platform icon has no 子 badge`);
        }
        assert.ok(html.includes(`aria-label="${spec.label}"`), `${mode}/${role}: aria-label is ${spec.label}`);
        assert.ok(html.includes(`title="${spec.label}"`), `${mode}/${role}: title is ${spec.label}`);
      }
    }
  }
});

test('appearance dialog exposes panel style selector, avatar switch and 6-role preview', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const official = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(official, /role="dialog"/);
  assert.match(official, /aria-modal="true"/);
  assert.match(official, /role="radiogroup"/);
  assert.match(official, /面板风格/);
  for (const styleName of ['静默精工台', '智核指挥舱', '编辑部画布']) {
    assert.ok(official.includes(styleName), `style selector includes ${styleName}`);
  }
  assert.match(official, /role="switch"/);
  assert.match(official, /aria-checked="false"/);
  assert.match(official, /虚拟形象模式/);
  assert.match(official, /关闭时所有角色使用各自平台的官方标识/);
  assert.match(official, /DeepSeek 官方鲸鱼标识/);
  assert.match(official, /aiwb-avatar-badge[^>]*>子</);
  assert.match(official, /Codex 官方图标/);
  assert.match(official, /Antigravity 官方图标/);
  assert.match(official, /WorkBuddy 平台图标/);
  assert.ok(!official.includes('鲸鱼女仆'));
  assert.match(official, /平台官方标识 · DSH 子代理带「子」徽标/);
  const officialCardSpecs = {
    director: { includes: ['DeepSeek 官方鲸鱼标识', '无角标'], excludes: ['鲸鱼娘', 'aiwb-avatar-img', 'aiwb-avatar-badge'] },
    dsh: { includes: ['DeepSeek 官方鲸鱼标识 +「子」徽标', '左下角带「子」徽标', 'aiwb-avatar-badge'], excludes: ['Q 版鲸鱼娘', 'aiwb-avatar-img'] },
    codex: { includes: ['Codex 官方图标'], excludes: ['白龙娘', 'aiwb-avatar-img'] },
    antigravity: { includes: ['Antigravity 官方图标'], excludes: ['星芒 Gemini 娘', 'aiwb-avatar-img'] },
    claude: { includes: ['Claude Code 平台图标', 'aiwb-logo-claude'], excludes: ['aiwb-avatar-img'] },
    workbuddy: { includes: ['WorkBuddy 平台图标', 'aiwb-logo-workbuddy'], excludes: ['aiwb-avatar-img'] },
  };
  for (const [entity, spec] of Object.entries(officialCardSpecs)) {
    const card = appearanceCard(official, entity);
    assert.ok(card, `official preview card for ${entity} exists`);
    for (const text of spec.includes) assert.ok(card.includes(text), `official ${entity} card includes ${text}`);
    for (const text of spec.excludes) assert.ok(!card.includes(text), `official ${entity} card excludes ${text}`);
  }

  C.setAvatarMode('virtual');
  C.setPanelStyle('mission');
  const virtual = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(virtual, /aria-checked="true"/);
  assert.match(virtual, /当前：方案 B · 智核指挥舱/);
  assert.match(virtual, /开启后，项目总监切换为鲸鱼娘（无角标）/);
  for (const name of ['鲸鱼娘', '白龙娘', '星芒 Gemini 娘', 'Q 版鲸鱼娘']) {
    assert.ok(virtual.includes(name), `virtual preview lists ${name}`);
  }
  assert.ok(!virtual.includes('鲸鱼女仆'));
  assert.match(virtual, /社区二创 · 非平台官方素材/);
  assert.match(virtual, /aria-live="polite"/);
  const virtualCardSpecs = {
    claude: officialCardSpecs.claude,
    director: {
      includes: ['鲸鱼娘', '社区二创虚拟形象，无角标', 'data:image/webp;base64,' + avatarBase64('deepseek_anime_avatar.webp')],
      excludes: ['aiwb-logo-', 'aiwb-avatar-badge'],
    },
    dsh: {
      includes: ['Q 版鲸鱼娘', '二次元 Q 版，无角标', 'data:image/webp;base64,' + avatarBase64('deepseek_chibi_avatar.webp')],
      excludes: ['aiwb-logo-', 'aiwb-avatar-badge', '+「子」徽标'],
    },
    codex: {
      includes: ['白龙娘', 'data:image/webp;base64,' + avatarBase64('chatgpt_anime_avatar.webp')],
      excludes: ['aiwb-logo-', 'aiwb-avatar-badge'],
    },
    antigravity: {
      includes: ['星芒 Gemini 娘', 'data:image/webp;base64,' + avatarBase64('gemini_anime_avatar.webp')],
      excludes: ['aiwb-logo-', 'aiwb-avatar-badge'],
    },
    workbuddy: {
      includes: ['WorkBuddy 平台图标', 'aiwb-logo-workbuddy', 'data:image/png;base64,'],
      excludes: ['aiwb-avatar-img', 'aiwb-avatar-badge'],
    },
  };
  for (const [entity, spec] of Object.entries(virtualCardSpecs)) {
    const card = appearanceCard(virtual, entity);
    assert.ok(card, `virtual preview card for ${entity} exists`);
    for (const text of spec.includes) assert.ok(card.includes(text), `virtual ${entity} card includes ${text}`);
    for (const text of spec.excludes) assert.ok(!card.includes(text), `virtual ${entity} card excludes ${text}`);
  }
});

test('appearance style cards embed real WebP previews for A/B/C and mark the selected card', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  assert.equal((source.match(/data:image\/webp;base64,/g) ?? []).length, 7, 'client inlines four avatars and three previews');
  assert.equal((source.match(/data:image\/png;base64,/g) ?? []).length, 1, 'WorkBuddy platform icon remains the only PNG');
  const previews = {
    precision: 'style-a-precision.webp',
    mission: 'style-b-mission.webp',
    editorial: 'style-c-editorial.webp',
  };
  for (const [style, file] of Object.entries(previews)) {
    const bytes = fs.readFileSync(path.join(root, 'assets', 'previews', file));
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF', `${file} is a WebP container`);
    assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WEBP', `${file} is a WebP image`);
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8 ', file);
    assert.deepEqual([bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff], [480, 300], file);
    assert.ok(bytes.length >= 4 * 1024 && bytes.length <= 64 * 1024, `${file} keeps a sensible thumbnail size (${bytes.length} bytes)`);
  }
  const html = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  for (const [style, file] of Object.entries(previews)) {
    const uri = 'data:image/webp;base64,' + previewBase64(file);
    assert.ok(html.includes(`src="${uri}"`), `${style} uses inlined ${file}`);
  }
  assert.equal(html.match(/class="aiwb-style-thumb-img"/g)?.length, 3, 'all three style cards use real preview images');
  assert.equal(html.match(/aiwb-style-thumb-badge/g)?.length, 1, 'only the selected style shows the 当前 badge');
  assert.match(html, /data-style-option="precision"[^>]*aiwb-style-card-selected[\s\S]*?aiwb-style-thumb-badge">当前</);
  for (const legacy of ['aiwb-style-thumb-col', 'aiwb-style-thumb-bar', 'aiwb-style-thumb-editorial', 'aiwb-style-thumb-mission']) {
    assert.ok(!CSS.includes(legacy), `CSS wireframe thumbnail rule ${legacy} is removed`);
  }
  assert.match(CSS, /\.aiwb-style-thumb-img\{[^}]*width:100%;height:100%;object-fit:cover/, 'preview image fills the card without distortion');
  assert.match(CSS, /\.aiwb-style-card-selected \.aiwb-style-thumb\{[^}]*border-color:var\(--aiwb-accent\)/, 'selected thumbnail has an accent ring');
  assert.match(CSS, /\.aiwb-style-thumb-badge\{[^}]*background:var\(--aiwb-accent\)[^}]*color:var\(--aiwb-on-accent\)/, 'selected badge uses the contrast-checked accent pair');

  C.setPanelStyle('editorial');
  const selected = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(selected, /data-style-option="editorial"[^>]*aiwb-style-card-selected/);
  assert.equal(selected.match(/aiwb-style-thumb-badge/g)?.length, 1, 'selection badge moves with the chosen style');
  assert.match(selected, /data-style-option="editorial"[^>]*aiwb-style-card-selected[\s\S]*?aiwb-style-thumb-badge">当前</);
  assert.ok(!selected.includes('鲸鱼女仆'));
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

test('hero keeps clean app mark in both modes and exposes appearance settings', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const props = {
    state: { workflows: [] }, error: null, activeCount: 0, onNew: noop, onAppearance: noop,
    newButtonRef: { current: null }, appearanceButtonRef: { current: null },
  };
  const official = render('PageHero', props);
  assert.match(official, /<header class="aiwb-topbar"/);
  assert.match(official, /aiwb-logo-deepseek/);
  assert.match(official, /外观设置/);
  assert.match(official, /aria-haspopup="dialog"/);
  assert.ok(!official.includes('aiwb-avatar-img'));

  C.setAvatarMode('virtual');
  const virtual = render('PageHero', props);
  assert.match(virtual, /aiwb-hero-mark/);
  assert.match(virtual, /aiwb-logo-deepseek/);
  assert.ok(!virtual.includes('aiwb-avatar-img'), 'hero no longer swaps to whale maid');
  assert.match(virtual, /虚拟形象/);
  assert.match(virtual, /外观设置/);
});

test('WorkBuddy uses its platform icon in both avatar modes and is noted in appearance settings', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const official = render('AgentMark', { agent: 'workbuddy' });
  assert.match(official, /aiwb-logo-workbuddy/);
  assert.match(official, /data:image\/png;base64,/);
  assert.match(official, /WorkBuddy · 官方标识/);
  C.setAvatarMode('virtual');
  const virtual = render('AgentMark', { agent: 'workbuddy' });
  assert.match(virtual, /aiwb-logo-workbuddy/);
  assert.ok(!virtual.includes('aiwb-avatar-img'), 'WorkBuddy has no community virtual avatar');
  const dialog = render('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(dialog, /WorkBuddy 没有对应虚拟形象/);
});

test('collapsed quota strip uses percentage rings and credit/balance hints without Claude/GPT', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const quotaNow = Date.now();
  const quotaState = {
    providers: {
      codex: { available: true, version: '0.180.0-alpha.5.1' },
      antigravity: { available: true, version: '1.6.6' },
      workbuddy: { available: true, version: '2.185.0', desktopVersion: '5.13.2', defaultModel: 'custom-local:deepseek-v4-flash', defaultModelName: 'DeepSeek-V4 Flash' },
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
      workbuddy: {
        ok: true,
        remaining: 3465.1,
        total: 14917,
        percent: 23.23,
        planName: '高级版',
        isPaidUser: true,
        groups: [
          { id: 'plan_base', name: '套餐基础积分', total: 4000, remaining: 0, percent: 0 },
          { id: 'plan_bonus', name: '套餐赠送积分', total: 5000, remaining: 1757.1, percent: 35.14 },
          { id: 'benefit', name: '平台奖励积分', total: 5917, remaining: 1708, percent: 28.87 },
        ],
        fetchedAt: quotaNow - 1000,
      },
      deepseek: {
        ok: true,
        wallets: [{ currency: 'CNY', balance: '12.30' }],
        bonusWallets: [{ currency: 'CNY', balance: '5.00' }],
        fetchedAt: quotaNow - 1000,
      },
    },
    quotaRefreshing: false,
  };
  const html = render('QuotaSection', { state: quotaState, now: quotaNow, refreshing: false, error: null, onRefresh: noop });
  assert.ok(!html.includes('class="aiwb-quota-detail"'), 'the detailed quota panel stays collapsed');
  assert.match(html, /5 小时/);
  assert.match(html, /每周/);
  for (const value of ['72%', '58%', '89%', '81.1%']) {
    assert.ok(html.includes(`>${value}<`), `percentage ring shows ${value}`);
  }
  assert.match(html, /aiwb-quota-ring/);
  assert.equal((html.match(/class="aiwb-quota-ring [^"]*" role="img"/g) || []).length, 4, 'Codex and Gemini each render two percentage rings');
  assert.ok(!html.includes('Claude and GPT models'), 'retired Claude/GPT group is hidden');
  assert.ok(!html.includes('71.7%'), 'retired Claude/GPT percentages are hidden');
  assert.match(html, /Gemini Models/);
  assert.match(html, /预计 .* 重置/);
  assert.match(html, /WorkBuddy/);
  assert.match(html, /3,465\.1/);
  assert.match(html, /14,917 credits/);
  assert.match(html, /23\.2%/);
  assert.match(html, /本地模型不扣 credits/);
  assert.match(html, /DeepSeek/);
  assert.match(html, /充值余额/);
  assert.match(html, /¥12\.30/);
  assert.match(html, /赠金/);
  assert.match(html, /¥5\.00/);
  assert.match(html, /aiwb-quota-credit/);
  assert.equal((html.match(/class="aiwb-quota-wallet-row"/g) || []).length, 2);
  assert.match(html, /5 小时额度 剩余 72%/);
  assert.match(html, /Codex：5 小时额度 剩余 72%/);
});

test('expanded quota details show progress bars, reset times, credits breakdown and DeepSeek balance', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const quotaNow = Date.now();
  const resetAt = quotaNow + 3 * 3600000;
  const state = {
    providers: {
      codex: { available: true, version: '0.180.0-alpha.5.1' },
      antigravity: { available: true, version: '1.6.6' },
      workbuddy: { available: true, version: '2.185.0', defaultModel: 'custom-local:deepseek-v4-flash', defaultModelName: 'DeepSeek-V4 Flash' },
    },
    quotas: {
      codex: {
        ok: true,
        planType: 'plus',
        groups: [{ id: 'codex', name: 'Codex', windows: [{ id: 'codex:primary', label: '5 小时额度', windowMinutes: 300, remainingPercent: 5, resetAt }] }],
      },
      antigravity: {
        ok: true,
        groups: [
          { id: 'Gemini Models', name: 'Gemini Models', windows: [{ id: 'gemini-weekly', label: '每周额度', windowMinutes: 10080, remainingPercent: 81.1, resetAt }] },
          { id: 'Claude and GPT models', name: 'Claude and GPT models', windows: [{ id: '3p-weekly', label: '每周额度', windowMinutes: 10080, remainingPercent: 71.7, resetAt }] },
        ],
      },
      workbuddy: {
        ok: true,
        remaining: 3465.1,
        total: 14917,
        percent: 23.23,
        planName: '高级版',
        isPaidUser: true,
        groups: [{ id: 'plan_base', name: '套餐基础积分', total: 4000, remaining: 0, percent: 0 }],
        fetchedAt: quotaNow,
      },
      deepseek: {
        ok: true,
        wallets: [{ currency: 'CNY', balance: '12.30' }],
        bonusWallets: [{ currency: 'USD', balance: '1.5' }],
        fetchedAt: quotaNow,
      },
    },
  };
  const html = render('QuotaSection', { state, now: quotaNow, refreshing: false, error: null, onRefresh: noop, initialExpanded: true });
  assert.match(html, /class="aiwb-quota-detail"/);
  assert.doesNotMatch(html, /aiwb-quota-chips|aiwb-quota-ring|aiwb-quota-compact/);
  assert.match(html, /额度极低/);
  assert.equal((html.match(/class="aiwb-quota-card"/g) || []).length, 4);
  assert.match(html, /data-kind="workbuddy"/);
  assert.match(html, /data-kind="deepseek"/);
  assert.match(html, /预计重置：/);
  assert.match(html, /剩余 5%/);
  assert.match(html, /aiwb-progress-fill aiwb-progress-error/);
  assert.match(html, /套餐基础积分/);
  assert.match(html, /credits 构成/);
  assert.match(html, /DeepSeek Platform 账户/);
  assert.match(html, /充值余额/);
  assert.match(html, /\$1\.50/);
  assert.match(html, /没有固定额度窗口/);
  assert.ok(!html.includes('Claude and GPT models'));
  assert.ok(!html.includes('71.7%'));
});

test('mobile list opens a workflow and restores list view without discarding the selection', () => {
  const { C } = createHarness();
  const hooks = C.__hookState;
  function page() {
    hooks.hookIndex = 0;
    return C.WorkbenchPage();
  }
  function find(node, type) {
    if (Array.isArray(node)) return node.map((item) => find(item, type)).find(Boolean);
    if (!node?.props) return null;
    return node.type === type ? node.props : find(node.props.children, type);
  }
  assert.equal(page().props['data-mobile-view'], 'list');
  hooks.hooks[0] = { workflows: [workflow] };
  const pane = find(page(), C.WorkflowPane);
  pane.onSelect(workflow.id);
  assert.equal(page().props['data-mobile-view'], 'detail');
  const back = find(page(), 'main').children[0];
  back.props.onClick();
  const after = page();
  assert.equal(after.props['data-mobile-view'], 'list');
  assert.equal(find(after, C.WorkflowPane).selectedId, workflow.id);
  assert.match(CSS, /data-mobile-view="list"\] \.aiwb-main/);
  assert.match(CSS, /data-mobile-view="detail"\] \.aiwb-list-pane/);
});

test('member jump controls target unique articles, with one collapsed brief and deduplicated errors', () => {
  const { C } = createHarness();
  const html = createRenderer(C)('GroupWorkflowDetail', {
    workflow: { ...workflow, error: 'timeout' }, now, onAction: noop, onReassign: noop, actionError: 'main unavailable',
  });
  const targets = [...html.matchAll(/class="aiwb-jump" aria-controls="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(targets).size, workflow.steps.length);
  for (const id of targets) assert.ok(html.includes(`id="${id}"`));
  assert.match(html, /aiwb-brief-toggle[^>]+aria-expanded="false"/);
  assert.equal(html.split('main unavailable').length, 2);
  assert.equal(html.split('timeout').length, 2);
  assert.match(html, /改派给 WorkBuddy/);
});

test('inline cancellation needs a second click, disarms on blur and offers keep', () => {
  assert.doesNotMatch(source, /window\.confirm\s*\(/);
  const { C } = createHarness();
  let calls = 0;
  function draw() {
    C.__hookState.hookIndex = 0;
    return C.InlineConfirm({ label: '取消任务', confirmLabel: '确认取消', disabled: false, onConfirm: () => calls++ }).props;
  }
  const click = (index = 0) => draw().children[index].props.onClick();
  click();
  assert.equal(draw().children[0].props.children, '确认取消');
  click(1);
  click();
  draw().onBlur({ currentTarget: { contains: () => false }, relatedTarget: null });
  assert.equal(draw().children[0].props.children, '取消任务');
  assert.equal(calls, 0);
  click();
  click();
  assert.equal(calls, 1);
  const html = createRenderer(C)('GroupWorkflowHead', { workflow: { ...workflow, status: 'running' }, now, pendingCancel: true });
  assert.match(html, /正在取消…/);
  assert.match(html, /disabled/);
});

test('quota thresholds, stale results and missing percentages are represented honestly', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const state = { providers: { codex: { available: true } }, quotas: {
    codex: { ok: false, error: 'offline', groups: [{ windows: [10, 20, 21, null].map((remainingPercent) => ({ remainingPercent })) }] },
  } };
  const html = render('QuotaSection', { state, now, error: 'offline' });
  assert.match(html, /上次数据 · 可能已过期/);
  assert.match(html, /重试/);
  for (const tone of ['danger', 'warn', 'success', 'neutral']) assert.match(html, new RegExp(`aiwb-ring-${tone}`));
  const expanded = render('QuotaSection', { state, now, initialExpanded: true });
  assert.match(expanded, /暂无百分比/);
  assert.equal((expanded.match(/role="progressbar"/g) || []).length, 3);
});

test('DeepSeek preserves cached wallets on refresh error but hides them on sign-out', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const deepseek = { ok: false, error: 'offline', wallets: [{ currency: 'CNY', balance: '42.00' }] };
  const state = { quotas: { deepseek } };
  for (const initialExpanded of [false, true]) {
    deepseek.signedOut = false;
    const retained = render('QuotaSection', { state, now, initialExpanded });
    assert.match(retained, /¥42\.00/);
    assert.match(retained, /上次数据/);
    deepseek.signedOut = true;
    assert.doesNotMatch(render('QuotaSection', { state, now, initialExpanded }), /¥42\.00/);
  }
});

test('panel style defaults to precision (A), persists to localStorage, and falls back to memory on write failure', () => {
  const { C, storage } = createHarness();
  assert.equal(C.getPanelStyle(), 'precision');
  assert.equal(C.setPanelStyle('mission'), 'mission');
  assert.equal(storage.get('aiwb.panelStyle'), 'mission');
  assert.equal(C.setPanelStyle('C'), 'editorial');
  assert.equal(storage.get('aiwb.panelStyle'), 'editorial');
  assert.equal(C.setPanelStyle('unknown'), 'precision');

  const restored = createHarness({ initialStorage: { 'aiwb.panelStyle': 'mission' } });
  assert.equal(restored.C.getPanelStyle(), 'mission');

  const degraded = createHarness({ failWrites: true });
  assert.equal(degraded.C.setPanelStyle('editorial'), 'editorial');
  assert.equal(degraded.storage.has('aiwb.panelStyle'), false);
  const dialogHtml = createRenderer(degraded.C)('AppearanceDialog', { onClose: noop, fallbackFocus: noop });
  assert.match(dialogHtml, /当前：方案 C · 编辑部画布/);
  assert.match(dialogHtml, /当前环境无法写入本地存储/);
});

test('Scheme B Mission Deck renders 3-column cockpit, topology, parallel compare, reassign and mobile tabs', () => {
  const { C } = createHarness({ initialStorage: { 'aiwb.panelStyle': 'mission' } });
  const render = createRenderer(C);
  const stageHtml = render('MissionStage', {
    workflow, now, actionBusy: null, actionError: null, onAction: noop, onReassign: noop,
    onOpenInspector: noop, inspectorOpen: false, headingRef: { current: null },
  });
  assert.match(stageHtml, /aiwb-b-topology/);
  assert.match(stageHtml, /执行拓扑/);
  assert.match(stageHtml, /aiwb-b-compare-grid/);
  assert.match(stageHtml, /并排对比/);
  assert.match(stageHtml, /时间流/);
  assert.match(stageHtml, /aiwb-b-compare-tray/);
  assert.match(stageHtml, /改派给 Codex/);
  assert.match(stageHtml, /继续未完成成员/);
  assert.match(stageHtml, /aiwb-avatar-badge[^>]*>子</);

  const relayHtml = render('MissionTopology', {
    workflow: { ...workflow, mode: 'relay' }, now, focusedStepId: 's1', pendingCancel: false, onSelectStep: noop,
  });
  assert.match(relayHtml, /HANDOFF →/);

  const inspectorHtml = render('MissionInspector', {
    workflow,
    state: { providers: {}, quotas: { deepseek: { ok: true, wallets: [{ currency: 'CNY', balance: '128.50' }] } } },
    now, actionBusy: null, onAction: noop, onRefreshQuotas: noop, quotaRefreshing: false, quotaError: null,
    onAppearance: noop, appearanceButtonRef: { current: null }, inspectorOpen: false, onClose: noop,
  });
  assert.match(inspectorHtml, /任务检查器/);
  assert.match(inspectorHtml, /总监派工说明/);
  assert.match(inspectorHtml, /账户额度明细/);
  assert.match(inspectorHtml, /外观设置/);
  assert.match(inspectorHtml, /¥128\.50/);
  assert.ok(!inspectorHtml.includes('鲸鱼女仆'));

  const hooks = C.__hookState;
  hooks.hooks = [];
  hooks.hookIndex = 0;
  const pageNode = C.WorkbenchPage();
  assert.equal(pageNode.props['data-panel-style'], 'mission');
  const pageHtml = renderNode(pageNode, hooks);
  assert.match(pageHtml, /aiwb-b-shell/);
  assert.match(pageHtml, /aiwb-b-mobile-nav/);
  assert.match(pageHtml, /任务/);
  assert.match(pageHtml, /执行/);
  assert.match(pageHtml, /额度/);
});

test('Scheme C Editorial Atelier renders light topbar, quota capsule popover, collapsible sidebar and 860px dossier', () => {
  const { C } = createHarness({ initialStorage: { 'aiwb.panelStyle': 'editorial' } });
  const render = createRenderer(C);
  const topbarClosed = render('EditorialTopbar', {
    state: { providers: {}, quotas: { deepseek: { ok: true, wallets: [{ currency: 'CNY', balance: '88.00' }] } } },
    error: null, activeCount: 0, workflow,
    summaries: [
      { kind: 'codex', minPercent: 72, stale: false, tone: 'success' },
      { kind: 'antigravity', minPercent: 81, stale: false, tone: 'success' },
      { kind: 'workbuddy', percent: 23, stale: false, tone: 'success' },
      { kind: 'deepseek', wallets: [{ currency: 'CNY', balance: '88.00' }], stale: false, tone: 'brand' },
    ],
    quotaOpen: false, onToggleQuota: noop, onCloseQuota: noop, sidebarOpen: true, onToggleSidebar: noop,
    onNew: noop, onAppearance: noop, newButtonRef: { current: null }, appearanceButtonRef: { current: null },
    quotaRefreshing: false, quotaError: null, onRefreshQuotas: noop, now,
  });
  assert.match(topbarClosed, /aiwb-c-topbar/);
  assert.match(topbarClosed, /aiwb-c-quota-pill/);
  assert.match(topbarClosed, /Codex 72%/);
  assert.ok(!topbarClosed.includes('aiwb-c-quota-popover'));

  const topbarOpen = render('EditorialTopbar', {
    state: { providers: {}, quotas: { deepseek: { ok: true, wallets: [{ currency: 'CNY', balance: '88.00' }] } } },
    error: null, activeCount: 0, workflow,
    summaries: [
      { kind: 'codex', minPercent: 72, stale: false, tone: 'success' },
      { kind: 'antigravity', minPercent: 81, stale: false, tone: 'success' },
      { kind: 'workbuddy', percent: 23, stale: false, tone: 'success' },
      { kind: 'deepseek', wallets: [{ currency: 'CNY', balance: '88.00' }], stale: false, tone: 'brand' },
    ],
    quotaOpen: true, onToggleQuota: noop, onCloseQuota: noop, sidebarOpen: true, onToggleSidebar: noop,
    onNew: noop, onAppearance: noop, newButtonRef: { current: null }, appearanceButtonRef: { current: null },
    quotaRefreshing: false, quotaError: null, onRefreshQuotas: noop, now,
  });
  assert.match(topbarOpen, /aiwb-c-quota-popover/);
  assert.equal((topbarOpen.match(/class="aiwb-quota-card"/g) || []).length, 4);

  const hooks = C.__hookState;
  hooks.hooks = [];
  hooks.hookIndex = 0;
  C.WorkbenchPage();
  hooks.hooks[0] = { workflows: [workflow], providers: {}, quotas: {} };
  hooks.hookIndex = 0;
  const pageNode = C.WorkbenchPage();
  assert.equal(pageNode.props['data-panel-style'], 'editorial');
  const pageHtml = renderNode(pageNode, hooks);
  assert.match(pageHtml, /aiwb-c-shell/);
  assert.match(pageHtml, /aiwb-c-sidebar/);
  assert.match(pageHtml, /aiwb-c-dossier/);
});

// Run the mount effects for each root once. Re-render with the same state slots
// so a missing subscription cannot be masked by re-reading localStorage.
function mountedRoot(t, C, component, props) {
  const state = C.__hookState;
  const hooks = [];
  function render() {
    state.hookIndex = 0;
    state.hooks = hooks;
    return C[component](props);
  }
  state.effects = [];
  render();
  const effects = state.effects;
  delete state.effects;
  for (const effect of effects) {
    const cleanup = effect();
    if (cleanup) t.after(cleanup);
  }
  return render;
}

test('running members start compact, expand in place and preserve the timeline across snapshots', (t) => {
  const { C } = createHarness();
  const step = {
    agent: 'codex', id: 'running', status: 'running', instruction: '复核',
    logs: [{ text: '早期记录' }, { t: 15, kind: 'system', text: '已定位' }, { t: 30, kind: 'tool', text: '读取配置' }],
    reasoning: [{ at: 15, text: '已定位', kind: 'summary', truncated: true }],
    subagents: [{ id: 'child', name: '审查员', role: 'review', status: 'running', startedAt: 20,
      promptPreview: '检查接口', detail: { uri: 'private-rollout' } }],
    backend: { capabilities: { reasoning: 'content', subagents: 'status-only' } },
  };
  const data = { ...workflow, status: 'running', steps: [step] };
  const draw = mountedRoot(t, C, 'GroupThread', { workflow: data, now, showDirector: false });
  const html = () => renderNode(draw(), C.__hookState);
  assert.match(html(), /读取配置/);
  assert.match(html(), /查看进度/);
  assert.doesNotMatch(html(), /已定位|早期记录|检查接口|aiwb-loglist/);
  const bubble = findProps(draw(), (p) => p.step === step);
  const button = findProps(C.GroupMemberBubble(bubble), (p) => p.children === '查看进度');
  assert.equal(button['aria-expanded'], 'false');
  button.onClick();
  assert.match(html(), /思考摘要.*已定位（已截断）/);
  assert.equal(html().match(/已定位/g).length, 1);
  assert.match(html(), /工具.*读取配置/);
  assert.match(html(), /早期记录/);
  assert.match(html(), /<strong>审查员<\/strong> · review · 运行中.*检查接口/);
  assert.doesNotMatch(html(), /private-rollout/);
  data.steps = [{ ...step, logs: [...step.logs, { t: 40, text: '更新后' }] }];
  assert.match(html(), /收起详情.*更新后/);
  const progress = C.stepProgress({ ...step, logs: Array.from({ length: 500 }, (_, i) => ({ text: String(i) })) });
  assert.equal(progress.logs.length, 182);
});

test('missing reasoning, heartbeats and child completion are described according to capabilities', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const member = (patch) => render('GroupMemberBubble', { workflow, now, expanded: true,
    step: { id: 'a', status: 'running', agent: 'codex', ...patch } });
  assert.match(member({ agent: 'claude', backend: { provider: 'claude-code' } }), /官方子代理仅返回最终答复/);
  assert.match(member({ backend: { capabilities: { reasoning: 'none', subagents: 'none' } } }), /不提供思考文本.*不提供内部子代理/);
  assert.match(member({ logs: [{ text: '老日志' }] }), /可见性未知.*老日志/);
  const beats = member({ agent: 'dsh', logs: [1, 2, 3].map((t) => ({ text: `DSH 子代理仍在运行，已用 ${t} 秒`, t })) });
  assert.match(beats, /仅报告运行状态和心跳/);
  assert.doesNotMatch(beats, /已用 [12] 秒/);
  const child = { id: 'c', name: '校验', status: 'running' };
  for (const status of ['starting', 'running', 'unknown']) {
    const html = member({ status: 'success', subagents: [{ ...child, status }] });
    assert.match(html, /校验 · 结束状态未知/);
    assert.doesNotMatch(html, /校验 · 已完成/);
  }
  const ag = member({ agent: 'antigravity', backend: { capabilities: { reasoning: 'tokens-only', subagents: 'detailed' } },
    subagents: [{ ...child, status: 'completed', durationMs: 3000 }] });
  assert.match(ag, /仅报告思考 Token/);
  assert.match(ag, /<strong>校验<\/strong> · 已完成 · 3/);
});

test('result uses the digest, safe semantic Markdown and provider-reported file status', () => {
  const { C } = createHarness();
  const render = createRenderer(C);
  const output = '# 报告\n**要点**\n- `value`\n- <img src=x onerror=evil()>\n1. 检验\n```js\n<script>evil()</script>\n```';
  const step = { agent: 'codex', id: 's', output, digest: '简短交付', status: 'success',
    artifacts: [{ id: 'f', path: '报告.md', action: 'modified', status: 'requested' }] };
  const html = render('GroupMemberBubble', { workflow, now, expanded: true, step });
  assert.match(html, /产出说明.*简短交付/);
  assert.match(html, /文件产出.*报告.md.*修改 · 已请求/);
  assert.match(html, /<h3>报告<\/h3>.*<strong>要点<\/strong>.*<ul><li><code>value<\/code>.*<ol start="1">/);
  assert.match(html, /<pre><code>&lt;script&gt;/);
  assert.doesNotMatch(html, /<script|<img|dangerouslySetInnerHTML/);
  const compact = render('GroupMemberBubble', { workflow, now, step: { ...step, digest: '', output: '摘要' + '过'.repeat(250) + '结尾' } });
  assert.match(compact, /产出说明.*摘要.*…/);
  assert.doesNotMatch(compact, /结尾/);
});

test('file dialog follows opaque IDs, byte offsets, preview errors and explicit POST only', async () => {
  const calls = [];
  const responses = [
    [200, { text: '<b>汉</b>', totalBytes: 500000, truncated: true, nextOffset: 10 }],
    [200, { text: '后续', totalBytes: 500000, truncated: true, nextOffset: null }],
    [502, { error: '请检查文件关联' }], [200, { opened: true }],
    [415, { error: '二进制文件不支持文本预览。' }],
    [404, { error: '文件可能已删除。' }], [403, { error: '产出路径无效或越界。' }],
  ];
  const { C } = createHarness({ request: async (url, opts) => {
    calls.push([url, opts]);
    const [status, data] = responses.shift();
    return { ok: status === 200, status, json: async () => data };
  } });
  const state = C.__hookState;
  const file = { id: 'a?1', path: 'private.txt' };
  const props = { workflowId: 'w #', stepId: 's/1', file, onClose: noop };
  function draw() {
    state.hookIndex = 0;
    return C.ArtifactDialog(props);
  }
  const html = () => renderNode(draw(), state);
  const click = (label) => findProps(draw(), (p) => p.children === label).onClick();
  async function loadPage() {
    state.effects = [];
    const node = draw();
    node.props.ref.current = { showModal: noop, close: noop };
    for (const effect of state.effects) effect();
    delete state.effects;
    await new Promise((resolve) => setImmediate(resolve));
  }
  await loadPage();
  const base = '/ai-workbench/api/workflows/w%20%23/steps/s%2F1/artifacts/a%3F1';
  assert.equal(calls[0][0], base + '/preview?offset=0&limit=32768');
  assert.match(html(), /只读预览.*&lt;b&gt;汉/);
  click('下一页');
  await loadPage();
  assert.equal(calls[1][0], base + '/preview?offset=10&limit=32768');
  assert.match(html(), /后续.*已截断/);
  assert.doesNotMatch(html(), /下一页/);
  await click('用系统默认应用打开');
  assert.equal(calls[2][0], base + '/open');
  assert.equal(calls[2][1].method, 'POST');
  assert.equal(calls[2][1].body, '{}');
  assert.match(html(), /打开失败：请检查文件关联/);
  await click('用系统默认应用打开');
  assert.match(html(), /已请求系统默认应用/);
  for (const failure of ['二进制', '已删除', '越界']) {
    click(failure === '二进制' ? '上一页' : '重新读取');
    await loadPage();
    assert.ok(html().includes(failure));
  }
});

test('official availability gates creation, CLI posts locally and official plans require a conversation', async (t) => {
  const requests = [];
  const { C } = createHarness({ request: async (url, options) => {
    requests.push([url, JSON.parse(options.body)]);
    return { ok: true, json: async () => ({ workflow }) };
  } });
  const props = { providersReady: true, providers: { codex: { available: true } }, onCreated: noop,
    official: { codex: { available: false, hint: '启用 Codex 官方包' }, claudeCode: { available: false } } };
  let draw = mountedRoot(t, C, 'NewWorkflowModal', props);
  const radio = (value) => findProps(draw(), (p) => p.type === 'radio' && p.value === value);
  const submit = () => findProps(draw(), (p) => p.onSubmit).onSubmit({ preventDefault: noop });
  const html = () => renderNode(draw(), C.__hookState);
  assert.ok(radio('cli').checked && radio('official').disabled && radio('claude').disabled);
  assert.ok(html().includes('@deepseek-ai/dsh-subagent-claude-code'));
  assert.ok(html().includes('启用 Codex 官方包'));
  findProps(draw(), (p) => p.rows === 4).onChange({ target: { value: '  验收  ' } });
  await submit();
  assert.equal(requests[0][0], '/ai-workbench/api/workflows');
  assert.deepEqual(requests[0][1].steps, [{ agent: 'codex', backend: 'cli', instruction: '验收' }]);
  props.official = { codex: { available: true, providerName: 'codex' }, claudeCode: { available: true, providerName: 'claude-code' } };
  draw = mountedRoot(t, C, 'NewWorkflowModal', props);
  findProps(draw(), (p) => p.rows === 4).onChange({ target: { value: '验收' } });
  for (const agent of ['codex', 'claude']) {
    const option = radio(agent === 'codex' ? 'official' : agent);
    assert.equal(option.disabled, false);
    option.onChange();
    await submit();
    const command = findProps(draw(), (p) => p.id === 'aiwb-command').value;
    assert.match(command, /^\/multi-ai .*ai_workbench_create/);
    assert.deepEqual(JSON.parse(command.split('\n')[1]).steps, [{ agent, backend: 'official', instruction: '验收' }]);
    assert.equal(requests.length, 1);
    assert.ok(html().includes('不支持单独设置模型或推理强度'));
  }
  radio('workbuddy').onChange();
  await submit();
  assert.deepEqual(requests[1][1].steps, [{ agent: 'workbuddy', instruction: '验收' }]);
});

function findProps(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findProps(child, predicate);
      if (found) return found;
    }
  } else if (node?.props) {
    if (predicate(node.props, node.type)) return node.props;
    return findProps(node.props.children, predicate);
  }
}

test('appearance controls update existing page and loaded inline board, including memory-only sessions', async (t) => {
  for (const unavailable of [false, true]) {
    const { C, storage } = createHarness({ fixture: workflow, failReads: unavailable, failWrites: unavailable });
    const page = mountedRoot(t, C, 'WorkbenchPage', {});
    const board = mountedRoot(t, C, 'GroupChatWorkflowBoard', { workflowId: workflow.id, onOpenWorkflow: noop });
    const dialog = mountedRoot(t, C, 'AppearanceDialog', { onClose: noop });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(page().props['data-panel-style'], 'precision');
    assert.equal(board().props['data-avatar-mode'], 'official');
    assert.match(renderNode(board(), C.__hookState), /aiwb-logo-deepseek/, 'official board shows the DeepSeek whale mark');
    assert.match(renderNode(board(), C.__hookState), /aiwb-avatar-badge[^>]*>子</, 'official board gives the DSH subagent its 子 badge');
    findProps(dialog(), (p) => p.role === 'switch').onClick();
    for (const style of ['mission', 'editorial', 'precision']) {
      findProps(dialog(), (p) => p.type === 'radio' && p.value === style).onChange();
      for (const root of [page, board]) {
        const node = root();
        assert.equal(node.props['data-panel-style'], style);
        assert.equal(node.props['data-avatar-mode'], 'virtual');
        const html = renderNode(node, C.__hookState);
        assert.match(html, /主题与头像回归/);
        assert.match(html, /aiwb-avatar-img/, 'virtual mode swaps in portraits on page and inline board');
        assert.ok(!html.includes('aiwb-avatar-badge'), 'virtual mode drops the 子 badge on page and inline board');
        assert.match(html, /aria-label="项目总监 · 鲸鱼娘"/, 'director label names the whale girl');
        assert.match(html, /aria-label="DSH 子代理 · Q 版鲸鱼娘"/, 'subagent label names the chibi without a badge');
        assert.equal(html.includes('aiwb-b-topology'), style === 'mission');
      }
      assert.equal(storage.get('aiwb.panelStyle'), unavailable ? undefined : style);
      assert.equal(renderNode(dialog(), C.__hookState).includes('无法写入本地存储'), unavailable);
    }
  }
});

test('small roster, sidebar and creation form use role-specific accessible marks', () => {
  for (const style of ['precision', 'mission', 'editorial']) {
    for (const avatar of ['official', 'virtual']) {
      const { C } = createHarness({ initialStorage: { 'aiwb.panelStyle': style, 'aiwb.avatarMode': avatar } });
      const render = createRenderer(C);
      const logo = render('WorkbenchIcon');
      assert.match(logo, /aiwb-logo-deepseek/);
      assert.doesNotMatch(logo, /avatar-badge|avatar-img/);
      const roster = render('WorkflowItem', { workflow, now });
      assert.equal((roster.match(/aiwb-avatar-badge/g) ?? []).length, avatar === 'official' ? 1 : 0, `${style}/${avatar}: 子 badge only in official mode`);
      const dshLabel = avatar === 'virtual' ? 'DSH 子代理 · Q 版鲸鱼娘' : 'DSH 子代理 · DeepSeek 官方鲸鱼标识 · 子徽标';
      assert.match(roster, new RegExp(`aiwb-agent-mark-sm" role="img" aria-label="${dshLabel}"`), `${style}/${avatar}: DSH roster label`);
      assert.equal(roster.includes('aiwb-avatar-img'), avatar === 'virtual', `${style}/${avatar}: roster portraits follow the avatar mode`);
      const form = render('NewWorkflowModal', { providers: {}, providersReady: true });
      if (avatar === 'official') assert.match(form, /aiwb-logo-deepseek/);
      else assert.match(form, /aria-label="项目总监 · 鲸鱼娘"/);
      assert.match(form, /aiwb-logo-workbuddy/);
      assert.doesNotMatch(form, /value="dsh"|aiwb-avatar-badge/);
      assert.equal(form.includes('aiwb-b-plan-node'), style === 'mission');
      assert.equal(form.includes('aiwb-avatar-img'), avatar === 'virtual');
    }
  }
});

test('mission topology can replace either comparison pane and switch to the full timeline', (t) => {
  const { C } = createHarness();
  const stage = mountedRoot(t, C, 'MissionStage', { workflow, now, onAction: noop, onReassign: noop });
  const select = (index) => findProps(stage(), (_, type) => type === C.MissionTopology).onSelectStep(workflow.steps[index], index);
  select(1);
  select(2);
  const pair = renderNode(stage(), C.__hookState);
  assert.match(pair, /<article[^>]*data-agent="dsh"/);
  assert.match(pair, /<article[^>]*data-agent="antigravity"/);
  assert.doesNotMatch(pair, /<article[^>]*data-agent="codex"/);
  findProps(stage(), (props) => props.children === '时间流').onClick();
  const stream = renderNode(stage(), C.__hookState);
  assert.equal(stream.match(/<article/g)?.length, 3);
  assert.doesNotMatch(stream, /aiwb-b-compare-grid/);
});

test('editorial controls actually collapse the directory and open and close quota details', (t) => {
  const { C } = createHarness({ initialStorage: { 'aiwb.panelStyle': 'editorial' } });
  const page = mountedRoot(t, C, 'WorkbenchPage', {});
  const topbar = () => findProps(page(), (_, type) => type === C.EditorialTopbar);
  assert.equal(topbar().sidebarOpen, true);
  topbar().onToggleSidebar();
  assert.equal(topbar().sidebarOpen, false);
  topbar().onToggleQuota();
  assert.equal(topbar().quotaOpen, true);
  topbar().onCloseQuota();
  assert.equal(topbar().quotaOpen, false);
});
