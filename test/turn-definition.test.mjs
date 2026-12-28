import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadDefinition() {
  let moduleDefinition;
  const fakeReact = {
    Fragment: Symbol('Fragment'),
    createElement: () => null,
    useState: () => [undefined, () => {}],
    useEffect: () => {},
    useRef: () => ({ current: null }),
    useMemo: (factory) => factory(),
    useId: () => 'test-id',
  };
  const sandbox = {
    window: { __ModuleLoader__: { load: (definition) => { moduleDefinition = definition; } } },
    document: {
      createElement: () => ({
        setAttribute: () => {},
        remove: () => {},
        textContent: '',
      }),
      head: { appendChild: () => {} },
    },
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    fetch: globalThis.fetch,
  };
  sandbox.globalThis = sandbox;
  const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
  vm.runInNewContext(source, sandbox, { filename: 'client.js' });
  const plugin = moduleDefinition.factory((name) => name === 'react' ? fakeReact : {});
  let definition = null;
  plugin.apply({
    effect: (callback) => { callback(); },
    slots: { inject: () => {}, register: () => {} },
    layout: { selectPanel: () => {} },
    uiConversation: { events: { register: (value) => { definition = value; } } },
  });
  assert.ok(definition, 'turn definition was registered');
  return definition;
}

function simulate(definition, events) {
  const contexts = new Map();
  for (const event of events) {
    const result = definition.match?.(event);
    if (!result) continue;
    const match = { ...result, event };
    const key = String(result.id);
    let context = contexts.get(key);
    if (!context) {
      context = { key, matches: [], start: undefined, state: undefined };
      contexts.set(key, context);
    }
    const starting = result.role === 'start' && context.start === undefined;
    assert.ok(!(starting && context.matches.length > 0), `update before start for turn ${key}`);
    context.matches.push(match);
    if (starting) {
      context.start = match;
      context.state = definition.start(context, match);
    } else if (context.state !== undefined) {
      context.state = definition.update(context, match);
    }
  }
  return [...contexts.values()].flatMap((context) => {
    if (context.state === undefined) return [];
    const data = definition.buildLocationData(context, 'turn', null);
    return data ? data.value.workflows.map((item) => item.workflowId) : [];
  });
}

test('client turn definition rebuilds group boards from full, result-only, and PTC histories', () => {
  const definition = loadDefinition();
  const result = {
    type: 'tool/result',
    data: {
      turn: 1,
      step: 1,
      message: {
        role: 'tool',
        isError: false,
        source: { callId: 'call-1' },
        content: [{ type: 'text', text: '已创建并开始工作流。\n工作流编号：wf-aaa111' }],
      },
    },
  };
  const direct = [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'tool/call', data: { turn: 1, callId: 'call-1', name: 'ai_workbench_create', arguments: '{}' } },
    result,
  ];
  assert.deepEqual(simulate(definition, direct), ['wf-aaa111']);
  assert.deepEqual(simulate(definition, direct.slice(1)), ['wf-aaa111']);

  const ptc = [
    { type: 'turn/start', data: { turn: 9 } },
    { type: 'tool/call', data: { turn: 9, callId: 'root-1', name: 'run_code', arguments: '{}' } },
    { type: 'tool/ptc-dispatch-start', data: { rootCallId: 'root-1', subCallId: 'sub-1', name: 'ai_workbench_create', arguments: {} } },
    { type: 'tool/ptc-dispatch', data: { rootCallId: 'root-1', subCallId: 'sub-1', name: 'ai_workbench_create', isError: false, content: [{ type: 'text', text: '工作流编号：wf-bbb222' }] } },
  ];
  assert.deepEqual(simulate(definition, ptc), ['wf-bbb222']);
});

test('client turn definition reads workflow ids from the current create report wording', () => {
  const definition = loadDefinition();
  const first = {
    type: 'tool/result',
    data: {
      turn: 4,
      step: 2,
      message: {
        role: 'tool',
        isError: false,
        source: { callId: 'call-real-1' },
        content: [{ type: 'text', text: '已开始「发布前体验评审」（wf-real1234）。\n独立并行 · 2 位：Codex、Antigravity · 权限：继承主对话 · 完全访问 · 不询问\n群聊看板会在本轮结束后出现在对话里并自动更新；请结束本轮，不要轮询，完成后会自动回传。' }],
      },
    },
  };
  const second = {
    ...first,
    data: {
      ...first.data,
      step: 3,
      message: { ...first.data.message, source: { callId: 'call-real-2' }, content: [{ type: 'text', text: '已开始「DSH 子代理验收」（wf-real5678）。' }] },
    },
  };
  const full = [
    { type: 'turn/start', data: { turn: 4 } },
    { type: 'tool/call', data: { turn: 4, callId: 'call-real-1', name: 'ai_workbench_create', arguments: '{}' } },
    first,
    { type: 'tool/call', data: { turn: 4, callId: 'call-real-2', name: 'ai_workbench_create', arguments: '{}' } },
    second,
  ];
  assert.deepEqual(simulate(definition, full), ['wf-real1234', 'wf-real5678']);
  // Loaded history windows may begin at a result without the preceding call or turn/start.
  assert.deepEqual(simulate(definition, [first]), ['wf-real1234']);
  assert.deepEqual(simulate(definition, [first, second]), ['wf-real1234', 'wf-real5678']);

  const ptc = [
    { type: 'turn/start', data: { turn: 10 } },
    { type: 'tool/call', data: { turn: 10, callId: 'root-real', name: 'run_code', arguments: '{}' } },
    { type: 'tool/ptc-dispatch-start', data: { rootCallId: 'root-real', subCallId: 'sub-real', name: 'ai_workbench_create', arguments: {} } },
    { type: 'tool/ptc-dispatch', data: { rootCallId: 'root-real', subCallId: 'sub-real', name: 'ai_workbench_create', isError: false, content: [{ type: 'text', text: '已开始「PTC 评审」（wf-ptc9012）。' }] } },
  ];
  assert.deepEqual(simulate(definition, ptc), ['wf-ptc9012']);
});
