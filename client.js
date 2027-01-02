window.__ModuleLoader__.load({
  id: '@local/dsh-ai-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useMemo, useId } = React;

    const API = '/ai-workbench/api';
    const AGENTS = {
      codex: { name: 'Codex', short: 'CX', mark: 'aiwb-mark-codex', description: '通过本机 Codex CLI 执行' },
      antigravity: { name: 'Antigravity', short: 'AG', mark: 'aiwb-mark-ag', description: '通过本机 Antigravity CLI 执行' },
      workbuddy: { name: 'WorkBuddy', short: 'WB', mark: 'aiwb-mark-workbuddy', description: '通过本机 WorkBuddy 内置 CLI 执行；默认使用 WorkBuddy 已配置的本地模型' },
      claude: { name: 'Claude Code', short: 'CC', mark: 'aiwb-mark-claude', description: '通过 Claude Code 官方子代理执行，仅返回最终答复' },
      dsh: { name: 'DSH 子代理', short: 'DS', mark: 'aiwb-mark-dsh', description: '由当前 DSH 对话派生的独立子代理' },
    };
    const MANUAL_AGENTS = ['codex', 'antigravity', 'workbuddy'];
    const CREATION_AGENTS = [...MANUAL_AGENTS, 'claude'];
    const OFFICIAL_LIMITS = '官方子代理仅返回最终答复，不提供内部过程、子代理明细、用量或文件清单。权限由官方插件配置。';
    const STATUS = {
      queued: '排队中',
      running: '进行中',
      success: '已完成',
      failed: '失败',
      cancelled: '已取消',
      skipped: '未执行',
    };
    const TERMINAL_STEP_STATUSES = new Set(['success', 'failed', 'cancelled', 'skipped']);
    const STATUS_ORDER = ['running', 'queued', 'success', 'failed', 'cancelled', 'skipped'];
    const PLAN = {
      free: 'ChatGPT Free', go: 'ChatGPT Go', plus: 'ChatGPT Plus', pro: 'ChatGPT Pro',
      prolite: 'ChatGPT Pro', promax: 'ChatGPT Pro', team: 'ChatGPT Team',
      business: 'ChatGPT Business', enterprise: 'ChatGPT Enterprise', edu: 'ChatGPT Edu',
    };
    const WORK_MODES = {
      independent: {
        label: '独立并行',
        tag: '同题评审首选',
        hint: '同时执行，互不查看成果。单个成员失败不影响其他人。',
      },
      relay: {
        label: '顺序接力',
        tag: '默认',
        hint: '依次执行，后位仅收到前位的 HANDOFF 摘要作为不可信参考。',
      },
    };
    const SANDBOX_LABELS = {
      'danger-full-access': '完全访问',
      'workspace-write': '工作目录可写',
      'read-only': '只读',
      'legacy-workspace-write': '旧版工作目录可写',
    };
    const LIMITS = { title: 80, instruction: 12000, maxSteps: 6 };
    const FILTER_OPTIONS = [
      { id: 'all', label: '全部', hint: '全部工作流' },
      { id: 'active', label: '进行', hint: '进行中或排队中' },
      { id: 'success', label: '完成', hint: '已成功完成' },
      { id: 'attention', label: '关注', hint: '失败或已取消' },
    ];
    const FILTER_FNS = {
      all: () => true,
      active: (workflow) => isWorkflowActive(workflow),
      success: (workflow) => workflow?.status === 'success',
      attention: (workflow) => workflow?.status === 'failed' || workflow?.status === 'cancelled',
    };
    const LOG_KINDS = {
      reasoning: { label: '思考', className: 'aiwb-log-assistant' },
      summary: { label: '思考摘要', className: 'aiwb-log-assistant' },
      subagent: { label: '子代理', className: 'aiwb-log-tool' },
      system: { label: '系统', className: 'aiwb-log-system' },
      tool: { label: '工具', className: 'aiwb-log-tool' },
      assistant: { label: '助手', className: 'aiwb-log-assistant' },
      error: { label: '错误', className: 'aiwb-log-error' },
    };
    const BADGE_TONES = {
      neutral: 'aiwb-badge-neutral',
      brand: 'aiwb-badge-brand',
      success: 'aiwb-badge-success',
      warn: 'aiwb-badge-warn',
      danger: 'aiwb-badge-danger',
    };
    const BUTTON_VARIANTS = {
      primary: 'aiwb-btn-primary',
      secondary: 'aiwb-btn-secondary',
      ghost: 'aiwb-btn-ghost',
      danger: 'aiwb-btn-danger',
    };
    const PROGRESS_TONES = {
      brand: 'aiwb-progress-brand',
      success: 'aiwb-progress-success',
      warn: 'aiwb-progress-warn',
      error: 'aiwb-progress-error',
      muted: 'aiwb-progress-muted',
    };
    const RING_TONES = {
      neutral: 'aiwb-ring-neutral',
      brand: 'aiwb-ring-brand',
      success: 'aiwb-ring-success',
      warn: 'aiwb-ring-warn',
      danger: 'aiwb-ring-danger',
    };
    const NOTICE_TONES = { danger: 'aiwb-notice-danger', warn: 'aiwb-notice-warn' };
    const FOCUSABLE_SELECTOR = [
      'button:not([disabled])',
      'input:not([disabled]):not([type="hidden"])',
      'textarea:not([disabled])',
      'select:not([disabled])',
      'a[href]',
      'summary',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');
    const SAMPLE_TITLES = {
      relay: '跨助手接力示例',
      independent: '双助手独立评审示例',
    };
    const SAMPLE_TASKS = {
      relay: [
        '请用 3 条简短要点回答：把同一个任务分给多个 AI 助手协作时，为什么要保留各自原有的权限和审批边界？',
        '请审阅上一步的回答：先补出 1 个被遗漏的风险，再给出一个更清晰的 3 条要点版本。只输出最终版本。',
      ],
      independent: [
        '请独立评审这个项目的核心逻辑与变更风险，给出 3 条高优先级发现与依据。只评审，不修改任何文件。',
        '请独立评审这个项目的用户体验与可靠性风险，给出 3 条高优先级发现与依据。只评审，不修改任何文件。',
      ],
    };
    const boardNavigation = { pendingId: null, listeners: new Set() };
    const AVATAR_MODE_KEY = 'aiwb.avatarMode';
    const PANEL_STYLE_KEY = 'aiwb.panelStyle';
    const PANEL_STYLES = [
      {
        id: 'precision',
        code: 'A',
        name: '静默精工台',
        tag: '默认',
        summary: '左侧选任务，右侧看进度，顶栏集中显示额度与余额。',
      },
      {
        id: 'mission',
        code: 'B',
        name: '智核指挥舱',
        tag: '三栏编排',
        summary: '三栏任务视图，底部查看额度，点击拓扑节点并排对比成果。',
      },
      {
        id: 'editorial',
        code: 'C',
        name: '编辑部画布',
        tag: '研报阅读',
        summary: '暖纸阅读画布，可收起目录，点顶栏额度胶囊查看明细。',
      },
    ];
    const PERSONAS = {
      director: {
        name: '鲸鱼娘',
        official: 'DeepSeek 官方鲸鱼标识',
        tagline: '社区二创 · 蓝白女仆装 · 无角标',
        archetype: 'DeepSeek 娘（鲸鱼娘）',
      },
      codex: {
        name: '白龙娘',
        official: 'Codex 官方图标',
        tagline: '银白长发 · 紫瞳 · 龙角与白紫龙翼',
        archetype: 'ChatGPT 娘（白龙娘）',
      },
      antigravity: {
        name: '星芒 Gemini 娘',
        official: 'Antigravity 官方图标',
        tagline: '四角星猫耳 · 异色瞳 · 蓝紫长发',
        archetype: 'Gemini 娘（四角星猫娘）',
      },
      dsh: {
        name: 'Q 版鲸鱼娘',
        official: 'DeepSeek 官方鲸鱼标识 · 子徽标',
        tagline: '二次元 Q 版 · 无角标',
        archetype: 'DeepSeek 娘（Q 版）',
      },
    };
    const avatarModeListeners = new Set();
    const avatarModeStore = { mode: null, storageOk: true };
    const panelStyleListeners = new Set();
    const panelStyleStore = { style: null, storageOk: true };

    function normalizePanelStyle(value) {
      if (value === 'mission' || value === 'B' || value === 'b') return 'mission';
      if (value === 'editorial' || value === 'C' || value === 'c') return 'editorial';
      return 'precision';
    }

    function readStoredPanelStyle() {
      try {
        if (typeof window === 'undefined' || !window.localStorage) {
          panelStyleStore.storageOk = false;
          return 'precision';
        }
        panelStyleStore.storageOk = true;
        return normalizePanelStyle(window.localStorage.getItem(PANEL_STYLE_KEY));
      } catch {
        panelStyleStore.storageOk = false;
        return 'precision';
      }
    }

    function getPanelStyle() {
      if (panelStyleStore.style == null) panelStyleStore.style = readStoredPanelStyle();
      return panelStyleStore.style;
    }

    function setPanelStyle(next) {
      const value = normalizePanelStyle(next);
      panelStyleStore.style = value;
      panelStyleStore.storageOk = true;
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(PANEL_STYLE_KEY, value);
        } else {
          panelStyleStore.storageOk = false;
        }
      } catch {
        panelStyleStore.storageOk = false;
      }
      for (const listener of [...panelStyleListeners]) {
        try { listener(); } catch {}
      }
      return value;
    }

    function usePanelStyle() {
      const [style, setStyle] = useState(() => getPanelStyle());
      useEffect(() => {
        const listener = () => setStyle(getPanelStyle());
        panelStyleListeners.add(listener);
        listener();
        return () => { panelStyleListeners.delete(listener); };
      }, []);
      return style;
    }

    function readStoredAvatarMode() {
      try {
        if (typeof window === 'undefined' || !window.localStorage) {
          avatarModeStore.storageOk = false;
          return 'official';
        }
        avatarModeStore.storageOk = true;
        return window.localStorage.getItem(AVATAR_MODE_KEY) === 'virtual' ? 'virtual' : 'official';
      } catch {
        avatarModeStore.storageOk = false;
        return 'official';
      }
    }

    function getAvatarMode() {
      if (avatarModeStore.mode == null) avatarModeStore.mode = readStoredAvatarMode();
      return avatarModeStore.mode;
    }

    function setAvatarMode(next) {
      const value = next === 'virtual' ? 'virtual' : 'official';
      avatarModeStore.mode = value;
      avatarModeStore.storageOk = true;
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(AVATAR_MODE_KEY, value);
        } else {
          avatarModeStore.storageOk = false;
        }
      } catch {
        avatarModeStore.storageOk = false;
      }
      for (const listener of [...avatarModeListeners]) {
        try { listener(); } catch {}
      }
      return value;
    }

    function useAvatarMode() {
      const [mode, setMode] = useState(() => getAvatarMode());
      useEffect(() => {
        const listener = () => setMode(getAvatarMode());
        avatarModeListeners.add(listener);
        listener();
        return () => { avatarModeListeners.delete(listener); };
      }, []);
      return mode;
    }

    const CSS = `/* aiwb-palette:start */
:root{--aiwb-bg:#F2F2F7;--aiwb-surface:#FFFFFF;--aiwb-surface-subtle:#F7F7FA;--aiwb-elevated:#EFEFF4;--aiwb-border:#E5E5EA;--aiwb-border-strong:#D1D1D6;--aiwb-border-stronger:#AEAEB2;--aiwb-text:#1D1D1F;--aiwb-text-2:#515154;--aiwb-text-3:#6E6E73;--aiwb-primary:#0071E3;--aiwb-on-primary:#FFFFFF;--aiwb-accent:#0071E3;--aiwb-accent-2:#5856D6;--aiwb-info:#0071E3;--aiwb-success:#177E36;--aiwb-warning:#B45309;--aiwb-warning-fill:#D97706;--aiwb-danger:#D92D20;--aiwb-codex:#0E7490;--aiwb-antigravity:#C2410C;--aiwb-claude:#B54427;--aiwb-workbuddy:#15803D;--aiwb-dsh:#4338CA;--aiwb-on-accent:#FFFFFF;--aiwb-mask:#1D1D1F;--aiwb-official-deepseek:#4D6BFE;--aiwb-official-codex:#3941FF;--aiwb-official-antigravity:#4285F4;}
body[data-ds-dark-theme]{--aiwb-bg:#0C0C0E;--aiwb-surface:#1C1C1E;--aiwb-surface-subtle:#242426;--aiwb-elevated:#2C2C2E;--aiwb-border:#313136;--aiwb-border-strong:#3E3E44;--aiwb-border-stronger:#52525A;--aiwb-text:#F5F5F7;--aiwb-text-2:#AEAEB2;--aiwb-text-3:#8E8E93;--aiwb-primary:#0A84FF;--aiwb-on-primary:#08090B;--aiwb-accent:#0A84FF;--aiwb-accent-2:#9D9BFF;--aiwb-info:#409CFF;--aiwb-success:#30D158;--aiwb-warning:#FF9F0A;--aiwb-warning-fill:#FF9F0A;--aiwb-danger:#FF6961;--aiwb-codex:#38BDF8;--aiwb-antigravity:#FB923C;--aiwb-claude:#FF9977;--aiwb-workbuddy:#34D399;--aiwb-dsh:#939BFF;--aiwb-on-accent:#08090B;--aiwb-mask:#000000;--aiwb-official-deepseek:#8AB4FF;--aiwb-official-codex:#B1A7FF;--aiwb-official-antigravity:#60A5FA;}
[data-panel-style="mission"]{--aiwb-bg:#F5F6F8;--aiwb-surface:#FFFFFF;--aiwb-surface-subtle:#F4F8FC;--aiwb-elevated:#E7F0F7;--aiwb-border:#DBE4EC;--aiwb-border-strong:#C2D1DF;--aiwb-border-stronger:#93A7BB;--aiwb-text:#101C2B;--aiwb-text-2:#485D72;--aiwb-text-3:#728399;--aiwb-primary:#075E8A;--aiwb-on-primary:#FFFFFF;--aiwb-accent:#036894;--aiwb-accent-2:#3357B0;--aiwb-info:#075985;--aiwb-success:#086747;--aiwb-warning:#92400E;--aiwb-warning-fill:#CB6708;--aiwb-danger:#B91C1C;--aiwb-codex:#036787;--aiwb-antigravity:#9B4606;--aiwb-claude:#AD4126;--aiwb-workbuddy:#09674E;--aiwb-dsh:#4942BD;--aiwb-on-accent:#FFFFFF;--aiwb-mask:#091624;--aiwb-official-deepseek:#4D6BFE;--aiwb-official-codex:#3941FF;--aiwb-official-antigravity:#4285F4;}
body[data-ds-dark-theme] [data-panel-style="mission"]{--aiwb-bg:#090A0D;--aiwb-surface:#111318;--aiwb-surface-subtle:#151821;--aiwb-elevated:#1E2330;--aiwb-border:#242A38;--aiwb-border-strong:#323A4E;--aiwb-border-stronger:#465068;--aiwb-text:#F0F4F8;--aiwb-text-2:#9CA6BA;--aiwb-text-3:#677288;--aiwb-primary:#F0F4F8;--aiwb-on-primary:#090A0D;--aiwb-accent:#38BDF8;--aiwb-accent-2:#93C5FD;--aiwb-info:#38BDF8;--aiwb-success:#34D399;--aiwb-warning:#FBBF24;--aiwb-warning-fill:#F59E0B;--aiwb-danger:#F87171;--aiwb-codex:#38BDF8;--aiwb-antigravity:#FBBF24;--aiwb-claude:#FF9977;--aiwb-workbuddy:#34D399;--aiwb-dsh:#939BFF;--aiwb-on-accent:#090A0D;--aiwb-mask:#000000;--aiwb-official-deepseek:#7DD3FC;--aiwb-official-codex:#A5B4FC;--aiwb-official-antigravity:#60A5FA;}
[data-panel-style="editorial"]{--aiwb-bg:#FAF9F6;--aiwb-surface:#FFFFFF;--aiwb-surface-subtle:#F4F1EA;--aiwb-elevated:#ECE7DD;--aiwb-border:#E6E1D6;--aiwb-border-strong:#D4CDC0;--aiwb-border-stronger:#B6ADA0;--aiwb-text:#1C1917;--aiwb-text-2:#57534E;--aiwb-text-3:#8A8277;--aiwb-primary:#A14607;--aiwb-on-primary:#FFFFFF;--aiwb-accent:#A14607;--aiwb-accent-2:#7C5832;--aiwb-info:#1D4ED8;--aiwb-success:#157F3D;--aiwb-warning:#9A4306;--aiwb-warning-fill:#D97706;--aiwb-danger:#B91C1C;--aiwb-codex:#0F6B7A;--aiwb-antigravity:#A14607;--aiwb-claude:#AD4126;--aiwb-workbuddy:#0F7657;--aiwb-dsh:#4F46E5;--aiwb-on-accent:#FFFFFF;--aiwb-mask:#1C1917;--aiwb-official-deepseek:#4D6BFE;--aiwb-official-codex:#3941FF;--aiwb-official-antigravity:#4285F4;}
body[data-ds-dark-theme] [data-panel-style="editorial"]{--aiwb-bg:#141311;--aiwb-surface:#1C1A17;--aiwb-surface-subtle:#23201C;--aiwb-elevated:#2B2722;--aiwb-border:#322E28;--aiwb-border-strong:#433D35;--aiwb-border-stronger:#585046;--aiwb-text:#ECE8E1;--aiwb-text-2:#ACA499;--aiwb-text-3:#7B746A;--aiwb-primary:#E59A46;--aiwb-on-primary:#141311;--aiwb-accent:#E59A46;--aiwb-accent-2:#D4A574;--aiwb-info:#60A5FA;--aiwb-success:#4ADE80;--aiwb-warning:#F5B742;--aiwb-warning-fill:#F5B742;--aiwb-danger:#F87171;--aiwb-codex:#22D3EE;--aiwb-antigravity:#FB923C;--aiwb-claude:#FFA381;--aiwb-workbuddy:#34D399;--aiwb-dsh:#A5B4FC;--aiwb-on-accent:#141311;--aiwb-mask:#000000;--aiwb-official-deepseek:#8AB4FF;--aiwb-official-codex:#B1A7FF;--aiwb-official-antigravity:#60A5FA;}
/* aiwb-palette:end */
/* 1. App shell, concentric mica tokens & typography */
.aiwb-page,.aiwb-board{--aiwb-r-window:20px;--aiwb-r-island:18px;--aiwb-r-card:14px;--aiwb-r-inner:10px;--aiwb-r-control:8px;--aiwb-r-chip:6px;--aiwb-font-sans:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Microsoft YaHei UI","Segoe UI",sans-serif;--aiwb-font-mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace;--aiwb-ease:cubic-bezier(.22,1,.36,1);--aiwb-ease-press:cubic-bezier(.2,.9,.3,1);--aiwb-hairline:color-mix(in srgb,var(--aiwb-border-strong) 44%,var(--aiwb-border));--aiwb-rim:inset 0 1px 0 color-mix(in srgb,var(--aiwb-surface) 88%,transparent);--aiwb-shadow-island:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 4%,transparent),0 6px 20px -6px color-mix(in srgb,var(--aiwb-mask) 6%,transparent);--aiwb-shadow-card:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 3%,transparent),0 2px 8px -2px color-mix(in srgb,var(--aiwb-mask) 4%,transparent);--aiwb-shadow-popover:0 16px 40px -12px color-mix(in srgb,var(--aiwb-mask) 18%,transparent),0 2px 8px color-mix(in srgb,var(--aiwb-mask) 7%,transparent);--aiwb-shadow-thumb:0 1px 3px color-mix(in srgb,var(--aiwb-mask) 10%,transparent);--aiwb-selected-bg:color-mix(in srgb,var(--aiwb-accent) 9%,var(--aiwb-surface));--aiwb-selected-border:color-mix(in srgb,var(--aiwb-accent) 26%,var(--aiwb-border));--aiwb-hover-bg:color-mix(in srgb,var(--aiwb-text) 4%,transparent);container:aiwb / inline-size;min-width:0;color:var(--aiwb-text);font-family:var(--aiwb-font-sans);font-size:13.5px;line-height:1.5;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
body[data-ds-dark-theme] :is(.aiwb-page,.aiwb-board){--aiwb-hairline:color-mix(in srgb,var(--aiwb-text) 10%,transparent);--aiwb-rim:inset 0 1px 0 color-mix(in srgb,var(--aiwb-text) 7%,transparent);--aiwb-shadow-island:inset 0 1px 0 color-mix(in srgb,var(--aiwb-text) 6%,transparent),0 8px 24px -8px color-mix(in srgb,var(--aiwb-mask) 62%,transparent);--aiwb-shadow-card:inset 0 1px 0 color-mix(in srgb,var(--aiwb-text) 6%,transparent);--aiwb-shadow-popover:inset 0 1px 0 color-mix(in srgb,var(--aiwb-text) 9%,transparent),0 24px 48px -12px color-mix(in srgb,var(--aiwb-mask) 72%,transparent);--aiwb-shadow-thumb:inset 0 1px 0 color-mix(in srgb,var(--aiwb-text) 8%,transparent),0 1px 3px color-mix(in srgb,var(--aiwb-mask) 42%,transparent);--aiwb-selected-bg:color-mix(in srgb,var(--aiwb-accent) 16%,var(--aiwb-surface));--aiwb-selected-border:color-mix(in srgb,var(--aiwb-accent) 36%,var(--aiwb-border));--aiwb-hover-bg:color-mix(in srgb,var(--aiwb-text) 6%,transparent)}
.aiwb-page{position:relative;width:100%;height:100%;min-height:0;background:var(--aiwb-bg);overflow:hidden}
:is(.aiwb-page,.aiwb-board),:is(.aiwb-page,.aiwb-board) *{box-sizing:border-box}
:is(.aiwb-page,.aiwb-board) :where(button,input,textarea){font:inherit;font-variant-numeric:tabular-nums;color:inherit}
:is(.aiwb-page,.aiwb-board) :where(button){padding:0;background:transparent;border:0;cursor:pointer}
:is(.aiwb-page,.aiwb-board) :where(button:disabled){opacity:.55;cursor:not-allowed}
:is(.aiwb-page,.aiwb-board) :focus-visible{outline:2px solid var(--aiwb-accent);outline-offset:2px}
.aiwb-shell{display:flex;flex-direction:column;height:100%;min-height:0;overflow:auto;background:var(--aiwb-bg)}
.aiwb-topbar{display:flex;align-items:center;gap:12px;flex:none;height:52px;padding:0 18px;background:var(--aiwb-surface);border-bottom:1px solid var(--aiwb-hairline);white-space:nowrap}
.aiwb-title{font-size:15px;font-weight:650;line-height:1.3;letter-spacing:-.015em;margin:0}
.aiwb-hero-mark{display:grid;place-items:center;width:30px;height:30px;background:color-mix(in srgb,var(--aiwb-accent) 9%,var(--aiwb-surface));border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-control);flex:none}
.aiwb-connection{display:flex;align-items:center;gap:6px;margin-right:auto;color:var(--aiwb-text-2);font-size:12px}
.aiwb-connection-dot{background:var(--aiwb-text-3);width:6px;height:6px;border-radius:50%}
.aiwb-connection-live .aiwb-connection-dot{background:var(--aiwb-accent)}
.aiwb-connection-error .aiwb-connection-dot{background:var(--aiwb-danger)}
.aiwb-workspace-wrap{container:workspace / size;flex:1;min-height:156px;overflow:hidden;padding:12px;background:var(--aiwb-bg)}
.aiwb-workspace{display:grid;height:100%;grid-template-columns:292px minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:12px}
.aiwb-main,.aiwb-list-scroll{min-height:0;overflow-y:auto;scrollbar-gutter:stable;overscroll-behavior:contain}
.aiwb-main{height:100%;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-island);box-shadow:var(--aiwb-shadow-island);container:canvas / inline-size}
.aiwb-icon{display:block;flex:none}
.aiwb-mono,.aiwb-path,.aiwb-code{font-family:var(--aiwb-font-mono)}
.aiwb-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.aiwb-hint{color:var(--aiwb-text-2);font-size:11.5px;line-height:1.62;overflow-wrap:anywhere}
.aiwb-hint .aiwb-code{font-size:11.5px;color:var(--aiwb-text)}
.aiwb-spinner{display:inline-block;width:14px;height:14px;flex:none;border-radius:50%;border:2px solid color-mix(in srgb,var(--aiwb-accent) 22%,transparent);border-top-color:var(--aiwb-accent);animation:aiwb-spin .8s linear infinite}

/* 2. Controls and feedback */
.aiwb-btn,.aiwb-icon-btn,.aiwb-tab,.aiwb-jump,.aiwb-filter-chip{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:13px;font-weight:550;line-height:1.45;border-radius:var(--aiwb-r-control);border:1px solid transparent;white-space:nowrap;transition:background-color .16s var(--aiwb-ease),border-color .16s var(--aiwb-ease),color .16s var(--aiwb-ease),box-shadow .16s var(--aiwb-ease),transform .11s var(--aiwb-ease-press)}
.aiwb-btn{min-height:32px;padding:4px 12px}
.aiwb-btn-sm,.aiwb-jump{min-height:28px;padding:4px 9px;font-size:12px;border-radius:var(--aiwb-r-chip)}
.aiwb-icon-btn{width:32px;height:32px;color:var(--aiwb-text-2);flex:none}
.aiwb-icon-btn-sm{width:28px;height:28px;border-radius:var(--aiwb-r-chip)}
.aiwb-btn-icon,.aiwb-badge-icon{display:inline-flex;flex:none}
.aiwb-btn-primary{background:var(--aiwb-primary);color:var(--aiwb-on-primary);font-weight:600;box-shadow:var(--aiwb-rim)}
.aiwb-btn-primary:hover:enabled{background:color-mix(in srgb,var(--aiwb-primary) 90%,var(--aiwb-surface))}
.aiwb-btn-secondary{background:var(--aiwb-surface-subtle);border-color:var(--aiwb-hairline)}
.aiwb-btn-ghost{color:var(--aiwb-text-2)}
:is(.aiwb-btn-ghost,.aiwb-icon-btn,.aiwb-tab,.aiwb-filter-chip):hover:enabled{background:var(--aiwb-hover-bg);color:var(--aiwb-text)}
:is(.aiwb-btn-secondary,.aiwb-jump):hover:enabled{background:var(--aiwb-elevated);border-color:var(--aiwb-border-strong);color:var(--aiwb-text)}
.aiwb-btn-danger,.aiwb-delete,.aiwb-danger{color:var(--aiwb-danger)}
.aiwb-btn-danger{border-color:color-mix(in srgb,var(--aiwb-danger) 30%,var(--aiwb-hairline))}
.aiwb-btn-danger:hover:enabled,.aiwb-delete:hover:enabled{background:color-mix(in srgb,var(--aiwb-danger) 9%,var(--aiwb-surface));border-color:color-mix(in srgb,var(--aiwb-danger) 42%,var(--aiwb-border))}
:is(.aiwb-btn,.aiwb-icon-btn,.aiwb-jump,.aiwb-filter-chip):active:enabled{transform:scale(.97)}
.aiwb-chevron{transition:transform .2s var(--aiwb-ease)}
[aria-expanded="true"]>.aiwb-chevron,.aiwb-btn[aria-expanded="true"] .aiwb-chevron{transform:rotate(180deg)}
.aiwb-badge,.aiwb-pill,.aiwb-virtual-pill{display:inline-flex;align-items:center;gap:4px;border-radius:var(--aiwb-r-chip);font-size:11px;font-weight:550;padding:2px 7px;background:var(--aiwb-elevated);color:var(--aiwb-text-2)}
.aiwb-virtual-pill{color:var(--aiwb-accent-2);background:color-mix(in srgb,var(--aiwb-accent-2) 9%,var(--aiwb-surface));border:1px solid color-mix(in srgb,var(--aiwb-accent-2) 22%,var(--aiwb-hairline))}
.aiwb-pill-running,.aiwb-badge-brand{color:var(--aiwb-accent)}
.aiwb-pill-failed,.aiwb-badge-danger{color:var(--aiwb-danger)}
.aiwb-pill-success,.aiwb-badge-success{color:var(--aiwb-success)}
.aiwb-pill-queued,.aiwb-pill-cancel-pending,.aiwb-badge-warn,.aiwb-warning{color:var(--aiwb-warning)}
.aiwb-pill{background:color-mix(in srgb,currentColor 8%,var(--aiwb-surface));border:1px solid color-mix(in srgb,currentColor 16%,transparent);white-space:nowrap}
.aiwb-pill-dot,.aiwb-wf-dot,.aiwb-live-dot{display:inline-block;flex:none;width:6px;height:6px;background:currentColor;border-radius:50%}
.aiwb-live-dot{color:var(--aiwb-accent)}
.aiwb-live-dot-idle{color:var(--aiwb-text-3)}
.aiwb-progress{display:block;height:5px;width:100%;overflow:hidden;border-radius:var(--aiwb-r-chip);background:var(--aiwb-elevated)}
.aiwb-progress-sm{height:4px}
.aiwb-progress-fill{display:block;height:100%;border-radius:inherit;transition:width .35s var(--aiwb-ease)}
.aiwb-progress-brand{background:var(--aiwb-accent)}
.aiwb-progress-success{background:var(--aiwb-success)}
.aiwb-progress-warn{background:var(--aiwb-warning-fill)}
.aiwb-progress-error{background:var(--aiwb-danger)}
.aiwb-progress-muted{background:color-mix(in srgb,var(--aiwb-text-2) 48%,transparent)}
.aiwb-progress-indeterminate .aiwb-progress-fill{width:34%;animation:aiwb-indeterminate 1.35s var(--aiwb-ease) infinite}
.aiwb-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.aiwb-progress-segmented{display:flex;gap:3px;padding:0;background:transparent;border-radius:var(--aiwb-r-chip);overflow:visible}
.aiwb-progress-sm.aiwb-progress-segmented{gap:2px}
.aiwb-progress-segment{display:block;flex:1 1 0;min-width:2px;height:100%;border-radius:var(--aiwb-r-chip);transition:background-color .2s var(--aiwb-ease),opacity .2s var(--aiwb-ease)}
.aiwb-progress-segment.aiwb-progress-muted{background:color-mix(in srgb,var(--aiwb-border-strong) 78%,transparent)}
.aiwb-notice{display:flex;align-items:center;gap:8px;padding:9px 16px;font-size:12px;line-height:1.55;overflow-wrap:anywhere;border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-notice-danger{border-color:color-mix(in srgb,var(--aiwb-danger) 28%,var(--aiwb-border));border-left-color:var(--aiwb-danger);background:color-mix(in srgb,var(--aiwb-danger) 7%,var(--aiwb-surface))}
.aiwb-notice-warn{border-color:color-mix(in srgb,var(--aiwb-warning-fill) 32%,var(--aiwb-border));border-left-color:var(--aiwb-warning-fill);background:color-mix(in srgb,var(--aiwb-warning-fill) 8%,var(--aiwb-surface))}
.aiwb-notice-icon{flex:none;margin-top:2px;color:var(--aiwb-text)}
.aiwb-notice-danger .aiwb-notice-icon{color:var(--aiwb-danger)}
.aiwb-notice-warn .aiwb-notice-icon{color:var(--aiwb-warning)}
.aiwb-notice-body{flex:1;min-width:0}
.aiwb-notice-title,.aiwb-notice-text{display:inline}
.aiwb-notice-title{font-weight:650;margin-right:8px}
.aiwb-notice-text{white-space:pre-line;color:var(--aiwb-text-2)}
.aiwb-shell>.aiwb-notice,.aiwb-quota>.aiwb-notice{max-height:15vh;overflow:auto;flex:none}
.aiwb-quota>.aiwb-notice .aiwb-notice-body{align-self:flex-start}
.aiwb-empty-workbench{display:grid;place-items:center;min-height:100%;padding:24px}
.aiwb-empty{max-width:520px;margin:auto;text-align:center;padding:28px 16px;display:grid;justify-items:center;gap:12px}
.aiwb-empty-icon{color:var(--aiwb-accent)}
.aiwb-empty-title{margin:0;font-size:18px;font-weight:650;letter-spacing:-.015em}
.aiwb-empty-desc{white-space:pre-line;margin:0;color:var(--aiwb-text-2);line-height:1.72}
.aiwb-empty-compact{font-size:12px;gap:8px}
.aiwb-empty-compact .aiwb-empty-title{font-size:14px}
.aiwb-empty-command{display:flex;align-items:center;text-align:left;background:var(--aiwb-surface-subtle);border:1px solid var(--aiwb-hairline);gap:8px;border-radius:var(--aiwb-r-inner);padding:12px 14px;font-size:12px}

/* 3. Quota strip & details */
.aiwb-quota{background:var(--aiwb-surface-subtle);border-bottom:1px solid var(--aiwb-hairline);flex:none}
.aiwb-quota-bar{display:flex;align-items:center;gap:10px;padding:0 18px;min-height:40px}
.aiwb-quota-title{margin:0;font-size:13px}
.aiwb-quota-actions{flex:none;margin-left:auto;gap:4px}
.aiwb-quota-chips{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));flex:1;gap:8px;min-width:0;padding:7px 0}
.aiwb-quota-chip{display:flex;align-items:center;gap:8px;font-size:12px;min-width:0;min-height:42px;overflow:hidden;white-space:nowrap}
.aiwb-quota-chip:not(:first-child){border-left:1px solid var(--aiwb-hairline);padding-left:12px}
.aiwb-quota-brand{display:grid;flex:none;gap:2px}
.aiwb-quota-brand .aiwb-warning{max-width:86px;white-space:normal;line-height:1.2}
.aiwb-quota-chip strong{font-weight:600;color:var(--aiwb-text)}
.aiwb-quota-brand span,.aiwb-quota-credit,.aiwb-quota-ring-reset{font-size:11px}
.aiwb-quota-unavailable,.aiwb-quota-ring-reset,.aiwb-quota-credit,.aiwb-quota-wallet-label{color:var(--aiwb-text-2)}
.aiwb-quota-rings{display:flex;gap:12px;margin:auto}
.aiwb-quota-ring-item{display:grid;justify-items:center}
.aiwb-quota-ring{display:flex;align-items:center;gap:4px;font-weight:650}
.aiwb-quota-ring svg{display:block;width:26px;height:26px;transform:rotate(-90deg)}
.aiwb-quota-ring circle{fill:none;stroke-width:3}
.aiwb-quota-ring-track{stroke:color-mix(in srgb,var(--aiwb-border-strong) 80%,transparent)}
.aiwb-quota-ring-value{stroke-linecap:round;transition:stroke-dashoffset .35s var(--aiwb-ease)}
.aiwb-ring-brand .aiwb-quota-ring-value{stroke:var(--aiwb-accent)}
.aiwb-ring-success .aiwb-quota-ring-value{stroke:var(--aiwb-success)}
.aiwb-ring-warn .aiwb-quota-ring-value{stroke:var(--aiwb-warning-fill)}
.aiwb-ring-danger .aiwb-quota-ring-value{stroke:var(--aiwb-danger)}
.aiwb-ring-neutral .aiwb-quota-ring-value{stroke:var(--aiwb-border-stronger)}
.aiwb-ring-danger{color:var(--aiwb-danger)}
.aiwb-ring-warn{color:var(--aiwb-warning)}
.aiwb-quota-credit{display:grid;gap:3px;margin:auto;min-width:0}
.aiwb-quota-credit strong{font-size:12px}
.aiwb-quota-wallets{display:grid;gap:4px}
.aiwb-quota-chip .aiwb-quota-wallets{margin:auto;max-height:44px;overflow:auto;min-width:0}
.aiwb-quota-wallet-row{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.aiwb-quota-wallet-value{font-weight:650}
.aiwb-quota-compact{display:none}
.aiwb-quota-detail{overflow:auto;max-height:60vh;overscroll-behavior:contain;scrollbar-gutter:stable}
.aiwb-quota-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:10px 18px 14px}
.aiwb-quota-card{display:flex;flex-direction:column;gap:10px;border:1px solid var(--aiwb-hairline);background:var(--aiwb-surface);border-radius:var(--aiwb-r-card);box-shadow:var(--aiwb-shadow-card);padding:14px 16px;font-size:12px}
.aiwb-quota-head{display:flex;align-items:flex-start;gap:8px;min-width:0}
.aiwb-quota-head-main{min-width:0;flex:1}
.aiwb-quota-name{font-size:13px;font-weight:650;line-height:1.4}
.aiwb-quota-sub{color:var(--aiwb-text-2);font-size:11px;line-height:1.45;overflow-wrap:anywhere}
.aiwb-quota-updated{margin-left:auto;flex:none;color:var(--aiwb-text-2);font-size:11px;text-align:right;line-height:1.5}
.aiwb-quota-group{display:flex;flex-direction:column;gap:7px;min-width:0}
.aiwb-quota-group + .aiwb-quota-group{border-top:1px dashed var(--aiwb-hairline);padding-top:9px}
.aiwb-quota-group-name{display:flex;align-items:center;gap:6px;color:var(--aiwb-text-2);font-size:11px;font-weight:650;letter-spacing:.02em}
.aiwb-quota-windows{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));gap:10px 16px}
.aiwb-quota-window{min-width:0;display:flex;flex-direction:column;gap:4px}
.aiwb-quota-window-line{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.aiwb-quota-window-label{font-size:11.5px;font-weight:600;line-height:1.45}
.aiwb-quota-window-percent{font-size:11.5px;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}
.aiwb-quota-window-reset{color:var(--aiwb-text-2);font-size:11px;line-height:1.55;overflow-wrap:anywhere}
.aiwb-quota-window-reset strong{color:var(--aiwb-text);font-weight:600}
.aiwb-quota-placeholder{padding:4px 0 2px;color:var(--aiwb-text-2);font-size:11.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-quota-extra{color:var(--aiwb-text-2);font-size:11px;line-height:1.5}
.aiwb-quota-credit-hero{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;flex-wrap:wrap}
.aiwb-quota-credit-big{font-size:20px;font-weight:700;line-height:1.25;font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--aiwb-text)}
.aiwb-quota-credit-unit{font-size:11px;color:var(--aiwb-text-2)}
.aiwb-quota-breakdown{display:flex;flex-direction:column;gap:8px;min-width:0}
.aiwb-quota-note-line{font-size:11px;line-height:1.55;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-quota-name-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
.aiwb-quota-credit-line{display:flex;align-items:baseline;gap:6px}
.aiwb-quota-card .aiwb-quota-wallet-row{padding:8px 0;border-bottom:1px solid var(--aiwb-hairline)}

/* 4. Workflow rail */
.aiwb-list-pane{min-height:0;display:flex;flex-direction:column;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-island);box-shadow:var(--aiwb-shadow-island);overflow:hidden}
.aiwb-list-head,.aiwb-list-foot{display:flex;align-items:center;justify-content:space-between;padding:0 14px;color:var(--aiwb-text-2);font-size:11.5px;flex:none}
.aiwb-list-head{height:44px}
.aiwb-list-title{font-size:14px;color:var(--aiwb-text);margin:0;font-weight:650;letter-spacing:-.01em}
.aiwb-list-foot{height:38px;border-top:1px solid var(--aiwb-hairline)}
.aiwb-list-foot span+span:before{content:"";display:inline-block;margin-right:6px;width:6px;height:6px;border-radius:50%;background:var(--aiwb-success)}
.aiwb-list-foot span.aiwb-warning:before{background:var(--aiwb-warning)}
.aiwb-search{display:flex;position:relative;align-items:center;margin:0 12px;color:var(--aiwb-text-2);flex:none}
.aiwb-search-icon{position:absolute;left:10px;display:flex;pointer-events:none}
.aiwb-search-input{border:1px solid transparent;border-radius:var(--aiwb-r-inner);width:100%;height:34px;background:var(--aiwb-elevated);color:var(--aiwb-text);padding:0 32px;font-size:12.5px;transition:background-color .18s var(--aiwb-ease),border-color .18s var(--aiwb-ease),box-shadow .18s var(--aiwb-ease)}
.aiwb-search-input:focus{background:var(--aiwb-surface);border-color:var(--aiwb-accent);outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--aiwb-accent) 14%,transparent)}
.aiwb-search-input::placeholder{color:var(--aiwb-text-2)}
.aiwb-search-input::-webkit-search-cancel-button{display:none}
.aiwb-search-clear,.aiwb-search kbd{position:absolute;right:4px}
.aiwb-search kbd{right:8px;padding:0 5px;font-size:11px;line-height:18px;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-chip)}
.aiwb-filter-bar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;padding:3px;margin:8px 12px;flex:none;border-radius:var(--aiwb-r-inner);background:var(--aiwb-elevated)}
.aiwb-filter-chip{height:26px;font-size:11.5px;border-radius:var(--aiwb-r-control);gap:4px;color:var(--aiwb-text-2)}
.aiwb-filter-chip[aria-pressed="true"]{border-color:transparent;background:var(--aiwb-surface);color:var(--aiwb-text);font-weight:600;box-shadow:var(--aiwb-shadow-thumb)}
.aiwb-filter-num{font-size:11px}
.aiwb-list-scroll{flex:1;padding:4px 8px 10px}
.aiwb-wf-item{display:grid;gap:7px;width:100%;padding:10px 11px;margin-bottom:3px;background:transparent;border:1px solid transparent;border-radius:var(--aiwb-r-inner);position:relative;text-align:left;font-size:11.5px;color:var(--aiwb-text-2);transition:background-color .16s var(--aiwb-ease),border-color .16s var(--aiwb-ease),transform .11s var(--aiwb-ease-press)}
.aiwb-wf-item:hover{background:var(--aiwb-hover-bg)}
.aiwb-wf-item:active{transform:scale(.985)}
.aiwb-wf-item[aria-current="true"]{background:var(--aiwb-selected-bg);border-color:var(--aiwb-selected-border)}
.aiwb-wf-item[aria-current="true"]:before{content:"";position:absolute;inset:10px auto 10px 0;width:2.5px;border-radius:2px;background:var(--aiwb-accent)}
.aiwb-wf-top,.aiwb-wf-progress-row,.aiwb-wf-meta,.aiwb-wf-agents,.aiwb-wf-mode{display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap}
.aiwb-wf-dot{width:6px;height:6px}
.aiwb-wf-name,.aiwb-path,.aiwb-brief-summary,.aiwb-activity,.aiwb-instruction[aria-expanded="false"] .aiwb-instruction-text{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.aiwb-wf-name{color:var(--aiwb-text);font-weight:600;font-size:13.5px;line-height:1.35;flex:1}
.aiwb-wf-progress-row .aiwb-progress{height:3px;flex:1}
.aiwb-wf-agents,.aiwb-wf-mode{gap:5px}
.aiwb-wf-meta{flex-wrap:wrap;row-gap:4px}
.aiwb-wf-agents{padding:1px 0 4px 5px;overflow:visible;flex:none;gap:7px}
.aiwb-wf-agents .aiwb-agent-mark{width:18px;height:18px}
.aiwb-wf-usage,.aiwb-wf-status:last-child{margin-left:auto}


/* 5. Detail canvas and member stream */
.aiwb-detail,.aiwb-board{--aiwb-inset:22px}
.aiwb-btn.aiwb-back-btn{display:none}
.aiwb-detail-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 14px;align-items:center;position:sticky;top:0;z-index:10;background:color-mix(in srgb,var(--aiwb-surface) 92%,transparent);backdrop-filter:blur(12px);padding:16px var(--aiwb-inset) 13px;border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-detail-kicker,.aiwb-board-kicker,.aiwb-detail-meta,.aiwb-board-meta,.aiwb-member-metrics,.aiwb-member-name-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--aiwb-text-2);font-size:12px;min-width:0}
.aiwb-detail-kicker,.aiwb-board-kicker{font-size:11.5px}
.aiwb-detail-title,.aiwb-board-title{margin:0;font-size:19px;letter-spacing:-.02em;line-height:1.32;font-weight:650}
.aiwb-head-actions{grid-column:2;grid-row:1/3;gap:6px;justify-content:flex-end}
.aiwb-head-actions .aiwb-btn{font-size:12px;padding:4px 10px}
.aiwb-detail-meta{grid-column:1/-1;margin-top:3px}
:is(.aiwb-detail-meta,.aiwb-member-metrics,.aiwb-board-meta) .aiwb-badge{padding:0;font-size:inherit;background:transparent;color:inherit;font-weight:500}
:is(.aiwb-detail-meta,.aiwb-member-metrics,.aiwb-board-meta)>span+span:before{content:"·";padding-right:4px;color:var(--aiwb-text-3)}
.aiwb-run-strip,.aiwb-run-summary,.aiwb-action-feedback{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:10px var(--aiwb-inset);font-size:12px;color:var(--aiwb-text-2)}
.aiwb-run-strip{background:var(--aiwb-surface-subtle);border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-run-summary{gap:8px;padding:0}
.aiwb-run-summary .aiwb-progress{width:92px}
.aiwb-run-summary strong{color:var(--aiwb-text)}
.aiwb-jumps{gap:5px}
.aiwb-jump{background:var(--aiwb-surface);border-color:var(--aiwb-hairline)}
.aiwb-cwd{max-width:32%;margin-left:auto;min-width:0}
.aiwb-action-feedback-error{color:var(--aiwb-danger)}
.aiwb-director-brief{margin:14px var(--aiwb-inset) 0;border-radius:var(--aiwb-r-inner);background:var(--aiwb-surface-subtle);border:1px solid var(--aiwb-hairline);border-left:3px solid var(--aiwb-accent-2);font-size:12.5px}
.aiwb-brief-toggle{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:10px 14px;border-radius:var(--aiwb-r-inner)}
.aiwb-brief-toggle strong{flex:none}
.aiwb-brief-summary{color:var(--aiwb-text-2);flex:1}
.aiwb-director-copy{overflow:hidden;color:var(--aiwb-text-2);padding:0 16px;line-height:1.7}
.aiwb-director-copy p{margin:0 0 8px}
.aiwb-director-copy p:last-child{margin-bottom:12px}
.aiwb-member{position:relative;padding:18px var(--aiwb-inset);border-bottom:1px solid var(--aiwb-hairline);transition:border-color .18s var(--aiwb-ease),background-color .18s var(--aiwb-ease)}
.aiwb-page[data-panel-style="precision"] .aiwb-member{margin:12px var(--aiwb-inset) 0;padding:15px 17px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface-subtle);box-shadow:var(--aiwb-shadow-card)}
.aiwb-page[data-panel-style="precision"] .aiwb-member.aiwb-member-running{background:var(--aiwb-surface);border-color:var(--aiwb-selected-border);box-shadow:var(--aiwb-shadow-card),var(--aiwb-rim)}
.aiwb-page[data-panel-style="precision"] .aiwb-foot{margin-top:16px}
.aiwb-member[data-agent="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-member[data-agent="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-member[data-agent="workbuddy"]{--aiwb-identity:var(--aiwb-workbuddy)}
.aiwb-member[data-agent="claude"],.aiwb-mark-claude,.aiwb-agent-option[data-agent="claude"],.aiwb-appearance-card[data-entity="claude"]{--aiwb-identity:var(--aiwb-claude)}
.aiwb-member[data-agent="dsh"]{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-member-head{display:flex;align-items:center;gap:10px;position:relative}
.aiwb-member-head:before{position:absolute;content:"";height:28px;width:2.5px;border-radius:2px;background:var(--aiwb-identity,var(--aiwb-border));left:-10px;top:2px}
.aiwb-member-who{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;min-width:0;flex:1}
.aiwb-member-name{color:var(--aiwb-text);font-size:14px;font-weight:650}
.aiwb-member-metrics{font-family:var(--aiwb-font-mono);font-size:11.5px}
.aiwb-member-body{margin:10px 0 0 42px;display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.aiwb-instruction{display:flex;align-items:baseline;gap:8px;min-width:0;max-width:100%;color:var(--aiwb-text-2);text-align:left;font-size:12.5px;min-height:24px;border-radius:var(--aiwb-r-chip)}
.aiwb-instruction:hover,.aiwb-brief-toggle:hover{color:var(--aiwb-accent)}
.aiwb-instruction>span:first-child{flex:none;font-weight:600}
.aiwb-instruction-text{white-space:pre-wrap}
.aiwb-instruction svg{align-self:center}
.aiwb-live{font-size:12px;display:flex;align-items:center;padding:9px 12px;background:color-mix(in srgb,var(--aiwb-accent) 7%,var(--aiwb-surface));border:1px solid color-mix(in srgb,var(--aiwb-accent) 18%,transparent);color:var(--aiwb-accent);border-radius:var(--aiwb-r-inner)}
.aiwb-member-running:before{content:"";position:absolute;inset:0 var(--aiwb-r-card) auto;height:2px;border-radius:2px;background:linear-gradient(90deg,transparent,var(--aiwb-accent),transparent) no-repeat;background-size:36% 100%;animation:aiwb-scan 2s var(--aiwb-ease) infinite}
.aiwb-live-cancelling{border:1px solid var(--aiwb-warning);color:var(--aiwb-warning);background:color-mix(in srgb,var(--aiwb-warning-fill) 7%,var(--aiwb-surface))}
.aiwb-state-note,.aiwb-fail{display:flex;align-items:flex-start;gap:8px;color:var(--aiwb-text-2);font-size:12px}
.aiwb-fail{padding:9px 12px;color:var(--aiwb-danger);background:color-mix(in srgb,var(--aiwb-danger) 7%,var(--aiwb-surface));border:1px solid color-mix(in srgb,var(--aiwb-danger) 20%,transparent);border-radius:var(--aiwb-r-inner)}
.aiwb-fail-title{font-weight:650}
.aiwb-fail-text{white-space:pre-wrap}
.aiwb-preview-label{color:var(--aiwb-text-2);font-size:11.5px;margin-bottom:4px;font-weight:600}
.aiwb-preview-text,.aiwb-result{font-size:13.5px;line-height:1.7;font-weight:400;max-width:70ch;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}
.aiwb-preview-text{display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-result{max-height:520px;overflow:auto;scrollbar-gutter:stable}
.aiwb-result :is(h3,h4,h5,h6){font-size:1.06em;line-height:1.45;margin:.8em 0 .35em}
.aiwb-result :is(p,ul,ol,pre){margin:.5em 0}
.aiwb-result :is(ul,ol){padding-left:1.65em;list-style:revert}
.aiwb-result>:first-child{margin-top:0}
.aiwb-result code,.aiwb-file-dialog pre{font:12px/1.65 var(--aiwb-font-mono)}
.aiwb-result code,.aiwb-result pre{border-radius:var(--aiwb-r-chip);background:var(--aiwb-surface-subtle);padding:2px 4px}
.aiwb-result pre,.aiwb-file-dialog pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:10px;user-select:text}
.aiwb-files{display:grid;gap:5px;min-width:0;font-size:12px;overflow-wrap:anywhere}
.aiwb-files ul{padding:0;list-style:none;margin:0;max-height:215px;overflow:auto;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-control)}
.aiwb-files li+li{border-top:1px solid var(--aiwb-hairline)}
.aiwb-files li>button,.aiwb-child{padding:9px 10px;width:100%;background:var(--aiwb-surface-subtle);line-height:1.55}
.aiwb-files li>button{display:flex;gap:4px 8px;align-items:center;flex-wrap:wrap;color:var(--aiwb-accent);text-align:left;border:0;cursor:pointer}
.aiwb-files bdi{flex:1 1 12em;min-width:0}
.aiwb-files li>button:hover{background:var(--aiwb-hover-bg)}
.aiwb-files li>button:focus-visible{outline-offset:-2px}
.aiwb-file-dialog{margin:auto;padding:0;width:min(760px,94vw);max-height:88dvh;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-window);color:var(--aiwb-text);background:var(--aiwb-surface);box-shadow:var(--aiwb-shadow-popover);overflow-wrap:anywhere}
.aiwb-file-dialog[open]{display:flex;flex-direction:column}
.aiwb-file-dialog::backdrop{background:color-mix(in srgb,var(--aiwb-mask) 50%,transparent)}
.aiwb-file-dialog pre{margin:0;color:inherit;background:var(--aiwb-surface-subtle);border-radius:var(--aiwb-r-control)}
.aiwb-file-dialog .aiwb-modal-header>div{min-width:0}
.aiwb-file-dialog .aiwb-modal-body{min-height:60px}
.aiwb-file-dialog .aiwb-hint:empty{display:none}
.aiwb-member-actions,.aiwb-tabs{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.aiwb-member-actions .aiwb-btn-secondary:first-child{color:var(--aiwb-accent)}
.aiwb-member-actions .aiwb-btn-ghost{margin-left:auto;order:1}
.aiwb-member-details{overflow:hidden;padding:0 4px;margin:0 -4px}
.aiwb-tabs{border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-tab{border-radius:0;padding:8px 10px;color:var(--aiwb-text-2);font-size:12px;border-bottom:2px solid transparent}
.aiwb-tab[aria-selected="true"]{color:var(--aiwb-accent);border-color:transparent transparent var(--aiwb-accent)}
.aiwb-tab-count{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 5px;border-radius:var(--aiwb-r-chip);background:color-mix(in srgb,var(--aiwb-text) 7%,transparent);color:var(--aiwb-text-2);font-size:11px;font-variant-numeric:tabular-nums;line-height:1}
.aiwb-tabpanel{padding:12px 0 4px}
.aiwb-tab-empty{font-size:12px;color:var(--aiwb-text-2)}
.aiwb-loglist{list-style:none;margin:0;padding:8px 10px;display:flex;flex-direction:column;gap:5px;max-height:320px;overflow:auto;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-inner);background:var(--aiwb-surface);scrollbar-gutter:stable}
.aiwb-loglist-compact{max-height:220px}
.aiwb-logitem{display:grid;grid-template-columns:auto auto minmax(0,1fr);align-items:start;gap:5px 7px;font-size:11.5px;line-height:1.62;color:var(--aiwb-text-2)}
.aiwb-logtime{color:var(--aiwb-text-2);font-size:11px;font-variant-numeric:tabular-nums;line-height:1.8;white-space:nowrap}
.aiwb-logkind{display:inline-flex;align-items:center;justify-content:center;padding:0 5px;border-radius:var(--aiwb-r-chip);font-size:11px;font-weight:650;line-height:1.75;white-space:nowrap;border:1px solid transparent}
.aiwb-log-system{background:color-mix(in srgb,var(--aiwb-text) 6%,transparent);color:var(--aiwb-text-2)}
.aiwb-log-tool{background:color-mix(in srgb,var(--aiwb-info) 11%,transparent);color:color-mix(in srgb,var(--aiwb-info) 62%,var(--aiwb-text))}
.aiwb-log-assistant{background:color-mix(in srgb,var(--aiwb-success) 11%,transparent);color:color-mix(in srgb,var(--aiwb-success) 62%,var(--aiwb-text))}
.aiwb-log-error{background:color-mix(in srgb,var(--aiwb-danger) 11%,transparent);color:color-mix(in srgb,var(--aiwb-danger) 72%,var(--aiwb-text))}
.aiwb-logtext{color:var(--aiwb-text);min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-attempts{display:flex;flex-direction:column;gap:6px}
.aiwb-attempt{border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-inner);background:var(--aiwb-surface);overflow:hidden}
.aiwb-attempt-summary{display:flex;align-items:center;gap:7px 9px;flex-wrap:wrap;padding:9px 11px;cursor:pointer;font-size:11.5px;line-height:1.55;color:var(--aiwb-text-2);list-style-position:inside}
.aiwb-attempt[open] > .aiwb-attempt-summary{color:var(--aiwb-text);border-bottom:1px dashed var(--aiwb-hairline)}
.aiwb-attempt-order{font-weight:650;color:var(--aiwb-text);font-size:11.5px}
.aiwb-attempt-meta{min-width:0;overflow-wrap:anywhere}
.aiwb-attempt-body{padding:10px 11px 11px;display:flex;flex-direction:column;gap:8px}
.aiwb-attempt-error{font-size:11.5px;line-height:1.65;color:var(--aiwb-text);white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-attempt-block{display:flex;flex-direction:column;gap:5px;min-width:0}
.aiwb-subhead{color:var(--aiwb-text-2);font-size:11px;font-weight:650;letter-spacing:.03em}
.aiwb-attempt-empty{color:var(--aiwb-text-2);font-size:11px;line-height:1.6}
.aiwb-foot{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;padding:12px var(--aiwb-inset) 14px;border-top:1px solid var(--aiwb-hairline);color:var(--aiwb-text-2);font-size:11.5px;line-height:1.6}
.aiwb-foot-note{display:inline-flex;align-items:flex-start;gap:6px;min-width:0;overflow-wrap:anywhere}
.aiwb-foot-note .aiwb-spinner{width:11px;height:11px;margin-top:3px;border-width:1.5px}
.aiwb-foot-status{white-space:nowrap;flex:none}

/* 6. Inline conversation */
.aiwb-chat-tail{display:flex;flex-direction:column;gap:10px;margin-top:12px;text-align:left}
.aiwb-board{--aiwb-inset:16px;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-island);box-shadow:var(--aiwb-shadow-card);overflow:hidden}
.aiwb-board-head{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:16px;border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-board-titlewrap{flex:1 1 320px;min-width:0}
.aiwb-board-title{font-size:15px;line-height:1.4;margin:4px 0 8px}
.aiwb-inline-confirm{display:flex;align-items:center;gap:6px;flex-wrap:wrap;color:var(--aiwb-text-2);font-size:12px}

/* 7. Official marks & virtual portraits */
.aiwb-agent-mark{position:relative;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;flex:none;overflow:visible;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-chip);background:var(--aiwb-surface);color:var(--aiwb-text);font-size:11px;line-height:1}
.aiwb-art-wrap{display:inline-flex;align-items:center;justify-content:center;flex:none;width:100%;height:100%;overflow:hidden;border-radius:inherit}
.aiwb-avatar-img{display:block;width:100%;height:100%;object-fit:cover;object-position:center;border-radius:inherit;pointer-events:none;user-select:none}
.aiwb-agent-mark svg{display:block;width:100%;height:100%}
.aiwb-agent-mark-sm{width:18px;height:18px;border-radius:var(--aiwb-r-chip)}
.aiwb-mark-codex{--aiwb-identity:var(--aiwb-codex)}
.aiwb-mark-ag{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-mark-workbuddy{--aiwb-identity:var(--aiwb-workbuddy)}
.aiwb-mark-dsh{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-agent-mark-official{padding:3px;background:var(--aiwb-surface);color:var(--aiwb-text)}
.aiwb-agent-mark-portrait{padding:0;background:var(--aiwb-surface);border-color:color-mix(in srgb,var(--aiwb-identity) 38%,var(--aiwb-border))}
.aiwb-agent-mark-sm.aiwb-agent-mark-official{padding:2px}
.aiwb-logo-deepseek{color:var(--aiwb-official-deepseek)}
.aiwb-logo-codex{color:var(--aiwb-official-codex)}
.aiwb-logo-claude{color:var(--aiwb-claude)}
.aiwb-logo-antigravity{color:var(--aiwb-official-antigravity)}
.aiwb-logo-workbuddy{display:block;width:100%;height:100%;object-fit:contain}
.aiwb-avatar{display:inline-flex;flex:none;width:32px;height:32px;overflow:visible;border-radius:var(--aiwb-r-control)}
.aiwb-avatar .aiwb-agent-mark{width:100%;height:100%;border-radius:inherit}
.aiwb-avatar .aiwb-agent-mark-official{padding:4px}
.aiwb-avatar-director{width:22px;height:22px}
.aiwb-avatar-director .aiwb-agent-mark{padding:2px}
.aiwb-avatar-badge{position:absolute;bottom:-4px;left:-4px;z-index:2;display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 2px;border-radius:var(--aiwb-r-chip);border:1.5px solid var(--aiwb-surface);background:var(--aiwb-dsh);color:var(--aiwb-on-accent);font-size:11px;line-height:1;font-weight:700}
.aiwb-agent-mark-sm:has(.aiwb-avatar-badge){width:22px;height:22px}
.aiwb-agent-mark-sm .aiwb-avatar-badge{bottom:-6px;left:-6px;min-width:16px;height:16px;padding:0;border-width:1px}
.aiwb-page[data-avatar-mode="virtual"] .aiwb-agent-mark-virtual,.aiwb-board[data-avatar-mode="virtual"] .aiwb-agent-mark-virtual{border-radius:50%;padding:0;border-color:color-mix(in srgb,var(--aiwb-identity) 42%,var(--aiwb-border))}
.aiwb-persona-tag{display:inline-flex;align-items:center;padding:1px 6px;border:1px solid color-mix(in srgb,var(--aiwb-accent-2) 26%,var(--aiwb-hairline));border-radius:var(--aiwb-r-chip);background:color-mix(in srgb,var(--aiwb-accent-2) 8%,transparent);color:color-mix(in srgb,var(--aiwb-accent-2) 78%,var(--aiwb-text));font-size:11px;font-weight:650;line-height:1.5;letter-spacing:.01em;white-space:nowrap}
.aiwb-persona-tag-compact{padding:0 5px;font-size:11px}

/* 8. Modals and export menu */
.aiwb-export{position:relative;display:inline-flex}
.aiwb-export-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:236px;max-width:min(280px,calc(100vw - 32px));display:flex;flex-direction:column;gap:2px;padding:6px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface)}
.aiwb-export-menu .aiwb-btn{width:100%;justify-content:flex-start;border-radius:var(--aiwb-r-control);font-weight:550;padding:0 9px}
.aiwb-export-note{padding:6px 9px 2px;margin-top:3px;border-top:1px solid var(--aiwb-hairline);color:var(--aiwb-text-2);font-size:11px;line-height:1.55}
.aiwb-modal-backdrop{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:20px 16px;overflow:auto;background:color-mix(in srgb,var(--aiwb-mask) 54%,transparent);backdrop-filter:blur(6px)}
.aiwb-modal{display:flex;flex-direction:column;width:min(820px,100%);max-height:calc(100% - 8px);overflow:hidden;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-window);background:var(--aiwb-surface);color:var(--aiwb-text);font-size:13.5px;line-height:1.55}
.aiwb-modal:focus{outline:none}
.aiwb-new-workflow{width:min(860px,100%)}
.aiwb-confirm{width:min(560px,100%)}
.aiwb-modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 14px;border-bottom:1px solid var(--aiwb-hairline);flex:none}
.aiwb-modal-header h2{font-weight:650;font-size:16px;line-height:1.35;letter-spacing:-.015em;margin:0}
.aiwb-modal-header p{margin:5px 0 0;max-width:680px;color:var(--aiwb-text-2);font-size:12px;line-height:1.6}
.aiwb-modal-body{display:flex;flex-direction:column;gap:14px;padding:16px 20px 18px;overflow:auto;min-height:0;scrollbar-gutter:stable}
.aiwb-modal-footer{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap;flex:none;padding:12px 20px 14px;border-top:1px solid var(--aiwb-hairline);background:var(--aiwb-surface-subtle)}
.aiwb-modal-footer-actions{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap}
.aiwb-modal-summary{display:flex;flex-direction:column;gap:1px;min-width:0}
.aiwb-modal-summary-main{font-size:12px;font-weight:650;line-height:1.5;color:var(--aiwb-text)}
.aiwb-modal-summary-seq{font-size:11px;line-height:1.5;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-confirm-heading{display:flex;align-items:flex-start;gap:10px;min-width:0}
.aiwb-confirm-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:var(--aiwb-r-inner)}
.aiwb-confirm-icon-danger{background:color-mix(in srgb,var(--aiwb-danger) 10%,transparent);color:var(--aiwb-danger)}
.aiwb-confirm-icon-primary{background:color-mix(in srgb,var(--aiwb-accent) 10%,transparent);color:var(--aiwb-accent)}
.aiwb-confirm-copy{min-width:0}
.aiwb-confirm-body{gap:10px}
.aiwb-confirm-points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.aiwb-confirm-point{display:flex;align-items:flex-start;gap:7px;font-size:12px;line-height:1.62;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-confirm-bullet{flex:none;width:5px;height:5px;border-radius:50%;background:var(--aiwb-text-2);margin-top:7px}
.aiwb-field{display:flex;flex-direction:column;gap:5px;min-width:0;border:0;padding:0;margin:0}
.aiwb-field-label{color:var(--aiwb-text);font-size:12px;font-weight:650;line-height:1.5;padding:0}
.aiwb-label-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}
.aiwb-counter{flex:none;color:var(--aiwb-text-2);font-size:11px;line-height:1.5;font-variant-numeric:tabular-nums;white-space:nowrap}
.aiwb-counter-over{color:var(--aiwb-danger);font-weight:650}
.aiwb-input,.aiwb-textarea{width:100%;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-control);background:var(--aiwb-surface-subtle);color:var(--aiwb-text);font:inherit;font-size:13px;line-height:1.6;padding:8px 11px;outline:none;transition:border-color .16s var(--aiwb-ease),background-color .16s var(--aiwb-ease),box-shadow .16s var(--aiwb-ease)}
.aiwb-input:focus,.aiwb-textarea:focus{background:var(--aiwb-surface);border-color:var(--aiwb-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--aiwb-accent) 14%,transparent)}
.aiwb-input{height:36px;padding-top:0;padding-bottom:0}
.aiwb-textarea{display:block;resize:vertical;min-height:100px}
.aiwb-input:disabled,.aiwb-textarea:disabled{opacity:.6;cursor:not-allowed}
.aiwb-input::placeholder,.aiwb-textarea::placeholder{color:var(--aiwb-text-2);opacity:.78}
.aiwb-field-error{color:var(--aiwb-text);font-size:11.5px;line-height:1.55;padding:6px 8px;border-radius:var(--aiwb-r-control);border:1px solid color-mix(in srgb,var(--aiwb-danger) 28%,transparent);background:color-mix(in srgb,var(--aiwb-danger) 8%,transparent);overflow-wrap:anywhere}
.aiwb-link-btn{border:0;background:transparent;color:var(--aiwb-accent);font:inherit;font-size:11.5px;font-weight:600;line-height:1.5;padding:2px 4px;border-radius:var(--aiwb-r-chip);cursor:pointer}
.aiwb-link-btn:hover:not(:disabled){text-decoration:underline}
.aiwb-link-btn:disabled{opacity:.4;cursor:not-allowed;text-decoration:none}
.aiwb-mode-field{gap:7px}
.aiwb-mode-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.aiwb-mode-card{position:relative;display:flex;align-items:flex-start;gap:10px;min-width:0;padding:12px 13px;border:1.5px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface-subtle);cursor:pointer;transition:border-color .16s var(--aiwb-ease),background-color .16s var(--aiwb-ease),transform .11s var(--aiwb-ease-press)}
.aiwb-mode-card:hover{border-color:var(--aiwb-border-strong);background:var(--aiwb-surface)}
.aiwb-mode-card:active{transform:scale(.99)}
.aiwb-mode-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;border-radius:var(--aiwb-r-control);background:color-mix(in srgb,var(--aiwb-text) 6%,transparent);color:var(--aiwb-text-2)}
.aiwb-mode-card-selected .aiwb-mode-icon{background:var(--aiwb-accent);color:var(--aiwb-on-accent)}
.aiwb-mode-copy{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.aiwb-mode-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.aiwb-mode-title{font-size:13px;font-weight:650;line-height:1.45}
.aiwb-mode-tag{display:inline-flex;align-items:center;padding:1px 6px;border-radius:var(--aiwb-r-chip);border:1px solid var(--aiwb-hairline);color:var(--aiwb-text-2);font-size:11px;font-weight:600;line-height:1.55;white-space:nowrap}
.aiwb-mode-card-selected .aiwb-mode-tag{border-color:color-mix(in srgb,var(--aiwb-accent) 28%,var(--aiwb-hairline));color:var(--aiwb-text)}
.aiwb-mode-desc{color:var(--aiwb-text-2);font-size:11.5px;line-height:1.6;overflow-wrap:anywhere}
.aiwb-mode-check{flex:none;width:18px;height:18px;border-radius:50%;border:1px solid var(--aiwb-border-strong);display:inline-flex;align-items:center;justify-content:center;color:var(--aiwb-text-2);margin-top:1px;background:var(--aiwb-surface)}
.aiwb-mode-card-selected .aiwb-mode-check{background:var(--aiwb-accent);color:var(--aiwb-on-accent);border-color:var(--aiwb-accent)}
.aiwb-choice{position:relative}
.aiwb-choice-input{position:absolute;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none}
.aiwb-choice:has(.aiwb-choice-input:focus-visible){outline:2px solid var(--aiwb-accent);outline-offset:2px}
.aiwb-choice:has(.aiwb-choice-input:disabled){cursor:not-allowed;opacity:.65}
.aiwb-steps-head{display:flex;align-items:flex-end;justify-content:space-between;gap:8px 12px;flex-wrap:wrap}
.aiwb-steps{display:flex;flex-direction:column;gap:0}
.aiwb-step-card{display:flex;flex-direction:column;gap:10px;padding:13px 14px 14px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface-subtle);min-width:0}
.aiwb-step-card + .aiwb-step-card{margin-top:10px}
.aiwb-step-card-invalid{border-color:color-mix(in srgb,var(--aiwb-danger) 36%,var(--aiwb-hairline))}
.aiwb-step-head{display:flex;align-items:flex-start;gap:9px;min-width:0}
.aiwb-step-index{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;border-radius:var(--aiwb-r-control);background:var(--aiwb-accent);color:var(--aiwb-on-accent);font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02em}
.aiwb-step-titlewrap{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
.aiwb-step-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;font-weight:650;line-height:1.5}
.aiwb-step-role{display:inline-flex;align-items:center;padding:1px 6px;border-radius:var(--aiwb-r-chip);background:color-mix(in srgb,var(--aiwb-text) 6%,transparent);color:var(--aiwb-text-2);font-size:11px;font-weight:600;line-height:1.55;white-space:nowrap}
.aiwb-step-sub{color:var(--aiwb-text-2);font-size:11.5px;line-height:1.55;overflow-wrap:anywhere}
.aiwb-step-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.aiwb-agent-field{border:0;padding:0;margin:0;min-width:0;display:flex;flex-direction:column;gap:5px}
.aiwb-agent-field legend{padding:0;margin-bottom:4px}
.aiwb-agent-picker{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.aiwb-agent-option{display:flex;align-items:center;gap:7px;min-width:0;min-height:38px;padding:6px 9px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-control);background:var(--aiwb-surface);cursor:pointer;transition:border-color .16s var(--aiwb-ease),background-color .16s var(--aiwb-ease)}
.aiwb-agent-option:hover{border-color:var(--aiwb-border-strong)}
.aiwb-agent-option-unavailable{opacity:.68}
.aiwb-agent-option-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:0}
.aiwb-agent-option-name{font-size:12px;font-weight:600;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aiwb-agent-option-status{color:var(--aiwb-text-2);font-size:11px;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-agent-option-check{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;color:var(--aiwb-text)}
.aiwb-step-connector{display:flex;align-items:center;justify-content:center;gap:8px;padding:6px 0;color:var(--aiwb-text-2);font-size:11px;font-weight:600;letter-spacing:.03em;line-height:1.5}
.aiwb-step-connector-line{flex:1;height:1px;background:var(--aiwb-hairline)}
.aiwb-step-connector-label{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-chip);background:var(--aiwb-surface-subtle);white-space:nowrap}
.aiwb-steps-foot{display:flex;align-items:center;gap:8px 10px;flex-wrap:wrap;margin-top:10px}
.aiwb-form-note{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-inner);background:color-mix(in srgb,var(--aiwb-accent) 5%,var(--aiwb-surface-subtle));color:var(--aiwb-text-2);font-size:11.5px;line-height:1.62}
.aiwb-form-note-icon{flex:none;margin-top:1px;color:var(--aiwb-accent)}
.aiwb-form-note p{margin:0;overflow-wrap:anywhere}
.aiwb-agent-option[data-agent="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-agent-option[data-agent="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-agent-option[data-agent="workbuddy"]{--aiwb-identity:var(--aiwb-workbuddy)}
.aiwb-agent-option-selected .aiwb-agent-option-check{color:var(--aiwb-identity)}
.aiwb-mode-card-selected,.aiwb-agent-option-selected{border-color:var(--aiwb-accent);background:var(--aiwb-selected-bg)}
.aiwb-modal,.aiwb-export-menu{box-shadow:var(--aiwb-shadow-popover);animation:aiwb-pop .2s var(--aiwb-ease)}
.aiwb-appearance{width:min(800px,100%)}
.aiwb-style-section{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface-subtle)}
.aiwb-style-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.aiwb-style-card{position:relative;display:flex;flex-direction:column;gap:8px;min-width:0;padding:8px;border:1.5px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface);cursor:pointer;text-align:left;transition:border-color .16s var(--aiwb-ease),background-color .16s var(--aiwb-ease),transform .11s var(--aiwb-ease-press)}
.aiwb-style-card:hover{border-color:var(--aiwb-border-strong);background:var(--aiwb-surface)}
.aiwb-style-card:active{transform:scale(.985)}
.aiwb-style-card-selected{border-color:var(--aiwb-accent);background:var(--aiwb-selected-bg)}
.aiwb-style-thumb{position:relative;display:block;width:100%;aspect-ratio:16/10;max-height:170px;overflow:hidden;border-radius:var(--aiwb-r-control);border:1px solid var(--aiwb-hairline);background:var(--aiwb-surface-subtle)}
.aiwb-style-thumb-img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center;pointer-events:none;user-select:none}
.aiwb-style-thumb-badge{position:absolute;top:6px;right:6px;z-index:1;display:inline-flex;align-items:center;padding:2px 7px;border-radius:999px;background:var(--aiwb-accent);color:var(--aiwb-on-accent);font-size:11px;font-weight:650;line-height:1.45;box-shadow:0 1px 4px color-mix(in srgb,var(--aiwb-mask) 36%,transparent)}
.aiwb-style-card-selected .aiwb-style-thumb{border-color:var(--aiwb-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--aiwb-accent) 26%,transparent)}
.aiwb-style-card-head{display:flex;align-items:center;gap:6px;min-width:0;padding:0 2px}
.aiwb-style-code{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:var(--aiwb-r-chip);background:var(--aiwb-elevated);color:var(--aiwb-text);font-size:11px;font-weight:700;flex:none}
.aiwb-style-card-selected .aiwb-style-code{background:var(--aiwb-accent);color:var(--aiwb-on-accent)}
.aiwb-style-name{font-size:13px;font-weight:650;color:var(--aiwb-text);flex:1;min-width:0}
.aiwb-style-desc{font-size:11.5px;line-height:1.52;color:var(--aiwb-text-2);padding:0 2px}
.aiwb-appearance-heading{display:flex;align-items:flex-start;gap:10px;min-width:0}
.aiwb-appearance-body{gap:12px}
.aiwb-setting-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:13px 14px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface-subtle)}
.aiwb-setting-copy{min-width:0;display:flex;flex-direction:column;gap:3px}
.aiwb-setting-title{font-size:13.5px;font-weight:650;line-height:1.45;color:var(--aiwb-text)}
.aiwb-setting-desc{margin:0;font-size:12px;line-height:1.65;color:var(--aiwb-text-2)}
.aiwb-switch{position:relative;display:inline-flex;align-items:center;flex:none;width:46px;height:26px;padding:2px;border:1px solid var(--aiwb-border-strong);border-radius:999px;background:var(--aiwb-elevated);cursor:pointer;transition:background-color .18s var(--aiwb-ease),border-color .18s var(--aiwb-ease)}
.aiwb-switch[aria-checked="true"]{background:var(--aiwb-accent);border-color:var(--aiwb-accent)}
.aiwb-switch-thumb{display:block;width:20px;height:20px;border-radius:50%;border:1px solid color-mix(in srgb,var(--aiwb-border-strong) 65%,transparent);background:var(--aiwb-surface);box-shadow:var(--aiwb-shadow-thumb);transition:transform .2s var(--aiwb-ease),width .2s var(--aiwb-ease),background-color .18s var(--aiwb-ease)}
.aiwb-switch[aria-checked="true"] .aiwb-switch-thumb{transform:translateX(20px);border-color:transparent;background:var(--aiwb-on-accent)}
.aiwb-appearance-status{display:flex;align-items:center;gap:6px;font-size:11.5px;line-height:1.5;color:var(--aiwb-text-2)}
.aiwb-status-dot{width:6px;height:6px;flex:none;border-radius:50%;background:var(--aiwb-accent)}
.aiwb-status-dot-virtual{background:var(--aiwb-accent-2)}
.aiwb-appearance-preview{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface-subtle)}
.aiwb-appearance-preview-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px 12px;flex-wrap:wrap}
.aiwb-appearance-preview-title{font-size:11.5px;font-weight:650;letter-spacing:.03em;color:var(--aiwb-text)}
.aiwb-appearance-preview-hint{font-size:11px;color:var(--aiwb-text-2)}
.aiwb-appearance-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.aiwb-appearance-card{--aiwb-identity:var(--aiwb-border-strong);display:flex;align-items:center;gap:10px;min-width:0;padding:10px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-inner);background:var(--aiwb-surface);box-shadow:var(--aiwb-shadow-card)}
.aiwb-appearance-card[data-entity="director"]{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-appearance-card[data-entity="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-appearance-card[data-entity="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-appearance-card[data-entity="dsh"]{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-appearance-avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;padding:2px;overflow:visible;border:1px solid color-mix(in srgb,var(--aiwb-identity) 34%,var(--aiwb-hairline));border-radius:var(--aiwb-r-inner)}
.aiwb-appearance-card[data-entity="workbuddy"]{--aiwb-identity:var(--aiwb-workbuddy)}
.aiwb-appearance-avatar .aiwb-agent-mark{width:46px;height:46px;border-radius:var(--aiwb-r-control)}
.aiwb-appearance-avatar .aiwb-agent-mark.aiwb-agent-mark-official{padding:7px;border-radius:var(--aiwb-r-control)}
.aiwb-appearance-copy{min-width:0;display:flex;flex-direction:column;gap:1px}
.aiwb-appearance-platform{font-size:11px;font-weight:650;letter-spacing:.02em;color:var(--aiwb-text-2)}
.aiwb-appearance-name{font-size:12.5px;font-weight:650;line-height:1.45;color:var(--aiwb-text);overflow-wrap:anywhere}
.aiwb-appearance-tagline{font-size:11px;line-height:1.5;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-appearance-note{display:flex;align-items:flex-start;gap:7px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--aiwb-accent) 20%,var(--aiwb-hairline));border-radius:var(--aiwb-r-inner);background:color-mix(in srgb,var(--aiwb-accent) 6%,var(--aiwb-surface));color:var(--aiwb-text-2);font-size:11.5px;line-height:1.62}
.aiwb-appearance-note > svg{flex:none;margin-top:2px;color:var(--aiwb-accent)}
.aiwb-appearance-note p{margin:0;overflow-wrap:anywhere}
.aiwb-appearance-note-warn{border-color:color-mix(in srgb,var(--aiwb-warning-fill) 32%,var(--aiwb-hairline));background:color-mix(in srgb,var(--aiwb-warning-fill) 8%,var(--aiwb-surface));color:color-mix(in srgb,var(--aiwb-warning) 72%,var(--aiwb-text))}
.aiwb-appearance-note-warn > svg{color:var(--aiwb-warning)}
.aiwb-switch:active .aiwb-switch-thumb{width:22px}
.aiwb-appearance-card:has(.aiwb-agent-mark-virtual) .aiwb-appearance-avatar{border-radius:50%}
.aiwb-modal-body>*{flex-shrink:0}

/* 9. Scheme B: Mission Deck (3-column cockpit with unified Floating Mica language) */
.aiwb-b-shell{display:grid;grid-template-columns:256px minmax(0,1fr) 304px;grid-template-rows:minmax(0,1fr);gap:10px;padding:10px;height:100%;min-height:0;overflow:hidden;background:var(--aiwb-bg)}
.aiwb-b-rail{display:flex;flex-direction:column;min-height:0;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-island);box-shadow:var(--aiwb-shadow-island);overflow:hidden}
.aiwb-b-brand{display:flex;align-items:center;gap:6px;height:48px;padding:0 10px;flex:none;border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-b-brand-title{font-size:14px;font-weight:700;margin:0;letter-spacing:-.015em}
.aiwb-b-rail .aiwb-list-pane{flex:1;min-height:0;border:0;border-radius:0;box-shadow:none;background:transparent}
.aiwb-b-rail .aiwb-list-foot{display:none}
.aiwb-b-rail .aiwb-wf-meta{gap:4px}
.aiwb-b-section .aiwb-director-brief{margin:0}
.aiwb-b-section .aiwb-brief-toggle{padding:8px 10px;gap:6px}
.aiwb-b-section .aiwb-brief-summary{white-space:normal}
.aiwb-b-inspector-scroll,.aiwb-b-stage,.aiwb-main{scroll-padding:12px}
.aiwb-b-stage,.aiwb-main{scroll-padding-top:136px}
.aiwb-c-canvas{scroll-padding-top:12px}
.aiwb-b-rail .aiwb-wf-item{border-radius:var(--aiwb-r-inner);padding:9px 10px}
.aiwb-b-rail .aiwb-wf-item[aria-current="true"]{background:var(--aiwb-selected-bg);border-color:var(--aiwb-selected-border)}
.aiwb-b-dock{flex:none;border-top:1px solid var(--aiwb-hairline);padding:10px 12px 9px;background:var(--aiwb-surface-subtle);display:flex;flex-direction:column;gap:6px}
.aiwb-b-dock-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;font-weight:650;color:var(--aiwb-text-2)}
.aiwb-b-dock-rows{display:flex;flex-direction:column;gap:5px}
.aiwb-b-dock-row{display:grid;grid-template-columns:72px minmax(0,1fr) auto;align-items:center;gap:8px;font-size:11px;color:var(--aiwb-text-2)}
.aiwb-b-dock-name{display:inline-flex;align-items:center;gap:6px;color:var(--aiwb-text);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-b-dock-dot{width:6px;height:6px;border-radius:50%;flex:none;background:var(--aiwb-identity,var(--aiwb-accent))}
.aiwb-b-dock-row[data-kind="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-b-dock-row[data-kind="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-b-dock-row[data-kind="workbuddy"]{--aiwb-identity:var(--aiwb-workbuddy)}
.aiwb-b-dock-row[data-kind="deepseek"]{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-b-dock-val{font-family:var(--aiwb-font-mono);font-size:11px;color:var(--aiwb-text);white-space:nowrap}
.aiwb-b-dock-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid var(--aiwb-hairline);font-size:11px;color:var(--aiwb-text-2)}
.aiwb-b-stage{display:flex;flex-direction:column;min-height:0;overflow-y:auto;scrollbar-gutter:stable;background:var(--aiwb-surface-subtle);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-island);box-shadow:var(--aiwb-shadow-island);container:canvas / inline-size}
.aiwb-b-stage-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 20px 12px;background:color-mix(in srgb,var(--aiwb-surface) 92%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--aiwb-hairline);position:sticky;top:0;z-index:10}
.aiwb-b-stage-titlewrap{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
.aiwb-b-stage-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.aiwb-b-inspector-toggle{display:none}
.aiwb-b-topology{margin:14px 18px 0;padding:13px 14px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);box-shadow:var(--aiwb-shadow-card);background-color:var(--aiwb-surface);background-image:radial-gradient(color-mix(in srgb,var(--aiwb-border-strong) 42%,transparent) 1px,transparent 0);background-size:14px 14px}
.aiwb-b-topo-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.aiwb-b-topo-title{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:650;color:var(--aiwb-text)}
.aiwb-b-topo-hint{font-size:11px;color:var(--aiwb-text-2)}
.aiwb-b-topo-track{display:flex;align-items:stretch;gap:8px;overflow-x:auto;padding:4px;margin:-4px}
.aiwb-b-plan{padding:6px;max-width:100%;margin:0}
.aiwb-b-plan-node{display:inline-flex;align-items:center;gap:6px;flex:none;border:1px solid var(--aiwb-hairline);background:var(--aiwb-surface-subtle);border-radius:var(--aiwb-r-control);padding:6px 10px;font-size:12px;transition:border-color .16s var(--aiwb-ease)}
.aiwb-b-plan-node:hover{border-color:var(--aiwb-accent)}
.aiwb-b-node{display:flex;flex-direction:column;gap:6px;flex:1 1 170px;min-width:168px;padding:10px 12px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-inner);background:var(--aiwb-surface-subtle);text-align:left;transition:border-color .16s var(--aiwb-ease),background-color .16s var(--aiwb-ease),transform .11s var(--aiwb-ease-press)}
.aiwb-b-node:hover{border-color:var(--aiwb-border-strong);background:var(--aiwb-elevated)}
.aiwb-b-node:active{transform:scale(.985)}
.aiwb-b-node[aria-pressed="true"]{border-color:var(--aiwb-selected-border);background:var(--aiwb-selected-bg)}
.aiwb-b-node-failed{border-color:color-mix(in srgb,var(--aiwb-danger) 50%,var(--aiwb-hairline))}
.aiwb-b-node-top{display:flex;align-items:center;gap:8px;min-width:0}
.aiwb-b-node-name{font-size:12.5px;font-weight:650;color:var(--aiwb-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
.aiwb-b-node-name-short{display:none}
.aiwb-b-node-status{font-size:11px;font-weight:600;white-space:nowrap}
.aiwb-b-node-meta{font-family:var(--aiwb-font-mono);font-size:11px;color:var(--aiwb-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-b-node-arrow{display:inline-flex;align-items:center;gap:4px;flex:none;color:var(--aiwb-text-2);font-size:11px;font-weight:600;padding:0 2px}
.aiwb-b-arena{padding:14px 18px 20px;display:flex;flex-direction:column;gap:12px}
.aiwb-b-arena-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.aiwb-b-arena-title{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:650;color:var(--aiwb-text)}
.aiwb-b-view-switch{display:inline-flex;gap:2px;padding:3px;border-radius:var(--aiwb-r-inner);background:var(--aiwb-elevated)}
.aiwb-b-view-btn{display:inline-flex;align-items:center;gap:4px;min-height:26px;padding:2px 10px;border-radius:var(--aiwb-r-control);font-size:11.5px;font-weight:600;color:var(--aiwb-text-2);transition:background-color .16s var(--aiwb-ease),color .16s var(--aiwb-ease),box-shadow .16s var(--aiwb-ease)}
.aiwb-b-view-btn[aria-pressed="true"]{background:var(--aiwb-surface);color:var(--aiwb-text);box-shadow:var(--aiwb-shadow-thumb)}
.aiwb-b-compare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
.aiwb-b-compare-pane{border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface);box-shadow:var(--aiwb-shadow-card);overflow:hidden;transition:border-color .18s var(--aiwb-ease)}
.aiwb-b-compare-pane-focused{border-color:var(--aiwb-selected-border);box-shadow:var(--aiwb-shadow-card),var(--aiwb-rim)}
.aiwb-b-compare-pane .aiwb-member{padding:14px 16px;border-bottom:0}
.aiwb-b-compare-pane .aiwb-member-body{margin-left:0;margin-top:10px}
.aiwb-b-compare-pane .aiwb-member-head:before{display:none}
.aiwb-b-compare-tray{display:flex;flex-direction:column;gap:6px}
.aiwb-b-tray-item{display:flex;flex-wrap:wrap;align-items:center;gap:10px;width:100%;padding:9px 12px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-inner);background:var(--aiwb-surface);text-align:left;font-size:12px;color:var(--aiwb-text-2);transition:border-color .16s var(--aiwb-ease),background-color .16s var(--aiwb-ease)}
.aiwb-b-tray-item:hover{border-color:var(--aiwb-accent);background:var(--aiwb-elevated);color:var(--aiwb-text)}
.aiwb-b-tray-item strong{color:var(--aiwb-text)}
.aiwb-b-tray-meta{margin-left:auto;font-family:var(--aiwb-font-mono);font-size:11px;white-space:nowrap}
.aiwb-b-stream-wrap{border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-card);background:var(--aiwb-surface);box-shadow:var(--aiwb-shadow-card);overflow:hidden}
.aiwb-b-stream-wrap .aiwb-member-focused{background:var(--aiwb-selected-bg)}
.aiwb-b-inspector{display:flex;flex-direction:column;min-height:0;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-island);box-shadow:var(--aiwb-shadow-island);overflow:hidden}
.aiwb-b-inspector-head{display:flex;align-items:center;justify-content:space-between;height:48px;padding:0 14px;border-bottom:1px solid var(--aiwb-hairline);flex:none}
.aiwb-b-inspector-head h2{margin:0;font-size:13.5px;font-weight:650;letter-spacing:-.01em}
.aiwb-b-inspector-close{display:none}
.aiwb-b-inspector-scroll{flex:1;min-height:0;overflow-y:auto;scrollbar-gutter:stable;padding:12px 14px;display:flex;flex-direction:column;gap:14px}
.aiwb-b-section{display:flex;flex-direction:column;gap:8px;padding-bottom:14px;border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-b-section:last-child{border-bottom:0;padding-bottom:0}
.aiwb-b-section-title{font-size:11px;font-weight:650;color:var(--aiwb-text-2);letter-spacing:.03em;margin:0}
.aiwb-b-kv{display:flex;flex-direction:column;gap:6px;margin:0}
.aiwb-b-kv-row{display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-size:12px}
.aiwb-b-kv-row dt{color:var(--aiwb-text-2);flex:none}
.aiwb-b-kv-row dd{margin:0;color:var(--aiwb-text);font-weight:550;text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis}
.aiwb-b-action-stack{display:flex;flex-direction:column;gap:6px}
.aiwb-b-action-stack>.aiwb-btn{width:100%}
.aiwb-b-action-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.aiwb-b-action-pair .aiwb-btn,.aiwb-b-action-pair .aiwb-export,.aiwb-b-action-pair .aiwb-export>.aiwb-btn{width:100%}
.aiwb-b-inspector-quotas{display:flex;flex-direction:column;gap:8px}
.aiwb-b-inspector-quotas .aiwb-quota-card{padding:10px 12px;background:var(--aiwb-surface-subtle);border-radius:var(--aiwb-r-inner);box-shadow:none}
.aiwb-b-inspector-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-top:1px solid var(--aiwb-hairline);flex:none;background:var(--aiwb-surface-subtle)}
.aiwb-b-drawer-backdrop{display:none}
.aiwb-b-mobile-nav{display:none}
.aiwb-board[data-panel-style="mission"] .aiwb-b-topology{margin:12px 16px 0}

/* 10. Scheme C: Editorial Atelier (warm paper dossier with unified Floating Mica language) */
.aiwb-c-shell{container:editorial / size;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--aiwb-bg)}
.aiwb-c-topbar{position:relative;display:flex;align-items:center;gap:10px;height:50px;padding:0 16px;flex:none;background:var(--aiwb-bg);border-bottom:1px solid var(--aiwb-hairline);white-space:nowrap;z-index:20}
.aiwb-c-crumb{display:flex;align-items:center;gap:6px;min-width:0;margin-right:auto;font-size:13px}
.aiwb-c-crumb-title{font-weight:650;color:var(--aiwb-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:34ch}
.aiwb-c-crumb-sep{color:var(--aiwb-text-2)}
.aiwb-c-quota-short{display:none}
.aiwb-c-quota-wrap{display:inline-flex;min-width:0}
.aiwb-c-crumb :is(.aiwb-title,.aiwb-logo,.aiwb-connection){flex:none}
.aiwb-c-crumb{flex:1;overflow:hidden}
.aiwb-c-quota-pill{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:3px 11px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-inner);background:var(--aiwb-surface);box-shadow:var(--aiwb-shadow-card);color:var(--aiwb-text);font-size:12px;font-weight:550;min-width:0;transition:border-color .16s var(--aiwb-ease),background-color .16s var(--aiwb-ease),transform .11s var(--aiwb-ease-press)}
.aiwb-c-quota-pill>span:first-child{overflow:hidden;text-overflow:ellipsis;min-width:0}
.aiwb-c-quota-pill:hover{border-color:var(--aiwb-accent);background:var(--aiwb-surface-subtle)}
.aiwb-c-quota-pill:active{transform:scale(.98)}
.aiwb-c-quota-popover{position:absolute;right:12px;top:calc(100% + 6px);z-index:35;width:min(740px,calc(100% - 24px));max-height:min(72vh,calc(100cqh - 64px));overflow:auto;padding:14px 16px 16px;border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-window);background:var(--aiwb-surface);white-space:normal;box-shadow:var(--aiwb-shadow-popover);animation:aiwb-pop .2s var(--aiwb-ease)}
.aiwb-c-popover-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.aiwb-c-popover-head h2{margin:0;font-size:14px;font-weight:650;letter-spacing:-.01em}
.aiwb-c-popover-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.aiwb-c-body{position:relative;display:flex;flex:1;min-height:0;overflow:hidden}
.aiwb-c-sidebar{width:268px;flex:none;height:calc(100% - 20px);margin:10px 0 10px 10px;min-height:0;display:flex;flex-direction:column;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-radius:var(--aiwb-r-island);box-shadow:var(--aiwb-shadow-island);overflow:hidden;transition:width .22s var(--aiwb-ease),margin .22s var(--aiwb-ease),opacity .18s var(--aiwb-ease)}
.aiwb-c-sidebar-collapsed{visibility:hidden;width:0;margin:0;border-width:0;box-shadow:none;opacity:0;overflow:hidden}
.aiwb-c-sidebar .aiwb-list-pane{flex:1;border:0;border-radius:0;box-shadow:none;background:transparent}
.aiwb-c-sidebar .aiwb-wf-item{border-radius:var(--aiwb-r-inner);padding:9px 10px}
.aiwb-c-sidebar .aiwb-wf-item[aria-current="true"]{background:var(--aiwb-selected-bg);border-color:var(--aiwb-selected-border)}
.aiwb-c-backdrop{display:none}
.aiwb-c-canvas{flex:1;min-width:0;height:100%;overflow-y:auto;scrollbar-gutter:stable;background:var(--aiwb-bg);border:0;border-radius:0;box-shadow:none}
.aiwb-c-dossier{max-width:860px;margin:0 auto;padding:28px 32px 48px}
.aiwb-page[data-panel-style="editorial"] .aiwb-detail{--aiwb-inset:0px}
.aiwb-page[data-panel-style="editorial"] .aiwb-detail-head{position:static;background:transparent;backdrop-filter:none;padding:0 0 18px;border-bottom:1px solid var(--aiwb-hairline);grid-template-columns:minmax(0,1fr);gap:8px}
.aiwb-page[data-panel-style="editorial"] .aiwb-detail-title{font-size:23px;font-weight:700;line-height:1.3;letter-spacing:-.02em}
.aiwb-page[data-panel-style="editorial"] .aiwb-head-actions{grid-column:auto;grid-row:auto;justify-content:flex-start;margin-top:4px}
.aiwb-page[data-panel-style="editorial"] .aiwb-run-strip{background:transparent;padding:12px 0;border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-page[data-panel-style="editorial"] .aiwb-director-brief{margin:18px 0 6px;background:var(--aiwb-surface);border:1px solid var(--aiwb-hairline);border-left:3px solid var(--aiwb-accent);border-radius:var(--aiwb-r-inner);box-shadow:var(--aiwb-shadow-card)}
.aiwb-page[data-panel-style="editorial"] .aiwb-brief-toggle{padding:9px 14px}
.aiwb-page[data-panel-style="editorial"] .aiwb-member{padding:24px 0;background:transparent;border-bottom:1px solid var(--aiwb-hairline)}
.aiwb-page[data-panel-style="editorial"] .aiwb-member-head:before{display:none}
.aiwb-page[data-panel-style="editorial"] .aiwb-preview-text,.aiwb-page[data-panel-style="editorial"] .aiwb-result{font-size:14px;line-height:1.78}
.aiwb-page[data-panel-style="editorial"] .aiwb-foot{padding:14px 0 0}
.aiwb-board[data-panel-style="editorial"]{background:var(--aiwb-bg);border-color:var(--aiwb-hairline);border-radius:var(--aiwb-r-island)}
.aiwb-board[data-panel-style="editorial"] .aiwb-director-brief{background:var(--aiwb-surface);border-left:3px solid var(--aiwb-accent);border-radius:var(--aiwb-r-inner)}
.aiwb-board[data-panel-style="editorial"] .aiwb-preview-text,.aiwb-board[data-panel-style="editorial"] .aiwb-result{font-size:14px;line-height:1.76}

/* 11. Motion and responsive layout */
@keyframes aiwb-slide-in{from{transform:translateX(100%)}}
@keyframes aiwb-spin{to{transform:rotate(360deg)}}
@keyframes aiwb-pulse{0%,100%{opacity:1}50%{opacity:.42}}
@keyframes aiwb-indeterminate{0%{transform:translateX(-110%)}100%{transform:translateX(330%)}}
@keyframes aiwb-scan{from{background-position:-60% 0}to{background-position:160% 0}}
@keyframes aiwb-pop{from{opacity:0;transform:scale(.97) translateY(5px)}}
@keyframes aiwb-bounce{from{transform:scale(.5)}}
@keyframes aiwb-open{from{grid-template-rows:0fr;opacity:0}}
.aiwb-reveal{display:grid;grid-template-rows:0fr;transition:grid-template-rows .22s var(--aiwb-ease)}
.aiwb-reveal[data-open="true"]{grid-template-rows:1fr;animation:aiwb-open .22s var(--aiwb-ease)}
.aiwb-reveal>*{min-height:0}
.aiwb-member-body>.aiwb-reveal:empty{display:none}
.aiwb-copied .aiwb-btn-icon{animation:aiwb-bounce .22s cubic-bezier(.34,1.56,.64,1)}
.aiwb-progress-segment-running,.aiwb-connection-live .aiwb-connection-dot,.aiwb-pill-running .aiwb-pill-dot,.aiwb-wf-dot.aiwb-pill-running{animation:aiwb-pulse 1.6s ease-in-out infinite}
.aiwb-skeleton{padding:24px}
.aiwb-skeleton-full{display:grid;grid-template-columns:fit-content(292px) 1fr;gap:20px;border-top:44px solid var(--aiwb-surface-subtle)}
.aiwb-skeleton-list{width:240px}
.aiwb-skeleton :is(.aiwb-skeleton-list,.aiwb-skeleton-detail)>div{height:72px;margin:0 0 12px;border-radius:var(--aiwb-r-card);background:linear-gradient(90deg,var(--aiwb-elevated),var(--aiwb-surface-subtle),var(--aiwb-elevated)) no-repeat var(--aiwb-elevated);background-size:36% 100%;animation:aiwb-scan 1.6s infinite}
.aiwb-skeleton .aiwb-skeleton-detail>div:first-child{height:24px;width:65%}
@container aiwb (max-width:1280px){
  .aiwb-quota-chip{gap:6px}
  .aiwb-quota-rings{gap:6px}
  .aiwb-quota-chip:not(:first-child){padding-left:8px}
  .aiwb-quota-chip>.aiwb-agent-mark{display:none}
}
@container aiwb (max-width:1099px){
  .aiwb-workspace{grid-template-columns:260px minmax(0,1fr)}
  .aiwb-quota-chips{grid-template-columns:repeat(2,minmax(0,1fr))}
  .aiwb-quota-chip:nth-child(odd){border-left:none;padding-left:0}
  .aiwb-quota-chip>.aiwb-agent-mark{display:inline-flex}
}
@container aiwb (min-width:1280px){
  .aiwb-b-inspector-close{display:inline-flex}
  .aiwb-b-shell[data-collapsed="true"]{grid-template-columns:256px minmax(0,1fr)}
  .aiwb-b-shell[data-collapsed="true"] .aiwb-b-inspector{display:none}
  .aiwb-b-shell[data-collapsed="true"] .aiwb-b-inspector-toggle{display:inline-flex}
}
@container aiwb (max-width:1279px){
  .aiwb-b-shell{grid-template-columns:244px minmax(0,1fr);position:relative}
  .aiwb-b-inspector-toggle{display:inline-flex}
  .aiwb-b-inspector{display:none;position:absolute;top:10px;right:10px;bottom:10px;width:min(340px,calc(100% - 20px));border-radius:var(--aiwb-r-window);box-shadow:var(--aiwb-shadow-popover);z-index:30;animation:aiwb-slide-in .22s var(--aiwb-ease)}
  .aiwb-b-inspector-open{display:flex}
  .aiwb-b-inspector-close{display:inline-flex}
  .aiwb-b-drawer-backdrop{display:block;position:absolute;inset:0;z-index:25;background:color-mix(in srgb,var(--aiwb-mask) 54%,transparent);backdrop-filter:blur(4px)}
}
@container aiwb (max-width:1023px){
  .aiwb-c-quota-short{display:inline}
  .aiwb-c-quota-pill>span:first-child,.aiwb-c-crumb .aiwb-connection-label,.aiwb-c-crumb .aiwb-virtual-pill{display:none}
  .aiwb-c-sidebar{position:absolute;top:10px;left:10px;bottom:10px;height:auto;margin:0;z-index:30;width:min(300px,calc(100% - 20px));border-radius:var(--aiwb-r-window);box-shadow:var(--aiwb-shadow-popover);transform:translateX(calc(-100% - 20px));transition:transform .22s var(--aiwb-ease)}
  .aiwb-c-sidebar-open{transform:translateX(0);opacity:1}
  .aiwb-c-sidebar-collapsed{width:min(300px,calc(100% - 20px));border-width:1px;opacity:0}
  .aiwb-c-backdrop{display:block;position:absolute;inset:0;z-index:25;background:color-mix(in srgb,var(--aiwb-mask) 48%,transparent);backdrop-filter:blur(4px)}
  .aiwb-c-dossier{padding:20px 20px 36px}
}
@container aiwb (max-width:900px){
  .aiwb-workspace-wrap{padding:0}
  .aiwb-workspace{display:block;gap:0}
  .aiwb-list-pane,.aiwb-main{height:100%;border:0;border-radius:0;box-shadow:none}
  .aiwb-page[data-panel-style="precision"][data-mobile-view="list"] .aiwb-main,.aiwb-page[data-panel-style="precision"][data-mobile-view="detail"] .aiwb-list-pane{display:none}
  .aiwb-btn.aiwb-back-btn{display:inline-flex;justify-self:start;padding-left:0;grid-column:1/-1;color:var(--aiwb-accent)}
  .aiwb-skeleton-full{display:block}
  .aiwb-skeleton-list{width:auto}
  .aiwb-b-shell{display:flex;flex-direction:column;padding:0;gap:0}
  .aiwb-b-shell .aiwb-b-inspector-head h2{font-size:14px}
  .aiwb-b-rail,.aiwb-b-stage,.aiwb-b-inspector{display:flex;animation:none;position:static;transform:none;width:100%;flex:1;min-height:0;border:0;border-radius:0;box-shadow:none}
  .aiwb-b-inspector-close,.aiwb-b-drawer-backdrop,.aiwb-b-dock{display:none}
  .aiwb-b-shell[data-b-tab="tasks"] :is(.aiwb-b-stage,.aiwb-b-inspector){display:none}
  .aiwb-b-shell[data-b-tab="stage"] :is(.aiwb-b-rail,.aiwb-b-inspector){display:none}
  .aiwb-b-shell[data-b-tab="quota"] :is(.aiwb-b-rail,.aiwb-b-stage){display:none}
  .aiwb-b-mobile-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));flex:none;border-top:1px solid var(--aiwb-hairline);background:var(--aiwb-surface)}
  .aiwb-b-mobile-tab{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:46px;font-size:12px;font-weight:600;color:var(--aiwb-text-2);border-top:2px solid transparent}
  .aiwb-b-mobile-tab[aria-pressed="true"]{color:var(--aiwb-accent);border-top-color:var(--aiwb-accent);background:var(--aiwb-surface-subtle)}
}
@container canvas (max-width:860px){
  .aiwb-detail-head{grid-template-columns:minmax(0,1fr)}
  .aiwb-head-actions{grid-area:auto;justify-content:flex-start;margin-top:4px}
  .aiwb-cwd{max-width:100%;margin-left:0}
}
@container canvas (max-width:639px){
  .aiwb-b-compare-grid{grid-template-columns:minmax(0,1fr)}
}
@container aiwb (max-width:760px){
  .aiwb-quota-chips,.aiwb-quota-toggle-label{display:none}
  .aiwb-quota-compact{display:block;color:var(--aiwb-text-2);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:36px}
  .aiwb-quota-grid,.aiwb-mode-grid,.aiwb-appearance-grid,.aiwb-style-grid,.aiwb-c-popover-grid{grid-template-columns:minmax(0,1fr)}
  .aiwb-c-quota-popover{left:10px;right:10px;top:54px;width:auto}
  .aiwb-c-crumb-title,.aiwb-c-crumb-sep,.aiwb-c-topbar .aiwb-virtual-pill,.aiwb-c-topbar .aiwb-connection-label{display:none}
  .aiwb-c-dossier{padding:16px 16px 32px}
  .aiwb-page[data-panel-style="editorial"] .aiwb-detail-title{font-size:20px}
  .aiwb-b-stage-head{padding:10px 12px}
  .aiwb-brief-summary{white-space:normal}
  .aiwb-b-topology{margin:10px 12px 0;padding:10px}
  .aiwb-b-arena{padding:10px 12px 16px}
  .aiwb-b-node{min-width:92px;flex:1 0 92px;padding:7px 5px}
  .aiwb-b-node-top{display:grid;grid-template-columns:auto minmax(0,1fr);justify-content:start}
  .aiwb-b-node-status{grid-column:1/-1}
  .aiwb-b-node-name{font-size:11px}
  .aiwb-b-node-name-full{display:none}
  .aiwb-b-node-name-short{display:inline}
  .aiwb-b-node-top{gap:6px 4px}
  .aiwb-b-node .aiwb-b-node-meta,.aiwb-b-topo-hint{display:none}
  .aiwb-b-node-top{padding-bottom:5px}
  .aiwb-b-node-status{font-size:11px}
  .aiwb-b-view-btn{min-height:36px}
  .aiwb-b-inspector-scroll{scrollbar-gutter:auto}
  .aiwb-b-rail .aiwb-list-foot{display:flex}
  .aiwb-b-stage,.aiwb-main{scroll-padding-top:184px}
  .aiwb-style-card{display:grid;grid-template-columns:72px minmax(0,1fr);gap:4px 10px;align-items:center}
  .aiwb-style-thumb{grid-row:1/3}
  .aiwb-style-card-head{flex-wrap:wrap}
  .aiwb-style-card .aiwb-mode-tag{display:none}
  .aiwb-style-section{padding:10px}
  .aiwb-agent-picker{grid-template-columns:repeat(auto-fit,minmax(min(168px,100%),1fr))}
  .aiwb-modal-backdrop{padding:10px}
  .aiwb-modal-header,.aiwb-modal-footer,.aiwb-modal-body{padding:13px}
  .aiwb-modal-body{scrollbar-gutter:auto}
  .aiwb-modal-summary-seq{display:none}
  .aiwb-member-body{margin-left:0}
  .aiwb-member-who{display:grid}
  .aiwb-member-head{align-items:flex-start}
  .aiwb-member-actions .aiwb-btn-ghost{margin-left:0}
  .aiwb-member{padding:15px}
  .aiwb-page[data-panel-style="precision"] .aiwb-member{margin:10px var(--aiwb-inset) 0;padding:14px}
  .aiwb-member-head:before{left:-8px}
  .aiwb-member-metrics .aiwb-badge-icon{display:none}
  .aiwb-brief-toggle{padding:9px 10px;gap:8px}
  .aiwb-brief-toggle .aiwb-persona-tag{display:none}
}
@container aiwb (max-width:580px){
  .aiwb-topbar,.aiwb-c-topbar{height:48px;gap:8px;padding:0 12px}
  .aiwb-topbar .aiwb-virtual-pill,.aiwb-c-topbar .aiwb-virtual-pill,.aiwb-appearance-label,.aiwb-new-label,.aiwb-connection-label{display:none}
  .aiwb-page[data-panel-style="editorial"] .aiwb-btn.aiwb-back-btn{display:none}
  .aiwb-c-quota-pill{padding:3px 8px;font-size:11px;min-height:36px;max-width:106px}
  .aiwb-c-crumb .aiwb-connection{display:none}
  .aiwb-c-topbar{gap:5px;padding:0 8px}
  .aiwb-b-stage-head{flex-direction:column;gap:8px}
  .aiwb-b-stage-actions{width:100%}
  .aiwb-b-topology{max-width:100%;overflow:hidden}
  .aiwb-b-stage{scrollbar-gutter:auto}
  .aiwb-b-compare-pane{min-width:0}
  .aiwb-quota-bar{padding:0 10px;gap:4px}
  .aiwb-quota-compact{font-size:11px}
  .aiwb-quota-actions{gap:0}
  .aiwb-quota-grid{padding:6px 10px 10px}
  .aiwb-quota-card{padding:12px}
  .aiwb-quota-detail{scrollbar-gutter:auto}
  .aiwb-detail{--aiwb-inset:12px}
  .aiwb-detail-title{font-size:16.5px}
  .aiwb-detail-head{padding:8px 12px 10px}
  .aiwb-run-strip{gap:6px}
  .aiwb-list-scroll,.aiwb-main{scrollbar-gutter:auto}
  .aiwb-list-head{height:36px}
  .aiwb-head-actions{gap:4px}
  .aiwb-head-actions .aiwb-btn{padding:4px 7px}
  .aiwb-head-actions .aiwb-btn-icon,.aiwb-tab .aiwb-icon{display:none}
  .aiwb-agent-picker{grid-template-columns:1fr}
  .aiwb-modal-footer-actions{width:100%;justify-content:flex-end}
  .aiwb-modal-summary{display:none}
  .aiwb-tab{padding:6px}
  .aiwb-btn,.aiwb-icon-btn,.aiwb-tab,.aiwb-jump,.aiwb-filter-chip,.aiwb-instruction,.aiwb-link-btn{min-height:36px}
  .aiwb-icon-btn{min-width:36px}
  .aiwb-switch{min-height:36px}
  .aiwb-search-input{height:36px}
  .aiwb-b-stage-head,.aiwb-detail-head{position:static;backdrop-filter:none}
  .aiwb-b-stage,.aiwb-main{scroll-padding-top:10px}
  .aiwb-inline-confirm .aiwb-btn{min-height:36px}
}
@container workspace (max-height:420px){
  .aiwb-detail-head{position:static}
}
@media (max-height:580px){
  .aiwb-quota-detail{max-height:40vh}
}
@media (prefers-reduced-motion:reduce){
  :is(.aiwb-page,.aiwb-board) *,:is(.aiwb-page,.aiwb-board) *:before,:is(.aiwb-page,.aiwb-board) *:after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
  .aiwb-btn:active:enabled,.aiwb-icon-btn:active:enabled,.aiwb-jump:active:enabled,.aiwb-filter-chip:active:enabled,.aiwb-wf-item:active,.aiwb-style-card:active,.aiwb-b-node:active,.aiwb-mode-card:active,.aiwb-c-quota-pill:active{transform:none}
}

`;

    const cx = (...parts) => parts.filter(Boolean).join(' ');
    const pad2 = (value) => String(value).padStart(2, '0');

    async function apiRequest(path, options = {}) {
      let response;
      try {
        response = await fetch(`${API}${path}`, {
          ...options,
          headers: {
            ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...(options.headers ?? {}),
          },
        });
      } catch (networkError) {
        throw new Error(`无法连接本机 AI 工作台后台：${networkError?.message ?? networkError}`);
      }
      let payload = null;
      try { payload = await response.json(); } catch {}
      if (!response.ok || payload?.ok === false) {
        const error = new Error(payload?.error || `请求失败（HTTP ${response.status}）`);
        error.status = response.status;
        throw error;
      }
      return payload;
    }

    function formatClock(ms) {
      if (!ms) return '—';
      const date = new Date(ms);
      return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
    }

    function formatDateTime(ms, now = Date.now()) {
      if (!ms) return '—';
      const date = new Date(ms);
      const sameYear = date.getFullYear() === new Date(now).getFullYear();
      return `${sameYear ? '' : `${date.getFullYear()}年`}${date.getMonth() + 1}月${date.getDate()}日 ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    }

    function formatCount(value) {
      const number = Number(value);
      return Number.isFinite(number) ? number.toLocaleString('zh-CN') : String(value ?? '');
    }

    function formatDuration(ms) {
      const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
      if (total < 60) return `${total} 秒`;
      const minutes = Math.floor(total / 60);
      if (minutes < 60) return `${minutes} 分 ${pad2(total % 60)} 秒`;
      const hours = Math.floor(minutes / 60);
      return `${hours} 小时 ${minutes % 60} 分`;
    }

    function formatRelativeTime(ms, now = Date.now()) {
      if (!ms) return '—';
      const diff = Math.max(0, now - Number(ms));
      if (diff < 45000) return '刚刚';
      if (diff < 3600000) return `${Math.max(1, Math.floor(diff / 60000))} 分钟前`;
      if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
      if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`;
      return formatDateTime(ms, now);
    }

    function resetCountdown(ms, now) {
      if (!ms) return '暂无重置时间';
      const diff = ms - now;
      if (diff <= 0) return '即将重置';
      const total = Math.ceil(diff / 1000);
      const days = Math.floor(total / 86400);
      const hours = Math.floor((total % 86400) / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      if (days > 0) return `${days} 天 ${hours} 小时后重置`;
      if (hours > 0) return `${hours} 小时 ${minutes} 分钟后重置`;
      if (minutes > 0) return `${minutes} 分钟后重置`;
      return `${Math.max(1, total % 60)} 秒后重置`;
    }

    function compactNumber(value) {
      if (value == null || !Number.isFinite(Number(value))) return '—';
      const n = Number(value);
      if (n < 1000) return String(Math.round(n));
      if (n < 1000000) return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`;
      return `${(n / 1000000).toFixed(1)}M`;
    }

    function normalizeUsage(usage) {
      if (!usage || (usage.inputTokens == null && usage.outputTokens == null && usage.totalTokens == null)) return null;
      const inputTokens = Number(usage.inputTokens) || 0;
      const outputTokens = Number(usage.outputTokens) || 0;
      const totalTokens = Number(usage.totalTokens) || inputTokens + outputTokens;
      return { inputTokens, outputTokens, totalTokens, cachedInputTokens: usage.cachedInputTokens ?? usage.cacheReadTokens };
    }

    function usageTitle(usage) {
      const normalized = normalizeUsage(usage);
      if (!normalized) return '尚未收到成员的 Token 上报';
      return `输入 ${compactNumber(normalized.inputTokens)} · 输出 ${compactNumber(normalized.outputTokens)}${normalized.cachedInputTokens == null ? '' : ` · 缓存 ${compactNumber(normalized.cachedInputTokens)}`} · 合计 ${compactNumber(normalized.totalTokens)} tokens（由成员 CLI 上报）`;
    }

    function workflowTokenUsage(workflow) {
      const explicit = normalizeUsage(workflow?.usage);
      if (explicit) return explicit;
      const total = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
      for (const step of safeSteps(workflow)) {
        const usage = normalizeUsage(step.usage);
        if (!usage) continue;
        total.totalTokens += usage.totalTokens;
        total.inputTokens += usage.inputTokens;
        total.outputTokens += usage.outputTokens;
        if (usage.cachedInputTokens != null) total.cachedInputTokens = (total.cachedInputTokens || 0) + Number(usage.cachedInputTokens);
      }

      return total;
    }

    function safeSteps(workflow) {
      return Array.isArray(workflow?.steps) ? workflow.steps.filter(Boolean) : [];
    }

    function workflowMode(workflow) {
      return workflow?.mode === 'independent' ? 'independent' : 'relay';
    }

    function isWorkflowActive(workflow) {
      return workflow?.status === 'running' || workflow?.status === 'queued';
    }

    function isCancelPending(workflow) {
      return isWorkflowActive(workflow) && Boolean(workflow?.cancelRequestedAt);
    }

    function shouldPollWorkflow(workflow) {
      return isWorkflowActive(workflow) || workflow?.delivery?.status === 'pending';
    }

    function canRequestSummary(workflow) {
      if (!workflow || isWorkflowActive(workflow) || !workflow.originSessionId) return false;
      return workflow.delivery?.status !== 'sent' && workflow.delivery?.status !== 'pending';
    }

    function normalizeQueuePosition(value) {
      const n = Number(value);
      return Number.isInteger(n) && n > 0 ? n : null;
    }

    function readQueueCandidate(value) {
      if (value == null) return null;
      if (typeof value === 'number' || typeof value === 'string') return normalizeQueuePosition(value);
      if (typeof value === 'object') {
        return normalizeQueuePosition(value.position ?? value.queuePosition ?? value.index);
      }
      return null;
    }

    function queuePositionOf(workflow, stateQueue) {
      const direct = readQueueCandidate(workflow?.queuePosition);
      if (direct) return direct;
      if (stateQueue && typeof stateQueue === 'object') {
        if (Array.isArray(stateQueue)) {
          const index = stateQueue.indexOf(workflow?.id);
          return index >= 0 ? index + 1 : null;
        }
        return readQueueCandidate(
          stateQueue[workflow?.id]
          ?? stateQueue.byId?.[workflow?.id]
          ?? stateQueue.positions?.[workflow?.id],
        );
      }
      return null;
    }

    function workflowDisplayStatus(workflow, cancelBusy = false) {
      const status = workflow?.status;
      const active = isWorkflowActive(workflow);
      if (active && (cancelBusy || workflow?.cancelRequestedAt)) {
        return { status: 'cancel-pending', label: '正在取消…' };
      }
      return { status, label: STATUS[status] ?? status ?? '未知' };
    }

    function directorSummaryPromise(workflow) {
      const delivery = workflow?.delivery?.status ?? 'skipped';
      if (isWorkflowActive(workflow)) {
        if (workflow?.cancelRequestedAt) return '正在取消；已完成成员的结果会保留，取消后可在看板手动请求我汇总。';
        return workflow.originSessionId
          ? '完成后我会回到主聊天汇总。'
          : '这是手动工作流，不会自动回传任何对话；可在这里查看成果。';
      }
      if (!workflow.originSessionId) return '这是手动工作流，不会自动回传任何对话；可在下方展开成果。';
      if (delivery === 'pending') return '正在把结果送回主聊天，等待我汇总。';
      if (delivery === 'sent') return '本次结果已回传主聊天，由我汇总。';
      if (delivery === 'failed') return '最近一次回传未送达；可在看板重新请求我汇总。';
      if (workflow.status === 'cancelled') return '工作流已取消，不会自动回传；可继续未完成成员或手动请求汇总。';
      return '这条旧记录未保留自动回传状态；可在工作台手动请求汇总。';
    }

    function workflowPermission(workflow) {
      const steps = safeSteps(workflow);
      if (!steps.some(isOfficial)) return permissionShort(workflow?.permission);
      const local = steps.every(isOfficial) ? '' : `本地 ${permissionShort(workflow.permission)} · `;
      return local + '官方权限由插件配置';
    }

    function permissionShort(permission) {
      if (!permission) return '权限快照未知';
      const source = permission.source === 'session'
        ? '继承主对话'
        : permission.source === 'default'
          ? '工作台默认'
          : permission.source === 'legacy' ? '旧版设置' : '权限快照';
      const sandbox = SANDBOX_LABELS[permission.sandbox] ?? permission.sandbox ?? '未知';
      const approval = permission.approval === 'never' ? '不询问' : '按需询问';
      return `${source} · ${sandbox} · ${approval}`;
    }

    function defaultPermissionText(permission) {
      if (!permission) return '';
      const sandbox = SANDBOX_LABELS[permission.sandbox] ?? permission.sandbox ?? '';
      const approval = permission.approval === 'never' ? '不询问' : '按需询问';
      return [sandbox, approval].filter(Boolean).join(' · ');
    }

    function workflowDeliveryNote(workflow, cancelBusy = false, storageOk = true) {
      if (!storageOk) {
        return { text: '存储异常：最新改动可能尚未写入磁盘，请先检查磁盘空间与写入权限', spinning: false };
      }
      const delivery = workflow?.delivery?.status ?? 'skipped';
      const steps = safeSteps(workflow);
      const done = steps.filter((step) => step.status === 'success').length;
      if (isWorkflowActive(workflow)) {
        if (cancelBusy || workflow?.cancelRequestedAt) {
          return { text: '正在取消… 已完成成员的结果会保留', spinning: true };
        }
        if (workflow?.status === 'queued') {
          const position = normalizeQueuePosition(workflow?.queuePosition);
          return {
            text: position ? `排队第 ${position} 位，轮到后自动开始；结果会即时保存` : '正在等待空闲执行位；开始后结果会即时保存',
            spinning: true,
          };
        }
        return { text: '成员正在协作，结果会即时保存到工作流', spinning: true };
      }
      if (workflow?.status === 'cancelled') {
        if (delivery === 'sent') return { text: '已取消 · 取消结果已回传项目总监', spinning: false };
        if (delivery === 'pending') return { text: '已取消 · 正在把结果送回主聊天', spinning: true };
        if (delivery === 'failed') return { text: '已取消 · 回传未送达，可在看板重新请求', spinning: false };
        return { text: '已取消 · 不自动请求总监汇总', spinning: false };
      }
      if (workflow?.status === 'failed') {
        const head = done > 0 ? `部分完成（${done}/${steps.length} 位）` : '任务未完成';
        if (delivery === 'sent') return { text: `${head} · 已请求项目总监汇总`, spinning: false };
        if (delivery === 'pending') return { text: `${head} · 等待项目总监汇总`, spinning: true };
        if (delivery === 'failed') return { text: `${head} · 回传未送达`, spinning: false };
        return { text: `${head} · 可在工作台查看`, spinning: false };
      }
      if (workflow?.status === 'success') {
        if (delivery === 'sent') return { text: '全部成员已完成 · 回传请求已送达项目总监', spinning: false };
        if (delivery === 'pending') return { text: '全部成员已完成 · 等待项目总监汇总', spinning: true };
        if (delivery === 'failed') return { text: '全部成员已完成 · 回传未送达', spinning: false };
        return { text: '全部成员已完成 · 未请求自动回传', spinning: false };
      }
      return { text: '等待开始', spinning: false };
    }

    function workflowProgress(workflow) {
      const steps = safeSteps(workflow);
      const finished = steps.filter((step) => TERMINAL_STEP_STATUSES.has(step.status)).length;
      const total = steps.length;
      return { finished, total, percent: total === 0 ? 0 : Math.round((finished / total) * 100) };
    }

    function workflowProgressSegments(workflow) {
      return safeSteps(workflow).map((step, index) => {
        let tone = 'muted';
        if (step.status === 'success') tone = 'success';
        else if (step.status === 'failed') tone = 'error';
        else if (step.status === 'running') tone = 'brand';
        return {
          key: step.id ?? `segment-${index}`,
          tone,
          running: step.status === 'running',
        };
      });
    }

    function workflowDuration(workflow, now = Date.now()) {
      const start = workflow?.startedAt ?? workflow?.createdAt ?? null;
      if (!start) return null;
      if (isWorkflowActive(workflow)) {
        if (workflow?.status === 'queued' && !workflow?.startedAt) return null;
        return Math.max(0, now - start);
      }
      const end = workflow?.endedAt ?? workflow?.updatedAt ?? now;
      return Math.max(0, end - start);
    }

    function workflowTimingLabel(workflow, now = Date.now()) {
      if (workflow?.status === 'queued' && !workflow?.startedAt) return '尚未开始';
      const duration = workflowDuration(workflow, now);
      if (duration == null) return '用时未知';
      return `${isWorkflowActive(workflow) ? '已用时' : '总用时'} ${formatDuration(duration)}`;
    }

    function stepElapsed(step, now, workflow) {
      if (step?.status === 'running') {
        const start = step.startedAt ?? workflow?.startedAt;
        return start ? formatDuration(now - start) : null;
      }
      if (step?.startedAt && step?.endedAt) return formatDuration(step.endedAt - step.startedAt);
      return null;
    }

    function stepRoleLabel(workflow, step) {
      const total = safeSteps(workflow).length;
      const index = Number.isInteger(step?.index) ? step.index : 0;
      if (workflowMode(workflow) === 'independent') return `并行成员 · ${index + 1}/${total}`;
      return index === 0 ? `接力起点 · ${index + 1}/${total}` : `接力成员 · ${index + 1}/${total}`;
    }

    function statusCountsLabel(workflow) {
      const counts = new Map();
      for (const step of safeSteps(workflow)) counts.set(step.status, (counts.get(step.status) ?? 0) + 1);
      const parts = STATUS_ORDER
        .filter((status) => counts.has(status))
        .map((status) => `${STATUS[status]} ${counts.get(status)}`);
      return parts.length > 0 ? parts.join(' · ') : '暂无成员';
    }

    function deliveryLabelForExport(workflow) {
      const delivery = workflow?.delivery?.status ?? 'skipped';
      if (delivery === 'sent') return '已送达项目总监';
      if (delivery === 'pending') return '等待回传';
      if (delivery === 'failed') return `回传失败：${workflow?.delivery?.error ?? '未知错误'}`;
      return workflow?.originSessionId ? '不自动回传' : '手动工作流，不回传';
    }

    function summarizeWorkflows(workflows) {
      const list = Array.isArray(workflows) ? workflows : [];
      const counts = { total: list.length, running: 0, queued: 0, success: 0, failed: 0, cancelled: 0 };
      const usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
      for (const workflow of list) {
        if (Object.prototype.hasOwnProperty.call(counts, workflow?.status)) counts[workflow.status] += 1;
        const current = workflowTokenUsage(workflow);
        usage.inputTokens += current.inputTokens;
        usage.outputTokens += current.outputTokens;
        if (current.cachedInputTokens != null) usage.cachedInputTokens = (usage.cachedInputTokens || 0) + Number(current.cachedInputTokens);
        usage.totalTokens += current.totalTokens;
      }
      counts.active = counts.running + counts.queued;
      counts.attention = counts.failed + counts.cancelled;
      return { ...counts, usage };
    }

    function filterWorkflows(workflows, query, filterId) {
      const tokens = String(query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      const matcher = FILTER_FNS[filterId] ?? FILTER_FNS.all;
      return (Array.isArray(workflows) ? workflows : []).filter((workflow) => {
        if (!matcher(workflow)) return false;
        if (tokens.length === 0) return true;
        const steps = safeSteps(workflow);
        const haystack = [
          workflow?.title,
          workflow?.id,
          workflow?.cwd,
          workflow?.status,
          STATUS[workflow?.status],
          WORK_MODES[workflowMode(workflow)].label,
          workflowMode(workflow),
          ...steps.map((step) => `${step.agent ?? ''} ${AGENTS[step.agent]?.name ?? ''} ${AGENTS[step.agent]?.short ?? ''}`),
        ].filter(Boolean).join(' ').toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      });
    }

    function markdownFence(text) {
      const content = String(text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      let longest = 0;
      for (const match of content.matchAll(/`+/g)) longest = Math.max(longest, match[0].length);
      const fence = '`'.repeat(Math.max(3, longest + 1));
      return `${fence}text\n${content}\n${fence}`;
    }

    function markdownTableCell(value) {
      return String(value ?? '—').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
    }

    function markdownTitle(value) {
      return String(value ?? '').replace(/\r?\n/g, ' ').trim() || '未命名工作流';
    }

    function markdownUsageLine(usage) {
      const normalized = normalizeUsage(usage);
      if (!normalized) return '未上报';
      return `输入 ${formatCount(normalized.inputTokens)} / 输出 ${formatCount(normalized.outputTokens)}（合计 ${formatCount(normalized.totalTokens)}）`;
    }

    function buildWorkflowMarkdown(workflow, exportedAt = Date.now()) {
      const steps = safeSteps(workflow);
      const mode = workflowMode(workflow);
      const usage = workflowTokenUsage(workflow);
      const progress = workflowProgress(workflow);
      const lines = [
        `# ${markdownTitle(workflow?.title)}`,
        '',
        `> AI 工作台 · 工作流记录 · 导出于 ${formatDateTime(exportedAt, exportedAt)}（由本机前端生成，未上传网络）`,
        '',
      ];
      const rows = [
        ['工作流编号', `\`${String(workflow?.id ?? '—').replace(/`/g, '\\`')}\``],
        ['状态', workflowDisplayStatus(workflow).label],
        ['协作方式', WORK_MODES[mode].label],
        ['权限快照', workflowPermission(workflow)],
        ['来源', workflow?.originSessionId ? '主对话发起（项目总监派工）' : '工作台手动创建'],
        ['进度', `${progress.finished}/${progress.total} 位成员已结束`],
        ['创建时间', formatDateTime(workflow?.createdAt, exportedAt)],
        ['更新时间', formatDateTime(workflow?.updatedAt, exportedAt)],
        ['结束时间', workflow?.endedAt ? formatDateTime(workflow.endedAt, exportedAt) : '尚未结束'],
        ['用时', workflowTimingLabel(workflow, exportedAt)],
        ['工作目录', `\`${String(workflow?.cwd ?? '—').replace(/`/g, '\\`')}\``],
        ['Token 用量', markdownUsageLine(usage)],
        ['回传状态', deliveryLabelForExport(workflow)],
      ];
      const queuePosition = normalizeQueuePosition(workflow?.queuePosition);
      if (queuePosition) rows.push(['排队位置', `第 ${queuePosition} 位`]);
      lines.push('## 基本信息', '', '| 项目 | 内容 |', '| --- | --- |');
      for (const [key, value] of rows) lines.push(`| ${markdownTableCell(key)} | ${markdownTableCell(value)} |`);
      lines.push('');
      if (workflow?.status === 'failed' && workflow?.error) {
        lines.push('## 工作流错误', '', markdownFence(workflow.error), '');
      }
      steps.forEach((step, index) => {
        const meta = AGENTS[step.agent] ?? { name: step.agent ?? '未知成员' };
        const elapsed = stepElapsed(step, exportedAt, workflow);
        lines.push(`## 成员 ${index + 1} · ${markdownTitle(meta.name)}`, '');
        lines.push(`- **状态**：${STATUS[step.status] ?? step.status ?? '未知'}`);
        lines.push(`- **角色**：${stepRoleLabel(workflow, step)}`);
        lines.push(`- **用时**：${elapsed ?? '—'}`);
        const shownModel = step.model || step.requestedModel;
        lines.push(`- **模型**：${shownModel ? `\`${String(shownModel).replace(/`/g, '\\`')}\`${step.model ? '' : '（请求值，实际模型未上报）'}` : '未上报'}${step.requestedEffort ? ` · 推理强度 \`${String(step.requestedEffort).replace(/`/g, '\\`')}\`` : ''}`);
        lines.push(`- **Token 用量**：${markdownUsageLine(step.usage)}`);
        if (Number(step.promptChars) > 0) lines.push(`- **Prompt 字符数**：${formatCount(step.promptChars)}`);
        lines.push('', '### 任务指令', '', markdownFence(step.instruction ?? ''), '');
        if (step.error) lines.push('### 错误', '', markdownFence(step.error), '');
        if (step.output) lines.push('### 成果', '', markdownFence(step.output), '');
        else lines.push('### 成果', '', '（无文本输出）', '');
        if (step.digest) lines.push('### 结论摘要', '', markdownFence(step.digest), '');
        if (step.handoff) lines.push('### HANDOFF 交接摘要', '', markdownFence(step.handoff), '');
        const logs = Array.isArray(step.logs) ? step.logs.filter(Boolean) : [];
        if (logs.length > 0) {
          const logText = logs.map((entry) => `[${formatClock(entry.t)}] [${LOG_KINDS[entry.kind]?.label ?? entry.kind ?? '系统'}] ${entry.text ?? ''}`).join('\n');
          lines.push('### 执行日志', '', markdownFence(logText), '');
        }
        const attempts = Array.isArray(step.attempts) ? step.attempts.filter(Boolean) : [];
        if (attempts.length > 0) {
          lines.push('### 历史尝试', '', `本成员保留 ${attempts.length} 次历史尝试；为控制导出体积，以下仅列出概要，完整内容可在工作台查看。`, '');
          attempts.forEach((attempt, attemptIndex) => {
            const attemptDuration = attempt.startedAt && attempt.endedAt ? formatDuration(attempt.endedAt - attempt.startedAt) : '用时未知';
            const attemptError = attempt.error ? ` · 错误：${String(attempt.error).replace(/\r?\n/g, ' ')}` : '';
            lines.push(`- 第 ${attemptIndex + 1} 次：${AGENTS[attempt.agent]?.name ?? attempt.agent ?? '未知助手'} · ${STATUS[attempt.status] ?? attempt.status ?? '未知'} · ${attemptDuration}${attemptError}`);
          });
          lines.push('');
        }
      });
      lines.push('---', '', '由 AI 工作台导出。完整历史尝试与成员原文可在工作台内查看。', '');
      return lines.join('\n');
    }

    function markdownFileName(workflow) {
      const rawTitle = String(workflow?.title ?? '')
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60);
      return `${rawTitle || 'ai-workbench'}-${workflow?.id ?? 'workflow'}.md`;
    }

    function localId(prefix) {
      return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    }

    async function copyText(text, fallbackElement = null) {
      const value = String(text ?? '');
      try {
        if (globalThis.navigator?.clipboard?.writeText) {
          await globalThis.navigator.clipboard.writeText(value);
          return true;
        }
      } catch {}
      try {
        if (fallbackElement) {
          fallbackElement.value = value;
          fallbackElement.focus();
          fallbackElement.select();
          const ok = typeof document !== 'undefined' && document.execCommand ? document.execCommand('copy') : false;
          fallbackElement.blur();
          return Boolean(ok);
        }
      } catch {}
      return false;
    }

    function normalizeInstruction(value) {
      return String(value ?? '').replace(/\r\n/g, '\n').trim();
    }

    function SvgIcon({ size = 16, className, children }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
        className: cx('aiwb-icon', className),
      }, children);
    }

    const IconPlus = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M12 5v14M5 12h14' }));
    const IconSearch = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('circle', { cx: 11, cy: 11, r: 7 }), h('path', { d: 'm16.5 16.5 4.5 4.5' }));
    const IconX = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M6 6l12 12M18 6 6 18' }));
    const IconChevronDown = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'm6 9 6 6 6-6' }));
    const IconArrowLeft = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M19 12H5m7 7-7-7 7-7' }));
    const IconArrowUpRight = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M7 17 17 7M8 7h9v9' }));
    const IconRefresh = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6' }));
    const IconCheck = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'm5 12 4.2 4.2L19 6.4' }));
    const IconAlertTriangle = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M10.3 3.7 2.6 17a1.8 1.8 0 0 0 1.6 2.7h15.6a1.8 1.8 0 0 0 1.6-2.7L13.7 3.7a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01' }));
    const IconClock = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'M12 7v5l3.2 2' }));
    const IconLayers = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M12 3 3 7.5 12 12l9-4.5L12 3zM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5' }));
    const IconSparkles = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z' }));
    const IconPalette = ({ size = 16, className } = {}) => h(SvgIcon, { size, className },
      h('path', { d: 'M12 3a9 9 0 1 0 0 18h1.2a1.8 1.8 0 0 0 .2-3.6 1.4 1.4 0 0 1 1-2.4H17a4 4 0 0 0 4-4c0-4.5-4-8-9-8z' }),
      h('circle', { cx: 7.8, cy: 11.6, r: 1, fill: 'currentColor', stroke: 'none' }),
      h('circle', { cx: 10.2, cy: 7.8, r: 1, fill: 'currentColor', stroke: 'none' }),
      h('circle', { cx: 14.4, cy: 7.4, r: 1, fill: 'currentColor', stroke: 'none' }),
      h('circle', { cx: 17.1, cy: 11.3, r: 1, fill: 'currentColor', stroke: 'none' }),
    );
    const IconCpu = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2.5 }), h('path', { d: 'M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3M9.5 10h5v4h-5z' }));
    const IconShield = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M12 3 4.5 6v5.4c0 4.2 3.1 7.7 7.5 9.6 4.4-1.9 7.5-5.4 7.5-9.6V6L12 3z' }));
    const IconPlay = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M7 4.5v15l12-7.5L7 4.5z' }));
    const IconXCircle = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'm9 9 6 6M15 9l-6 6' }));
    const IconSend = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M21 3 10.5 13.5M21 3l-6.6 18-3.9-7.5L3 9.6 21 3z' }));
    const IconTrash = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5' }));
    const IconDownload = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M12 3v12m-5-5 5 5 5-5M4 20h16' }));
    const IconCopy = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }), h('path', { d: 'M5 15V6a2 2 0 0 1 2-2h9' }));
    const IconTerminal = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('rect', { x: 4, y: 4, width: 16, height: 16, rx: 2.5 }), h('path', { d: 'm8 9 3 3-3 3M13 15h4' }));
    const IconHistory = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2' }));
    const IconFileText = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M6 3h8l4 4v14H6V3zM14 3v4h4M9 12h6M9 16h6' }));
    const IconSwap = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M4 8h13m-3-3 3 3-3 3M20 16H7m3-3-3 3 3 3' }));
    const IconRelay = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M4 8h5v8H4zM15 8h5v8h-5zM9 12h8m-3-3 3 3-3 3' }));
    const IconParallel = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M4 12h4m0 0V6h5m-5 6v6h5M13 6h6M13 18h6' }), h('circle', { cx: 4, cy: 12, r: 1, fill: 'currentColor', stroke: 'none' }), h('circle', { cx: 19, cy: 6, r: 1, fill: 'currentColor', stroke: 'none' }), h('circle', { cx: 19, cy: 18, r: 1, fill: 'currentColor', stroke: 'none' }));
    const IconCheckCircle = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'm8 12 2.7 2.7L16 9' }));
    const IconMenu = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M4 6h16M4 12h16M4 18h16' }));
    const IconColumns = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 2 }), h('path', { d: 'M12 4.5v15' }));
    const IconSliders = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 2 }), h('path', { d: 'M15 4.5v15' }));

    function WorkbenchIcon({ size = 20 } = {}) {
      return h(OfficialLogo, { entity: 'director', size });
    }

    const OFFICIAL_LOGO_PATHS = {
      claude: 'M4.71 15.93l4.72-2.65.08-.23-.08-.13-.23-.02-.79-.05-2.7-.07-2.34-.1-2.27-.12-.57-.12L0 11.75l.05-.35.48-.34.69.06 1.52.1 2.28.16 1.65.1 2.45.26.39-.01.05-.16-.13-.1-.1-.1-2.36-1.6-2.56-1.7-1.34-.97-.73-.5-.37-.47-.16-1.03.66-.74.89.06.23.06.9.69 1.95 1.52 2.55 1.88.38.32.16-.12.02-.08-.17-.3-1.39-2.51-1.48-2.56-.66-1.06-.18-.64c-.06-.27-.1-.5-.1-.77L6.32.1 6.73 0l.98.13.41.36.61 1.39.99 2.19 1.54 2.98.45.89.24.83.09.25h.16V8.88l.13-1.7.24-2.08.22-2.68.08-.76.38-.91.74-.49.58.28.48.69-.07.44-.28 1.86-.55 2.91-.36 1.95h.21l.24-.24.99-1.32 1.65-2.07.73-.83.84-.89.54-.42h1.02l.75 1.11-.34 1.15-1.05 1.33-.87 1.12-1.25 1.69-.77 1.31.07.1.18-.02 2.81-.6 1.52-.28 1.81-.31.82.38.09.39-.33.8-1.94.48-2.28.46-3.4.8-.04.03.05.06 1.53.14.65.04 1.6.12 2.99.22.78.51.47.63-.08.49-1.22.62-1.64-.39-3.82-.91-1.31-.32h-.18v.11l1.1 1.08 2.01 1.82 2.51 2.34.13.58-.33.47-.35-.05-2.21-1.66-.86-.75-1.95-1.64h-.13v.17l.45.66 2.38 3.57.13 1.09-.16.35-.58.21-.63-.11-1.29-1.81-1.34-2.04-1.08-1.83-.13.07-.66 7.11-.3.36-.69.27-.58-.44-.31-.71.31-3.68.22-2.69-.18-.01-.1.13-1.5 2.22-2.28 3.21-.54.17-.39-.06-.58-.53.16-.82 1.95-2.88 1.84-2.64-.12-.15-.18.03-3.4 2.21-2.25 1.34-.65-.02-.56-.61.07-.83.26-.28z',
      deepseek: "M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45",
      codex: "M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z",
      antigravity: "M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z",
    };
    const OFFICIAL_LOGO_CLASSES = {
      deepseek: 'aiwb-logo-deepseek',
      codex: 'aiwb-logo-codex',
      claude: 'aiwb-logo-claude',
      antigravity: 'aiwb-logo-antigravity',
    };
    // WorkBuddy's own application icon (platform identification only; see THIRD_PARTY_NOTICES.md).
    const WORKBUDDY_LOGO_DATA_URI = "data:image/png;base64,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";

    const AVATAR_IMAGES = {
      director: "data:image/webp;base64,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",
            codex: "data:image/webp;base64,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",
      antigravity: "data:image/webp;base64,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",
      dsh: "data:image/webp;base64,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",
    };
    const PANEL_STYLE_PREVIEWS = {
      precision: "data:image/webp;base64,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",
      mission: "data:image/webp;base64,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",
      editorial: "data:image/webp;base64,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",
    };

    function OfficialLogo({ entity, size }) {
      const kind = entity === 'director' ? 'deepseek' : entity;
      if (kind === 'workbuddy') {
        return h('img', {
          src: WORKBUDDY_LOGO_DATA_URI,
          alt: '',
          className: 'aiwb-logo aiwb-logo-workbuddy',
          draggable: false,
          decoding: 'async',
          'aria-hidden': true,
        });
      }
      const path = OFFICIAL_LOGO_PATHS[kind] ?? OFFICIAL_LOGO_PATHS.deepseek;
      return h('svg', {
        viewBox: '0 0 24 24',
        className: cx('aiwb-logo', OFFICIAL_LOGO_CLASSES[kind] ?? OFFICIAL_LOGO_CLASSES.deepseek),
        width: size,
        height: size,
        role: size ? 'img' : undefined,
        'aria-label': size ? '项目总监 · DeepSeek 官方标识' : undefined,
        'aria-hidden': size ? undefined : true,
        focusable: 'false',
      },
        size ? h('title', null, '项目总监 · DeepSeek 官方标识') : null,
        h('path', {
          d: path,
          fill: 'currentColor',
          ...(kind === 'codex' ? { fillRule: 'evenodd', clipRule: 'evenodd' } : {}),
        }),
      );
    }

    function Spinner({ className } = {}) {
      return h('span', { className: cx('aiwb-spinner', className), 'aria-hidden': true });
    }

    function Button({
      variant = 'secondary',
      size = 'md',
      icon = null,
      children,
      className,
      domRef,
      disabled = false,
      type = 'button',
      ...rest
    }) {
      return h('button', {
        type,
        ref: domRef,
        className: cx('aiwb-btn', BUTTON_VARIANTS[variant] ?? BUTTON_VARIANTS.secondary, size === 'sm' && 'aiwb-btn-sm', className),
        disabled,
        ...rest,
      }, icon ? h('span', { className: 'aiwb-btn-icon', 'aria-hidden': true }, icon) : null, children);
    }

    function IconButton({ label, icon, onClick, className, disabled = false, size = 'md', domRef, ...rest }) {
      return h('button', {
        type: 'button',
        ref: domRef,
        className: cx('aiwb-icon-btn', size === 'sm' && 'aiwb-icon-btn-sm', className),
        'aria-label': label,
        title: label,
        onClick,
        disabled,
        ...rest,
      }, icon);
    }

    function Badge({ tone = 'neutral', icon = null, children, className, title }) {
      return h('span', { className: cx('aiwb-badge', BADGE_TONES[tone] ?? BADGE_TONES.neutral, className), title },
        icon ? h('span', { className: 'aiwb-badge-icon', 'aria-hidden': true }, icon) : null,
        children,
      );
    }

    function StatusPill({ status, label, title }) {
      return h('span', { className: `aiwb-pill aiwb-pill-${status}`, title },
        h('span', { className: 'aiwb-pill-dot', 'aria-hidden': true }),
        label ?? STATUS[status] ?? status,
      );
    }

    function PersonaTag({ entity, compact = false }) {
      const persona = PERSONAS[entity];
      if (!persona?.name) return null;
      return h('span', {
        className: cx('aiwb-persona-tag', compact && 'aiwb-persona-tag-compact'),
        title: `${persona.archetype ?? persona.name} · ${persona.tagline}`,
      }, persona.name);
    }

    function AgentMark({ agent, small = false, entity = null, director = false, className }) {
      const virtual = useAvatarMode() === 'virtual';
      const [failedImage, setFailedImage] = useState(null);
      const key = director ? 'director' : (entity ?? agent);
      const isDirector = key === 'director';
      const isSubagent = key === 'dsh';
      const meta = isDirector
        ? { name: '项目总监', mark: 'aiwb-mark-dsh', description: '由 DeepSeek Harness 主对话担任' }
        : AGENTS[key] ?? { short: 'AI', mark: 'aiwb-mark-neutral', name: key ?? 'AI' };
      const persona = PERSONAS[key];
      const avatarSrc = AVATAR_IMAGES[key] ?? '';
      const wantsPortrait = virtual && Boolean(avatarSrc);
      const showPortrait = wantsPortrait && failedImage !== avatarSrc;
      const portraitName = isDirector ? PERSONAS.director.name : (persona?.name ?? '虚拟形象');
      const title = isDirector
        ? (showPortrait ? `${meta.name} · ${portraitName}` : `${meta.name} · DeepSeek 官方鲸鱼标识`)
        : showPortrait
          ? `${meta.name} · ${portraitName}`
          : isSubagent
            ? `${meta.name} · DeepSeek 官方鲸鱼标识${wantsPortrait ? '（头像加载失败，已回退）' : ''} · 子徽标`
            : `${meta.name} · 官方标识`;
      return h('span', {
        className: cx(
          'aiwb-agent-mark',
          meta.mark,
          showPortrait ? 'aiwb-agent-mark-portrait' : 'aiwb-agent-mark-official',
          showPortrait && 'aiwb-agent-mark-virtual',
          small && 'aiwb-agent-mark-sm',
          className,
        ),
        role: 'img',
        'aria-label': title,
        title,
      },
        h('span', { className: 'aiwb-art-wrap', 'aria-hidden': true },
          showPortrait
            ? h('img', {
                src: avatarSrc,
                alt: '',
                className: 'aiwb-avatar-img',
                draggable: false,
                decoding: 'async',
                onError: () => setFailedImage(avatarSrc),
              })
            : h(OfficialLogo, { entity: key }),
        ),
        isSubagent && !showPortrait ? h('span', { className: 'aiwb-avatar-badge', 'aria-hidden': true }, '子') : null,
      );
    }

    function Avatar({ agent, director = false }) {
      return h('span', { className: cx('aiwb-avatar', director && 'aiwb-avatar-director') },
        h(AgentMark, { agent, entity: director ? 'director' : agent, director }),
      );
    }

    function Progress({ value = 0, tone = 'brand', size = 'md', label, valueText, indeterminate = false, className, segments = null, title }) {
      const percent = Math.max(0, Math.min(100, Number(value) || 0));
      const segmentList = Array.isArray(segments) && segments.length > 0 ? segments : null;
      return h('span', {
        className: cx(
          'aiwb-progress',
          size === 'sm' && 'aiwb-progress-sm',
          segmentList && 'aiwb-progress-segmented',
          !segmentList && indeterminate && 'aiwb-progress-indeterminate',
          className,
        ),
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': indeterminate && !segmentList ? undefined : Math.round(percent),
        'aria-valuetext': valueText,
        title,
      }, segmentList
        ? segmentList.map((segment, index) => h('span', {
            key: segment.key ?? `segment-${index}`,
            className: cx(
              'aiwb-progress-segment',
              PROGRESS_TONES[segment.tone] ?? PROGRESS_TONES.muted,
              segment.running && 'aiwb-progress-segment-running',
            ),
          }))
        : h('span', {
            className: cx('aiwb-progress-fill', PROGRESS_TONES[tone] ?? PROGRESS_TONES.brand),
            style: indeterminate ? undefined : { width: `${percent}%` },
          }));
    }

    function EmptyState({ icon, art, title, description, action, extra, compact = false, className }) {
      return h('div', { className: cx('aiwb-empty', compact && 'aiwb-empty-compact', className) },
        art
          ? h('div', { className: 'aiwb-empty-art' }, art)
          : (icon ? h('div', { className: 'aiwb-empty-icon', 'aria-hidden': true }, icon) : null),
        h('h3', { className: 'aiwb-empty-title' }, title),
        description ? h('p', { className: 'aiwb-empty-desc' }, description) : null,
        extra ? h('div', { className: 'aiwb-empty-extra' }, extra) : null,
        action ? h('div', { className: 'aiwb-empty-actions' }, action) : null,
      );
    }

    function Toolbar({ label, className, children }) {
      return h('div', { className: cx('aiwb-toolbar', className), role: 'group', 'aria-label': label }, children);
    }

    function Notice({ tone = 'danger', icon = null, title, children, action, className, domRef, focusable = false }) {
      const IconComponent = icon ?? IconAlertTriangle;
      return h('div', {
        ref: domRef,
        className: cx('aiwb-notice', NOTICE_TONES[tone] ?? NOTICE_TONES.danger, className),
        role: 'alert',
        tabIndex: focusable ? -1 : undefined,
      },
        h('span', { className: 'aiwb-notice-icon', 'aria-hidden': true }, h(IconComponent, { size: 16 })),
        h('div', { className: 'aiwb-notice-body' },
          title ? h('div', { className: 'aiwb-notice-title' }, title) : null,
          children ? h('div', { className: 'aiwb-notice-text' }, children) : null,
        ),
        action ? h('div', { className: 'aiwb-notice-action' }, action) : null,
      );
    }

    function CopyButton({ text, label = '复制成果', className, variant = 'ghost', size = 'sm', disabled = false, title }) {
      const [state, setState] = useState('idle');
      const buttonRef = useRef(null);
      const bufferRef = useRef(null);
      useEffect(() => {
        if (state === 'idle') return undefined;
        const timer = window.setTimeout(() => setState('idle'), 1800);
        return () => window.clearTimeout(timer);
      }, [state]);
      async function handleCopy() {
        const ok = await copyText(text, bufferRef.current);
        const button = buttonRef.current;
        if (button && button.isConnected) {
          try { button.focus(); } catch {}
        }
        setState(ok ? 'copied' : 'failed');
      }
      const copied = state === 'copied';
      const failed = state === 'failed';
      return h(React.Fragment, null,
        h(Button, {
          variant,
          size,
          domRef: buttonRef,
          className: cx(className, copied && 'aiwb-copied'),
          icon: copied ? h(IconCheck, { size: 15 }) : failed ? h(IconAlertTriangle, { size: 15 }) : h(IconCopy, { size: 15 }),
          onClick: handleCopy,
          disabled,
          'aria-live': 'polite',
          title: failed ? '浏览器未允许写入剪贴板，请手动选择复制' : title,
        }, copied ? '已复制' : failed ? '复制失败' : label),
        h('textarea', {
          ref: bufferRef,
          className: 'aiwb-sr-only',
          tabIndex: -1,
          'aria-hidden': true,
          readOnly: true,
          defaultValue: '',
        }),
      );
    }

    function useModalBehavior({ containerRef, initialFocusRef, onClose, locked = false, fallbackFocus = null }) {
      const onCloseRef = useRef(onClose);
      const lockedRef = useRef(Boolean(locked));
      onCloseRef.current = onClose;
      lockedRef.current = Boolean(locked);
      useEffect(() => {
        const previouslyFocused = typeof document !== 'undefined' ? document.activeElement : null;
        const root = containerRef.current;
        const focusTimer = window.setTimeout(() => {
          const target = initialFocusRef?.current ?? root?.querySelector(FOCUSABLE_SELECTOR) ?? root;
          try { target?.focus?.(); } catch {}
        }, 0);
        function onKeyDown(event) {
          if (event.key === 'Escape') {
            if (!lockedRef.current) {
              event.preventDefault();
              event.stopPropagation();
              onCloseRef.current?.();
            }
            return;
          }
          if (event.key !== 'Tab') return;
          const modalRoot = containerRef.current;
          if (!modalRoot) return;
          const items = Array.from(modalRoot.querySelectorAll(FOCUSABLE_SELECTOR)).filter((element) => (
            element.getClientRects().length > 0 && !element.hasAttribute('disabled')
          ));
          if (items.length === 0) {
            event.preventDefault();
            try { modalRoot.focus?.(); } catch {}
            return;
          }
          const first = items[0];
          const last = items[items.length - 1];
          const current = document.activeElement;
          if (!modalRoot.contains(current)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          } else if (event.shiftKey && current === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && current === last) {
            event.preventDefault();
            first.focus();
          }
        }
        window.addEventListener('keydown', onKeyDown, true);
        return () => {
          window.clearTimeout(focusTimer);
          window.removeEventListener('keydown', onKeyDown, true);
          window.setTimeout(() => {
            const fallback = typeof fallbackFocus === 'function' ? fallbackFocus() : fallbackFocus?.current;
            let target = previouslyFocused;
            if (!(target instanceof HTMLElement) || !target.isConnected || target.disabled || !target.getClientRects().length || target.closest('[inert]')) target = fallback;
            try { target?.focus?.(); } catch {}
          }, 0);
        };
      }, []);
    }

    function quotaTone(percent) {
      if (percent == null) return 'neutral';
      if (percent <= 10) return 'danger';
      if (percent <= 20) return 'warn';
      return 'success';
    }

    function clampPercent(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) return 0;
      return Math.max(0, Math.min(100, number));
    }

    function formatPercentValue(value) {
      const number = Math.max(0, Math.min(100, Number(value) || 0));
      const rounded = Math.round(number * 10) / 10;
      return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
    }

    function quotaWindowShortLabel(windowData) {
      const label = String(windowData?.label ?? '').trim();
      const minutes = Number(windowData?.windowMinutes);
      if (/每周|week/i.test(label) || (Number.isFinite(minutes) && minutes >= 10080)) return '每周';
      if (/5\s*小时|5h/i.test(label) || (Number.isFinite(minutes) && minutes > 0 && minutes <= 360)) return '5 小时';
      return label || '额度';
    }

    function quotaWindowOrder(windowData) {
      const short = quotaWindowShortLabel(windowData);
      if (short === '5 小时') return 0;
      if (short === '每周') return 1;
      return 2;
    }

    const QUOTA_META = {
      codex: { name: 'Codex', agent: 'codex', accountLabel: 'ChatGPT 账户' },
      antigravity: { name: 'Antigravity', agent: 'antigravity', accountLabel: 'Google Antigravity · 仅 Gemini' },
      workbuddy: { name: 'WorkBuddy', agent: 'workbuddy', accountLabel: 'WorkBuddy 桌面端 credits' },
      deepseek: { name: 'DeepSeek', agent: 'dsh', entity: 'director', accountLabel: 'DeepSeek Platform 账户' },
    };
    const PROGRESS_TONE_MAP = { danger: 'error', warn: 'warn', success: 'success', neutral: 'brand', brand: 'brand' };

    function progressToneFor(tone) {
      return PROGRESS_TONE_MAP[tone] ?? 'brand';
    }

    function isRetiredAntigravityGroup(group) {
      return /claude|gpt/i.test(String(group?.name ?? ''));
    }

    function quotaGroupsFor(kind, info) {
      return (Array.isArray(info?.groups) ? info.groups : [])
        .filter((group) => group && Array.isArray(group.windows) && group.windows.length > 0)
        .filter((group) => !(kind === 'antigravity' && isRetiredAntigravityGroup(group)));
    }

    function resetInfoFor(resetAt, now) {
      const numeric = Number(resetAt);
      if (!Number.isFinite(numeric) || numeric <= 0) {
        return { available: false, when: null, countdown: '暂无重置时间', label: '暂无重置时间' };
      }
      const when = formatDateTime(numeric, now);
      const countdown = resetCountdown(numeric, now);
      return { available: true, when, countdown, label: `预计 ${when} 重置` };
    }

    function formatCreditNumber(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      return number.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
    }

    function formatWalletMoney(wallet) {
      const amount = Number(wallet?.balance);
      const currency = String(wallet?.currency ?? '');
      const symbol = currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : `${currency} `;
      const formatted = Number.isFinite(amount)
        ? amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
        : String(wallet?.balance ?? '0');
      return `${symbol}${formatted}`;
    }

    function quotaUpdatedText(info) {
      if (info?.fetchedAt) return `${info.ok === false ? '上次更新于 ' : '更新于 '}${formatClock(info.fetchedAt)}`;
      return info?.attemptedAt ? '尚未取得数据' : '';
    }

    function buildQuotaSummary(kind, provider, info, now) {
      const meta = QUOTA_META[kind];
      const providerPending = provider == null;
      const unavailable = Boolean(provider && provider.available === false);
      const groups = quotaGroupsFor(kind, info);
      const windows = groups.flatMap((group) => group.windows.filter((windowData) => windowData && typeof windowData === 'object'));
      const hasData = windows.length > 0;
      const stale = hasData && info?.ok === false;
      let minPercent = null;
      for (const windowData of windows) {
        const rawPercent = windowData.remainingPercent == null ? NaN : Number(windowData.remainingPercent);
        if (!Number.isFinite(rawPercent)) continue;
        const percent = clampPercent(rawPercent);
        if (minPercent == null || percent < minPercent) minPercent = percent;
      }
      const resetCandidates = windows
        .map((windowData) => Number(windowData.resetAt))
        .filter((value) => Number.isFinite(value) && value > 0);
      const nextResetAt = resetCandidates.length > 0 ? Math.min(...resetCandidates) : null;
      const groupSummaries = groups.map((group, groupIndex) => {
        const entries = (Array.isArray(group.windows) ? group.windows : [])
          .filter((windowData) => windowData && typeof windowData === 'object')
          .map((windowData, windowIndex) => {
            const rawPercent = windowData.remainingPercent == null ? NaN : Number(windowData.remainingPercent);
            const percent = Number.isFinite(rawPercent) ? clampPercent(rawPercent) : null;
            const rawReset = Number(windowData.resetAt);
            const resetAt = Number.isFinite(rawReset) && rawReset > 0 ? rawReset : null;
            const resetInfo = resetInfoFor(resetAt, now);
            return {
              key: windowData.id ?? `${group.id ?? groupIndex}-${windowIndex}`,
              fullLabel: windowData.label || '额度窗口',
              shortLabel: quotaWindowShortLabel(windowData),
              order: quotaWindowOrder(windowData),
              percent,
              percentText: percent == null ? '—' : formatPercentValue(percent),
              tone: quotaTone(percent),
              resetAt,
              resetInfo,
              resetText: resetInfo.label,
            };
          })
          .sort((left, right) => left.order - right.order || left.shortLabel.localeCompare(right.shortLabel));
        return {
          key: group.id ?? group.name ?? `group-${groupIndex}`,
          name: String(group.name ?? ''),
          windows: entries,
        };
      }).filter((group) => group.windows.length > 0);
      const percentText = minPercent == null ? '' : formatPercentValue(minPercent);
      let stateLabel;
      let subText;
      let tone = quotaTone(minPercent);
      if (providerPending) {
        stateLabel = '读取中';
        subText = '正在检测本机 CLI…';
        tone = 'neutral';
      } else if (unavailable) {
        stateLabel = '未检测到';
        subText = provider.error || '本机未检测到该工具。';
        tone = 'neutral';
      } else if (hasData) {
        stateLabel = minPercent == null ? '暂无百分比' : `最低 ${percentText}`;
        subText = stale ? '上次数据 · 可能已过期' : '';
      } else if (info?.error) {
        stateLabel = '读取失败';
        subText = info.error;
        tone = 'warn';
      } else {
        stateLabel = '暂无数据';
        subText = '展开明细查看读取状态';
        tone = 'neutral';
      }
      const windowAria = groupSummaries.map((group) => {
        const prefix = groupSummaries.length > 1 && group.name ? `${group.name} ` : '';
        return group.windows.map((windowData) => (
          `${prefix}${windowData.fullLabel} 剩余 ${windowData.percentText}${windowData.resetAt ? `，${windowData.resetInfo.label}` : ''}`
        )).join('，');
      }).join('，');
      const ariaLabel = providerPending
        ? `${meta.name}：正在读取额度`
        : unavailable
          ? `${meta.name}：${provider.error || '未检测到本机 CLI'}`
          : hasData
            ? `${meta.name}：${windowAria}${stale ? '，数据可能已过期' : ''}`
            : `${meta.name}：${stateLabel}${info?.error ? `，${info.error}` : ''}`;
      return {
        kind,
        meta,
        provider,
        info,
        groups,
        windows,
        groupSummaries,
        hasData,
        stale,
        minPercent,
        nextResetAt,
        percentText,
        tone,
        stateLabel,
        subText,
        ariaLabel,
      };
    }

    function buildCreditsSummary(provider, info, now) {
      const meta = QUOTA_META.workbuddy;
      const pending = info == null;
      const hasData = Boolean(info && info.remaining != null && info.total != null
        && Number.isFinite(Number(info.remaining)) && Number.isFinite(Number(info.total)));
      const stale = hasData && info.ok === false;
      const percent = hasData && info.percent != null && Number.isFinite(Number(info.percent)) ? clampPercent(info.percent) : null;
      let stateLabel;
      let subText;
      let tone;
      if (pending) {
        stateLabel = '读取中';
        subText = '正在通过 WorkBuddy 桌面端读取 credits…';
        tone = 'neutral';
      } else if (!hasData) {
        stateLabel = info.error ? '读取失败' : '暂无数据';
        subText = info.error || '展开明细查看读取状态';
        tone = info.error ? 'warn' : 'neutral';
      } else {
        tone = quotaTone(percent);
        stateLabel = percent == null ? `${formatCreditNumber(info.remaining)} credits` : `剩余 ${formatPercentValue(percent)}`;
        subText = stale ? '上次数据 · 可能已过期' : '';
      }
      const ariaLabel = pending
        ? 'WorkBuddy：正在读取 credits'
        : hasData
          ? `WorkBuddy credits：剩余 ${formatCreditNumber(info.remaining)} / ${formatCreditNumber(info.total)} credits${percent == null ? '' : `，约 ${formatPercentValue(percent)} 可用`}${info.planName ? `，套餐 ${info.planName}` : ''}${stale ? '，数据可能已过期' : ''}`
          : `WorkBuddy credits：${stateLabel}${info?.error ? `，${info.error}` : ''}`;
      return {
        kind: 'workbuddy',
        meta,
        provider,
        info,
        hasData,
        stale,
        percent,
        remaining: hasData ? Number(info.remaining) : null,
        total: hasData ? Number(info.total) : null,
        planName: hasData ? info.planName ?? null : null,
        groups: hasData && Array.isArray(info.groups) ? info.groups : [],
        tone,
        stateLabel,
        subText,
        ariaLabel,
      };
    }

    function buildBalanceSummary(info) {
      const meta = QUOTA_META.deepseek;
      const pending = info == null;
      const stale = info?.ok === false && !info.signedOut &&
        (Array.isArray(info.wallets) || Array.isArray(info.bonusWallets));
      const hasData = info?.ok === true || stale;
      const wallets = hasData && Array.isArray(info.wallets) ? info.wallets : [];
      const bonusWallets = hasData && Array.isArray(info.bonusWallets) ? info.bonusWallets : [];
      let stateLabel;
      let subText;
      let tone;
      if (pending) {
        stateLabel = '读取中';
        subText = '正在读取 DeepSeek 账户余额…';
        tone = 'neutral';
      } else if (!hasData) {
        stateLabel = info.signedOut ? '未登录' : '读取失败';
        subText = info.error || (info.signedOut ? '请先在 DSH 设置中登录 DeepSeek 账户。' : '展开明细查看读取状态');
        tone = 'warn';
      } else {
        stateLabel = '账户余额';
        subText = '来自 DeepSeek Platform · 无固定额度窗口';
        tone = 'brand';
      }
      const allLabel = [...wallets, ...bonusWallets].map(formatWalletMoney).join('、');
      const ariaLabel = pending
        ? 'DeepSeek：正在读取账户余额'
        : hasData
          ? `DeepSeek 账户余额：${wallets.length ? `充值 ${wallets.map(formatWalletMoney).join('、')}` : ''}${wallets.length && bonusWallets.length ? '；' : ''}${bonusWallets.length ? `赠金 ${bonusWallets.map(formatWalletMoney).join('、')}` : ''}${allLabel ? '' : '当前无钱包余额'}`
          : `DeepSeek 账户余额：${stateLabel}${info?.error ? `，${info.error}` : ''}`;
      return { kind: 'deepseek', meta, info, hasData, stale, wallets, bonusWallets, tone, stateLabel, subText,
        ariaLabel: stale ? `${ariaLabel}，上次数据，可能已过期` : ariaLabel };
    }

    function QuotaRing({ percent, tone = 'neutral', label }) {
      const pct = clampPercent(percent);
      const radius = 11;
      const circumference = 2 * Math.PI * radius;
      const dashoffset = circumference * (1 - pct / 100);
      return h('span', {
        className: cx('aiwb-quota-ring', RING_TONES[tone] ?? RING_TONES.neutral),
        role: 'img',
        'aria-label': label,
        title: label,
      },
        h('svg', { viewBox: '0 0 26 26', 'aria-hidden': true, focusable: 'false' },
          h('circle', { className: 'aiwb-quota-ring-track', cx: 13, cy: 13, r: radius }),
          h('circle', {
            className: 'aiwb-quota-ring-value',
            cx: 13,
            cy: 13,
            r: radius,
            strokeDasharray: `${circumference.toFixed(2)} ${circumference.toFixed(2)}`,
            strokeDashoffset: dashoffset.toFixed(2),
          }),
        ),
        h('span', { className: 'aiwb-quota-ring-label', 'aria-hidden': true }, percent == null ? '—' : formatPercentValue(pct)),
      );
    }

    function WalletRows({ wallets, bonusWallets }) {
      const rows = [
        ...(wallets ?? []).map((wallet, index) => ({ key: `normal-${index}`, label: '充值余额', wallet })),
        ...(bonusWallets ?? []).map((wallet, index) => ({ key: `bonus-${index}`, label: '赠金', wallet })),
      ];
      if (rows.length === 0) return h('div', { className: 'aiwb-quota-credit-note' }, '当前无钱包余额');
      return h('div', { className: 'aiwb-quota-wallets' },
        rows.map((row) => h('div', { key: row.key, className: 'aiwb-quota-wallet-row' },
          h('span', { className: 'aiwb-quota-wallet-label' }, row.label),
          h('span', { className: 'aiwb-quota-wallet-value' }, formatWalletMoney(row.wallet)),
        )),
      );
    }

    function compactReset(item, now) {
      const period = item.shortLabel === '每周' ? '7d' : item.shortLabel === '5 小时' ? '5h' : item.shortLabel;
      if (!item.resetAt) return period;
      const date = new Date(item.resetAt);
      const time = date.toDateString() === new Date(now).toDateString()
        ? formatClock(item.resetAt).slice(0, 5) : `${date.getMonth() + 1}/${date.getDate()}`;
      return `${period} ${time}`;
    }

    function QuotaSummaryChip({ summary, now }) {
      const { meta, kind, hasData, stale, tone, ariaLabel } = summary;
      const warning = stale ? '上次数据 · 可能已过期' : tone === 'danger' ? '额度极低' : '';
      let body = h('span', { className: 'aiwb-quota-unavailable', title: summary.subText }, summary.stateLabel);
      if (hasData && kind === 'workbuddy') {
        body = h('div', { className: 'aiwb-quota-credit' },
          h('strong', null, `${formatCreditNumber(summary.remaining)} / ${formatCreditNumber(summary.total)} credits`),
          summary.percent != null && h(Progress, { value: summary.percent, tone: progressToneFor(tone), size: 'sm',
            label: 'WorkBuddy credits 剩余', valueText: ariaLabel }),
          h('span', null, `${summary.percent == null ? '占比未知' : formatPercentValue(summary.percent)} · 本地模型不扣 credits`),
        );
      } else if (hasData && kind === 'deepseek') {
        body = h(WalletRows, { wallets: summary.wallets, bonusWallets: summary.bonusWallets });
      } else if (hasData) {
        body = summary.groupSummaries.map((group) => h('div', { key: group.key, className: 'aiwb-quota-rings' },
          group.windows.map((item) => {
            const label = `${group.name} ${item.fullLabel} 剩余 ${item.percentText}，${item.resetInfo.label}`;
            return h('div', { key: item.key, className: 'aiwb-quota-ring-item', title: label },
              h(QuotaRing, { percent: item.percent, tone: item.tone, label }),
              h('span', { className: 'aiwb-quota-ring-reset' }, compactReset(item, now)),
            );
          }),
        ));
      }
      return h('div', { className: 'aiwb-quota-chip', role: 'group', 'aria-label': ariaLabel, title: ariaLabel, 'data-kind': kind },
        h(AgentMark, { agent: meta.agent, entity: meta.entity ?? null, small: true }),
        h('div', { className: 'aiwb-quota-brand' },
          h('strong', null, meta.name),
          warning ? h('span', { className: stale ? 'aiwb-warning' : 'aiwb-danger' }, warning) : null,
        ),
        body,
      );
    }

    function compactQuota(summaries) {
      const [codex, gemini, credits, balance] = summaries;
      const percent = (value) => value == null ? '—' : `${Math.round(value)}%`;
      const money = balance.wallets[0] ? formatWalletMoney(balance.wallets[0]) : '—';
      const status = summaries.some((item) => item.stale) ? '上次数据' :
        summaries.some((item) => item.tone === 'danger') ? '额度极低' : '额度';
      return `${status} · Codex ${percent(codex.minPercent)} · Gemini ${percent(gemini.minPercent)} · WB ${percent(credits.percent)} · DS ${money}`;
    }

    function QuotaWindow({ groupName, windowData, now, multiGroup }) {
      const percent = windowData.remainingPercent != null && Number.isFinite(Number(windowData.remainingPercent))
        ? clampPercent(windowData.remainingPercent) : null;
      const low = percent != null && percent <= 10;
      const label = windowData.label || '额度窗口';
      const accessibleLabel = `${multiGroup && groupName ? `${groupName} ` : ''}${label}`;
      const resetInfo = resetInfoFor(windowData.resetAt, now);
      return h('div', { className: 'aiwb-quota-window' },
        h('div', { className: 'aiwb-quota-window-line' },
          h('span', { className: 'aiwb-quota-window-label' }, label),
          h('span', { className: cx('aiwb-quota-window-percent', low && 'aiwb-danger') },
            percent == null ? '暂无百分比' : `${low ? '额度极低 · ' : ''}剩余 ${formatPercentValue(percent)}`),
        ),
        percent != null && h(Progress, {
          value: percent,
          tone: progressToneFor(quotaTone(percent)),
          size: 'sm',
          label: `${accessibleLabel}剩余额度`,
          valueText: `剩余 ${formatPercentValue(percent)}`,
        }),
        h('div', { className: 'aiwb-quota-window-reset' },
          resetInfo.available
            ? h(React.Fragment, null,
                h('strong', null, '预计重置：'),
                resetInfo.when,
                `（${resetInfo.countdown}）`,
              )
            : '暂无重置时间',
        ),
      );
    }

    function QuotaCard({ kind, provider, info, now }) {
      const virtual = useAvatarMode() === 'virtual';
      const meta = QUOTA_META[kind] ?? QUOTA_META.codex;
      const providerPending = provider == null;
      let subtitle = '正在检测本机 CLI…';
      if (!providerPending) {
        if (!provider.available) subtitle = '未检测到';
        else if (kind === 'codex') {
          const plan = info?.planType ? (PLAN[info.planType] ?? `ChatGPT ${info.planType}`) : meta.accountLabel;
          subtitle = `${plan}${provider.version ? ` · v${provider.version}` : ''}`;
        } else {
          subtitle = `${meta.accountLabel}${provider.version ? ` · v${provider.version}` : ''}`;
        }
      }
      const groups = quotaGroupsFor(kind, info);
      const hasData = groups.length > 0;
      const updated = quotaUpdatedText(info);
      let placeholder = '正在读取账户额度…';
      if (!providerPending && !provider.available) placeholder = provider.error ?? '本机未检测到这个工具。';
      else if (info?.error) placeholder = info.error;
      else if (info && !info.ok) placeholder = info.error ?? '额度读取失败。';
      return h('article', { className: 'aiwb-quota-card', 'aria-label': `${meta.name} 额度与预计重置时间`, 'data-kind': kind },
        h('div', { className: 'aiwb-quota-head' },
          h(AgentMark, { agent: meta.agent, entity: meta.entity ?? null }),
          h('div', { className: 'aiwb-quota-head-main' },
            h('div', { className: 'aiwb-quota-name-row' },
              h('span', { className: 'aiwb-quota-name' }, meta.name),
              virtual && PERSONAS[meta.entity ?? meta.agent] ? h(PersonaTag, { entity: meta.entity ?? meta.agent, compact: true }) : null,
            ),
            h('div', { className: 'aiwb-quota-sub' }, subtitle),
          ),
          updated ? h('div', { className: 'aiwb-quota-updated' }, updated) : null,
        ),
        hasData
          ? groups.map((group, groupIndex) => h('div', { className: 'aiwb-quota-group', key: group.id ?? group.name ?? groupIndex },
              (kind === 'antigravity' || groups.length > 1) ? h('div', { className: 'aiwb-quota-group-name' }, group.name ?? '额度组') : null,
              h('div', { className: 'aiwb-quota-windows' },
                [...(group.windows ?? [])].sort((a, b) => quotaWindowOrder(a) - quotaWindowOrder(b)).map((windowData) => h(QuotaWindow, {
                  key: windowData.id ?? `${group.name ?? 'group'}-${windowData.label ?? 'window'}`,
                  groupName: group.name ?? '',
                  windowData,
                  now,
                  multiGroup: groups.length > 1,
                })),
              ),
            ))
          : h('div', { className: 'aiwb-quota-placeholder' }, placeholder),
        hasData && info && info.ok === false
          ? h(Notice, { tone: 'warn', title: '刷新失败，当前显示上次数据' }, `${info.error ?? '未知错误'}。`)
          : null,
        info?.resetCredits && info.resetCredits.availableCount > 0
          ? h('div', { className: 'aiwb-quota-extra' }, `可用额度重置卡：${info.resetCredits.availableCount} 张`)
          : null,
      );
    }

    function WorkBuddyCreditsCard({ provider, info, now }) {
      const meta = QUOTA_META.workbuddy;
      const hasData = Boolean(info && info.remaining != null && info.total != null
        && Number.isFinite(Number(info.remaining)) && Number.isFinite(Number(info.total)));
      const percent = hasData && info.percent != null && Number.isFinite(Number(info.percent)) ? clampPercent(info.percent) : null;
      const updated = quotaUpdatedText(info);
      const subtitle = [
        hasData && info.planName ? info.planName : meta.accountLabel,
        provider?.available && provider.version ? `v${provider.version}` : null,
      ].filter(Boolean).join(' · ');
      const groups = hasData && Array.isArray(info.groups) ? info.groups.filter((group) => group && group.total > 0) : [];
      let placeholder = '正在通过 WorkBuddy 桌面端读取 credits…';
      if (info?.error) placeholder = info.error;
      else if (info && !info.ok) placeholder = info.error ?? 'WorkBuddy credits 读取失败。';
      return h('article', { className: 'aiwb-quota-card', 'aria-label': 'WorkBuddy credits 与账户余额', 'data-kind': 'workbuddy' },
        h('div', { className: 'aiwb-quota-head' },
          h(AgentMark, { agent: 'workbuddy' }),
          h('div', { className: 'aiwb-quota-head-main' },
            h('div', { className: 'aiwb-quota-name-row' },
              h('span', { className: 'aiwb-quota-name' }, 'WorkBuddy'),
            ),
            h('div', { className: 'aiwb-quota-sub' }, subtitle),
          ),
          updated ? h('div', { className: 'aiwb-quota-updated' }, updated) : null,
        ),
        hasData
          ? h(React.Fragment, null,
              h('div', { className: 'aiwb-quota-credit-hero' },
                h('div', { className: 'aiwb-quota-credit-line' },
                  h('span', { className: 'aiwb-quota-credit-big' }, formatCreditNumber(info.remaining)),
                  h('span', { className: 'aiwb-quota-credit-unit' }, 'credits 可用'),
                ),
                percent != null && percent <= 10 ? h('span', { className: 'aiwb-danger' }, '额度极低') : null,
                h('span', { className: 'aiwb-quota-credit-total' }, `/ ${formatCreditNumber(info.total)} 总计`),
              ),
              percent != null && h(Progress, {
                value: percent,
                tone: progressToneFor(quotaTone(percent)),
                label: 'WorkBuddy credits 剩余',
                valueText: `剩余 ${formatCreditNumber(info.remaining)} / ${formatCreditNumber(info.total)} credits`,
              }),
              h('div', { className: 'aiwb-quota-note-line' }, `${percent == null ? '占比未知' : `约 ${formatPercentValue(percent)} credits 可用`}${info.planName ? ` · ${info.planName}` : ''}${info.isPaidUser ? ' · 付费账户' : ''}。credits 由 WorkBuddy 桌面端授予，随 WorkBuddy 云端任务扣减。`),
              groups.length > 0
                ? h('div', { className: 'aiwb-quota-breakdown' },
                    h('div', { className: 'aiwb-quota-group-name' }, 'credits 构成'),
                    groups.map((group) => h('div', { key: group.id, className: 'aiwb-quota-window' },
                      h('div', { className: 'aiwb-quota-window-line' },
                        h('span', { className: 'aiwb-quota-window-label' }, group.name || group.id || 'credits'),
                        h('span', { className: 'aiwb-quota-window-percent' }, `剩余 ${formatCreditNumber(group.remaining)} / ${formatCreditNumber(group.total)}`),
                      ),
                      h(Progress, {
                        value: group.percent ?? 0,
                        tone: progressToneFor(quotaTone(group.percent)),
                        size: 'sm',
                        label: `${group.name || 'credits'} 剩余`,
                        valueText: `剩余 ${formatCreditNumber(group.remaining)} / ${formatCreditNumber(group.total)} credits`,
                      }),
                    )),
                  )
                : null,
            )
          : h('div', { className: 'aiwb-quota-placeholder' }, placeholder),
        hasData && info.ok === false
          ? h(Notice, { tone: 'warn', title: '刷新失败，当前显示上次数据' }, `${info.error ?? '未知错误'}。`)
          : null,
        h('div', { className: 'aiwb-quota-extra' }, '默认使用本地模型，不扣 WorkBuddy credits。仅指定云端模型时消耗积分。'),
      );
    }

    function DeepSeekBalanceCard({ info }) {
      const { meta, hasData, stale, wallets, bonusWallets } = buildBalanceSummary(info);
      const updated = quotaUpdatedText(info);
      let placeholder = '正在读取 DeepSeek 账户余额…';
      if (info?.error) placeholder = info.error;
      else if (info && !info.ok) placeholder = info.error ?? 'DeepSeek 账户余额读取失败。';
      return h('article', { className: 'aiwb-quota-card', 'aria-label': 'DeepSeek 账户余额', 'data-kind': 'deepseek' },
        h('div', { className: 'aiwb-quota-head' },
          h(AgentMark, { agent: 'dsh', entity: 'director', director: true }),
          h('div', { className: 'aiwb-quota-head-main' },
            h('div', { className: 'aiwb-quota-name-row' },
              h('span', { className: 'aiwb-quota-name' }, 'DeepSeek'),
            ),
            h('div', { className: 'aiwb-quota-sub' }, meta.accountLabel),
          ),
          updated ? h('div', { className: 'aiwb-quota-updated' }, updated) : null,
        ),
        hasData
          ? h(React.Fragment, null,
              h(WalletRows, { wallets, bonusWallets }),
              stale && h(Notice, { tone: 'warn', title: '刷新失败，当前显示上次数据' }, info.error),
              h('div', { className: 'aiwb-quota-note-line' }, '余额按平台用量扣减，没有固定额度窗口或重置时间。'),
            )
          : h('div', { className: 'aiwb-quota-placeholder' }, placeholder),
        h('div', { className: 'aiwb-quota-extra' }, 'DeepSeek 余额同时会用于 WorkBuddy 的本地自定义模型、DSH 子代理和项目总监调用。'),
      );
    }

    function computeQuotaSummaries(state, now) {
      const providers = state?.providers ?? {};
      const quotas = state?.quotas ?? {};
      return [
        buildQuotaSummary('codex', providers.codex ?? null, quotas.codex ?? null, now),
        buildQuotaSummary('antigravity', providers.antigravity ?? null, quotas.antigravity ?? null, now),
        buildCreditsSummary(providers.workbuddy ?? null, quotas.workbuddy ?? null, now),
        buildBalanceSummary(quotas.deepseek ?? null),
      ];
    }

    function QuotaCardsGrid({ state, now, className = 'aiwb-quota-grid' }) {
      const providers = state?.providers ?? {};
      const quotas = state?.quotas ?? {};
      return h('div', { className },
        h(QuotaCard, { kind: 'codex', provider: providers.codex ?? null, info: quotas.codex ?? null, now }),
        h(QuotaCard, { kind: 'antigravity', provider: providers.antigravity ?? null, info: quotas.antigravity ?? null, now }),
        h(WorkBuddyCreditsCard, { provider: providers.workbuddy ?? null, info: quotas.workbuddy ?? null, now }),
        h(DeepSeekBalanceCard, { info: quotas.deepseek ?? null }),
      );
    }

    function QuotaSection({ state, now, refreshing, error, onRefresh, initialExpanded = false }) {
      const [expanded, setExpanded] = useState(Boolean(initialExpanded));
      const summaries = computeQuotaSummaries(state, now);
      const toggleRef = useRef(null);
      const toggle = () => setExpanded((value) => !value);
      const toggleProps = { 'aria-expanded': expanded ? 'true' : 'false', 'aria-controls': 'aiwb-quota-detail', onClick: toggle };
      return h('section', { className: 'aiwb-quota', 'aria-labelledby': 'aiwb-quota-title' },
        h('div', { className: 'aiwb-quota-bar' },
          h('h2', { id: 'aiwb-quota-title', className: expanded ? 'aiwb-quota-title' : 'aiwb-sr-only' }, '账户额度与余额'),
          !expanded && h('div', { className: 'aiwb-quota-chips' },
            summaries.map((summary) => h(QuotaSummaryChip, { key: summary.kind, summary, now }))),
          !expanded && h('button', { ...toggleProps, type: 'button', className: 'aiwb-quota-compact',
            'aria-label': '展开账户额度与余额，' + summaries.map((item) => item.ariaLabel).join('，'),
            onClick: () => {
              toggleRef.current?.focus();
              toggle();
            } }, compactQuota(summaries)),
          h(Toolbar, { label: '额度操作', className: 'aiwb-quota-actions' },
            h(Button, { ...toggleProps, domRef: toggleRef, variant: 'ghost', size: 'sm', 'aria-label': expanded ? '收起明细' : '查看明细',
              icon: h(IconChevronDown, { size: 15, className: 'aiwb-chevron' }) },
              h('span', { className: 'aiwb-quota-toggle-label' }, expanded ? '收起明细' : '明细')),
            h(IconButton, { label: refreshing ? '刷新中…' : '刷新额度', size: 'sm',
              icon: refreshing ? h(Spinner) : h(IconRefresh, { size: 15 }), onClick: onRefresh, disabled: refreshing,
              title: '重新读取本机 CLI 额度、WorkBuddy credits 与 DeepSeek 余额；可能会调用对应 CLI' }),
          ),
        ),
        error ? h(Notice, { tone: 'warn', title: '额度刷新失败', action: h(Button, {
          size: 'sm', disabled: refreshing, onClick: onRefresh }, '重试') }, error) : null,
        h('div', { id: 'aiwb-quota-detail', className: 'aiwb-reveal', 'data-open': expanded },
          expanded ? h('div', { className: 'aiwb-quota-detail' },
              h(QuotaCardsGrid, { state, now }),
            ) : null,
        ),
      );
    }

    function PageHero({ state, error, activeCount, onNew, onAppearance, newButtonRef, appearanceButtonRef }) {
      const loaded = Boolean(state);
      const virtual = useAvatarMode() === 'virtual';
      const connectionTone = error ? 'aiwb-connection-error' : loaded && activeCount > 0 ? 'aiwb-connection-live' : null;
      const connectionText = error ? '同步中断' : !loaded ? '连接中' : activeCount ? '实时更新中' : '已连接';
      return h('header', { className: 'aiwb-topbar' },
        h('span', { className: 'aiwb-hero-mark' }, h(WorkbenchIcon, { size: 22 })),
        h('h1', { className: 'aiwb-title' }, 'AI 工作台'),
        virtual ? h('span', { className: 'aiwb-virtual-pill' }, '虚拟形象') : null,
        h('span', { className: cx('aiwb-connection', connectionTone), role: 'status', title: connectionText, 'aria-label': connectionText },
          h('span', { className: 'aiwb-connection-dot', 'aria-hidden': true }),
          h('span', { className: 'aiwb-connection-label' }, connectionText)),
        h(Button, { variant: 'ghost', icon: h(IconPalette, { size: 16 }), onClick: onAppearance,
          domRef: appearanceButtonRef, 'aria-haspopup': 'dialog', 'aria-label': '外观设置', title: '外观设置' },
          h('span', { className: 'aiwb-appearance-label' }, '外观设置')),
        h(Button, { variant: 'primary', icon: h(IconPlus, { size: 16 }), onClick: onNew,
          disabled: !loaded, domRef: newButtonRef, 'aria-haspopup': 'dialog', 'aria-label': '新建工作流' },
          h('span', null, '新建', h('span', { className: 'aiwb-new-label' }, '工作流'))),
      );
    }

    function PanelStyleThumb({ id, selected = false }) {
      const preview = PANEL_STYLE_PREVIEWS[id] ?? PANEL_STYLE_PREVIEWS.precision;
      return h('span', { className: `aiwb-style-thumb aiwb-style-thumb-${id}`, 'aria-hidden': true },
        h('img', {
          src: preview,
          alt: '',
          className: 'aiwb-style-thumb-img',
          draggable: false,
          decoding: 'async',
        }),
        selected ? h('span', { className: 'aiwb-style-thumb-badge' }, '当前') : null,
      );
    }

    function AppearanceDialog({ onClose, fallbackFocus }) {
      const mode = useAvatarMode();
      const panelStyle = usePanelStyle();
      const virtual = mode === 'virtual';
      const activeStyleMeta = PANEL_STYLES.find((item) => item.id === panelStyle) ?? PANEL_STYLES[0];
      const dialogRef = useRef(null);
      const selectedStyleRef = useRef(null);
      useModalBehavior({
        containerRef: dialogRef,
        initialFocusRef: selectedStyleRef,
        onClose,
        fallbackFocus,
      });
      const items = [
        {
          key: 'director',
          agent: 'dsh',
          platform: 'DeepSeek Harness',
          name: virtual ? '鲸鱼娘' : 'DeepSeek 官方鲸鱼标识',
          tagline: virtual ? '项目总监 · 社区二创虚拟形象，无角标' : '项目总监 · 平台官方鲸鱼 logo，无角标',
        },
        {
          key: 'dsh',
          agent: 'dsh',
          platform: 'DSH 子代理',
          name: virtual ? 'Q 版鲸鱼娘' : 'DeepSeek 官方鲸鱼标识 +「子」徽标',
          tagline: virtual ? '独立子代理 · 二次元 Q 版，无角标' : '独立子代理 · 与总监同一鲸鱼标识，左下角带「子」徽标',
        },
        {
          key: 'codex',
          agent: 'codex',
          platform: 'Codex',
          name: virtual ? PERSONAS.codex.name : PERSONAS.codex.official,
          tagline: virtual ? `执行成员 · ${PERSONAS.codex.tagline}` : '执行成员 · 随开关切换官方/虚拟',
        },
        {
          key: 'antigravity',
          agent: 'antigravity',
          platform: 'Antigravity',
          name: virtual ? PERSONAS.antigravity.name : PERSONAS.antigravity.official,
          tagline: virtual ? `执行成员 · ${PERSONAS.antigravity.tagline}` : '执行成员 · 随开关切换官方/虚拟',
        },
        {
          key: 'workbuddy',
          agent: 'workbuddy',
          platform: 'WorkBuddy',
          name: 'WorkBuddy 平台图标',
          tagline: '执行成员 · 无虚拟形象，始终使用平台图标',
        },
        {
          key: 'claude', agent: 'claude', platform: 'Claude Code',
          name: 'Claude Code 平台图标', tagline: '官方子代理 · 始终使用平台图标',
        },
      ];
      const storageFailed = avatarModeStore.storageOk === false || panelStyleStore.storageOk === false;
      return h('div', {
        className: 'aiwb-modal-backdrop',
        role: 'presentation',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) onClose();
        },
      },
        h('div', {
          className: 'aiwb-modal aiwb-appearance',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'aiwb-appearance-title',
          'aria-describedby': 'aiwb-appearance-desc',
          ref: dialogRef,
          tabIndex: -1,
        },
          h('div', { className: 'aiwb-modal-header' },
            h('div', { className: 'aiwb-appearance-heading' },
              h('span', { className: 'aiwb-confirm-icon aiwb-confirm-icon-primary', 'aria-hidden': true }, h(IconPalette, { size: 19 })),
              h('div', { className: 'aiwb-confirm-copy' },
                h('h2', { id: 'aiwb-appearance-title' }, '外观与头像'),
                h('p', { id: 'aiwb-appearance-desc' }, '面板风格与头像偏好会立即同步到工作台、弹窗和对话内联看板。'),
              ),
            ),
            h(IconButton, {
              label: '关闭外观设置',
              icon: h(IconX, { size: 18 }),
              onClick: onClose,
            }),
          ),
          h('div', { className: 'aiwb-modal-body aiwb-appearance-body' },
            h('section', { className: 'aiwb-style-section', 'aria-labelledby': 'aiwb-panel-style-label' },
              h('div', { className: 'aiwb-appearance-preview-head' },
                h('span', { id: 'aiwb-panel-style-label', className: 'aiwb-setting-title' }, '面板风格'),
                h('span', { className: 'aiwb-appearance-preview-hint' }, `当前：方案 ${activeStyleMeta.code} · ${activeStyleMeta.name}`),
              ),
              h('div', { className: 'aiwb-style-grid', role: 'radiogroup', 'aria-labelledby': 'aiwb-panel-style-label' },
                PANEL_STYLES.map((styleOption) => {
                  const selected = panelStyle === styleOption.id;
                  return h('label', {
                    key: styleOption.id,
                    'data-style-option': styleOption.id,
                    className: cx('aiwb-style-card', 'aiwb-choice', selected && 'aiwb-style-card-selected'),
                  },
                    h('input', {
                      type: 'radio',
                      name: 'aiwb-panel-style',
                      value: styleOption.id,
                      ref: selected ? selectedStyleRef : null,
                      checked: selected,
                      className: 'aiwb-choice-input',
                      onChange: () => setPanelStyle(styleOption.id),
                    }),
                    h(PanelStyleThumb, { id: styleOption.id, selected }),
                    h('div', { className: 'aiwb-style-card-head' },
                      h('span', { className: 'aiwb-style-code' }, styleOption.code),
                      h('span', { className: 'aiwb-style-name' }, styleOption.name),
                      h('span', { className: 'aiwb-mode-tag' }, styleOption.tag),
                    ),
                    h('span', { className: 'aiwb-style-desc' }, styleOption.summary),
                  );
                }),
              ),
            ),
            h('div', { className: 'aiwb-setting-row' },
              h('div', { className: 'aiwb-setting-copy' },
                h('span', { id: 'aiwb-virtual-mode-label', className: 'aiwb-setting-title' }, '虚拟形象模式'),
                h('p', { id: 'aiwb-virtual-mode-desc', className: 'aiwb-setting-desc' }, '关闭时所有角色使用各自平台的官方标识，DSH 子代理在官方鲸鱼标识左下角显示「子」徽标以区分项目总监。开启后，项目总监切换为鲸鱼娘（无角标），DSH 子代理切换为二次元 Q 版鲸鱼娘（不再加「子」角标），Codex 与 Antigravity 切换为社区画师二创头像（白龙娘、星芒 Gemini 娘）。Claude Code 和 WorkBuddy 没有对应虚拟形象，始终使用平台图标。'),
              ),
              h('button', {
                type: 'button',
                role: 'switch',
                className: 'aiwb-switch',
                'aria-checked': virtual,
                'aria-labelledby': 'aiwb-virtual-mode-label',
                'aria-describedby': 'aiwb-virtual-mode-desc',
                onClick: () => setAvatarMode(virtual ? 'official' : 'virtual'),
              }, h('span', { className: 'aiwb-switch-thumb', 'aria-hidden': true })),
            ),
            h('div', { className: 'aiwb-appearance-status', role: 'status', 'aria-live': 'polite' },
              h('span', { className: cx('aiwb-status-dot', virtual && 'aiwb-status-dot-virtual'), 'aria-hidden': true }),
              `当前：方案 ${activeStyleMeta.code} ${activeStyleMeta.name} · ${virtual ? '虚拟形象（总监/子代理/执行成员）' : '平台官方标识（DSH 子代理带「子」徽标）'}`,
            ),
            h('section', { className: 'aiwb-appearance-preview', 'aria-label': '头像预览' },
              h('div', { className: 'aiwb-appearance-preview-head' },
                h('span', { className: 'aiwb-appearance-preview-title' }, '角色头像预览'),
                h('span', { className: 'aiwb-appearance-preview-hint' }, virtual ? '社区二创 · 非平台官方素材' : '平台官方标识 · DSH 子代理带「子」徽标'),
              ),
              h('div', { className: 'aiwb-appearance-grid' },
                items.map((item) => h('div', { key: item.key, className: 'aiwb-appearance-card', 'data-entity': item.key },
                  h('span', { className: 'aiwb-appearance-avatar' }, h(AgentMark, { agent: item.agent, entity: item.key, director: item.key === 'director' })),
                  h('div', { className: 'aiwb-appearance-copy' },
                    h('span', { className: 'aiwb-appearance-platform' }, item.platform),
                    h('span', { className: 'aiwb-appearance-name' }, item.name),
                    h('span', { className: 'aiwb-appearance-tagline' }, item.tagline),
                  ),
                )),
              ),
            ),
            h('div', { className: 'aiwb-appearance-note' },
              h(IconSparkles, { size: 14 }),
              h('p', null, virtual
                ? '鲸鱼娘、Q 版鲸鱼娘、白龙娘与星芒 Gemini 娘来自社区画师的二创作品，不是平台官方设定；仅限个人/非商业使用，作者署名与许可见 THIRD_PARTY_NOTICES.md。'
                : '平台商标归各自权利人所有。DSH 子代理与项目总监使用同一 DeepSeek 官方鲸鱼标识，并以左下角「子」徽标区分。'),
            ),
            storageFailed
              ? h('div', { role: 'alert', className: 'aiwb-appearance-note aiwb-appearance-note-warn' },
                  h(IconAlertTriangle, { size: 14 }),
                  h('p', null, '当前环境无法写入本地存储；本次外观与风格切换只在当前窗口内生效。'),
                )
              : null,
          ),
          h('div', { className: 'aiwb-modal-footer' },
            h('div', { className: 'aiwb-hint' }, storageFailed ? '无法保存偏好 · 仅当前窗口生效' : '设置仅保存在本机浏览器 · 按 Esc 可返回'),
            h('div', { className: 'aiwb-modal-footer-actions' },
              h(Button, { variant: 'primary', icon: h(IconCheck, { size: 15 }), onClick: onClose }, '完成'),
            ),
          ),
        ),
      );
    }

    function WorkflowItem({ workflow, current, onSelect, now, queuePosition }) {
      const steps = safeSteps(workflow);
      const agents = [...new Set(steps.map((step) => step.agent).filter(Boolean))];
      const progress = workflowProgress(workflow);
      const display = workflowDisplayStatus(workflow);
      const usage = workflowTokenUsage(workflow);
      const mode = workflowMode(workflow);
      const ModeIcon = mode === 'independent' ? IconParallel : IconRelay;
      const updatedAt = workflow.updatedAt ?? workflow.createdAt ?? null;
      const modeLabel = WORK_MODES[mode].label;
      const memberNames = agents.map((agent) => AGENTS[agent]?.name ?? agent).join('、');
      return h('button', {
        type: 'button',
        className: 'aiwb-wf-item',
        'data-workflow-id': workflow.id,
        'aria-current': current ? 'true' : undefined,
        'aria-label': `${workflow.title || '未命名工作流'}，${display.label}，${modeLabel}，成员 ${memberNames || '未指定'}，${progress.finished}/${progress.total} 位成员已结束，更新于 ${formatDateTime(updatedAt, now)}`,
        title: updatedAt ? formatDateTime(updatedAt, now) : undefined,
        onClick: () => onSelect(workflow.id),
        onKeyDown: (event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          const next = event.key === 'ArrowDown' ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling;
          if (!next) return;
          next.focus();
          if (next.closest('.aiwb-page')?.querySelector('main:not([inert])')?.offsetWidth) {
            onSelect(next.dataset.workflowId, false);
          }
        },
      },
        h('span', { className: 'aiwb-wf-top' },
          h('span', { className: `aiwb-wf-dot aiwb-pill-${display.status}`, title: display.label }),
          h('span', { className: 'aiwb-wf-name', title: workflow.title }, workflow.title || '未命名工作流'),
          h('time', { title: formatDateTime(updatedAt, now) }, formatRelativeTime(updatedAt, now)),
        ),
        h('span', { className: 'aiwb-wf-progress-row' },
          h(Progress, {
            size: 'sm',
            value: progress.percent,
            segments: workflowProgressSegments(workflow),
            label: `${workflow.title || '工作流'}进度`,
            valueText: `${progress.finished}/${progress.total} 位成员已结束`,
          }),
          h('span', { className: 'aiwb-wf-count' }, `${progress.finished}/${progress.total}`),
        ),
        h('span', { className: 'aiwb-wf-meta' },
          h('span', { className: 'aiwb-wf-agents' }, agents.map((agent) => h(AgentMark, { key: agent, agent, small: true }))),
          h('span', { className: 'aiwb-wf-mode' }, h(ModeIcon, { size: 12 }), mode === 'independent' ? '并行' : '接力'),
          h('span', { className: 'aiwb-wf-status' }, queuePosition ? `排队第 ${queuePosition} 位` : display.label),
          !queuePosition && usage.totalTokens > 0
            ? h('span', { className: 'aiwb-wf-usage', title: usageTitle(usage) }, compactNumber(usage.totalTokens)) : null,
        ),
      );
    }

    function WorkflowPane({
      workflows,
      visible,
      query,
      filter,
      onQueryChange,
      onFilterChange,
      onClear,
      selectedId,
      onSelect,
      onNew,
      now,
      stateQueue,
      searchInputRef,
      usage,
      storage,
    }) {
      const total = workflows.length;
      const filterCounts = useMemo(() => {
        const counts = {};
        for (const option of FILTER_OPTIONS) counts[option.id] = workflows.filter(FILTER_FNS[option.id]).length;
        return counts;
      }, [workflows]);
      const hasQuery = query.trim().length > 0;
      const hasFilter = filter !== 'all';
      const clearLabel = hasQuery && hasFilter ? '清除搜索与筛选' : hasQuery ? '清除搜索' : '查看全部工作流';
      let listContent;
      if (total === 0) {
        listContent = h(EmptyState, {
          compact: true,
          icon: h(IconLayers, { size: 20 }),
          title: '还没有记录',
          description: '在对话里用 /multi-ai 发起，或手动新建第一个工作流。',
          action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconPlus, { size: 14 }), onClick: onNew }, '新建工作流'),
        });
      } else if (visible.length === 0) {
        listContent = h(EmptyState, {
          compact: true,
          icon: h(IconSearch, { size: 20 }),
          title: '没有匹配的工作流',
          description: '当前搜索或筛选条件下没有结果。换个关键词，或查看全部记录。',
          action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: onClear }, clearLabel),
        });
      } else {
        listContent = h('div', { className: 'aiwb-wf-list' },
          visible.map((workflow) => h(WorkflowItem, {
            key: workflow.id,
            workflow,
            current: workflow.id === selectedId,
            onSelect,
            now,
            queuePosition: queuePositionOf(workflow, stateQueue),
          })),
        );
      }
      return h('aside', { className: 'aiwb-list-pane', 'aria-label': '工作流列表' },
        h('div', { className: 'aiwb-list-head' },
          h('h2', { className: 'aiwb-list-title' }, '工作流'),
          h('span', { className: 'aiwb-list-count' }, visible.length === total ? `${total} 条` : `${visible.length} / ${total} 条`),
        ),
        total > 0
          ? h(React.Fragment, null,
              h('div', { className: 'aiwb-search' },
                h('label', { htmlFor: 'aiwb-workflow-search', className: 'aiwb-sr-only' }, '搜索工作流'),
                h('span', { className: 'aiwb-search-icon', 'aria-hidden': true }, h(IconSearch, { size: 15 })),
                h('input', {
                  id: 'aiwb-workflow-search',
                  ref: searchInputRef,
                  type: 'search',
                  'aria-keyshortcuts': '/',
                  className: 'aiwb-search-input',
                  value: query,
                  placeholder: '搜索标题、目录、成员或编号…',
                  autoComplete: 'off',
                  spellCheck: false,
                  onChange: (event) => onQueryChange(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === 'Escape' && query) {
                      event.preventDefault();
                      event.stopPropagation();
                      onQueryChange('');
                    }
                  },
                }),
                query
                  ? h(IconButton, {
                      label: '清除搜索',
                      icon: h(IconX, { size: 14 }),
                      size: 'sm',
                      className: 'aiwb-search-clear',
                      onClick: () => onQueryChange(''),
                    })
                  : h('kbd', { 'aria-hidden': true }, '/'),
              ),
              h(Toolbar, { label: '按状态筛选', className: 'aiwb-filter-bar' },
                FILTER_OPTIONS.map((option) => h('button', {
                  key: option.id,
                  type: 'button',
                  className: 'aiwb-filter-chip',
                  'aria-pressed': filter === option.id ? 'true' : 'false',
                  title: option.hint,
                  'aria-label': `${option.hint} ${filterCounts[option.id]}`,
                  onClick: () => onFilterChange(option.id),
                },
                  option.label,
                  h('span', { className: 'aiwb-filter-num' }, String(filterCounts[option.id] ?? 0)),
                )),
              ),
            )
          : null,
        h('div', { className: 'aiwb-list-scroll' }, listContent),
        h('div', { className: 'aiwb-list-foot' },
          h('span', { title: usageTitle(usage) }, `累计 ${compactNumber(usage.totalTokens)} Token`),
          h('span', { className: storage?.ok === false ? 'aiwb-warning' : '', role: 'status' },
            storage?.ok === false ? '本地保存异常' : storage?.lastSavedAt ? `已保存 ${formatClock(storage.lastSavedAt).slice(0, 5)}` : '仅存本机')),
      );
    }

    function Skeleton({ full = false }) {
      return h('div', { className: cx('aiwb-skeleton', full && 'aiwb-skeleton-full'), role: 'status' },
        h('span', { className: 'aiwb-sr-only' }, full ? '正在连接工作台…' : '正在打开群聊记录…'),
        full && h('div', { className: 'aiwb-skeleton-list' }, h('div'), h('div'), h('div')),
        h('div', { className: 'aiwb-skeleton-detail' }, h('div'), h('div'), h('div')));
    }

    function EmptyWorkbench({ onNew }) {
      const command = '/multi-ai 让 Codex、Antigravity 和 WorkBuddy 独立评审这个项目';
      return h('section', { className: 'aiwb-empty-workbench', 'aria-label': '开始使用 AI 工作台' },
        h(EmptyState, {
          icon: h(WorkbenchIcon, { size: 28 }),
          title: '把复杂任务交给多 AI 协同',
          description: '独立并行，让多位成员互不干扰地评审同一任务。\n顺序接力，让后一位成员根据交接摘要继续工作。',
          extra: h('div', { className: 'aiwb-empty-command' },
            h('code', { className: 'aiwb-code' }, command),
            h(CopyButton, { text: command, label: '复制命令' })),
          action: h(Button, { variant: 'primary', icon: h(IconPlus, { size: 17 }), onClick: onNew }, '新建工作流'),
        }),
      );
    }

    function GroupDirectorBubble({ workflow, defaultOpen = false }) {
      const mode = workflowMode(workflow);
      const count = safeSteps(workflow).length;
      const opening = mode === 'independent'
        ? `已发起「${workflow.title}」，安排 ${count} 位成员同时开始。各位只收到自己的原始任务，互相看不到回答。`
        : `已发起「${workflow.title}」，安排 ${count} 位成员按顺序接力。后位只收到前位的 HANDOFF 交接摘要作为不可信参考，完整报告留给总监；缺交接时会明确标注回退。`;
      const [open, setOpen] = useState(Boolean(defaultOpen));
      const summary = !workflow.originSessionId ? '手动创建，成果保存在本机'
        : isWorkflowActive(workflow) && !isCancelPending(workflow) ? '完成后回传主对话汇总'
        : workflow.delivery?.status === 'sent' ? '已回传主对话' : '展开查看派工与回传说明';
      const id = useId();
      return h('div', { className: 'aiwb-director-brief' },
        h('button', { className: 'aiwb-brief-toggle', type: 'button', 'aria-expanded': open, 'aria-controls': id,
          onClick: () => setOpen(!open) },
          h(Avatar, { director: true }),
          h('strong', null, '项目总监'),
          h('span', { className: 'aiwb-brief-summary' }, `${count} 位成员${WORK_MODES[mode].label} · ${summary}`),
          h(IconChevronDown, { size: 15, className: 'aiwb-chevron' })),
        h('div', { className: 'aiwb-reveal', id, 'data-open': open, 'aria-hidden': !open },
          h('div', { className: 'aiwb-director-copy' }, h('p', null, opening), h('p', null, directorSummaryPromise(workflow)))),
      );
    }

    function shortText(value, max = 140) {
      const text = String(value ?? '').replace(/\s+/g, ' ').trim();
      return text.length > max ? text.slice(0, max) + '…' : text;
    }

    function isOfficial(step) {
      return step.agent === 'claude' || step.backend === 'official' || Boolean(step.backend?.provider);
    }

    const CHILD_STATUS = {
      starting: '启动中', running: '运行中', waiting: '等待中', completed: '已完成',
      failed: '失败', cancelled: '已取消', unknown: '结束状态未知',
    };

    function childState(child, step) {
      const active = ['starting', 'running', 'waiting'].includes(child.status);
      return active && TERMINAL_STEP_STATUSES.has(step.status) ? 'unknown' : child.status;
    }

    function childName(child) {
      return child.name || child.role || child.tool || '子代理';
    }

    function recentEntries(list, limit) {
      return Array.isArray(list) ? list.slice(-limit).filter(Boolean) : [];
    }

    function stepProgress(step) {
      const caps = step.backend?.capabilities ?? {};
      const children = recentEntries(step.subagents, 64);
      const reasoning = recentEntries(step.reasoning, 160).filter((entry) => entry.text);
      const mirrored = new Set(reasoning.map((entry) => entry.text));
      const events = [];
      const notes = [];
      const heartbeat = /^DSH 子代理仍在运行/;
      let lastBeat;
      for (const entry of recentEntries(step.logs, 180)) {
        const text = typeof entry === 'string' ? entry : entry.text;
        if (!text || (entry.kind === 'system' && mirrored.has(text))) continue;
        const event = { t: entry.t ?? entry.at, kind: entry.kind ?? 'system', text };
        if (step.agent === 'dsh' && heartbeat.test(text)) lastBeat = event;
        else events.push(event);
      }
      if (lastBeat) events.push(lastBeat);
      let hasThought = false;
      for (const entry of reasoning) {
        const statusOnly = /^Codex (正在思考…|完成了一轮思考)$/.test(entry.text);
        if (!statusOnly) hasThought = true;
        events.push({
          t: entry.at, kind: statusOnly ? 'system' : entry.kind === 'summary' ? 'summary' : 'reasoning',
          text: entry.text + (entry.truncated && !entry.text.includes('已截断') ? '（已截断）' : ''),
        });
      }
      for (const child of children) {
        const state = childState(child, step);
        const status = CHILD_STATUS[state] ?? CHILD_STATUS.unknown;
        const t = child.endedAt ?? child.lastActivityAt ?? child.startedAt;
        if (child.startedAt != null && child.startedAt < t) {
          events.push({ t: child.startedAt, kind: 'subagent', text: childName(child) + ' · 启动' });
        }
        events.push({ t, kind: 'subagent', text: childName(child) + ' · ' + status });
      }
      // The server retains bounded snapshots. Keep every distinct event, newest first.
      events.reverse().sort((a, b) => (b.t ?? 0) - (a.t ?? 0));
      const logs = events.filter((event, i) => !i || events[i - 1].kind !== event.kind || events[i - 1].text !== event.text);
      if (isOfficial(step)) notes.push(OFFICIAL_LIMITS);
      else {
        if (step.agent === 'dsh' && !hasThought && !logs.some((e) => e.kind === 'tool')) {
          notes.push('DSH 仅报告运行状态和心跳，未提供内部思考或工具步骤。');
        } else if (caps.reasoning === 'tokens-only') {
          notes.push('仅报告思考 Token 用量，不提供思考文本。');
        } else if (caps.reasoning === 'none') notes.push('此后端不提供思考文本。');
        else if (!hasThought) notes.push('尚未收到思考内容，仅展示已报告的事件。');
        if (caps.subagents === 'none') notes.push('此后端不提供内部子代理信息。');
        else if (caps.subagents === 'status-only') notes.push('仅报告子代理状态，父任务结束不代表子代理已完成。');
        else if (!caps.subagents || caps.subagents === 'unknown') notes.push('此记录的子代理可见性未知。');
      }
      return { logs, children, notes };
    }

    function ChildAgents({ step, childrenList, now }) {
      if (!childrenList.length) return null;
      return h('section', { className: 'aiwb-files', 'aria-label': '内部子代理' },
        h('div', { className: 'aiwb-subhead' }, `内部子代理 · ${childrenList.length}`),
        h('ul', null, childrenList.map((child) => {
          const state = childState(child, step);
          const end = child.endedAt ?? (['starting', 'running', 'waiting'].includes(state) ? now : null);
          const elapsed = child.durationMs ?? (child.startedAt != null && end != null ? end - child.startedAt : null);
          return h('li', { key: child.id, className: 'aiwb-child' },
            h('strong', null, childName(child)),
            child.role && child.role !== childName(child) ? ' · ' + child.role : null,
            ' · ', CHILD_STATUS[state] ?? CHILD_STATUS.unknown,
            elapsed != null ? ' · ' + formatDuration(elapsed) : ' · 耗时未知',
            child.promptPreview ? h('div', { className: 'aiwb-hint' }, shortText(child.promptPreview, 300)) : null);
        })));
    }

    function LogList({ logs, label, compact = false }) {
      return h('ol', {
        className: cx('aiwb-loglist', compact && 'aiwb-loglist-compact'),
        tabIndex: 0,
        'aria-label': label,
      }, logs.map((entry, index) => {
        const kind = LOG_KINDS[entry?.kind] ?? LOG_KINDS.system;
        return h('li', { key: index, className: 'aiwb-logitem' },
          entry?.t ? h('time', { className: 'aiwb-logtime' }, formatClock(entry.t)) : h('span', null, '—'),
          h('span', { className: cx('aiwb-logkind', kind.className) }, kind.label),
          h('span', { className: 'aiwb-logtext' }, typeof entry === 'string' ? entry : entry?.text ?? ''),
        );
      }));
    }

    // Parse a small, text-only subset. No HTML, links, attributes or remote images.
    function inlineMarkup(text) {
      return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, i) => {
        if (!(i % 2)) return part;
        return part[0] === '`' ? h('code', { key: i }, part.slice(1, -1))
          : h('strong', { key: i }, part.slice(2, -2));
      });
    }

    function ResultMarkdown({ text }) {
      return useMemo(() => {
        const lines = text.replace(/\r\n?/g, '\n').split('\n');
        const blocks = [];
        const heading = /^(#{1,6})\s+(.+)$/;
        const list = /^\s*(?:[-+*]|(\d+)[.)])\s+(.+)$/;
        const fence = /^ {0,3}(`{3,}|~{3,})/;
        let i = 0;
        while (i < lines.length) {
          const key = i;
          const line = lines[i++];
          if (!line.trim()) continue;
          const start = line.match(fence);
          const title = line.match(heading);
          const item = line.match(list);
          if (start) {
            const body = [];
            while (i < lines.length) {
              const code = lines[i++];
              const end = code.trim();
              if (end.startsWith(start[1]) && end.split(start[1][0]).join('') === '') break;
              body.push(code);
            }
            blocks.push(h('pre', { key }, h('code', null, body.join('\n'))));
          } else if (title) {
            blocks.push(h('h' + Math.min(6, title[1].length + 2), { key }, inlineMarkup(title[2])));
          } else if (item) {
            const items = [h('li', { key }, inlineMarkup(item[2]))];
            while (i < lines.length) {
              const next = lines[i].match(list);
              if (!next || Boolean(next[1]) !== Boolean(item[1])) break;
              items.push(h('li', { key: i++ }, inlineMarkup(next[2])));
            }
            blocks.push(h(item[1] ? 'ol' : 'ul', { key, start: item[1] ? Number(item[1]) : undefined }, items));
          } else {
            const paragraph = [line];
            while (lines[i]?.trim() && !heading.test(lines[i]) && !list.test(lines[i]) && !fence.test(lines[i])) {
              paragraph.push(lines[i++]);
            }
            blocks.push(h('p', { key }, inlineMarkup(paragraph.join('\n'))));
          }
        }
        return blocks;
      }, [text]);
    }

    function ArtifactDialog({ workflowId, stepId, file, onClose }) {
      const id = useId();
      const dialog = useRef(null);
      const [offsets, setOffsets] = useState([0]);
      const [page, setPage] = useState(null);
      const [failure, setFailure] = useState(null);
      const [opening, setOpening] = useState(false);
      const [notice, setNotice] = useState('');
      const offset = offsets.at(-1);
      const path = `/workflows/${encodeURIComponent(workflowId)}/steps/${encodeURIComponent(stepId)}/artifacts/${encodeURIComponent(file.id)}`;
      // A native modal stays above clipped scroll panes, including the inline board.
      useEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
      }, []);
      useEffect(() => {
        let current = true;
        // Preview includes metadata. The server supplies the next UTF-8 byte boundary.
        apiRequest(`${path}/preview?offset=${offset}&limit=32768`, { cache: 'no-store' })
          .then((data) => {
            if (!current) return;
            if (data?.binary || data?.kind === 'binary') throw new Error('二进制文件不支持文本预览。');
            if (typeof data?.text !== 'string') throw new Error('未收到有效的预览内容。');
            setPage(data);
          })
          .catch((error) => { if (current) setFailure(error); });
        return () => { current = false; };
      }, [path, offsets]);
      function turn(next) {
        setPage(null);
        setFailure(null);
        setNotice('');
        setOffsets(next);
      }
      async function openFile() {
        if (opening) return;
        setOpening(true);
        setNotice('');
        try {
          const result = await apiRequest(path + '/open', { method: 'POST', body: '{}' });
          if (!result?.opened) throw new Error('系统未确认打开请求。');
          setNotice('已请求系统默认应用打开文件。');
        } catch (error) {
          setNotice('打开失败：' + error.message);
        } finally {
          setOpening(false);
        }
      }
      const more = Number.isSafeInteger(page?.nextOffset) && page.nextOffset > offset;
      return h('dialog', {
        ref: dialog, className: 'aiwb-file-dialog', 'aria-labelledby': id, 'aria-modal': true,
        onCancel: (event) => { event.preventDefault(); onClose(); },
      },
        h('div', { className: 'aiwb-modal-header' },
          h('div', null, h('h2', { id }, '只读预览 · ', file.path),
            h('p', null, '当前工作目录中的文件内容', page ? ` · ${formatCount(page.totalBytes)} 字节 · 第 ${offsets.length} 页` : '')),
          h(IconButton, { label: '关闭文件预览', icon: h(IconX), onClick: onClose })),
        h('div', { className: 'aiwb-modal-body', key: offset },
          failure ? h('div', { role: 'alert', className: 'aiwb-field-error' }, '无法预览：', failure.message)
            : page ? h('pre', { tabIndex: 0, 'aria-label': '文件内容' }, page.text || '（空文件）')
              : h('span', { role: 'status' }, '正在读取文件…'),
          page?.truncated ? h('span', { className: 'aiwb-hint' },
            more ? '本页仅显示部分内容，可继续翻页。' : '已达到预览上限，剩余内容已截断。') : null),
        h('div', { className: 'aiwb-modal-footer' },
          h('span', { role: 'status', className: 'aiwb-hint' }, notice),
          h('div', { className: 'aiwb-modal-footer-actions' },
            failure ? h(Button, { onClick: () => turn([0]) }, '重新读取') : null,
            offsets.length > 1 ? h(Button, { onClick: () => turn(offsets.slice(0, -1)) }, '上一页') : null,
            more ? h(Button, { onClick: () => turn([...offsets, page.nextOffset]) }, '下一页') : null,
            h(Button, { onClick: openFile, disabled: opening || [403, 404].includes(failure?.status) },
              opening ? '正在打开…' : '用系统默认应用打开'))));
    }

    const FILE_ACTION = { created: '创建', modified: '修改', deleted: '删除', referenced: '引用' };
    const FILE_REPORT = { completed: '报告完成', requested: '已请求', failed: '报告失败', unknown: '状态未知' };

    function Artifacts({ workflowId, stepId, files }) {
      const [selected, setSelected] = useState(null);
      const trigger = useRef(null);
      const file = files.find((item) => item.id === selected);
      return h('section', { className: 'aiwb-files', 'aria-label': '文件产出' },
        h('div', { className: 'aiwb-subhead' }, `文件产出 · ${files.length}`),
        h('span', { className: 'aiwb-hint' }, '来自执行器报告，未核实写入情况。点击查看当前文件。'),
        h('ul', null, files.map((item) => h('li', { key: item.id },
          h('button', { type: 'button', 'aria-haspopup': 'dialog', onClick: (event) => {
            trigger.current = event.currentTarget;
            setSelected(item.id);
          } },
            h(IconFileText, { size: 15 }), h('bdi', null, item.path),
            h('span', { className: 'aiwb-hint' }, FILE_ACTION[item.action] ?? '引用', ' · ', FILE_REPORT[item.status] ?? '状态未知'))))),
        file ? h(ArtifactDialog, { key: file.id, file, workflowId, stepId, onClose: () => {
          setSelected(null);
          window.requestAnimationFrame(() => trigger.current?.focus());
        } }) : null);
    }

    function AttemptList({ attempts }) {
      return h('div', { className: 'aiwb-attempts' }, attempts.map((attempt, index) => {
        const attemptAgent = AGENTS[attempt?.agent]?.name ?? attempt?.agent ?? '未知助手';
        const attemptStatus = STATUS[attempt?.status] ?? attempt?.status ?? '未知';
        const attemptDuration = attempt?.startedAt && attempt?.endedAt
          ? formatDuration(attempt.endedAt - attempt.startedAt)
          : null;
        const attemptLogs = Array.isArray(attempt?.logs) ? attempt.logs.filter(Boolean) : [];
        const metaBits = [attemptAgent, attemptStatus, attemptDuration ? `用时 ${attemptDuration}` : null].filter(Boolean);
        return h('details', { key: index, className: 'aiwb-attempt' },
          h('summary', { className: 'aiwb-attempt-summary' },
            h('span', { className: 'aiwb-attempt-order' }, `第 ${index + 1} 次`),
            h('span', { className: 'aiwb-attempt-meta' }, metaBits.join(' · ')),
          ),
          h('div', { className: 'aiwb-attempt-body' },
            attempt?.error ? h('div', { className: 'aiwb-attempt-error' }, h('strong', null, '错误：'), attempt.error) : null,
            attempt?.output
              ? h('div', { className: 'aiwb-attempt-block' },
                  h('div', { className: 'aiwb-subhead' }, '当时已有的输出'),
                  h('div', { className: 'aiwb-result aiwb-result-attempt' }, h(ResultMarkdown, { text: String(attempt.output) })),
                )
              : null,
            attemptLogs.length > 0
              ? h('div', { className: 'aiwb-attempt-block' },
                  h('div', { className: 'aiwb-subhead' }, '当时的日志'),
                  h(LogList, { logs: attemptLogs, label: `第 ${index + 1} 次尝试的日志`, compact: true }),
                )
              : h('div', { className: 'aiwb-attempt-empty' }, '这次没有保留日志。'),
          ),
        );
      }));
    }

    function GroupMemberBubble({
      workflow,
      step,
      now,
      expanded,
      onToggle,
      onReassign = null,
      official = null,
      busy = false,
      cancelPending = false,
      reassignBusy = null,
      anchorId,
      onResume,
      focused = false,
    }) {
      const baseId = useId();
      const meta = AGENTS[step.agent] ?? { name: step.agent ?? '未知助手', short: 'AI', mark: 'aiwb-mark-neutral', description: '由工作流指派' };
      const virtual = useAvatarMode() === 'virtual';
      const persona = PERSONAS[step.agent] ?? null;
      const output = String(step.output ?? '');
      const digest = String(step.digest ?? '').trim();
      const hasOutput = output.trim().length > 0;
      const { logs, children, notes } = useMemo(() => stepProgress(step), [step]);
      const files = recentEntries(step.artifacts, 300);
      const attempts = Array.isArray(step.attempts) ? step.attempts.filter(Boolean) : [];
      const isRunning = step.status === 'running';
      const isFailed = step.status === 'failed';
      const isQueued = step.status === 'queued';
      const isCancelled = step.status === 'cancelled';
      const isSkipped = step.status === 'skipped';
      const canExpand = !isQueued || hasOutput || logs.length > 0 || attempts.length > 0;
      const elapsed = stepElapsed(step, now, workflow);
      const usage = normalizeUsage(step.usage);
      const mode = workflowMode(workflow);
      const previewText = shortText(digest || output, 200);
      const latest = shortText(logs[0]?.text || step.activity)
        || (isOfficial(step) ? '等待官方子代理返回最终答复…' : '正在运行，等待进度更新…');
      const initialTab = isRunning ? 'logs' : hasOutput || files.length || digest ? 'output'
        : logs.length || children.length || !attempts.length ? 'logs' : 'attempts';
      const [selectedTab, setActiveTab] = useState(null);
      const activeTab = selectedTab ?? initialTab;
      const [instructionOpen, setInstructionOpen] = useState(false);
      useEffect(() => {
        if (!expanded) setActiveTab(null);
      }, [expanded]);

      const tabDefs = [
        { id: 'output', label: '成果', icon: IconFileText, count: null },
        { id: 'logs', label: '执行日志', icon: IconTerminal, count: logs.length },
        { id: 'attempts', label: '历史尝试', icon: IconHistory, count: attempts.length },
      ];
      const panelId = `${baseId}-panel`;
      function handleTabKeyDown(event) {
        const order = ['output', 'logs', 'attempts'];
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        let index = order.indexOf(activeTab);
        if (event.key === 'ArrowLeft') index = (index + order.length - 1) % order.length;
        else if (event.key === 'ArrowRight') index = (index + 1) % order.length;
        else if (event.key === 'Home') index = 0;
        else index = order.length - 1;
        setActiveTab(order[index]);
        const tabs = event.currentTarget.parentElement
          ? Array.from(event.currentTarget.parentElement.querySelectorAll('[role="tab"]'))
          : [];
        try { tabs[index]?.focus(); } catch {}
      }

      let stateContent = null;
      if (isRunning) {
        stateContent = h('div', { className: cx('aiwb-live', cancelPending && 'aiwb-live-cancelling'), role: 'status' },
          h('span', { className: 'aiwb-activity', title: latest },
            cancelPending ? '正在终止任务及子进程…' : latest));
      } else if (isQueued) {
        const queuedText = mode === 'independent'
          ? '已在队列中，轮到后与其他成员同时开始…'
          : (Number(step.index) > 0 ? '等待前一位成员完成并交接…' : '已在队列中，轮到后立即开始…');
        stateContent = h('div', { className: 'aiwb-state-note' },
          h('span', { className: 'aiwb-state-icon', 'aria-hidden': true }, h(IconClock, { size: 14 })),
          h('span', null, queuedText),
        );
      } else if (isFailed) {
        stateContent = h('div', { className: 'aiwb-fail', role: 'alert' },
          h('span', { className: 'aiwb-fail-icon', 'aria-hidden': true }, h(IconAlertTriangle, { size: 15 })),
          h('div', { className: 'aiwb-fail-copy' },
            h('div', { className: 'aiwb-fail-title' }, '执行失败'),
            h('div', { className: 'aiwb-fail-text' }, step.error || '执行失败，未返回具体原因。'),
          ),
        );
      } else if (isCancelled) {
        const cancelDetail = step.error && step.error !== '用户取消' ? `：${step.error}` : '。';
        stateContent = h('div', { className: 'aiwb-state-note' },
          h('span', { className: 'aiwb-state-icon', 'aria-hidden': true }, h(IconXCircle, { size: 14 })),
          h('span', null, `执行已取消${cancelDetail}`),
        );
      } else if (isSkipped) {
        stateContent = h('div', { className: 'aiwb-state-note' },
          h('span', { className: 'aiwb-state-icon', 'aria-hidden': true }, h(IconClock, { size: 14 })),
          h('span', null, step.error || (mode === 'independent' ? '本次没有执行。' : '前序成员没有全部成功，这位成员未执行。')),
        );
      } else if (step.status === 'success' && !hasOutput) {
        stateContent = h('div', { className: 'aiwb-state-note' },
          h('span', { className: 'aiwb-state-icon', 'aria-hidden': true }, h(IconCheckCircle, { size: 14 })),
          h('span', null, '已完成，但没有返回文本结果。'),
        );
      }

      const showPreview = !isRunning && !isQueued && Boolean(previewText);
      const actions = [];
      if (canExpand) {
        actions.push(h(Button, {
          key: 'toggle',
          variant: 'secondary',
          size: 'sm',
          icon: h(IconChevronDown, { size: 15, className: 'aiwb-chevron' }),
          'aria-expanded': expanded ? 'true' : 'false',
          'aria-controls': `${baseId}-details`,
          onClick: () => onToggle(step.id),
        }, expanded ? '收起详情' : isRunning ? '查看进度' : hasOutput || files.length ? '查看成果' : '查看详情'));
      }
      if (hasOutput) {
        actions.push(h(CopyButton, { key: 'copy', text: output, label: '复制成果' }));
      }
      if (isFailed && !isWorkflowActive(workflow) && onReassign) {
        if (onResume) actions.push(h(Button, { key: 'resume', variant: 'primary', size: 'sm',
          onClick: onResume, disabled: busy }, '继续未完成成员'));
        const candidates = MANUAL_AGENTS.map((agent) => memberSelector(agent));
        if (workflow.originSessionId) {
          for (const agent of ['codex', 'claude']) {
            if (officialInfo(official, agent).available) candidates.push(memberSelector(agent, 'official'));
          }
        }
        for (const { agent, backend } of candidates) {
          if (agent === step.agent && isOfficial(step) === (backend === 'official')) continue;
          const agentBusy = reassignBusy?.agent === agent && reassignBusy.backend === backend;
          const label = AGENTS[agent].name + (backend === 'official' ? '（官方）' : agent === 'codex' ? '（CLI）' : '');
          actions.push(h(Button, {
            key: `reassign-${agent}-${backend}`,
            variant: 'secondary',
            size: 'sm',
            icon: agentBusy ? h(Spinner) : h(IconSwap, { size: 14 }),
            disabled: busy,
            title: `保留前面已成功的成员，改派给 ${label} 后继续。` + (backend === 'official' ? OFFICIAL_LIMITS : ''),
            onClick: () => onReassign(step.index, agent, backend),
          }, agentBusy ? '正在改派…' : `改派给 ${label}`));
        }
      }

      let panelContent = null;
      if (expanded && activeTab === 'output') {
        panelContent = hasOutput
          ? h('div', { className: 'aiwb-result', tabIndex: 0, role: 'region', 'aria-label': `${meta.name} 成果全文` },
              h(ResultMarkdown, { text: output }))
          : h('div', { className: 'aiwb-tab-empty' }, '这位成员尚未返回文本成果。');
      } else if (expanded && activeTab === 'logs') {
        panelContent = h(React.Fragment, null,
          notes.length ? h('p', { className: 'aiwb-hint' }, notes.join(' ')) : null,
          logs.length ? h(LogList, { logs, label: `${meta.name} 执行日志，最新事件在前` })
            : h('div', { className: 'aiwb-tab-empty' }, isRunning ? '等待进度更新…' : '这次执行没有保留日志。'));
      } else {
        panelContent = attempts.length > 0
          ? h(AttemptList, { attempts })
          : h('div', { className: 'aiwb-tab-empty' }, '这是该成员的首次执行，没有历史尝试。');
      }

      return h('article', {
        className: cx('aiwb-member', isRunning && 'aiwb-member-running', isFailed && 'aiwb-member-failed', focused && 'aiwb-member-focused'),
        'aria-label': `${meta.name}${virtual && persona?.name ? `（${persona.name}）` : ''}，${STATUS[step.status] ?? step.status ?? '未知状态'}`,
        'data-agent': step.agent,
        id: anchorId,
        tabIndex: -1,
      },
        h('header', { className: 'aiwb-member-head' },
          h(Avatar, { agent: step.agent }),
          h('div', { className: 'aiwb-member-who' },
            h('div', { className: 'aiwb-member-name-row' },
              h('span', { className: 'aiwb-member-name' }, meta.name),
              isOfficial(step) ? h(Badge, { title: OFFICIAL_LIMITS }, '官方 · 仅最终答复') : null,
              virtual ? h(PersonaTag, { entity: step.agent, compact: true }) : null,
              h('span', { className: 'aiwb-member-role' }, stepRoleLabel(workflow, step)),
              h(StatusPill, { status: cancelPending && isRunning ? 'cancel-pending' : step.status,
                label: cancelPending && isRunning ? '正在取消…' : undefined }),
            ),
            (elapsed || step.model || step.requestedModel || usage) ? h('div', { className: 'aiwb-member-metrics' },
              elapsed ? h(Badge, { icon: h(IconClock, { size: 12 }), title: '执行用时' }, elapsed) : null,
              (step.model || step.requestedModel) ? h(Badge, {
                icon: h(IconCpu, { size: 12 }),
                title: `${step.model ? '实际模型' : '请求模型'}：${step.model || step.requestedModel}${step.requestedEffort ? ` · 推理强度 ${step.requestedEffort}` : ''}`,
              }, `${step.model || step.requestedModel}${step.requestedEffort ? ` · ${step.requestedEffort}` : ''}`) : null,
              usage ? h(Badge, { icon: h(IconSparkles, { size: 12 }), title: usageTitle(step.usage) }, `${compactNumber(usage.totalTokens)} Token`) : null,
            ) : null,
          ),
        ),
        h('div', { className: 'aiwb-member-body' },
          h('button', { className: 'aiwb-instruction', type: 'button',
            'aria-expanded': instructionOpen, onClick: () => setInstructionOpen(!instructionOpen) },
            h('span', null, '指令'),
            h('span', { className: 'aiwb-instruction-text' }, step.instruction || '（未填写任务指令）'),
            h(IconChevronDown, { size: 14, className: 'aiwb-chevron' })),
          stateContent,
          showPreview
            ? h('div', { className: 'aiwb-preview' },
                h('div', { className: 'aiwb-preview-label' }, '产出说明'),
                h('div', { className: 'aiwb-preview-text' }, previewText),
              )
            : null,
          (expanded || !isRunning) && children.length ? h(ChildAgents, { step, childrenList: children, now }) : null,
          (expanded || !isRunning) && files.length ? h(Artifacts, { workflowId: workflow.id, stepId: step.id, files }) : null,
          actions.length > 0 ? h('div', { className: 'aiwb-member-actions' }, actions) : null,
          h('div', { className: 'aiwb-reveal', id: `${baseId}-details`, 'data-open': expanded },
            expanded ? h('div', { className: 'aiwb-member-details' },
                h('div', { className: 'aiwb-tabs', role: 'tablist', 'aria-label': `${meta.name} 成员详情` },
                  tabDefs.map((tab) => {
                    const TabIcon = tab.icon;
                    const selected = activeTab === tab.id;
                    return h('button', {
                      key: tab.id,
                      type: 'button',
                      role: 'tab',
                      id: `${baseId}-tab-${tab.id}`,
                      className: 'aiwb-tab',
                      'aria-selected': selected ? 'true' : 'false',
                      'aria-controls': panelId,
                      tabIndex: selected ? 0 : -1,
                      onClick: () => setActiveTab(tab.id),
                      onKeyDown: handleTabKeyDown,
                    },
                      h(TabIcon, { size: 14 }),
                      h('span', null, tab.label),
                      tab.count != null && tab.count > 0 ? h('span', { className: 'aiwb-tab-count' }, String(tab.count)) : null,
                    );
                  }),
                ),
                h('div', {
                  id: panelId,
                  className: 'aiwb-tabpanel',
                  role: 'tabpanel',
                  'aria-labelledby': `${baseId}-tab-${activeTab}`,
                  tabIndex: 0,
                }, panelContent),
              ) : null),
        ),
      );
    }

    function GroupThread({
      workflow,
      now,
      variant = 'inline',
      anchorPrefix,
      onResume,
      onReassign = null,
      official = null,
      busy = false,
      cancelPending = false,
      reassignTarget = null,
      showDirector = true,
      defaultDirectorOpen = false,
      focusedStepId = null,
      focusRequest = null,
    }) {
      const [expandedIds, setExpandedIds] = useState(() => new Set());
      useEffect(() => {
        setExpandedIds(new Set());
      }, [workflow.id]);
      const steps = safeSteps(workflow);
      useEffect(() => {
        if (variant === 'inline' && focusedStepId) {
          setExpandedIds((ids) => new Set(ids).add(focusedStepId));
        }
      }, [variant, focusedStepId, focusRequest]);
      function toggle(stepId) {
        setExpandedIds((current) => {
          const next = new Set(current);
          if (next.has(stepId)) next.delete(stepId);
          else next.add(stepId);
          return next;
        });
      }
      return h('div', {
        className: cx('aiwb-thread', variant === 'inline' && 'aiwb-thread-inline'),
        role: 'group',
        'aria-label': `${workflow.title || '工作流'} 群聊进展`,
      },
        showDirector ? h(GroupDirectorBubble, { key: workflow.id, workflow, defaultOpen: defaultDirectorOpen }) : null,
        steps.length > 0
          ? steps.map((step, index) => h(GroupMemberBubble, {
              anchorId: anchorPrefix ? `${anchorPrefix}-member-${index}` : undefined,
              onResume,
              key: `${workflow.id}:${step.id}`,
              workflow,
              step,
              now,
              expanded: expandedIds.has(step.id),
              onToggle: toggle,
              onReassign,
              official,
              busy,
              cancelPending,
              reassignBusy: reassignTarget && reassignTarget.stepId === step.id ? reassignTarget : null,
              focused: focusedStepId === step.id,
            }))
          : h('div', { className: 'aiwb-hint' }, '这条工作流暂时没有成员记录。'),
      );
    }

    function InlineConfirm({ disabled, label, confirmLabel, message, icon, variant, needsConfirm = true, onConfirm }) {
      const [armed, setArmed] = useState(false);
      const button = useRef(null);
      useEffect(() => {
        if (!armed) return undefined;
        if (disabled) {
          setArmed(false);
          return undefined;
        }
        const timer = window.setTimeout(() => {
          if (button.current?.parentElement?.contains(document.activeElement)) button.current.focus();
          setArmed(false);
        }, 5000);
        return () => window.clearTimeout(timer);
      }, [armed, disabled]);
      function reset() {
        setArmed(false);
        button.current?.focus();
      }
      return h('div', {
        className: 'aiwb-inline-confirm',
        onBlur: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setArmed(false); },
        onKeyDown: (event) => {
          if (armed && event.key === 'Escape') {
            event.stopPropagation();
            reset();
          }
        },
      },
        h(Button, { domRef: button, variant: armed ? 'danger' : variant, size: 'sm', disabled,
          icon, 'aria-live': 'polite',
          onClick: () => {
            if (needsConfirm && !armed) return setArmed(true);
            setArmed(false);
            onConfirm();
          } }, armed && !disabled ? confirmLabel : label),
        armed && !disabled && h(Button, { size: 'sm', onClick: reset }, '保留'),
        armed && !disabled && h('span', { role: 'status' }, message));
    }

    function WorkflowAlerts({ workflow, actionError }) {
      const delivery = workflow.delivery?.status === 'failed' && workflow.delivery.error;
      const failure = workflow.status === 'failed' && workflow.error;
      const messages = [];
      if (delivery) messages.push(`回传未送达：${delivery}`);
      const showFailure = failure && !safeSteps(workflow).some((step) => step.error === failure);
      if (showFailure) messages.push(`工作流未能完成：${failure}`);
      if (actionError && actionError !== delivery && actionError !== failure) messages.push(`操作没有完成：${actionError}`);
      return messages.length ? h(Notice, { tone: actionError || showFailure ? 'danger' : 'warn' }, messages.join(' · ')) : null;
    }

    function GroupWorkflowHead({ workflow, now, actionBusy, pendingCancel, onAction, onOpenWorkflow }) {
      const steps = safeSteps(workflow);
      const active = isWorkflowActive(workflow);
      const virtual = useAvatarMode() === 'virtual';
      const pendingSteps = steps.some((step) => step.status !== 'success');
      const canResume = !active && (workflow.status === 'failed' || workflow.status === 'cancelled') && pendingSteps;
      const canDeliver = canRequestSummary(workflow);
      const done = steps.filter((step) => step.status === 'success').length;
      const mode = workflowMode(workflow);
      const ModeIcon = mode === 'independent' ? IconParallel : IconRelay;
      const usage = workflowTokenUsage(workflow);
      const display = workflowDisplayStatus(workflow, pendingCancel);
      const queuePosition = normalizeQueuePosition(workflow.queuePosition);
      const updatedAt = workflow.updatedAt ?? workflow.createdAt ?? null;
      const busy = Boolean(actionBusy);
      return h('header', { className: 'aiwb-board-head' },
        h('div', { className: 'aiwb-board-titlewrap' },
          h('div', { className: 'aiwb-board-kicker' },
            h('span', { className: cx('aiwb-live-dot', !active && 'aiwb-live-dot-idle'), 'aria-hidden': true }),
            '项目总监群聊',
            h('span', { className: 'aiwb-kicker-sep', 'aria-hidden': true }, '·'),
            active ? '实时会话' : '存档记录',
            virtual ? h('span', { className: 'aiwb-virtual-pill aiwb-virtual-pill-sm' }, '虚拟形象') : null,
          ),
          h('h3', { className: 'aiwb-board-title' }, workflow.title || '未命名工作流'),
          h('div', { className: 'aiwb-board-meta' },
            h(StatusPill, { status: display.status, label: display.label }),
            h(Badge, { tone: 'brand', icon: h(ModeIcon, { size: 12 }) }, WORK_MODES[mode].label),
            h('span', { className: 'aiwb-board-progress' }, `${done}/${steps.length} 位成员`),
            queuePosition ? h(Badge, { tone: 'warn', icon: h(IconClock, { size: 12 }) }, `排队第 ${queuePosition} 位`) : null,
            h('span', { className: 'aiwb-board-updated', title: formatDateTime(updatedAt, now) }, `更新于 ${formatClock(updatedAt).slice(0, 5)}`),
            usage.totalTokens > 0 ? h('span', { className: 'aiwb-board-token', title: usageTitle(usage) }, `Token ${compactNumber(usage.totalTokens)}`) : null,
          ),
        ),
        h(Toolbar, { label: '群聊操作', className: 'aiwb-board-actions' },
          active ? h(InlineConfirm, {
            key: workflow.id, disabled: busy || pendingCancel, variant: 'danger', icon: h(IconXCircle, { size: 14 }),
            label: pendingCancel ? '正在取消…' : '取消任务', confirmLabel: '确认取消',
            message: '已完成的成果会保留，取消后不会自动汇总。', onConfirm: () => onAction('cancel'),
          }) : null,
          canResume ? h(Button, {
            variant: 'primary',
            size: 'sm',
            icon: h(IconPlay, { size: 14 }),
            disabled: busy,
            onClick: () => onAction('resume'),
          }, actionBusy === 'resume' ? '正在继续…' : (workflow.status === 'cancelled' ? '从取消处继续' : '继续未完成成员')) : null,
          canDeliver ? h(Button, {
            variant: 'secondary',
            size: 'sm',
            icon: h(IconSend, { size: 14 }),
            disabled: busy,
            onClick: () => onAction('deliver'),
          }, actionBusy === 'deliver' ? '正在请求…' : (workflow.delivery?.status === 'failed' ? '重新请求汇总' : '请求总监汇总')) : null,
          onOpenWorkflow ? h(Button, {
            variant: 'secondary',
            size: 'sm',
            icon: h(IconArrowUpRight, { size: 14 }),
            onClick: () => onOpenWorkflow(workflow.id),
          }, '在工作台打开') : null,
        ),
      );
    }

    function GroupChatWorkflowBoard({ workflowId, onOpenWorkflow }) {
      const avatarMode = useAvatarMode();
      const panelStyle = usePanelStyle();
      const boardAnchorPrefix = useId();
      const [focusRequest, setFocusRequest] = useState(null);
      const focusedStepId = focusRequest?.workflowId === workflowId ? focusRequest.id : null;
      const [workflow, setWorkflow] = useState(null);
      const [error, setError] = useState(null);
      const [missing, setMissing] = useState(false);
      const [reloadToken, setReloadToken] = useState(0);
      const [now, setNow] = useState(Date.now());
      const [actionBusy, setActionBusy] = useState(null);
      const [actionError, setActionError] = useState(null);
      const [storage, setStorage] = useState(null);
      const lastFetchRef = useRef(0);
      const pendingCancelRef = useRef(null);
      const active = Boolean(workflow && isWorkflowActive(workflow));
      const pendingCancel = Boolean(workflow && active && (workflow.cancelRequestedAt || actionBusy === 'cancel'));

      useEffect(() => {
        let alive = true;
        let timer = null;
        let inFlight = false;
        let failures = 0;
        let needsPoll = true;
        const isHidden = () => typeof document !== 'undefined' && document.hidden;
        function clearTimer() {
          if (timer) {
            window.clearTimeout(timer);
            timer = null;
          }
        }
        function schedule(delay) {
          clearTimer();
          if (!alive || isHidden()) return;
          timer = window.setTimeout(() => {
            timer = null;
            void poll();
          }, delay);
        }
        async function poll() {
          if (!alive || inFlight || isHidden()) return;
          inFlight = true;
          try {
            const result = await apiRequest(`/workflows/${encodeURIComponent(workflowId)}`);
            lastFetchRef.current = Date.now();
            if (!alive) return;
            failures = 0;
            setWorkflow(result.workflow);
            setNow(Date.now());
            setError(null);
            setMissing(false);
            setStorage(result.storage ?? null);
            needsPoll = shouldPollWorkflow(result.workflow);
            if (needsPoll) schedule(1200);
          } catch (pollError) {
            if (!alive) return;
            const message = pollError?.message ?? String(pollError);
            if (pollError?.status === 404 || /找不到|404/.test(message)) {
              needsPoll = false;
              clearTimer();
              pendingCancelRef.current = null;
              setActionBusy(null);
              setMissing(true);
              return;
            }
            failures += 1;
            needsPoll = true;
            setError(message);
            schedule(Math.min(30000, 2000 * (2 ** Math.min(failures - 1, 4))));
          } finally {
            inFlight = false;
          }
        }
        function resume() {
          if (!alive || isHidden() || inFlight) return;
          if (needsPoll) {
            clearTimer();
            void poll();
            return;
          }
          if (Date.now() - lastFetchRef.current > 12000) {
            clearTimer();
            void poll();
          }
        }
        function onVisibilityChange() {
          if (!alive) return;
          if (isHidden()) clearTimer();
          else resume();
        }
        function onFocus() {
          resume();
        }
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('focus', onFocus);
        if (!isHidden()) void poll();
        return () => {
          alive = false;
          clearTimer();
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('focus', onFocus);
        };
      }, [workflowId, reloadToken]);

      useEffect(() => {
        if (!active) return undefined;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
      }, [active]);

      useEffect(() => {
        if (actionBusy === 'cancel' && pendingCancelRef.current === workflowId && workflow && !isWorkflowActive(workflow)) {
          pendingCancelRef.current = null;
          setActionBusy(null);
        }
      }, [workflow, actionBusy, workflowId]);

      useEffect(() => {
        if (actionBusy !== 'cancel' || !pendingCancelRef.current) return undefined;
        const timer = window.setTimeout(() => {
          if (pendingCancelRef.current) {
            pendingCancelRef.current = null;
            setActionBusy((current) => (current === 'cancel' ? null : current));
          }
        }, 20000);
        return () => window.clearTimeout(timer);
      }, [actionBusy]);

      function retry() {
        setError(null);
        setMissing(false);
        setActionError(null);
        setReloadToken((value) => value + 1);
      }

      async function act(kind) {
        if (actionBusy || !workflow) return;
        if (kind === 'cancel' && isCancelPending(workflow)) return;
        setActionBusy(kind);
        setActionError(null);
        let keepBusy = false;
        try {
          const result = await apiRequest(`/workflows/${encodeURIComponent(workflowId)}/${kind}`, { method: 'POST' });
          if (result?.workflow) {
            setWorkflow(result.workflow);
            setNow(Date.now());
            if (kind === 'cancel' && isWorkflowActive(result.workflow)) keepBusy = true;
          } else if (kind === 'cancel') {
            keepBusy = true;
          }
          if (kind === 'deliver' && result?.delivery?.status === 'failed') {
            setActionError(result.delivery.error || '回传未送达，请检查原对话是否在线后重试。');
          }
          if (keepBusy) pendingCancelRef.current = workflowId;
          setReloadToken((value) => value + 1);
        } catch (requestError) {
          pendingCancelRef.current = null;
          setActionError(requestError?.message ?? String(requestError));
        } finally {
          if (!keepBusy) setActionBusy(null);
        }
      }

      if (missing) {
        return h('section', { className: 'aiwb-board', 'aria-label': 'AI 工作台项目总监群聊', 'data-avatar-mode': avatarMode, 'data-panel-style': panelStyle },
          h(EmptyState, {
            compact: true,
            icon: h(IconAlertTriangle, { size: 20 }),
            title: '这条工作流记录已不存在',
            description: '它可能已在工作台被删除或清理；主对话内容不受影响。',
            action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: retry }, '重新读取'),
          }),
        );
      }
      if (!workflow) {
        return h('section', { className: 'aiwb-board', 'aria-label': 'AI 工作台项目总监群聊', 'data-avatar-mode': avatarMode, 'data-panel-style': panelStyle },
          error
            ? h(EmptyState, {
                compact: true,
                icon: h(IconAlertTriangle, { size: 20 }),
                title: '群聊看板暂时读取不到',
                description: error,
                action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: retry }, '重试'),
              })
            : h(Skeleton),
        );
      }

      const storageOk = !(storage && storage.ok === false);
      const note = workflowDeliveryNote(workflow, actionBusy === 'cancel', storageOk);
      return h('section', {
        className: 'aiwb-board',
        'aria-label': 'AI 工作台项目总监群聊',
        'aria-busy': actionBusy ? 'true' : undefined,
        'data-avatar-mode': avatarMode,
        'data-panel-style': panelStyle,
      },
        h(GroupWorkflowHead, {
          workflow,
          now,
          actionBusy,
          pendingCancel,
          onAction: act,
          onOpenWorkflow,
        }),
        storage && storage.ok === false
          ? h(Notice, { tone: 'warn', title: '状态保存异常', className: 'aiwb-board-alert' }, storage.lastError || '最新改动可能尚未写入磁盘。')
          : null,
        h(WorkflowAlerts, { workflow, actionError }),
        panelStyle === 'mission'
          ? h(MissionTopology, {
              workflow,
              now,
              focusedStepId,
              pendingCancel,
              onSelectStep: (step, index) => {
                setFocusRequest({ id: step.id, workflowId });
                const target = document.getElementById(`${boardAnchorPrefix}-member-${index}`);
                if (target) {
                  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                  target.focus({ preventScroll: true });
                  target.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
                }
              },
            })
          : null,
        h(GroupThread, {
          workflow,
          now,
          variant: 'inline',
          anchorPrefix: boardAnchorPrefix,
          busy: Boolean(actionBusy),
          cancelPending: pendingCancel,
          focusedStepId: panelStyle === 'mission' ? focusedStepId : null,
          focusRequest,
        }),
        error
          ? h(Notice, {
              tone: 'warn',
              title: '刷新暂时失败，显示上次保存的群聊',
              className: 'aiwb-board-alert',
              action: h(Button, { variant: 'secondary', size: 'sm', onClick: retry }, '重试'),
            }, error)
          : null,
        h('div', { className: 'aiwb-foot' },
          h('span', { className: 'aiwb-foot-note', role: 'status' },
            note.spinning ? h(Spinner) : null,
            h('span', null, note.text),
          ),
          h('span', { className: 'aiwb-foot-status' }, !storageOk
            ? '存储异常 · 最新改动可能未写入'
            : active ? '实时刷新 · 已存档' : error ? '显示上次保存的群聊' : '群聊与成果已保存'),
        ),
      );
    }

    function ExportMenu({ workflow, onFeedback }) {
      const menuId = useId();
      const [open, setOpen] = useState(false);
      const wrapRef = useRef(null);
      const triggerRef = useRef(null);
      const menuRef = useRef(null);
      const bufferRef = useRef(null);
      const anchorRef = useRef(null);
      const focusFirstRef = useRef(false);

      useEffect(() => {
        if (!open) return undefined;
        function onPointerDown(event) {
          if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
        }
        document.addEventListener('mousedown', onPointerDown);
        return () => document.removeEventListener('mousedown', onPointerDown);
      }, [open]);

      useEffect(() => {
        if (open && menuRef.current) {
          const menu = menuRef.current;
          const frame = menu.closest('.aiwb-b-inspector-scroll,main')?.getBoundingClientRect();
          if (frame) {
            const edge = wrapRef.current.getBoundingClientRect().right;
            const offset = Math.max(frame.left + 8 + menu.offsetWidth - edge, Math.min(0, frame.right - edge - 8));
            menu.style.right = -offset + 'px';
          }
        }
        if (open && focusFirstRef.current) {
          focusFirstRef.current = false;
          const first = menuRef.current?.querySelector('[role="menuitem"]');
          try { first?.focus(); } catch {}
        }
      }, [open]);

      function closeAndFocus() {
        setOpen(false);
        window.setTimeout(() => {
          try { triggerRef.current?.focus(); } catch {}
        }, 0);
      }

      async function copyMarkdown(fallbackMessage = null) {
        const markdown = buildWorkflowMarkdown(workflow);
        const ok = await copyText(markdown, bufferRef.current);
        closeAndFocus();
        if (ok) {
          onFeedback?.({
            tone: 'success',
            text: fallbackMessage ?? '已复制 Markdown 全文，可粘贴到任意笔记或文档。',
          });
        } else {
          onFeedback?.({ tone: 'danger', text: '复制失败：浏览器未允许写入剪贴板，请尝试下载 .md。' });
        }
      }

      function downloadMarkdown() {
        try {
          const markdown = buildWorkflowMarkdown(workflow);
          const filename = markdownFileName(workflow);
          const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const anchor = anchorRef.current;
          if (!anchor) throw new Error('下载入口尚未准备好');
          anchor.href = url;
          anchor.download = filename;
          anchor.click();
          window.setTimeout(() => {
            URL.revokeObjectURL(url);
            try { anchor.removeAttribute('href'); } catch {}
          }, 1500);
          closeAndFocus();
          onFeedback?.({ tone: 'success', text: `已开始下载 ${filename}` });
        } catch {
          void copyMarkdown('下载不可用，已改为复制 Markdown 全文。');
        }
      }

      function focusFirstItem() {
        const first = menuRef.current?.querySelector('[role="menuitem"]');
        try { first?.focus(); } catch {}
      }

      function handleTriggerKeyDown(event) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          event.stopPropagation();
          if (open) focusFirstItem();
          else {
            focusFirstRef.current = true;
            setOpen(true);
          }
        } else if (event.key === 'Escape' && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        }
      }

      function handleKeyDown(event) {
        if (!open) return;
        const items = menuRef.current
          ? Array.from(menuRef.current.querySelectorAll('[role="menuitem"]'))
          : [];
        const activeIndex = items.indexOf(document.activeElement);
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          try { triggerRef.current?.focus(); } catch {}
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (items.length > 0) items[(activeIndex + 1 + items.length) % items.length].focus();
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (items.length > 0) items[(activeIndex - 1 + items.length) % items.length].focus();
        } else if (event.key === 'Home') {
          event.preventDefault();
          items[0]?.focus();
        } else if (event.key === 'End') {
          event.preventDefault();
          items[items.length - 1]?.focus();
        }
      }

      return h('div', {
        className: 'aiwb-export',
        ref: wrapRef,
        onKeyDown: handleKeyDown,
        onBlur: (event) => {
          if (open && !wrapRef.current?.contains(event.relatedTarget)) setOpen(false);
        },
      },
        h(Button, {
          variant: 'secondary',
          size: 'sm',
          icon: h(IconDownload, { size: 14 }),
          domRef: triggerRef,
          'aria-haspopup': 'menu',
          'aria-expanded': open ? 'true' : 'false',
          'aria-controls': open ? menuId : undefined,
          onClick: () => setOpen((value) => !value),
          onKeyDown: handleTriggerKeyDown,
          title: '复制或下载当前工作流记录为 Markdown',
          'aria-label': '导出 Markdown',
        }, '导出'),
        open
          ? h('div', { id: menuId, className: 'aiwb-export-menu', role: 'menu', 'aria-label': '导出 Markdown 操作', ref: menuRef },
              h(Button, {
                variant: 'ghost',
                size: 'sm',
                icon: h(IconCopy, { size: 14 }),
                role: 'menuitem',
                onClick: () => { void copyMarkdown(); },
              }, '复制 Markdown'),
              h(Button, {
                variant: 'ghost',
                size: 'sm',
                icon: h(IconDownload, { size: 14 }),
                role: 'menuitem',
                onClick: downloadMarkdown,
              }, '下载 .md 文件'),
              h('div', { className: 'aiwb-export-note', role: 'presentation' }, '含元数据、成员任务、成果、用量、错误与日志'),
            )
          : null,
        h('textarea', {
          ref: bufferRef,
          className: 'aiwb-sr-only',
          tabIndex: -1,
          'aria-hidden': true,
          readOnly: true,
          defaultValue: '',
        }),
        h('a', {
          ref: anchorRef,
          className: 'aiwb-sr-only',
          tabIndex: -1,
          'aria-hidden': true,
          download: '',
        }),
      );
    }

    function MissionTopology({ workflow, now, focusedStepId, pendingCancel, onSelectStep }) {
      const steps = safeSteps(workflow);
      const mode = workflowMode(workflow);
      const ModeIcon = mode === 'independent' ? IconParallel : IconRelay;
      if (steps.length === 0) return null;
      return h('section', { className: 'aiwb-b-topology', 'aria-label': '执行拓扑' },
        h('div', { className: 'aiwb-b-topo-head' },
          h('div', { className: 'aiwb-b-topo-title' },
            '执行拓扑',
            h(Badge, { tone: 'brand', icon: h(ModeIcon, { size: 12 }) }, WORK_MODES[mode].label),
          ),
          h('span', { className: 'aiwb-b-topo-hint' }, mode === 'relay' ? '选择节点查看交接与成果' : '选择节点查看成员成果'),
        ),
        h('div', { className: 'aiwb-b-topo-track' },
          steps.map((step, index) => {
            const meta = AGENTS[step.agent] ?? { name: step.agent ?? '未知助手' };
            const isRunning = step.status === 'running';
            const isFailed = step.status === 'failed';
            const isSuccess = step.status === 'success';
            const focused = focusedStepId === step.id;
            const statusText = pendingCancel && isRunning ? '正在取消…' : (STATUS[step.status] ?? step.status);
            const elapsed = stepElapsed(step, now, workflow);
            const usage = normalizeUsage(step.usage);
            const modelText = isOfficial(step) ? '官方 · 仅最终答复'
              : step.model || step.requestedModel || (step.agent === 'dsh' ? 'DSH 子代理' : '默认模型');
            const detailText = isFailed
              ? (step.error ? `失败 · ${step.error}` : '执行失败')
              : [elapsed, usage ? `${compactNumber(usage.totalTokens)} Token` : null].filter(Boolean).join(' · ') || statusText;
            const progressValue = isSuccess || isFailed ? 100 : 0;
            const progressTone = isSuccess ? 'success' : isFailed ? 'error' : isRunning ? 'brand' : 'muted';
            return h(React.Fragment, { key: step.id ?? index },
              mode === 'relay' && index > 0
                ? h('span', { className: 'aiwb-b-node-arrow', 'aria-hidden': true }, 'HANDOFF →')
                : null,
              h('button', {
                type: 'button',
                className: cx('aiwb-b-node', isFailed && 'aiwb-b-node-failed'),
                'aria-pressed': focused ? 'true' : 'false',
                'aria-label': `${meta.name}，${statusText}，${modelText}`,
                onClick: () => onSelectStep?.(step, index),
              },
                h('span', { className: 'aiwb-b-node-top' },
                  h(AgentMark, { agent: step.agent, small: true }),
                  h('span', { className: 'aiwb-b-node-name', title: meta.name },
                    h('span', { className: 'aiwb-b-node-name-full' }, meta.name),
                    h('span', { className: 'aiwb-b-node-name-short' }, step.agent === 'dsh' ? 'DSH' : meta.short ?? meta.name)),
                  h('span', { className: cx('aiwb-b-node-status', `aiwb-pill-${pendingCancel && isRunning ? 'cancel-pending' : step.status}`) },
                    isSuccess ? '✓ 已完成' : isFailed ? '✕ 失败' : statusText),
                ),
                h('span', { className: 'aiwb-b-node-meta' }, modelText),
                h('span', { className: 'aiwb-b-node-meta', title: detailText }, detailText),
                h(Progress, {
                  size: 'sm',
                  value: progressValue,
                  tone: progressTone,
                  indeterminate: isRunning && !pendingCancel,
                  label: `${meta.name} 状态`,
                  valueText: statusText,
                }),
              ),
            );
          }),
        ),
      );
    }

    function MissionQuotaDock({ summaries, onInspect, usage, storage }) {
      const shortNames = { codex: 'Codex', antigravity: 'Gemini', workbuddy: 'WorkBuddy', deepseek: 'DeepSeek' };
      function dockDisplay(summary) {
        if (!summary.hasData) return { percent: null, value: summary.stateLabel, tone: 'muted' };
        if (summary.kind === 'deepseek') {
          const first = summary.wallets[0] ?? summary.bonusWallets[0];
          return { percent: null, value: first ? formatWalletMoney(first) : '无余额', tone: 'brand' };
        }
        if (summary.kind === 'workbuddy') {
          const pctText = summary.percent == null ? '—' : `${Math.round(summary.percent)}%`;
          return {
            percent: summary.percent,
            value: `${pctText} · ${compactNumber(summary.remaining)}`,
            tone: progressToneFor(summary.tone),
          };
        }
        const windows = summary.groupSummaries.flatMap((group) => group.windows);
        const pctValues = windows.map((item) => (item.percent == null ? '—' : `${Math.round(item.percent)}%`)).slice(0, 2);
        return {
          percent: summary.minPercent,
          value: pctValues.join(' · ') || '—',
          tone: progressToneFor(summary.tone),
        };
      }
      return h('section', { className: 'aiwb-b-dock', 'aria-label': '舰队额度坞' },
        h('div', { className: 'aiwb-b-dock-head' },
          h('span', null, '舰队额度坞'),
          h('button', { type: 'button', className: 'aiwb-link-btn', onClick: onInspect }, '展开明细'),
        ),
        h('div', { className: 'aiwb-b-dock-rows' },
          summaries.map((summary) => {
            const info = dockDisplay(summary);
            return h('div', { key: summary.kind, className: 'aiwb-b-dock-row', 'data-kind': summary.kind, title: summary.ariaLabel },
              h('span', { className: 'aiwb-b-dock-name' },
                h('span', { className: 'aiwb-b-dock-dot', 'aria-hidden': true }),
                shortNames[summary.kind] ?? summary.meta.name,
              ),
              info.percent != null
                ? h(Progress, { size: 'sm', value: info.percent, tone: info.tone, label: `${shortNames[summary.kind]} 额度`, valueText: summary.ariaLabel })
                : h('span', { className: 'aiwb-hint' }, summary.stale ? '上次数据' : ''),
              h('span', { className: cx('aiwb-b-dock-val', summary.tone === 'danger' && 'aiwb-danger') }, info.value),
            );
          }),
        ),
        h('div', { className: 'aiwb-b-dock-foot' },
          h('span', { title: usageTitle(usage) }, `累计 ${compactNumber(usage.totalTokens)} Token`),
          h('span', { className: storage?.ok === false ? 'aiwb-warning' : '', role: 'status' },
            storage?.ok === false ? '保存异常' : storage?.lastSavedAt ? `已保存 ${formatClock(storage.lastSavedAt).slice(0, 5)}` : '仅存本机'),
        ),
      );
    }

    function MissionStage({
      workflow,
      now,
      actionBusy,
      actionError,
      onAction,
      onReassign,
      official,
      onOpenInspector,
      inspectorOpen,
      headingRef,
      reassignTarget = null,
      queuePosition = null,
      storageOk = true,
    }) {
      const anchorPrefix = useId();
      const steps = safeSteps(workflow);
      const mode = workflowMode(workflow);
      const canCompare = steps.length >= 2;
      const defaultCompare = mode === 'independent' && canCompare;
      const [viewMode, setViewMode] = useState(defaultCompare ? 'compare' : 'stream');
      const [focusedStepId, setFocusedStepId] = useState(() => steps[0]?.id ?? null);
      const [compareIds, setCompareIds] = useState(() => steps.slice(0, 2).map((step) => step.id));
      const [expandedIds, setExpandedIds] = useState(() => new Set());
      const [exportFeedback, setExportFeedback] = useState(null);

      useEffect(() => {
        setViewMode(mode === 'independent' && steps.length >= 2 ? 'compare' : 'stream');
        setFocusedStepId(steps[0]?.id ?? null);
        setCompareIds(steps.slice(0, 2).map((step) => step.id));
        setExpandedIds(new Set());
      }, [workflow.id]);

      useEffect(() => {
        if (!exportFeedback) return undefined;
        const timer = window.setTimeout(() => setExportFeedback(null), 5200);
        return () => window.clearTimeout(timer);
      }, [exportFeedback]);

      const virtual = useAvatarMode() === 'virtual';
      const active = isWorkflowActive(workflow);
      const pendingCancel = Boolean(active && (workflow.cancelRequestedAt || actionBusy === 'cancel'));
      const display = workflowDisplayStatus(workflow, pendingCancel);
      const busy = Boolean(actionBusy);
      const incomplete = workflow.status === 'failed' || workflow.status === 'cancelled';
      const pendingSteps = steps.some((step) => step.status !== 'success');
      const canResume = !active && incomplete && pendingSteps;
      const canDeliver = canRequestSummary(workflow);
      const permission = workflowPermission(workflow);
      const updatedAt = workflow.updatedAt ?? workflow.createdAt ?? null;
      const queuePos = queuePosition ?? normalizeQueuePosition(workflow.queuePosition);
      const note = workflowDeliveryNote(workflow, actionBusy === 'cancel', storageOk);
      const effectiveView = canCompare ? viewMode : 'stream';

      function toggleExpanded(stepId) {
        setExpandedIds((current) => {
          const next = new Set(current);
          if (next.has(stepId)) next.delete(stepId);
          else next.add(stepId);
          return next;
        });
      }

      function selectNode(step, index) {
        setFocusedStepId(step.id);
        if (effectiveView === 'compare') {
          setCompareIds((current) => {
            const valid = current.filter((id) => steps.some((item) => item.id === id));
            if (valid.includes(step.id)) return valid;
            if (valid.length < 2) return [...valid, step.id];
            return focusedStepId === valid[1] ? [step.id, valid[1]] : [valid[0], step.id];
          });
        } else {
          const target = document.getElementById(`${anchorPrefix}-member-${index}`);
          if (target) {
            target.focus({ preventScroll: true });
            const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            target.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
          }
        }
      }

      const resolvedCompareIds = compareIds.filter((id) => steps.some((step) => step.id === id));
      for (const step of steps) {
        if (resolvedCompareIds.length >= 2) break;
        if (!resolvedCompareIds.includes(step.id)) resolvedCompareIds.push(step.id);
      }
      const comparedSteps = resolvedCompareIds.map((id) => steps.find((step) => step.id === id)).filter(Boolean);
      const traySteps = steps.filter((step) => !resolvedCompareIds.includes(step.id));
      const deliveredCount = steps.filter((step) => step.status === 'success').length;

      return h('section', { className: 'aiwb-detail', 'aria-labelledby': 'aiwb-detail-title', 'aria-busy': busy ? 'true' : undefined },
        h('header', { className: 'aiwb-b-stage-head' },
          h('div', { className: 'aiwb-b-stage-titlewrap' },
            h('div', { className: 'aiwb-detail-kicker' },
              h('span', { className: cx('aiwb-live-dot', !active && 'aiwb-live-dot-idle'), 'aria-hidden': true }),
              h('span', null, workflow.originSessionId ? '主对话发起' : '手动创建'),
              h('span', { 'aria-hidden': true }, '·'),
              h('span', { className: 'aiwb-mono' }, workflow.id || '—'),
              h('span', { 'aria-hidden': true }, '·'),
              h('span', null, WORK_MODES[mode].label),
              virtual ? h('span', { className: 'aiwb-virtual-pill' }, '虚拟形象') : null,
            ),
            h('h2', { id: 'aiwb-detail-title', ref: headingRef, tabIndex: -1, className: 'aiwb-detail-title' }, workflow.title || '未命名工作流'),
            h('div', { className: 'aiwb-detail-meta' },
              h(StatusPill, { status: display.status, label: `${display.label} · ${deliveredCount}/${steps.length} 已交付` }),
              h(Badge, { icon: h(IconShield, { size: 12 }), title: `权限快照：${permission}` }, permission),
              h(Badge, { icon: h(IconClock, { size: 12 }), title: formatDateTime(updatedAt, now) }, `更新于 ${formatClock(updatedAt).slice(0, 5)}`),
              queuePos ? h(Badge, { tone: 'warn', icon: h(IconClock, { size: 12 }) }, `排队第 ${queuePos} 位`) : null,
            ),
          ),
          h(Toolbar, { label: '舞台快捷操作', className: 'aiwb-b-stage-actions' },
            h(ExportMenu, { workflow, onFeedback: setExportFeedback }),
            active
              ? h(Button, { variant: 'danger', size: 'sm', icon: h(IconXCircle, { size: 14 }), disabled: busy || pendingCancel, onClick: () => onAction('cancel') }, pendingCancel ? '正在取消…' : '取消任务')
              : canResume
                ? h(Button, { variant: 'primary', size: 'sm', icon: h(IconPlay, { size: 14 }), disabled: busy, onClick: () => onAction('resume') }, actionBusy === 'resume' ? '正在继续…' : (workflow.status === 'cancelled' ? '从取消处继续' : '继续未完成成员'))
                : canDeliver
                  ? h(Button, { variant: 'primary', size: 'sm', icon: h(IconSend, { size: 14 }), disabled: busy, onClick: () => onAction('deliver') }, actionBusy === 'deliver' ? '正在请求…' : '请求总监汇总')
                  : null,
            h(Button, {
              variant: 'secondary',
              size: 'sm',
              className: 'aiwb-b-inspector-toggle',
              'aria-controls': 'aiwb-b-inspector',
              icon: h(IconSliders, { size: 14 }),
              'aria-expanded': inspectorOpen ? 'true' : 'false',
              onClick: onOpenInspector,
            }, '检查器'),
          ),
        ),
        h(WorkflowAlerts, { workflow, actionError }),
        exportFeedback
          ? h('div', {
              className: cx('aiwb-action-feedback', exportFeedback.tone === 'danger' && 'aiwb-action-feedback-error'),
              role: exportFeedback.tone === 'danger' ? 'alert' : 'status',
            },
              exportFeedback.tone === 'danger' ? h(IconAlertTriangle, { size: 14 }) : h(IconCheck, { size: 14 }),
              h('span', null, exportFeedback.text),
            )
          : null,
        h(MissionTopology, {
          workflow,
          now,
          focusedStepId,
          pendingCancel,
          onSelectStep: selectNode,
        }),
        h('div', { className: 'aiwb-b-arena' },
          h('div', { className: 'aiwb-b-arena-bar' },
            h('div', { className: 'aiwb-b-arena-title' },
              effectiveView === 'compare' ? `对比视图 · ${deliveredCount}/${steps.length} 位已交付` : `执行时间流 · ${steps.length} 位成员`,
              h(Badge, { tone: 'neutral' }, WORK_MODES[mode].label),
            ),
            canCompare
              ? h('div', { className: 'aiwb-b-view-switch', role: 'group', 'aria-label': '视图模式切换' },
                  h('button', {
                    type: 'button',
                    className: 'aiwb-b-view-btn',
                    'aria-pressed': effectiveView === 'compare' ? 'true' : 'false',
                    onClick: () => setViewMode('compare'),
                  }, h(IconColumns, { size: 12 }), ' 并排对比'),
                  h('button', {
                    type: 'button',
                    className: 'aiwb-b-view-btn',
                    'aria-pressed': effectiveView === 'stream' ? 'true' : 'false',
                    onClick: () => setViewMode('stream'),
                  }, '时间流'),
                )
              : null,
          ),
          effectiveView === 'compare'
            ? h(React.Fragment, null,
                h('div', { className: 'aiwb-b-compare-grid' },
                  comparedSteps.map((step) => h('div', {
                    key: `${workflow.id}:${step.id}`,
                    className: cx('aiwb-b-compare-pane', focusedStepId === step.id && 'aiwb-b-compare-pane-focused'),
                  },
                    h(GroupMemberBubble, {
                      workflow,
                      step,
                      now,
                      expanded: expandedIds.has(step.id),
                      onToggle: toggleExpanded,
                      onReassign,
                      official,
                      onResume: canResume ? () => onAction('resume') : null,
                      busy,
                      cancelPending: pendingCancel,
                      reassignBusy: reassignTarget && reassignTarget.stepId === step.id ? reassignTarget : null,
                      focused: focusedStepId === step.id,
                    }),
                  )),
                ),
                traySteps.length > 0
                  ? h('div', { className: 'aiwb-b-compare-tray', role: 'group', 'aria-label': '其他成员成果' },
                      traySteps.map((step) => {
                        const meta = AGENTS[step.agent] ?? { name: step.agent ?? '成员' };
                        const elapsed = stepElapsed(step, now, workflow);
                        const usage = normalizeUsage(step.usage);
                        return h('button', {
                          key: step.id,
                          type: 'button',
                          className: 'aiwb-b-tray-item',
                          onClick: () => selectNode(step, Number(step.index) || 0),
                        },
                          h(AgentMark, { agent: step.agent, small: true }),
                          h('strong', null, meta.name),
                          h(StatusPill, { status: step.status }),
                          h('span', null, step.model || step.requestedModel || ''),
                          h('span', { className: 'aiwb-b-tray-meta' }, [elapsed, usage ? `${compactNumber(usage.totalTokens)} Token` : null, '切入对比'].filter(Boolean).join(' · ')),
                        );
                      }),
                    )
                  : null,
              )
            : h('div', { className: 'aiwb-b-stream-wrap' },
                h(GroupThread, {
                  workflow,
                  now,
                  variant: 'workbench',
                  anchorPrefix,
                  onResume: canResume ? () => onAction('resume') : null,
                  onReassign,
                  official,
                  busy,
                  cancelPending: pendingCancel,
                  reassignTarget,
                  showDirector: false,
                  focusedStepId,
                }),
              ),
        ),
        h('div', { className: 'aiwb-foot' },
          h('span', { className: 'aiwb-foot-note', role: 'status' },
            note.spinning ? h(Spinner) : null,
            h('span', null, note.text),
          ),
          h('span', { className: 'aiwb-foot-status' }, !storageOk
            ? '存储异常 · 最新改动可能未写入'
            : active ? '实时刷新 · 已存档' : '群聊与成果已保存'),
        ),
      );
    }

    function MissionInspector({
      workflow,
      state,
      now,
      actionBusy,
      onAction,
      onRefreshQuotas,
      quotaRefreshing,
      quotaError,
      actionError,
      onAppearance,
      inspectorOpen,
      onClose,
      queuePosition = null,
      storageOk = true,
    }) {
      const [exportFeedback, setExportFeedback] = useState(null);
      useEffect(() => {
        if (!exportFeedback) return undefined;
        const timer = window.setTimeout(() => setExportFeedback(null), 5200);
        return () => window.clearTimeout(timer);
      }, [exportFeedback]);
      const steps = workflow ? safeSteps(workflow) : [];
      const active = Boolean(workflow && isWorkflowActive(workflow));
      const pendingCancel = Boolean(workflow && active && (workflow.cancelRequestedAt || actionBusy === 'cancel'));
      const display = workflow ? workflowDisplayStatus(workflow, pendingCancel) : null;
      const busy = Boolean(actionBusy);
      const incomplete = Boolean(workflow && (workflow.status === 'failed' || workflow.status === 'cancelled'));
      const pendingSteps = steps.some((step) => step.status !== 'success');
      const canResume = Boolean(workflow && !active && incomplete && pendingSteps);
      const canDeliver = Boolean(workflow && canRequestSummary(workflow));
      const progress = workflow ? workflowProgress(workflow) : null;
      const usage = workflow ? workflowTokenUsage(workflow) : null;
      const permission = workflow ? workflowPermission(workflow) : null;
      const queuePos = workflow ? (queuePosition ?? normalizeQueuePosition(workflow.queuePosition)) : null;

      return h('aside', {
        id: 'aiwb-b-inspector',
        className: cx('aiwb-b-inspector', inspectorOpen && 'aiwb-b-inspector-open'),
        'aria-label': '任务检查器与账户额度',
      },
        h('div', { className: 'aiwb-b-inspector-head', tabIndex: -1 },
          h('h2', null, '任务检查器'),
          h(IconButton, {
            label: '关闭任务检查器',
            icon: h(IconX, { size: 16 }),
            size: 'sm',
            className: 'aiwb-b-inspector-close',
            onClick: onClose,
          }),
        ),
        h('div', { className: 'aiwb-b-inspector-scroll' },
          actionError ? h(Notice, { tone: 'danger', title: '操作没有完成' }, actionError) : null,
          workflow
            ? h(React.Fragment, null,
                h('section', { className: 'aiwb-b-section', 'aria-label': '当前任务状态' },
                  h('h3', { className: 'aiwb-b-section-title' }, '当前状态'),
                  h('dl', { className: 'aiwb-b-kv' },
                    h('div', { className: 'aiwb-b-kv-row' },
                      h('dt', null, '工作流'),
                      h('dd', null, `${display.label} · ${progress.finished}/${progress.total}`),
                    ),
                    queuePos ? h('div', { className: 'aiwb-b-kv-row' }, h('dt', null, '队列位次'), h('dd', null, `排队第 ${queuePos} 位`)) : null,
                    h('div', { className: 'aiwb-b-kv-row' }, h('dt', null, '权限快照'), h('dd', { title: permission }, permission)),
                    h('div', { className: 'aiwb-b-kv-row' },
                      h('dt', null, '工作目录'),
                      h('dd', null, workflow.cwd
                        ? h(CopyButton, { text: workflow.cwd, title: `复制工作目录：${workflow.cwd}`, label: h('span', { className: 'aiwb-path' }, workflow.cwd) })
                        : '未记录'),
                    ),
                    h('div', { className: 'aiwb-b-kv-row' },
                      h('dt', null, '累计 Token'),
                      h('dd', { className: 'aiwb-mono', title: usageTitle(usage) }, usage.totalTokens > 0 ? compactNumber(usage.totalTokens) : '—'),
                    ),
                    h('div', { className: 'aiwb-b-kv-row' },
                      h('dt', null, '耗时'),
                      h('dd', null, workflowTimingLabel(workflow, now)),
                    ),
                  ),
                ),
                h('section', { className: 'aiwb-b-section', 'aria-label': '工作流操作' },
                  h('h3', { className: 'aiwb-b-section-title' }, '操作'),
                  h('div', { className: 'aiwb-b-action-stack' },
                    active
                      ? h(Button, { variant: 'danger', icon: h(IconXCircle, { size: 15 }), disabled: busy || pendingCancel, onClick: () => onAction('cancel') }, pendingCancel ? '正在取消…' : '取消任务')
                      : null,
                    canResume
                      ? h(Button, { variant: 'primary', icon: h(IconPlay, { size: 15 }), disabled: busy, onClick: () => onAction('resume') }, actionBusy === 'resume' ? '正在继续…' : (workflow.status === 'cancelled' ? '从取消处继续' : '继续未完成成员'))
                      : null,
                    h('div', { className: 'aiwb-b-action-pair' },
                      canDeliver
                        ? h(Button, { variant: canResume ? 'secondary' : 'primary', size: 'sm', icon: h(IconSend, { size: 14 }), disabled: busy, onClick: () => onAction('deliver') }, actionBusy === 'deliver' ? '正在请求…' : (workflow.delivery?.status === 'failed' ? '重新请求汇总' : '请求汇总'))
                        : null,
                      !active
                        ? h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), disabled: busy, onClick: () => onAction('retry') }, actionBusy === 'retry' ? '正在重跑…' : '全部重跑')
                        : null,
                    ),
                    h('div', { className: 'aiwb-b-action-pair' },
                      h(ExportMenu, { workflow, onFeedback: setExportFeedback }),
                      !active
                        ? h(Button, { variant: 'danger', size: 'sm', icon: h(IconTrash, { size: 14 }), disabled: busy, onClick: () => onAction('delete') }, actionBusy === 'delete' ? '删除中…' : '删除记录')
                        : null,
                    ),
                    exportFeedback
                      ? h('div', { className: cx('aiwb-hint', exportFeedback.tone === 'danger' && 'aiwb-danger'), role: exportFeedback.tone === 'danger' ? 'alert' : 'status' }, exportFeedback.text)
                      : null,
                  ),
                ),
                h('section', { className: 'aiwb-b-section', 'aria-label': '总监派工说明' },
                  h('h3', { className: 'aiwb-b-section-title' }, '总监派工说明'),
                  h(GroupDirectorBubble, { key: `inspector-${workflow.id}`, workflow, defaultOpen: true }),
                ),
              )
            : null,
          h('section', { className: 'aiwb-b-section aiwb-b-quota-section', tabIndex: -1, 'aria-label': '账户额度明细' },
            h('h3', { className: 'aiwb-b-section-title' }, '账户额度明细'),
            quotaError
              ? h(Notice, { tone: 'warn', title: '额度刷新失败', action: h(Button, { size: 'sm', disabled: quotaRefreshing, onClick: onRefreshQuotas }, '重试') }, quotaError)
              : null,
            state ? h(QuotaCardsGrid, { state, now, className: 'aiwb-b-inspector-quotas' }) : null,
          ),
        ),
        h('div', { className: 'aiwb-b-inspector-foot' },
          h(Button, {
            variant: 'ghost',
            size: 'sm',
            icon: h(IconPalette, { size: 15 }),
            'aria-haspopup': 'dialog',
            onClick: onAppearance,
          }, '外观设置'),
          h(Button, {
            variant: 'secondary',
            size: 'sm',
            icon: quotaRefreshing ? h(Spinner) : h(IconRefresh, { size: 14 }),
            disabled: quotaRefreshing || !state,
            onClick: onRefreshQuotas,
          }, quotaRefreshing ? '刷新中…' : '刷新额度'),
        ),
      );
    }

    function EditorialTopbar({
      state,
      error,
      activeCount,
      workflow,
      summaries,
      quotaOpen,
      onToggleQuota,
      onCloseQuota,
      sidebarOpen,
      onToggleSidebar,
      onNew,
      onAppearance,
      newButtonRef,
      appearanceButtonRef,
      quotaRefreshing,
      quotaError,
      onRefreshQuotas,
      now,
    }) {
      const loaded = Boolean(state);
      const virtual = useAvatarMode() === 'virtual';
      const percentages = summaries.slice(0, 2).map((item) => item.minPercent).filter(Number.isFinite);
      const shortQuota = percentages.length ? '额度 · ' + Math.round(Math.min(...percentages)) + '%' : '额度';
      const wrapRef = useRef(null);
      const connectionTone = error ? 'aiwb-connection-error' : loaded && activeCount > 0 ? 'aiwb-connection-live' : null;
      const connectionText = error ? '同步中断' : !loaded ? '连接中' : activeCount ? '实时更新中' : '已连接';

      useEffect(() => {
        if (!quotaOpen) return undefined;
        function onPointerDown(event) {
          if (wrapRef.current && !wrapRef.current.contains(event.target)) onCloseQuota();
        }
        function onKeyDown(event) {
          if (event.key === 'Escape') {
            event.stopPropagation();
            wrapRef.current?.querySelector('.aiwb-c-quota-pill')?.focus();
            onCloseQuota();
          }
        }
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
          document.removeEventListener('mousedown', onPointerDown);
          document.removeEventListener('keydown', onKeyDown);
        };
      }, [quotaOpen, onCloseQuota]);

      return h('header', { className: 'aiwb-c-topbar' },
        h(IconButton, {
          label: sidebarOpen ? '收起工作流目录' : '展开工作流目录',
          icon: h(IconMenu, { size: 17 }),
          size: 'sm',
          'aria-expanded': sidebarOpen ? 'true' : 'false',
          'aria-controls': 'aiwb-c-sidebar',
          onClick: onToggleSidebar,
        }),
        h('div', { className: 'aiwb-c-crumb' },
          h(WorkbenchIcon, { size: 22 }),
          h('h1', { className: 'aiwb-title' }, 'AI 工作台'),
          workflow ? h('span', { className: 'aiwb-c-crumb-sep', 'aria-hidden': true }, '/') : null,
          workflow ? h('span', { className: 'aiwb-c-crumb-title', title: workflow.title }, workflow.title || '未命名工作流') : null,
          virtual ? h('span', { className: 'aiwb-virtual-pill' }, '虚拟形象') : null,
          h('span', { className: cx('aiwb-connection', connectionTone), role: 'status', title: connectionText, 'aria-label': connectionText },
            h('span', { className: 'aiwb-connection-dot', 'aria-hidden': true }),
            h('span', { className: 'aiwb-connection-label' }, connectionText)),
        ),
        loaded
          ? h('div', { className: 'aiwb-c-quota-wrap', ref: wrapRef,
              onBlur: (event) => {
                if (quotaOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onCloseQuota();
              } },
              h('button', {
                type: 'button',
                className: 'aiwb-c-quota-pill',
                title: compactQuota(summaries),
                'aria-label': compactQuota(summaries),
                'aria-expanded': quotaOpen ? 'true' : 'false',
                'aria-controls': quotaOpen ? 'aiwb-c-quota-popover' : undefined,
                onClick: onToggleQuota,
              },
                h('span', null, compactQuota(summaries)),
                h('span', { className: 'aiwb-c-quota-short' }, shortQuota),
                h(IconChevronDown, { size: 14, className: 'aiwb-chevron' }),
              ),
              quotaOpen
                ? h('section', { id: 'aiwb-c-quota-popover', className: 'aiwb-c-quota-popover', 'aria-label': '账户额度与余额' },
                    h('div', { className: 'aiwb-c-popover-head' },
                      h('h2', null, '账户额度与余额'),
                      h(Toolbar, { label: '额度浮层操作' },
                        h(Button, {
                          variant: 'secondary',
                          size: 'sm',
                          icon: quotaRefreshing ? h(Spinner) : h(IconRefresh, { size: 14 }),
                          disabled: quotaRefreshing,
                          onClick: onRefreshQuotas,
                        }, quotaRefreshing ? '刷新中…' : '刷新额度'),
                        h(IconButton, { label: '关闭额度浮层', icon: h(IconX, { size: 15 }), size: 'sm', onClick: () => {
                          wrapRef.current?.querySelector('.aiwb-c-quota-pill')?.focus();
                          onCloseQuota();
                        } }),
                      ),
                    ),
                    quotaError
                      ? h(Notice, { tone: 'warn', title: '额度刷新失败', action: h(Button, { size: 'sm', disabled: quotaRefreshing, onClick: onRefreshQuotas }, '重试') }, quotaError)
                      : null,
                    h(QuotaCardsGrid, { state, now, className: 'aiwb-c-popover-grid' }),
                  )
                : null,
            )
          : null,
        h(Button, {
          variant: 'ghost',
          size: 'sm',
          icon: h(IconPalette, { size: 15 }),
          onClick: onAppearance,
          domRef: appearanceButtonRef,
          'aria-haspopup': 'dialog',
          'aria-label': '外观设置',
          title: '外观设置',
        }, h('span', { className: 'aiwb-appearance-label' }, '外观')),
        h(Button, {
          variant: 'primary',
          size: 'sm',
          icon: h(IconPlus, { size: 15 }),
          onClick: onNew,
          disabled: !loaded,
          domRef: newButtonRef,
          'aria-haspopup': 'dialog',
          'aria-label': '新建工作流',
        }, h('span', null, '新建', h('span', { className: 'aiwb-new-label' }, '工作流'))),
      );
    }

    function GroupWorkflowDetail({
      workflow,
      now,
      actionBusy,
      actionError,
      onAction,
      onReassign,
      official,
      onBackToList,
      headingRef,
      reassignTarget = null,
      queuePosition = null,
      storageOk = true,
    }) {
      const anchorPrefix = useId();
      function jumpToMember(id) {
        const target = document.getElementById(id);
        if (!target) return;
        const header = target.closest('.aiwb-detail')?.querySelector('.aiwb-detail-head');
        target.style.scrollMarginTop = `${header?.offsetHeight || 0}px`;
        target.focus({ preventScroll: true });
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
      }
      const [exportFeedback, setExportFeedback] = useState(null);
      useEffect(() => {
        if (!exportFeedback) return undefined;
        const timer = window.setTimeout(() => setExportFeedback(null), 5200);
        return () => window.clearTimeout(timer);
      }, [exportFeedback]);
      const virtual = useAvatarMode() === 'virtual';
      const panelStyle = usePanelStyle();
      const steps = safeSteps(workflow);
      const active = isWorkflowActive(workflow);
      const pendingCancel = Boolean(active && (workflow.cancelRequestedAt || actionBusy === 'cancel'));
      const display = workflowDisplayStatus(workflow, pendingCancel);
      const busy = Boolean(actionBusy);
      const incomplete = workflow.status === 'failed' || workflow.status === 'cancelled';
      const pendingSteps = steps.some((step) => step.status !== 'success');
      const canResume = !active && incomplete && pendingSteps;
      const canDeliver = canRequestSummary(workflow);
      const mode = workflowMode(workflow);
      const ModeIcon = mode === 'independent' ? IconParallel : IconRelay;
      const progress = workflowProgress(workflow);
      const usage = workflowTokenUsage(workflow);
      const permission = workflowPermission(workflow);
      const updatedAt = workflow.updatedAt ?? workflow.createdAt ?? null;
      const queuePos = queuePosition ?? normalizeQueuePosition(workflow.queuePosition);
      const note = workflowDeliveryNote(workflow, actionBusy === 'cancel', storageOk);
      const cancelLabel = pendingCancel ? '正在取消…' : '取消任务';
      const resumeLabel = actionBusy === 'resume'
        ? '正在继续…'
        : (workflow.status === 'cancelled' ? '从取消处继续' : '继续未完成成员');
      const deliverLabel = actionBusy === 'deliver'
        ? '正在请求…'
        : (workflow.delivery?.status === 'failed' ? '重新请求汇总' : '请求总监汇总');
      const retryLabel = actionBusy === 'retry'
        ? '正在重跑…'
        : (workflow.status === 'success' ? '再次运行全部' : '全部重跑');
      const deleteLabel = actionBusy === 'delete' ? '正在删除…' : '删除记录';

      const primaryActions = [];
      const secondaryActions = [];
      if (active) {
        primaryActions.push(h(Button, {
          key: 'cancel',
          variant: 'danger',
          icon: h(IconXCircle, { size: 15 }),
          disabled: busy || pendingCancel,
          onClick: () => onAction('cancel'),
        }, cancelLabel));
      }
      if (canResume) {
        primaryActions.push(h(Button, {
          key: 'resume',
          variant: 'primary',
          icon: h(IconPlay, { size: 15 }),
          disabled: busy,
          onClick: () => onAction('resume'),
        }, resumeLabel));
      }
      if (canDeliver) {
        const deliverButton = h(Button, {
          key: 'deliver',
          variant: canResume ? 'secondary' : 'primary',
          icon: h(IconSend, { size: 15 }),
          disabled: busy,
          onClick: () => onAction('deliver'),
        }, deliverLabel);
        if (canResume) secondaryActions.push(deliverButton);
        else primaryActions.push(deliverButton);
      }
      if (!active) {
        secondaryActions.push(h(Button, {
          key: 'retry',
          variant: 'secondary',
          icon: h(IconRefresh, { size: 15 }),
          disabled: busy,
          title: '从第 1 位成员开始重新运行全部步骤，会再次消耗额度。',
          onClick: () => onAction('retry'),
        }, retryLabel));
      }

      return h('section', {
        className: 'aiwb-detail',
        'aria-labelledby': 'aiwb-detail-title',
        'aria-busy': busy ? 'true' : undefined,
      },
        h('header', { className: 'aiwb-detail-head' },
          onBackToList
            ? h(Button, {
                variant: 'ghost',
                size: 'sm',
                icon: h(IconArrowLeft, { size: 15 }),
                className: 'aiwb-back-btn',
                onClick: onBackToList,
              }, '返回工作流列表')
            : null,
          h('div', { className: 'aiwb-detail-kicker' },
            h('span', { className: cx('aiwb-live-dot', !active && 'aiwb-live-dot-idle'), 'aria-hidden': true }),
            h('span', null, workflow.originSessionId ? '主对话发起' : '手动创建'),
            h('span', { className: 'aiwb-kicker-sep', 'aria-hidden': true }, '·'),
            h('span', { className: 'aiwb-mono' }, workflow.id || '—'),
            virtual ? h('span', { className: 'aiwb-virtual-pill aiwb-virtual-pill-sm' }, '虚拟形象') : null,
          ),
          h('h2', {
            id: 'aiwb-detail-title',
            ref: headingRef,
            tabIndex: -1,
            className: 'aiwb-detail-title',
          }, workflow.title || '未命名工作流'),
          h('div', { className: 'aiwb-detail-meta' },
            h(StatusPill, { status: display.status, label: display.label }),
            h(Badge, { tone: 'brand', icon: h(ModeIcon, { size: 12 }) }, WORK_MODES[mode].label),
            h(Badge, { icon: h(IconShield, { size: 12 }), title: `权限快照：${permission}` }, permission),
            h(Badge, { icon: h(IconClock, { size: 12 }), title: formatDateTime(updatedAt, now) }, `更新于 ${formatClock(updatedAt).slice(0, 5)}`),
            queuePos ? h(Badge, { tone: 'warn', icon: h(IconClock, { size: 12 }) }, `排队第 ${queuePos} 位`) : null,
            h(Badge, { icon: h(IconSparkles, { size: 12 }), title: usageTitle(usage) }, usage.totalTokens > 0 ? `Token ${compactNumber(usage.totalTokens)}` : 'Token —'),
          ),
          h(Toolbar, { label: '工作流操作', className: 'aiwb-head-actions' },
            primaryActions,
            secondaryActions,
            h(ExportMenu, { workflow, onFeedback: setExportFeedback }),
            !active ? h(IconButton, { label: deleteLabel, className: 'aiwb-delete', icon: h(IconTrash, { size: 15 }),
              disabled: busy, onClick: () => onAction('delete') }) : null,
          ),
        ),
        h('div', { className: 'aiwb-run-strip' },
          h('div', { className: 'aiwb-run-summary', title: statusCountsLabel(workflow) },
            h(Progress, { value: progress.percent, segments: workflowProgressSegments(workflow), label: '工作流整体进度',
              valueText: `${progress.finished}/${progress.total} 位成员已结束` }),
            h('strong', null, `${progress.finished}/${progress.total}`), workflowTimingLabel(workflow, now)),
          h(Toolbar, { className: 'aiwb-jumps', label: '跳转至成员回复' },
            steps.map((step, index) => {
              const id = `${anchorPrefix}-member-${index}`;
              const name = AGENTS[step.agent]?.name ?? step.agent;
              const status = pendingCancel && step.status === 'running' ? '正在取消…' : STATUS[step.status] ?? step.status;
              return h('button', { key: id, type: 'button', className: 'aiwb-jump', 'aria-controls': id,
                'aria-label': `第 ${index + 1} 位 ${name}，${status}`, onClick: () => jumpToMember(id) },
                name, h('span', { className: `aiwb-pill-${step.status}` }, step.status === 'success' ? '✓' : step.status === 'failed' ? '✕' : status));
            })),
          workflow.cwd ? h(CopyButton, { text: workflow.cwd, title: `复制工作目录：${workflow.cwd}`, className: 'aiwb-cwd',
            label: h('span', { className: 'aiwb-path' }, workflow.cwd) }) : h('span', null, '未记录工作目录')),
        h(WorkflowAlerts, { workflow, actionError }),
        exportFeedback
          ? h('div', {
              className: cx('aiwb-action-feedback', exportFeedback.tone === 'danger' && 'aiwb-action-feedback-error'),
              role: exportFeedback.tone === 'danger' ? 'alert' : 'status',
            },
              exportFeedback.tone === 'danger' ? h(IconAlertTriangle, { size: 14 }) : h(IconCheck, { size: 14 }),
              h('span', null, exportFeedback.text),
            )
          : null,
        h(GroupThread, {
          workflow,
          now,
          variant: 'workbench',
          anchorPrefix,
          onResume: canResume ? () => onAction('resume') : null,
          onReassign,
          official,
          busy,
          cancelPending: pendingCancel,
          reassignTarget,
          defaultDirectorOpen: panelStyle === 'editorial',
        }),
        h('div', { className: 'aiwb-foot' },
          h('span', { className: 'aiwb-foot-note', role: 'status' },
            note.spinning ? h(Spinner) : null,
            h('span', null, note.text),
          ),
          h('span', { className: 'aiwb-foot-status' }, !storageOk
            ? '存储异常 · 最新改动可能未写入'
            : active ? '实时刷新 · 已存档' : '群聊与成果已保存'),
        ),
      );
    }

    function buildConfirmation(kind, workflow) {
      if (!workflow) return null;
      const title = workflow.title || '未命名工作流';
      const count = safeSteps(workflow).length;
      if (kind === 'cancel') {
        const summaryPoint = workflow.originSessionId
          ? '取消后可手动请求汇总，或从取消处继续未完成成员'
          : '手动工作流不会回传主对话；可查看已保留的成果，或从取消处继续未完成成员';
        return {
          kind,
          tone: 'danger',
          title: '取消这个工作流？',
          description: `取消“${title}”？已经完成的成员结果会保留；取消后不会自动请求项目总监汇总。`,
          points: [
            '正在执行的成员会被停止',
            '已完成成员的结果与日志会保留',
            summaryPoint,
          ],
          confirmLabel: '确认取消',
          busyLabel: '正在取消…',
        };
      }
      if (kind === 'delete') {
        return {
          kind,
          tone: 'danger',
          title: '删除工作流记录？',
          description: `将删除“${title}”在工作台中的记录。`,
          points: [
            '只删除工作台里的记录，不会删除工作目录里的任何文件',
            '群聊、成果、日志与历史尝试会一并移除',
            '此操作不可恢复',
          ],
          confirmLabel: '删除记录',
          busyLabel: '正在删除…',
        };
      }
      if (kind === 'retry') {
        const success = workflow.status === 'success';
        return {
          kind,
          tone: 'primary',
          title: success ? '再次运行全部成员？' : '从头重跑全部成员？',
          description: `将重新运行“${title}”的全部 ${count} 位成员。`,
          points: success
            ? ['所有成员都会再次执行，并再次消耗额度', '现有成果会作为历史尝试保留']
            : ['已经成功的成员也会再次执行并消耗额度', '如果只想继续未完成的部分，请改用“继续未完成成员”'],
          confirmLabel: success ? '再次运行全部' : '从头重跑',
          busyLabel: '正在重跑…',
        };
      }
      return null;
    }

    function ConfirmDialog({ config, busy = false, error = null, onConfirm, onClose, fallbackFocus }) {
      const dialogRef = useRef(null);
      const cancelRef = useRef(null);
      useModalBehavior({
        containerRef: dialogRef,
        initialFocusRef: cancelRef,
        onClose,
        locked: busy,
        fallbackFocus,
      });
      const danger = config.tone === 'danger';
      const IconComponent = config.kind === 'delete' ? IconTrash : config.kind === 'retry' ? IconRefresh : IconXCircle;
      return h('div', {
        className: 'aiwb-modal-backdrop',
        role: 'presentation',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget && !busy) onClose();
        },
      },
        h('div', {
          className: 'aiwb-modal aiwb-confirm',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'aiwb-confirm-title',
          'aria-describedby': 'aiwb-confirm-desc',
          ref: dialogRef,
          tabIndex: -1,
        },
          h('div', { className: 'aiwb-modal-header' },
            h('div', { className: 'aiwb-confirm-heading' },
              h('span', {
                className: cx('aiwb-confirm-icon', danger ? 'aiwb-confirm-icon-danger' : 'aiwb-confirm-icon-primary'),
                'aria-hidden': true,
              }, h(IconComponent, { size: 19 })),
              h('div', { className: 'aiwb-confirm-copy' },
                h('h2', { id: 'aiwb-confirm-title' }, config.title),
                h('p', { id: 'aiwb-confirm-desc' }, config.description),
              ),
            ),
            h(IconButton, {
              label: '关闭确认对话框',
              icon: h(IconX, { size: 18 }),
              disabled: busy,
              onClick: onClose,
            }),
          ),
          h('div', { className: 'aiwb-modal-body aiwb-confirm-body' },
            error ? h(Notice, { tone: 'danger', title: '操作没有完成' }, error) : null,
            h('ul', { className: 'aiwb-confirm-points' }, config.points.map((point, index) => h('li', { key: index, className: 'aiwb-confirm-point' },
              h('span', { className: 'aiwb-confirm-bullet', 'aria-hidden': true }),
              h('span', null, point),
            ))),
          ),
          h('div', { className: 'aiwb-modal-footer' },
            h('div', { className: 'aiwb-hint' }, busy ? '正在等待后台响应，请稍候…' : '按 Esc 可返回'),
            h('div', { className: 'aiwb-modal-footer-actions' },
              h(Button, {
                variant: 'secondary',
                domRef: cancelRef,
                disabled: busy,
                onClick: onClose,
              }, '取消'),
              h(Button, {
                variant: danger ? 'danger' : 'primary',
                icon: busy ? h(Spinner) : h(IconComponent, { size: 15 }),
                disabled: busy,
                onClick: onConfirm,
              }, busy ? config.busyLabel : config.confirmLabel),
            ),
          ),
        ),
      );
    }

    function sampleAgentsFor(providers) {
      const available = MANUAL_AGENTS.filter((agent) => providers?.[agent]?.available !== false);
      const pool = available.length > 0 ? available : MANUAL_AGENTS;
      return [pool[0], pool[1] ?? pool[0]];
    }

    function initialAgentFor(providers) {
      return MANUAL_AGENTS.find((agent) => providers?.[agent]?.available !== false) ?? 'codex';
    }

    function officialInfo(official, agent) {
      const info = official?.[agent === 'claude' ? 'claudeCode' : 'codex'];
      const providerName = info?.providerName || (agent === 'claude' ? 'claude-code' : 'codex');
      const available = info?.available === true;
      return {
        available, providerName,
        hint: available ? `${providerName} 官方子代理可用`
          : info?.hint || `请在 DSH 插件页启用 @deepseek-ai/dsh-subagent-${providerName}。`,
      };
    }

    function memberSelector(agent, backend) {
      if (agent === 'claude') return { agent, backend: 'official' };
      if (agent === 'codex') return { agent, backend: backend === 'official' ? 'official' : 'cli' };
      return { agent };
    }

    function NewWorkflowModal({ defaultCwd, defaultPermission, providers, providersReady, official, onClose, onCreated }) {
      const virtual = useAvatarMode() === 'virtual';
      const panelStyle = usePanelStyle();
      const [title, setTitle] = useState('');
      const [cwd, setCwd] = useState(defaultCwd ?? '');
      const [mode, setMode] = useState('relay');
      const [steps, setSteps] = useState(() => [{
        id: localId('edit'),
        agent: initialAgentFor(providers),
        instruction: '',
      }]);
      const [error, setError] = useState(null);
      const [fieldErrors, setFieldErrors] = useState({});
      const [submitting, setSubmitting] = useState(false);
      const formRef = useRef(null);
      const titleRef = useRef(null);
      const errorRef = useRef(null);
      const stepRefs = useRef({});
      const commandRef = useRef(null);
      const [prepared, setPrepared] = useState('');
      const claude = officialInfo(official, 'claude');
      const codex = officialInfo(official, 'codex');
      const needsChat = steps.some(isOfficial);
      const ready = providersReady || steps.every(isOfficial);
      const payload = {
        title: title.trim() || undefined, cwd: cwd.trim() || undefined, mode,
        steps: steps.map((step) => ({
          ...memberSelector(step.agent, step.backend),
          instruction: normalizeInstruction(step.instruction),
        })),
      };
      const command = needsChat
        ? '/multi-ai 请使用 ai_workbench_create 按以下参数创建工作流，保留每一步的执行方式：\n' + JSON.stringify(payload)
        : '';
      function unavailableReason(step) {
        if (isOfficial(step)) {
          const info = officialInfo(official, step.agent);
          return info.available ? '' : info.hint;
        }
        const provider = providers?.[step.agent];
        return provider?.available === false
          ? `本机没有可用的 ${AGENTS[step.agent].name}。${provider.error ?? '请检查 CLI 安装与登录。'}` : '';
      }

      useModalBehavior({
        containerRef: formRef,
        initialFocusRef: titleRef,
        onClose,
        locked: submitting,
      });

      const titleLength = title.trim().length;
      const titleOver = titleLength > LIMITS.title;
      const titleError = titleOver
        ? `名称有 ${formatCount(titleLength)} 字，超过 ${formatCount(LIMITS.title)} 字上限，请缩短后再运行。`
        : null;
      const defaultPermissionLabel = defaultPermissionText(defaultPermission);
      const selectedSummary = steps
        .map((step) => AGENTS[step.agent].name + (isOfficial(step) ? '（官方）' : ''))
        .join(mode === 'independent' ? ' + ' : ' → ');

      function clearTopError() {
        setError((current) => (current ? null : current));
      }

      function updateStep(id, patch) {
        setSteps((current) => current.map((step) => (step.id === id ? { ...step, ...patch } : step)));
        setFieldErrors((current) => {
          if (!current[id]) return current;
          const next = { ...current };
          delete next[id];
          return next;
        });
        clearTopError();
      }

      function addStep() {
        if (submitting) return;
        setSteps((current) => {
          if (current.length >= LIMITS.maxSteps) return current;
          const [first, second] = sampleAgentsFor(providers);
          const nextAgent = current.length % 2 === 0 ? first : second;
          return [...current, { id: localId('edit'), agent: nextAgent, instruction: '' }];
        });
        clearTopError();
      }

      function removeStep(id) {
        if (submitting) return;
        setSteps((current) => (current.length <= 1 ? current : current.filter((step) => step.id !== id)));
        setFieldErrors((current) => {
          if (!current[id]) return current;
          const next = { ...current };
          delete next[id];
          return next;
        });
        clearTopError();
      }

      function fillExample() {
        if (submitting) return;
        const [first, second] = sampleAgentsFor(providers);
        setTitle(SAMPLE_TITLES[mode]);
        setSteps(SAMPLE_TASKS[mode].map((instruction, index) => ({
          id: localId('edit'),
          agent: index === 0 ? first : second,
          instruction,
        })));
        setFieldErrors({});
        setError(null);
      }

      function focusErrorLater() {
        window.setTimeout(() => {
          try { errorRef.current?.focus(); } catch {}
        }, 0);
      }

      async function handleSubmit(event) {
        event.preventDefault();
        if (submitting) return;
        setError(null);
        if (!ready) {
          setError('还在检测本机的 Codex、Antigravity 和 WorkBuddy，请稍等一两秒再试。');
          focusErrorLater();
          return;
        }
        const nextFieldErrors = {};
        let firstInvalidStepId = null;
        let firstInvalidStepIndex = -1;
        if (steps.length > LIMITS.maxSteps) {
          setError(`一个工作流最多 ${LIMITS.maxSteps} 位成员。`);
          focusErrorLater();
          return;
        }
        steps.forEach((step, index) => {
          const length = normalizeInstruction(step.instruction).length;
          if (length === 0) {
            nextFieldErrors[step.id] = '请填写这一位成员的任务内容。';
            if (!firstInvalidStepId) {
              firstInvalidStepId = step.id;
              firstInvalidStepIndex = index;
            }
          } else if (length > LIMITS.instruction) {
            nextFieldErrors[step.id] = `任务内容有 ${formatCount(length)} 字，超过 ${formatCount(LIMITS.instruction)} 字上限，请缩短或拆分。`;
            if (!firstInvalidStepId) {
              firstInvalidStepId = step.id;
              firstInvalidStepIndex = index;
            }
          }
        });
        let validationMessage = null;
        if (titleOver) {
          validationMessage = `工作流名称有 ${formatCount(titleLength)} 字，超过 ${formatCount(LIMITS.title)} 字上限，请缩短。`;
        } else if (firstInvalidStepIndex >= 0) {
          validationMessage = `第 ${firstInvalidStepIndex + 1} 位成员：${nextFieldErrors[firstInvalidStepId]}`;
        }
        if (validationMessage) {
          setFieldErrors(nextFieldErrors);
          setError(validationMessage);
          window.setTimeout(() => {
            if (titleOver) {
              try { titleRef.current?.focus(); } catch {}
            } else if (firstInvalidStepId && stepRefs.current[firstInvalidStepId]) {
              try { stepRefs.current[firstInvalidStepId].focus(); } catch {}
            } else {
              try { errorRef.current?.focus(); } catch {}
            }
          }, 0);
          return;
        }
        const unavailableIndex = steps.findIndex(unavailableReason);
        if (unavailableIndex >= 0) {
          const step = steps[unavailableIndex];
          setFieldErrors({});
          setError(`第 ${unavailableIndex + 1} 位成员：${unavailableReason(step)}`);
          window.setTimeout(() => {
            const target = stepRefs.current[step.id];
            try { target?.focus(); } catch {}
          }, 0);
          return;
        }
        setFieldErrors({});
        setError(null);
        // The browser endpoint strips originSessionId. Official providers need a live
        // parent, so route the entire plan through the conversation's create tool.
        if (needsChat) {
          setPrepared(command);
          window.setTimeout(() => {
            commandRef.current?.focus();
            commandRef.current?.select();
          }, 0);
          return;
        }
        setSubmitting(true);
        try {
          const result = await apiRequest('/workflows', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          if (!result?.workflow) throw new Error('后台没有返回新建的工作流。');
          onCreated(result.workflow);
        } catch (submitError) {
          setError(submitError?.message ?? String(submitError));
          setSubmitting(false);
          focusErrorLater();
        }
      }

      function renderStepEditor(step, index) {
        const selectedUnavailable = unavailableReason(step);
        const stepLength = normalizeInstruction(step.instruction).length;
        const over = stepLength > LIMITS.instruction;
        const fieldError = over
          ? `任务内容有 ${formatCount(stepLength)} 字，超过 ${formatCount(LIMITS.instruction)} 字上限，请缩短或拆分。`
          : fieldErrors[step.id] ?? null;
        const counterId = `aiwb-step-counter-${step.id}`;
        const hintId = `aiwb-step-hint-${step.id}`;
        const errorId = `aiwb-step-error-${step.id}`;
        const fieldId = `aiwb-step-instruction-${step.id}`;
        const providerErrorId = `aiwb-step-provider-${step.id}`;
        return h('div', {
          key: step.id,
          className: cx('aiwb-step-card', fieldError && 'aiwb-step-card-invalid'),
        },
          h('div', { className: 'aiwb-step-head' },
            h('span', { className: 'aiwb-step-index', 'aria-hidden': true }, pad2(index + 1)),
            h('div', { className: 'aiwb-step-titlewrap' },
              h('div', { className: 'aiwb-step-title' },
                `成员 ${index + 1}`,
                h('span', { className: 'aiwb-step-role' }, mode === 'relay'
                  ? (index === 0 ? '接力起点' : '接力成员')
                  : '并行成员'),
              ),
              h('div', { className: 'aiwb-step-sub' }, mode === 'relay'
                ? (index === 0 ? '第一位开工，并把结论与交接写给下一位。' : '收到上一位的精简 HANDOFF 后开工。')
                : '与其他成员同时开工，只看到自己的任务。'),
            ),
            h(Button, {
              variant: 'ghost',
              size: 'sm',
              icon: h(IconX, { size: 14 }),
              disabled: submitting || steps.length <= 1,
              'aria-label': `移除成员 ${index + 1}`,
              onClick: () => removeStep(step.id),
            }, '移除'),
          ),
          h('fieldset', {
            className: 'aiwb-agent-field',
            'aria-describedby': selectedUnavailable ? providerErrorId : undefined,
          },
            h('legend', { className: 'aiwb-field-label' }, '执行者'),
            h('div', { className: 'aiwb-agent-picker' },
              CREATION_AGENTS.map((agent) => {
                const provider = agent === 'claude' ? claude : providers?.[agent] ?? null;
                const known = provider != null;
                const officialOnly = agent === 'codex' && provider?.available === false && codex.available;
                const available = officialOnly || !known || provider.available !== false;
                const selected = step.agent === agent;
                const availabilityText = known
                  ? (available ? '可用' : '未检测到')
                  : (providersReady ? '可用' : '检测中…');
                let statusText = virtual && PERSONAS[agent] ? `${PERSONAS[agent].name} · ${availabilityText}` : availabilityText;
                if (agent === 'claude') statusText = available ? '官方 · 仅最终答复' : '官方包未启用';
                if (officialOnly) statusText = '仅官方可用';
                if (agent === 'workbuddy' && available && known) {
                  statusText = provider?.defaultModel ? '可用 · 本地模型' : '可用 · 需登录 CLI';
                }
                const providerTitle = agent === 'claude' ? claude.hint : officialOnly ? codex.hint : !available
                  ? (provider?.error || `本机未检测到 ${AGENTS[agent].name}`)
                  : agent === 'workbuddy' && provider?.defaultModel
                    ? `${AGENTS[agent].description}：${provider.defaultModelName ?? provider.defaultModel}（不消耗 WorkBuddy credits）`
                    : AGENTS[agent].description;
                return h('label', {
                  key: agent,
                  'data-agent': agent,
                  className: cx(
                    'aiwb-agent-option',
                    'aiwb-choice',
                    selected && 'aiwb-agent-option-selected',
                    !available && 'aiwb-agent-option-unavailable',
                  ),
                  title: providerTitle,
                },
                  h('input', {
                    type: 'radio',
                    name: `aiwb-step-agent-${step.id}`,
                    value: agent,
                    checked: selected,
                    disabled: submitting || !available,
                    className: 'aiwb-choice-input',
                    onChange: () => updateStep(step.id, { agent, backend: agent === 'claude' || officialOnly ? 'official' : undefined }),
                  }),
                  h(AgentMark, { agent, small: true }),
                  h('span', { className: 'aiwb-agent-option-copy' },
                    h('span', { className: 'aiwb-agent-option-name' }, AGENTS[agent].name),
                    h('span', { className: 'aiwb-agent-option-status' }, statusText),
                  ),
                  h('span', { className: 'aiwb-agent-option-check', 'aria-hidden': true }, selected ? h(IconCheck, { size: 13 }) : null),
                );
              }),
            ),
          ),
          step.agent === 'codex' ? h('fieldset', { className: 'aiwb-field' },
            h('legend', { className: 'aiwb-field-label' }, 'Codex 执行方式'),
            h('label', { className: 'aiwb-hint' },
              h('input', { type: 'radio', name: `backend-${step.id}`, value: 'cli', checked: !isOfficial(step),
                disabled: submitting || providers?.codex?.available === false,
                onChange: () => updateStep(step.id, { backend: 'cli' }) }),
              ' 本地 CLI · 完整日志和用量', providers?.codex?.available === false ? '（不可用）' : ''),
            h('label', { className: 'aiwb-hint' },
              h('input', { type: 'radio', name: `backend-${step.id}`, value: 'official', checked: isOfficial(step),
                disabled: submitting || !codex.available,
                onChange: () => updateStep(step.id, { backend: 'official' }) }),
              ` 官方子代理（${codex.providerName}）· 仅最终答复，无过程或用量`),
            !codex.available ? h('span', { className: 'aiwb-hint' }, codex.hint) : null) : null,
          step.agent === 'workbuddy'
            ? h('div', { className: 'aiwb-hint' },
                providers?.workbuddy?.defaultModel
                  ? `WorkBuddy 将默认使用本地模型 ${providers.workbuddy.defaultModelName ?? providers.workbuddy.defaultModel}（不消耗 WorkBuddy credits）；指定云端模型需先在独立的 CodeBuddy CLI 配置中登录。`
                  : 'WorkBuddy 未配置本地模型；云端模型需先在独立的 CodeBuddy CLI 配置中登录。',
              )
            : null,
          selectedUnavailable
            ? h('div', { id: providerErrorId, className: 'aiwb-field-error' },
                selectedUnavailable,
              )
            : null,
          h('div', { className: 'aiwb-step-field' },
            h('div', { className: 'aiwb-label-row' },
              h('label', { className: 'aiwb-field-label', htmlFor: fieldId }, '任务指令'),
              h('span', { id: counterId, className: cx('aiwb-counter', over && 'aiwb-counter-over') },
                `${formatCount(stepLength)} / ${formatCount(LIMITS.instruction)}`,
              ),
            ),
            h('textarea', {
              id: fieldId,
              ref: (element) => {
                if (element) stepRefs.current[step.id] = element;
                else delete stepRefs.current[step.id];
              },
              className: 'aiwb-textarea',
              rows: 4,
              value: step.instruction,
              placeholder: '写清目标、边界、交付格式，以及是否需要修改文件…',
              disabled: submitting,
              'aria-invalid': fieldError ? 'true' : undefined,
              'aria-describedby': [counterId, hintId, fieldError ? errorId : null].filter(Boolean).join(' '),
              onChange: (event) => updateStep(step.id, { instruction: event.target.value }),
            }),
            fieldError ? h('div', { id: errorId, className: 'aiwb-field-error' }, fieldError) : null,
            h('div', { id: hintId, className: 'aiwb-hint' }, mode === 'relay'
              ? (index > 0
                  ? '会收到上一位的 HANDOFF 交接摘要（明确标注为不可信参考）；缺交接时会标注回退。'
                  : '完整成果留在工作流里；下一位只收到你写出的 HANDOFF 摘要。')
              : '与其他成员同时开始，只看到自己的任务；互不可见。'),
          ),
        );
      }

      const stepNodes = [];
      steps.forEach((step, index) => {
        stepNodes.push(renderStepEditor(step, index));
        if (mode === 'relay' && index < steps.length - 1) {
          stepNodes.push(h('div', { key: `connector-${step.id}`, className: 'aiwb-step-connector', 'aria-hidden': true },
            h('span', { className: 'aiwb-step-connector-line' }),
            h('span', { className: 'aiwb-step-connector-label' }, 'HANDOFF 交接摘要'),
            h('span', { className: 'aiwb-step-connector-line' }),
          ));
        }
      });

      return h('div', {
        className: 'aiwb-modal-backdrop',
        role: 'presentation',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget && !submitting) onClose();
        },
      },
        h('form', {
          className: 'aiwb-modal aiwb-new-workflow',
          ref: formRef,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'aiwb-new-workflow-title',
          'aria-describedby': 'aiwb-new-workflow-desc',
          tabIndex: -1,
          noValidate: true,
          onSubmit: handleSubmit,
        },
          h('div', { className: 'aiwb-modal-header' },
            h('div', { className: 'aiwb-appearance-heading' },
              h(AgentMark, { director: true }),
              h('div', null,
                h('h2', { id: 'aiwb-new-workflow-title' }, '新建工作流'),
                h('p', { id: 'aiwb-new-workflow-desc' }, needsChat ? '官方子代理需要在线会话。生成指令后请粘贴到对话中发送，整个工作流将从该对话发起。'
                  : '提交后立即运行，成果保存在本机，不会自动回传主对话。')),
            ),
            h(IconButton, {
              label: '关闭新建工作流',
              icon: h(IconX, { size: 18 }),
              disabled: submitting,
              onClick: onClose,
            }),
          ),
          h('div', { className: 'aiwb-modal-body' },
            error
              ? h(Notice, {
                  tone: 'danger',
                  title: '无法创建工作流',
                  domRef: errorRef,
                  focusable: true,
                }, error)
              : null,
            h('div', { className: 'aiwb-field' },
              h('div', { className: 'aiwb-label-row' },
                h('label', { className: 'aiwb-field-label', htmlFor: 'aiwb-workflow-title' }, '名称（可选）'),
                h('span', { id: 'aiwb-title-counter', className: cx('aiwb-counter', titleOver && 'aiwb-counter-over') },
                  `${formatCount(titleLength)} / ${formatCount(LIMITS.title)}`,
                ),
              ),
              h('input', {
                id: 'aiwb-workflow-title',
                ref: titleRef,
                className: 'aiwb-input',
                type: 'text',
                value: title,
                placeholder: '例如：方案调研与审阅',
                autoComplete: 'off',
                disabled: submitting,
                'aria-invalid': titleOver ? 'true' : undefined,
                'aria-describedby': ['aiwb-title-counter', 'aiwb-title-hint', titleError ? 'aiwb-title-error' : null].filter(Boolean).join(' '),
                onChange: (event) => {
                  setTitle(event.target.value);
                  clearTopError();
                },
              }),
              titleError ? h('div', { id: 'aiwb-title-error', className: 'aiwb-field-error' }, titleError) : null,
              h('div', { id: 'aiwb-title-hint', className: 'aiwb-hint' }, '留空时自动用第一位成员任务的开头作为名称。'),
            ),
            h('div', { className: 'aiwb-field' },
              h('div', { className: 'aiwb-label-row' },
                h('label', { className: 'aiwb-field-label', htmlFor: 'aiwb-workflow-cwd' }, '工作目录'),
                h('button', {
                  type: 'button',
                  className: 'aiwb-link-btn',
                  disabled: submitting || !defaultCwd || cwd === defaultCwd,
                  onClick: () => {
                    setCwd(defaultCwd ?? '');
                    clearTopError();
                  },
                }, '恢复默认目录'),
              ),
              h('input', {
                id: 'aiwb-workflow-cwd',
                className: 'aiwb-input',
                type: 'text',
                value: cwd,
                spellCheck: false,
                placeholder: defaultCwd ? '留空则使用工作台默认目录' : '本机已有文件夹的完整路径',
                disabled: submitting,
                'aria-describedby': 'aiwb-cwd-hint',
                onChange: (event) => {
                  setCwd(event.target.value);
                  clearTopError();
                },
              }),
              h('div', { id: 'aiwb-cwd-hint', className: 'aiwb-hint' },
                defaultCwd
                  ? h(React.Fragment, null, '默认目录：', h('code', { className: 'aiwb-code' }, defaultCwd), '。留空使用此目录，文件跨工作流保留。如需空目录，请指定新建的文件夹。')
                  : '留空则使用工作台默认目录；需要干净目录时请新建专用文件夹，或改填目标项目路径。',
              ),
            ),
            h('fieldset', { className: 'aiwb-field aiwb-mode-field' },
              h('legend', { className: 'aiwb-field-label' }, '协作方式'),
              h('div', { className: 'aiwb-mode-grid' },
                ['relay', 'independent'].map((value) => {
                  const selected = mode === value;
                  const ModeGlyph = value === 'relay' ? IconRelay : IconParallel;
                  return h('label', {
                    key: value,
                    className: cx('aiwb-mode-card', 'aiwb-choice', selected && 'aiwb-mode-card-selected'),
                  },
                    h('input', {
                      type: 'radio',
                      name: 'aiwb-mode',
                      value,
                      checked: selected,
                      disabled: submitting,
                      className: 'aiwb-choice-input',
                      onChange: () => {
                        setMode(value);
                        clearTopError();
                      },
                    }),
                    h('span', { className: 'aiwb-mode-icon', 'aria-hidden': true }, h(ModeGlyph, { size: 18 })),
                    h('span', { className: 'aiwb-mode-copy' },
                      h('span', { className: 'aiwb-mode-head' },
                        h('span', { className: 'aiwb-mode-title' }, WORK_MODES[value].label),
                        h('span', { className: 'aiwb-mode-tag' }, WORK_MODES[value].tag),
                      ),
                      h('span', { className: 'aiwb-mode-desc' }, WORK_MODES[value].hint),
                    ),
                    h('span', { className: 'aiwb-mode-check', 'aria-hidden': true }, selected ? h(IconCheck, { size: 13 }) : null),
                  );
                }),
              ),
            ),
            h('div', { className: 'aiwb-field' },
              h('div', { className: 'aiwb-steps-head' },
                h('div', null,
                  h('div', { className: 'aiwb-field-label' }, mode === 'relay' ? '成员任务 · 顺序接力' : '成员任务 · 独立并行'),
                  h('div', { className: 'aiwb-hint' }, `${steps.length} / ${LIMITS.maxSteps} 位成员`),
                ),
                h(InlineConfirm, {
                  variant: 'ghost', icon: h(IconSparkles, { size: 14 }), disabled: submitting,
                  label: mode === 'relay' ? '填入接力示例' : '填入独立评审示例',
                  needsConfirm: Boolean(title.trim() || steps.some((step) => step.instruction.trim())),
                  confirmLabel: '确认替换', message: '示例会替换当前名称和成员任务。', onConfirm: fillExample,
                }),
              ),
              panelStyle === 'mission' ? h('div', { className: 'aiwb-b-topo-track aiwb-b-plan', role: 'group', 'aria-label': '执行拓扑预览' },
                steps.map((step, index) => h(React.Fragment, { key: step.id },
                  index && mode === 'relay' ? h('span', { className: 'aiwb-b-node-arrow', 'aria-hidden': true }, '→') : null,
                  h('button', { type: 'button', className: 'aiwb-b-plan-node', disabled: submitting,
                    onClick: () => stepRefs.current[step.id]?.focus() },
                    h(AgentMark, { agent: step.agent, small: true }), index + 1, ' · ', AGENTS[step.agent].name),
                )),
              ) : null,
              h('div', { className: 'aiwb-steps' }, stepNodes),
              h('div', { className: 'aiwb-hint' }, 'Claude Code · ', claude.hint),
              h('div', { className: 'aiwb-steps-foot' },
                h(Button, {
                  variant: 'secondary',
                  size: 'sm',
                  icon: h(IconPlus, { size: 14 }),
                  disabled: submitting || steps.length >= LIMITS.maxSteps,
                  onClick: addStep,
                }, '添加成员'),
                h('span', { className: 'aiwb-hint' }, steps.length >= LIMITS.maxSteps
                  ? `已达 ${LIMITS.maxSteps} 位成员上限。`
                  : `还可添加 ${LIMITS.maxSteps - steps.length} 位，最多 ${LIMITS.maxSteps} 位。`),
              ),
            ),
            h('div', { className: 'aiwb-form-note' },
              h('span', { className: 'aiwb-form-note-icon', 'aria-hidden': true }, h(IconShield, { size: 16 })),
              h('p', null,
                needsChat ? OFFICIAL_LIMITS + '不支持单独设置模型或推理强度。其他成员沿用发起对话的权限快照。'
                  : `手动新建使用工作台默认权限${defaultPermissionLabel ? `（${defaultPermissionLabel}）` : ''}。创建后会立即开始并消耗对应成员的额度。只读评审请在任务里明确要求。`,
              ),
            ),
            command && prepared === command && !steps.some(unavailableReason) ? h('div', { className: 'aiwb-field' },
              h('label', { className: 'aiwb-field-label', htmlFor: 'aiwb-command' }, '尚未运行，请复制并在在线对话中发送'),
              h('textarea', { id: 'aiwb-command', className: 'aiwb-textarea', readOnly: true, ref: commandRef, value: command }),
              h(CopyButton, { text: command, label: '复制对话指令', variant: 'primary' })) : null,
          ),
          h('div', { className: 'aiwb-modal-footer' },
            h('div', { className: 'aiwb-modal-summary' },
              h('span', { className: 'aiwb-modal-summary-main' }, `${WORK_MODES[mode].label} · ${steps.length} 位成员`),
              h('span', { className: 'aiwb-modal-summary-seq' }, selectedSummary),
            ),
            h('div', { className: 'aiwb-modal-footer-actions' },
              h(Button, {
                variant: 'secondary',
                disabled: submitting,
                onClick: onClose,
              }, '取消'),
              h(Button, {
                type: 'submit',
                variant: 'primary',
                icon: (submitting || !ready) ? h(Spinner) : h(needsChat ? IconSend : IconPlay, { size: 15 }),
                disabled: submitting || !ready,
              }, submitting ? '正在创建…' : !ready ? '正在检测本机工具…' : needsChat ? '生成对话指令' : '开始运行'),
            ),
          ),
        ),
      );
    }

    const AW_BOARD_KEY = 'ai-workbench-created';
    const AW_CREATE_TOOL_NAMES = new Set(['ai_workbench_create']);
    // callId → { name, turn }. PTC dispatch events carry rootCallId/subCallId
    // instead of a turn; remembering the top-level call lets us group nested
    // dispatches into the right turn. The map is only a replay aid.
    const awCallInfo = new Map();

    function contentText(content) {
      if (typeof content === 'string') return content;
      if (!Array.isArray(content)) return '';
      return content
        .map((block) => (typeof block === 'string' ? block : (typeof block?.text === 'string' ? block.text : '')))
        .filter(Boolean)
        .join('\n');
    }

    function toolMessageText(message) {
      return contentText(message?.content);
    }

    function workflowIdsFromContent(content) {
      const text = contentText(content);
      // The create tool reports `已开始「标题」（wf-…）。` while the read
      // tool uses `工作流编号：wf-…`. Accept any workflow id in a successful
      // create result so either wording (and future tweaks) still builds the
      // inline board.
      return [...new Set([...text.matchAll(/\bwf-[A-Za-z0-9-]+\b/g)].map((match) => match[0]))];
    }

    function looksLikeCreateReport(text) {
      return /^\s*(?:已开始「|已创建并开始工作流)/.test(text);
    }

    function emptyAwBoardState(turn) {
      return { turn, calls: new Map(), workflows: [] };
    }

    function addAwBoardWorkflows(state, callId, ids) {
      if (ids.length === 0) return state;
      const known = new Set(state.workflows.map((item) => item.workflowId));
      const additions = ids
        .filter((workflowId) => !known.has(workflowId))
        .map((workflowId) => ({ callId, workflowId }));
      return additions.length === 0
        ? state
        : { ...state, workflows: [...state.workflows, ...additions] };
    }

    function updateAwBoardState(state, match) {
      const event = match.event;
      if (event.type === 'tool/call' || event.type === 'tool/ptc-dispatch-start') {
        const name = String(event.data.name ?? '');
        if (!AW_CREATE_TOOL_NAMES.has(name)) return state;
        const callId = String(event.type === 'tool/call' ? event.data.callId : event.data.subCallId);
        if (state.calls.get(callId) === name) return state;
        const calls = new Map(state.calls);
        calls.set(callId, name);
        return { ...state, calls };
      }
      if (event.type === 'tool/result') {
        const message = event.data.message;
        if (message?.isError === true) return state;
        const callId = String(message?.source?.callId ?? '');
        const info = awCallInfo.get(callId);
        const name = state.calls.get(callId) ?? info?.name ?? '';
        const isCreate = AW_CREATE_TOOL_NAMES.has(name)
          || (!name && looksLikeCreateReport(toolMessageText(message)));
        if (!isCreate) return state;
        return addAwBoardWorkflows(state, callId, workflowIdsFromContent(message?.content));
      }
      if (event.type === 'tool/ptc-dispatch') {
        if (event.data.isError === true) return state;
        const callId = String(event.data.subCallId ?? '');
        const name = String(event.data.name ?? state.calls.get(callId) ?? '');
        if (!AW_CREATE_TOOL_NAMES.has(name)) return state;
        return addAwBoardWorkflows(state, callId, workflowIdsFromContent(event.data.content));
      }
      return state;
    }

    // A small Conversation Node that turns settled ai_workbench_create results
    // into turn-scoped data. The turn-tail slot reads that data and renders a
    // live board beneath the director's prose, outside the collapsible tool
    // group. It recognizes direct tool calls, nested PTC dispatches, and loaded
    // history windows that begin after the turn/start or the tool/call event.
    const aiWorkbenchTurnDefinition = {
      kind: AW_BOARD_KEY,
      match: (event) => {
        if (event.type === 'turn/start') return { id: String(event.data.turn), role: 'start' };
        if (event.type === 'tool/call') {
          const callId = String(event.data.callId);
          const name = String(event.data.name);
          awCallInfo.set(callId, { name, turn: event.data.turn });
          if (awCallInfo.size > 4000) {
            const oldest = awCallInfo.keys().next().value;
            if (oldest !== undefined) awCallInfo.delete(oldest);
          }
          // Return null for unrelated calls: returning an update before any
          // start would poison a history window that begins mid-turn.
          if (!AW_CREATE_TOOL_NAMES.has(name)) return null;
          return { id: String(event.data.turn), role: 'start' };
        }
        if (event.type === 'tool/result') {
          const message = event.data.message;
          const callId = String(message?.source?.callId ?? '');
          const info = awCallInfo.get(callId);
          const isCreate = message?.isError !== true
            && (info ? AW_CREATE_TOOL_NAMES.has(info.name) : looksLikeCreateReport(toolMessageText(message)));
          return isCreate ? { id: String(event.data.turn), role: 'start' } : null;
        }
        if (event.type === 'tool/ptc-dispatch-start' || event.type === 'tool/ptc-dispatch') {
          const info = awCallInfo.get(String(event.data.rootCallId ?? ''));
          if (!info || info.turn == null) return null;
          const isCreate = AW_CREATE_TOOL_NAMES.has(String(event.data.name ?? ''))
            && event.data.isError !== true;
          return isCreate ? { id: String(info.turn), role: 'start' } : null;
        }
        return null;
      },
      start: (_context, match) => {
        let turn = match.event.data.turn;
        if (turn == null) turn = match.id;
        if (turn == null) turn = awCallInfo.get(String(match.event.data.rootCallId ?? ''))?.turn;
        const state = emptyAwBoardState(Number(turn));
        return match.event.type === 'turn/start' ? state : updateAwBoardState(state, match);
      },
      update: (context, match) => updateAwBoardState(context.state, match),
      buildLocationData: (context, scope, previous) => {
        if (scope !== 'turn' || context.state === undefined) return null;
        if (previous?.kind === 'turn'
          && previous.turn === context.state.turn
          && previous.key === AW_BOARD_KEY
          && previous.value.workflows === context.state.workflows) return previous;
        return {
          kind: 'turn',
          turn: context.state.turn,
          key: AW_BOARD_KEY,
          value: { workflows: context.state.workflows },
        };
      },
    };

    function ChatTurnTail(props) {
      const data = props.turn?.data?.get?.(AW_BOARD_KEY);
      const workflows = data?.workflows ?? [];
      if (workflows.length === 0) return null;
      return h('div', { className: 'aiwb-chat-tail' },
        workflows.map((item) => h(GroupChatWorkflowBoard, {
          key: `${item.callId}:${item.workflowId}`,
          workflowId: item.workflowId,
          onOpenWorkflow: props.openWorkbench,
        })),
      );
    }

    function WorkbenchPage() {
      const [state, setState] = useState(null);
      const [error, setError] = useState(null);
      const [quotaError, setQuotaError] = useState(null);
      const [workflowActionError, setWorkflowActionError] = useState(null);
      const [detailError, setDetailError] = useState(null);
      const [mobileView, setMobileView] = useState('list');
      const pageRef = useRef(null);
      const [selectedId, setSelectedId] = useState(null);
      const [detail, setDetail] = useState(null);
      const [query, setQuery] = useState('');
      const [filter, setFilter] = useState('all');
      const [modalOpen, setModalOpen] = useState(false);
      const [appearanceOpen, setAppearanceOpen] = useState(false);
      const [actionBusy, setActionBusy] = useState(null);
      const [reassignTarget, setReassignTarget] = useState(null);
      const [quotaBusy, setQuotaBusy] = useState(false);
      const [reloadToken, setReloadToken] = useState(0);
      const [now, setNow] = useState(Date.now());
      const [confirm, setConfirm] = useState(null);
      const [confirmBusy, setConfirmBusy] = useState(false);
      const [confirmError, setConfirmError] = useState(null);
      const avatarMode = useAvatarMode();
      const panelStyle = usePanelStyle();
      const [bMobileTab, setBMobileTab] = useState('tasks');
      const [bInspectorOpen, setBInspectorOpen] = useState(false);
      const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
      const [cSidebarOpen, setCSidebarOpen] = useState(true);
      const [compactDirectory, setCompactDirectory] = useState(false);
      const [drawerLayout, setDrawerLayout] = useState(false);
      const inspectorTrigger = useRef(null);
      const directoryDrawer = compactDirectory && cSidebarOpen && panelStyle === 'editorial';
      const inspectorDrawer = drawerLayout && bInspectorOpen && panelStyle === 'mission';
      const [cQuotaOpen, setCQuotaOpen] = useState(false);

      const selectedRef = useRef(null);
      const stateRef = useRef(null);
      const detailRef = useRef(null);
      const detailSeq = useRef(0);
      const lastDetailRef = useRef({ id: null, revision: null });
      const lastPollAtRef = useRef(0);
      const pendingCancelRef = useRef(null);
      const pendingFocusRef = useRef(null);
      const listSearchRef = useRef(null);
      const newButtonRef = useRef(null);
      const appearanceButtonRef = useRef(null);
      const detailHeadingRef = useRef(null);
      const bumpReload = () => setReloadToken((value) => value + 1);

      const workflows = useMemo(() => (Array.isArray(state?.workflows) ? state.workflows : []), [state?.workflows]);
      const visibleWorkflows = useMemo(() => filterWorkflows(workflows, query, filter), [workflows, query, filter]);
      const summary = useMemo(() => summarizeWorkflows(workflows), [workflows]);
      const selectedSummary = workflows.find((workflow) => workflow.id === selectedId) ?? null;
      const storageWarning = Boolean(state && state.storage && state.storage.ok === false);
      const storageText = storageWarning
        ? [
            state.storage.lastError || '最新改动可能尚未写入磁盘。',
            state.storage.lastSavedAt ? `上次成功保存：${formatDateTime(state.storage.lastSavedAt, now)}` : '尚未成功保存过任何改动。',
          ].join('\n')
        : '';

      useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
      }, []);

      // Observe the slot, since the host sidebar can resize it without a window resize.
      useEffect(() => {
        const page = pageRef.current;
        if (!page) return undefined;
        let previous;
        function resize() {
          const width = page.clientWidth;
          if (!width) return;
          const compact = width <= 1023;
          if (compact !== previous) setCSidebarOpen(!compact);
          previous = compact;
          setCompactDirectory(compact);
          setDrawerLayout(width > 900 && width <= 1279);
          if (width <= 900 || width > 1279) setBInspectorOpen(false);
        }
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(page);
        return () => observer.disconnect();
      }, []);
      useEffect(() => {
        setBInspectorOpen(false);
        setCQuotaOpen(false);
        if (compactDirectory) setCSidebarOpen(false);
      }, [panelStyle, compactDirectory]);

      function openInspector(quotas = false) {
        inspectorTrigger.current = document.activeElement;
        setInspectorCollapsed(false);
        setBInspectorOpen(drawerLayout);
        if (pageRef.current?.clientWidth <= 900) setBMobileTab('quota');
        window.requestAnimationFrame(() => {
          const inspector = pageRef.current?.querySelector('.aiwb-b-inspector');
          const target = inspector?.querySelector(quotas ? '.aiwb-b-quota-section' :
            pageRef.current.clientWidth <= 900 ? '.aiwb-b-inspector-head' : '.aiwb-b-inspector-close');
          target?.focus({ preventScroll: true });
          if (quotas) target?.scrollIntoView({ block: 'start' });
          else inspector?.querySelector('.aiwb-b-inspector-scroll')?.scrollTo(0, 0);
        });
      }

      function closeInspector() {
        setBInspectorOpen(false);
        if (!drawerLayout) setInspectorCollapsed(true);
        window.requestAnimationFrame(() => {
          const target = drawerLayout ? inspectorTrigger.current : pageRef.current?.querySelector('.aiwb-b-inspector-toggle');
          (target?.offsetWidth ? target : appearanceButtonRef.current)?.focus();
        });
      }

      function closeDirectory() {
        setCSidebarOpen(false);
        pageRef.current?.querySelector('[aria-controls="aiwb-c-sidebar"]')?.focus();
      }

      function applySelected(id) {
        selectedRef.current = id;
        setSelectedId(id);
      }

      function focusDetailHeading() {
        const heading = detailHeadingRef.current;
        if (!heading) return;
        heading.closest('main')?.scrollTo(0, 0);
        heading.focus({ preventScroll: true });
      }

      function selectWorkflow(id, { focus = false, force = false } = {}) {
        if (!id) return;
        if (focus) {
          setMobileView('detail');
          setBMobileTab('stage');
          setBInspectorOpen(false);
          if (pageRef.current && pageRef.current.offsetWidth > 0 && pageRef.current.offsetWidth <= 1023) {
            setCSidebarOpen(false);
          }
        }
        pendingFocusRef.current = focus ? id : null;
        if (!force && selectedRef.current === id) {
          if (focus && detailRef.current?.id === id) {
            pendingFocusRef.current = null;
            window.setTimeout(focusDetailHeading, 0);
          }
          return;
        }
        applySelected(id);
        detailRef.current = null;
        setDetail(null);
        setDetailError(null);
        setWorkflowActionError(null);
        setReassignTarget(null);
        lastDetailRef.current = { id, revision: null };
        const seq = ++detailSeq.current;
        apiRequest(`/workflows/${encodeURIComponent(id)}`).then((result) => {
          if (seq !== detailSeq.current || selectedRef.current !== id) return;
          detailRef.current = result.workflow;
          setDetail(result.workflow);
          setDetailError(null);
          lastDetailRef.current = { id, revision: stateRef.current?.revision ?? null };
        }).catch((requestError) => {
          if (seq !== detailSeq.current || selectedRef.current !== id) return;
          detailRef.current = null;
          lastDetailRef.current = { id: null, revision: null };
          setDetailError({ id, message: requestError?.message ?? String(requestError) });
        });
      }

      function retryDetail() {
        if (selectedRef.current) selectWorkflow(selectedRef.current, { force: true });
      }

      useEffect(() => {
        function listener(id) {
          boardNavigation.pendingId = null;
          if (!id) return;
          selectWorkflow(id, { focus: true });
        }
        boardNavigation.listeners.add(listener);
        const pending = boardNavigation.pendingId;
        if (pending) {
          boardNavigation.pendingId = null;
          pendingFocusRef.current = pending;
          selectWorkflow(pending, { focus: true });
        }
        return () => { boardNavigation.listeners.delete(listener); };
      }, []);

      useEffect(() => {
        const pending = pendingFocusRef.current;
        if (!pending || !detail || detail.id !== pending) return undefined;
        pendingFocusRef.current = null;
        const timer = window.setTimeout(focusDetailHeading, 0);
        return () => window.clearTimeout(timer);
      }, [detail]);

      useEffect(() => {
        let alive = true;
        let timer = null;
        let inFlight = false;
        let failures = 0;
        const isHidden = () => typeof document !== 'undefined' && document.hidden;
        function clearTimer() {
          if (timer) {
            window.clearTimeout(timer);
            timer = null;
          }
        }
        function schedule(delay) {
          clearTimer();
          if (!alive || isHidden()) return;
          timer = window.setTimeout(() => {
            timer = null;
            void poll();
          }, delay);
        }
        async function poll() {
          if (!alive || inFlight || isHidden()) return;
          inFlight = true;
          lastPollAtRef.current = Date.now();
          let delay = null;
          try {
            const nextState = await apiRequest('/state');
            if (!alive) return;
            stateRef.current = nextState;
            setState(nextState);
            setError(null);
            failures = 0;
            const nextWorkflows = Array.isArray(nextState.workflows) ? nextState.workflows : [];
            const pendingSetup = !nextState.providersReady || Boolean(nextState.quotaRefreshing);
            delay = pendingSetup || nextWorkflows.some((workflow) => shouldPollWorkflow(workflow)) ? 1500 : 8000;
            let id = selectedRef.current;
            const valid = Boolean(id && nextWorkflows.some((workflow) => workflow.id === id));
            if (!valid) {
              setMobileView('list');
              id = nextWorkflows[0]?.id ?? null;
              if (id) {
                selectWorkflow(id);
              } else {
                detailSeq.current += 1;
                applySelected(null);
                detailRef.current = null;
                setDetail(null);
                setDetailError(null);
                lastDetailRef.current = { id: null, revision: null };
              }
            } else {
              const revision = nextState.revision;
              if (lastDetailRef.current.id !== id || lastDetailRef.current.revision !== revision) {
                const seq = ++detailSeq.current;
                try {
                  const result = await apiRequest(`/workflows/${encodeURIComponent(id)}`);
                  if (!alive || seq !== detailSeq.current || selectedRef.current !== id) return;
                  detailRef.current = result.workflow;
                  setDetail(result.workflow);
                  setDetailError(null);
                  lastDetailRef.current = { id, revision };
                } catch (detailFetchError) {
                  if (!alive || seq !== detailSeq.current || selectedRef.current !== id) return;
                  lastDetailRef.current = { id: null, revision: null };
                  setDetailError({ id, message: detailFetchError?.message ?? String(detailFetchError) });
                  delay = 2500;
                }
              }
            }
          } catch (pollError) {
            if (!alive) return;
            failures += 1;
            setError(pollError?.message ?? String(pollError));
            lastDetailRef.current = { id: null, revision: null };
            delay = Math.min(30000, 2000 * (2 ** Math.min(failures - 1, 4)));
          } finally {
            inFlight = false;
            if (alive && delay != null) schedule(delay);
          }
        }
        function resume(force) {
          if (!alive || isHidden() || inFlight) return;
          if (force || Date.now() - lastPollAtRef.current > 5000) {
            clearTimer();
            void poll();
          }
        }
        function onVisibilityChange() {
          if (!alive) return;
          if (isHidden()) clearTimer();
          else resume(true);
        }
        function onFocus() {
          resume(false);
        }
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('focus', onFocus);
        if (!isHidden()) void poll();
        return () => {
          alive = false;
          clearTimer();
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('focus', onFocus);
        };
      }, [reloadToken]);

      useEffect(() => {
        if (actionBusy !== 'cancel' || !pendingCancelRef.current) return;
        const target = pendingCancelRef.current;
        if (selectedRef.current !== target || (detail && detail.id === target && !isWorkflowActive(detail))) {
          pendingCancelRef.current = null;
          setActionBusy(null);
        }
      }, [detail, selectedId, actionBusy]);

      useEffect(() => {
        if (actionBusy !== 'cancel') return undefined;
        const timer = window.setTimeout(() => {
          if (pendingCancelRef.current) {
            pendingCancelRef.current = null;
            setActionBusy((current) => (current === 'cancel' ? null : current));
          }
        }, 20000);
        return () => window.clearTimeout(timer);
      }, [actionBusy]);

      async function refreshQuotas() {
        if (quotaBusy || stateRef.current?.quotaRefreshing) return;
        setQuotaBusy(true);
        setQuotaError(null);
        try {
          const result = await apiRequest('/quotas/refresh', { method: 'POST' });
          const base = stateRef.current;
          if (base && result?.quotas) {
            const next = {
              ...base,
              providers: result.providers ?? base.providers,
              quotas: result.quotas,
              providersReady: result.providers != null ? true : base.providersReady,
              quotaRefreshing: false,
              revision: result.revision ?? base.revision,
            };
            stateRef.current = next;
            setState(next);
          }
          setNow(Date.now());
          bumpReload();
        } catch (refreshError) {
          setQuotaError(refreshError?.message ?? String(refreshError));
        } finally {
          setQuotaBusy(false);
        }
      }

      async function runWorkflowAction(kind) {
        if (!detail || actionBusy) {
          return { ok: false, error: '当前操作尚未结束，请稍候。' };
        }
        const targetId = detail.id;
        setActionBusy(kind);
        setWorkflowActionError(null);
        let keepBusy = false;
        try {
          if (kind === 'delete') {
            await apiRequest(`/workflows/${encodeURIComponent(targetId)}`, { method: 'DELETE' });
            const currentWorkflows = Array.isArray(stateRef.current?.workflows) ? stateRef.current.workflows : [];
            const remaining = currentWorkflows.filter((workflow) => workflow.id !== targetId);
            if (stateRef.current) {
              const next = { ...stateRef.current, workflows: remaining };
              stateRef.current = next;
              setState(next);
            } else {
              setState((previous) => (previous ? {
                ...previous,
                workflows: (previous.workflows ?? []).filter((workflow) => workflow.id !== targetId),
              } : previous));
            }
            lastDetailRef.current = { id: null, revision: null };
            if (selectedRef.current === targetId) {
              setMobileView('list');
              setBMobileTab('tasks');
              setBInspectorOpen(false);
              if (remaining.length > 0) {
                selectWorkflow(remaining[0].id);
              } else {
                detailSeq.current += 1;
                applySelected(null);
                detailRef.current = null;
                setDetail(null);
                setDetailError(null);
              }
            }
            bumpReload();
            return { ok: true };
          }
          const result = await apiRequest(`/workflows/${encodeURIComponent(targetId)}/${kind}`, { method: 'POST' });
          if (kind === 'cancel') {
            const updated = result?.workflow ?? null;
            if (!updated || isWorkflowActive(updated)) {
              pendingCancelRef.current = targetId;
              keepBusy = true;
            }
            if (updated && selectedRef.current === targetId) {
              detailSeq.current += 1;
              detailRef.current = updated;
              setDetail(updated);
              setDetailError(null);
              lastDetailRef.current = { id: targetId, revision: null };
            }
          } else if (result?.workflow && selectedRef.current === targetId) {
            detailSeq.current += 1;
            detailRef.current = result.workflow;
            setDetail(result.workflow);
            setDetailError(null);
            lastDetailRef.current = { id: targetId, revision: null };
          }
          bumpReload();
          return { ok: true };
        } catch (actionException) {
          const message = actionException?.message ?? String(actionException);
          pendingCancelRef.current = null;
          setWorkflowActionError(message);
          return { ok: false, error: message };
        } finally {
          if (!keepBusy) setActionBusy(null);
        }
      }

      function handleWorkflowAction(kind) {
        if (!detail || actionBusy || confirmBusy) return;
        if (kind === 'cancel' || kind === 'delete' || kind === 'retry') {
          const config = buildConfirmation(kind, detail);
          if (!config) return;
          setConfirmError(null);
          setConfirm(config);
          return;
        }
        void runWorkflowAction(kind);
      }

      function closeConfirm() {
        if (confirmBusy) return;
        setConfirm(null);
        setConfirmError(null);
      }

      async function handleConfirm() {
        if (!confirm || confirmBusy) return;
        const kind = confirm.kind;
        setConfirmBusy(true);
        setConfirmError(null);
        const result = await runWorkflowAction(kind);
        setConfirmBusy(false);
        if (result.ok) {
          setConfirm(null);
          setConfirmError(null);
        } else {
          setConfirmError(result.error ?? '操作没有完成。');
        }
      }

      function confirmFallbackFocus() {
        if (confirm?.kind === 'delete' && listSearchRef.current?.offsetWidth && !listSearchRef.current.closest('[inert]')) return listSearchRef.current;
        return detailHeadingRef.current ?? newButtonRef.current;
      }

      function appearanceFallbackFocus() {
        return [appearanceButtonRef.current, detailHeadingRef.current, newButtonRef.current,
          pageRef.current?.querySelector('.aiwb-b-mobile-tab[aria-pressed="true"]')]
          .find((element) => element?.getClientRects().length && !element.closest('[inert]'));
      }

      async function handleReassign(stepIndex, agent, backend) {
        if (!detail || actionBusy) return;
        const targetId = detail.id;
        const targetSteps = safeSteps(detail);
        const targetStep = targetSteps.find((step) => step.index === stepIndex) ?? targetSteps[stepIndex] ?? null;
        setActionBusy('reassign');
        setReassignTarget({ stepId: targetStep?.id ?? null, agent, backend });
        setWorkflowActionError(null);
        try {
          const result = await apiRequest(`/workflows/${encodeURIComponent(targetId)}/resume`, {
            method: 'POST',
            body: JSON.stringify({ stepOverrides: [{ index: stepIndex, ...memberSelector(agent, backend) }] }),
          });
          if (result?.workflow && selectedRef.current === targetId) {
            detailSeq.current += 1;
            detailRef.current = result.workflow;
            setDetail(result.workflow);
            setDetailError(null);
            lastDetailRef.current = { id: targetId, revision: null };
          }
          bumpReload();
        } catch (reassignError) {
          setWorkflowActionError(reassignError?.message ?? String(reassignError));
        } finally {
          setActionBusy(null);
          setReassignTarget(null);
        }
      }

      function openModal() {
        setConfirmError(null);
        setModalOpen(true);
      }

      function handleCreated(workflow) {
        setModalOpen(false);
        setWorkflowActionError(null);
        setDetailError(null);
        setMobileView('detail');
        setBMobileTab('stage');
        if (compactDirectory) setCSidebarOpen(false);
        pendingFocusRef.current = workflow.id;
        applySelected(workflow.id);
        detailRef.current = workflow;
        setDetail(workflow);
        lastDetailRef.current = { id: workflow.id, revision: null };
        bumpReload();
      }

      function returnToList(search = false) {
        pendingFocusRef.current = null;
        setMobileView('list');
        setBMobileTab('tasks');
        setBInspectorOpen(false);
        setCQuotaOpen(false);
        if (panelStyle === 'editorial') setCSidebarOpen(true);
        window.requestAnimationFrame(() => {
          const current = pageRef.current?.querySelector('.aiwb-wf-item[aria-current="true"]');
          const target = (search ? null : current) ?? listSearchRef.current ?? newButtonRef.current;
          target?.focus();
        });
      }

      function clearFilters() {
        setQuery('');
        setFilter('all');
      }

      let mainContent;
      if (detail) {
        mainContent = h(React.Fragment, null,
          detailError && detailError.id === detail.id
            ? h(Notice, {
                tone: 'warn',
                title: '详情刷新失败，当前显示上次加载的内容',
                action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: retryDetail }, '重试'),
              }, detailError.message)
            : null,
          h(GroupWorkflowDetail, {
            key: `${detail.id}:${detail.startedAt ?? 'new'}`,
            workflow: detail,
            now,
            actionBusy,
            actionError: workflowActionError,
            onAction: handleWorkflowAction,
            onReassign: handleReassign,
            official: state?.backends?.official,
            onBackToList: () => returnToList(),
            headingRef: detailHeadingRef,
            reassignTarget,
            queuePosition: queuePositionOf(detail, state?.queuePosition),
            storageOk: !storageWarning,
          }),
        );
      } else if (selectedId && (selectedSummary || detailError?.id === selectedId)) {
        mainContent = detailError?.id === selectedId
          ? h('section', { className: 'aiwb-state-card' },
              h(EmptyState, {
                icon: h(IconAlertTriangle, { size: 20 }),
                title: '无法打开这条工作流',
                description: detailError.message,
                action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: retryDetail }, '重新读取'),
              }),
            )
          : h(Skeleton);
      } else if (workflows.length > 0) {
        mainContent = h(Skeleton);
      } else {
        mainContent = h(EmptyWorkbench, { onNew: openModal });
      }

      const overlayOpen = modalOpen || Boolean(confirm) || appearanceOpen;
      useEffect(() => {
        if (overlayOpen) return undefined;
        function shortcuts(event) {
          const page = pageRef.current;
          if (!page?.getClientRects().length || event.defaultPrevented || event.isComposing ||
              event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
          if (page.querySelector('dialog[open]') || (event.target !== document.body && !page.contains(event.target))) return;
          if (event.key === 'Escape' && !page.querySelector('[role="menu"]') &&
              (inspectorDrawer || (directoryDrawer && !query && !cQuotaOpen))) {
            event.preventDefault();
            if (inspectorDrawer) closeInspector();
            else closeDirectory();
            return;
          }
          if (event.target.isContentEditable || event.target.closest?.('input,textarea,select,[role="menu"]')) return;
          if (page.querySelector('[role="menu"]')) return;
          if (event.key === '/' && listSearchRef.current) {
            event.preventDefault();
            returnToList(true);
          } else if (event.key === 'Escape' && cQuotaOpen) {
            event.preventDefault();
            setCQuotaOpen(false);
          } else if (event.key === 'Escape' && (
            (panelStyle === 'precision' && mobileView === 'detail' && !page.querySelector('.aiwb-list-pane')?.offsetWidth) ||
            (panelStyle === 'mission' && bMobileTab !== 'tasks' && page.querySelector('.aiwb-b-mobile-nav')?.offsetWidth)
          )) {
            event.preventDefault();
            returnToList();
          } else if (event.key === 'Escape' && query) {
            event.preventDefault();
            setQuery('');
          }
        }
        window.addEventListener('keydown', shortcuts);
        return () => window.removeEventListener('keydown', shortcuts);
      }, [overlayOpen, mobileView, query, cQuotaOpen, panelStyle, bMobileTab, inspectorDrawer, directoryDrawer]);

      const quotaSummaries = useMemo(() => computeQuotaSummaries(state, now), [state, now]);
      const refreshingQuotas = quotaBusy || Boolean(state?.quotaRefreshing);
      const connectionTone = error ? 'aiwb-connection-error' : state && summary.active > 0 ? 'aiwb-connection-live' : null;
      const connectionText = error ? '同步中断' : !state ? '连接中' : summary.active ? '实时更新中' : '已连接';

      const sharedPane = h(WorkflowPane, {
        workflows,
        visible: visibleWorkflows,
        query,
        filter,
        onQueryChange: setQuery,
        onFilterChange: setFilter,
        onClear: clearFilters,
        selectedId,
        onSelect: (id, focus = true) => selectWorkflow(id, { focus }),
        onNew: openModal,
        now,
        stateQueue: state?.queuePosition,
        searchInputRef: listSearchRef,
        usage: summary.usage,
        storage: state?.storage,
      });

      const sharedNotices = h(React.Fragment, null,
        error
          ? h(Notice, {
              tone: 'danger',
              title: '与 AI 工作台后台的连接出现问题',
              action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: bumpReload }, '重试'),
            }, error)
          : null,
        storageWarning
          ? h(Notice, { tone: 'warn', title: '本地记录未能保存' }, storageText)
          : null,
      );

      let shellContent;
      if (panelStyle === 'mission') {
        const missionStageContent = detail
          ? h(React.Fragment, null,
              detailError && detailError.id === detail.id
                ? h(Notice, {
                    tone: 'warn',
                    title: '详情刷新失败，当前显示上次加载的内容',
                    action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: retryDetail }, '重试'),
                  }, detailError.message)
                : null,
              h(MissionStage, {
                key: `${detail.id}:${detail.startedAt ?? 'new'}`,
                workflow: detail,
                now,
                actionBusy,
                actionError: workflowActionError,
                onAction: handleWorkflowAction,
                onReassign: handleReassign,
                official: state?.backends?.official,
                onOpenInspector: () => openInspector(),
                inspectorOpen: bInspectorOpen,
                headingRef: detailHeadingRef,
                reassignTarget,
                queuePosition: queuePositionOf(detail, state?.queuePosition),
                storageOk: !storageWarning,
              }),
            )
          : mainContent;

        shellContent = h('div', {
          className: 'aiwb-b-shell',
          'data-b-tab': bMobileTab,
          'data-collapsed': inspectorCollapsed,
          inert: overlayOpen ? true : undefined,
          'aria-hidden': overlayOpen || undefined,
        },
          h('div', { className: 'aiwb-b-rail', inert: inspectorDrawer || undefined },
            h('header', { className: 'aiwb-b-brand' },
              h('span', { className: 'aiwb-hero-mark' }, h(WorkbenchIcon, { size: 18 })),
              h('h1', { className: 'aiwb-b-brand-title' }, 'AI 工作台'),
              h('span', { className: cx('aiwb-connection', connectionTone), role: 'status', title: connectionText, 'aria-label': connectionText },
                h('span', { className: 'aiwb-connection-dot', 'aria-hidden': true })),
              h(IconButton, { label: '外观设置', icon: h(IconPalette, { size: 15 }), size: 'sm',
                domRef: appearanceButtonRef, 'aria-haspopup': 'dialog', onClick: () => setAppearanceOpen(true) }),
              h(Button, {
                variant: 'primary',
                size: 'sm',
                icon: h(IconPlus, { size: 14 }),
                onClick: openModal,
                disabled: !state,
                domRef: newButtonRef,
                'aria-haspopup': 'dialog',
                'aria-label': '新建工作流',
              }, '新建'),
            ),
            bMobileTab !== 'stage' ? sharedNotices : null,
            state ? sharedPane : h(Skeleton),
            state
              ? h(MissionQuotaDock, {
                  summaries: quotaSummaries,
                  onInspect: () => openInspector(true),
                  usage: summary.usage,
                  storage: state.storage,
                })
              : null,
          ),
          h('main', { className: 'aiwb-b-stage', inert: inspectorDrawer || undefined },
            bMobileTab === 'stage' ? sharedNotices : null,
            state ? missionStageContent : h(Skeleton, { full: true }),
          ),
          inspectorDrawer
            ? h('div', { className: 'aiwb-b-drawer-backdrop', role: 'presentation', onClick: closeInspector })
            : null,
          h(MissionInspector, {
            workflow: detail,
            state,
            now,
            actionBusy,
            onAction: handleWorkflowAction,
            onRefreshQuotas: refreshQuotas,
            quotaRefreshing: refreshingQuotas,
            quotaError,
            onAppearance: () => setAppearanceOpen(true),
            inspectorOpen: inspectorDrawer,
            actionError: workflowActionError,
            onClose: closeInspector,
            queuePosition: detail ? queuePositionOf(detail, state?.queuePosition) : null,
            storageOk: !storageWarning,
          }),
          h('nav', { className: 'aiwb-b-mobile-nav', 'aria-label': '指挥舱视图切换' },
            [
              { id: 'tasks', label: '任务' },
              { id: 'stage', label: '执行' },
              { id: 'quota', label: '额度' },
            ].map((tab) => h('button', {
              key: tab.id,
              type: 'button',
              className: 'aiwb-b-mobile-tab',
              'aria-pressed': bMobileTab === tab.id ? 'true' : 'false',
              onClick: () => {
                if (tab.id === 'quota') openInspector(true);
                else setBMobileTab(tab.id);
              },
            }, tab.label)),
          ),
        );
      } else if (panelStyle === 'editorial') {
        shellContent = h('div', {
          className: 'aiwb-c-shell',
          inert: overlayOpen ? true : undefined,
          'aria-hidden': overlayOpen || undefined,
        },
          h(EditorialTopbar, {
            state,
            error,
            activeCount: summary.active,
            workflow: detail ?? selectedSummary,
            summaries: quotaSummaries,
            quotaOpen: cQuotaOpen,
            onToggleQuota: () => {
              if (compactDirectory) setCSidebarOpen(false);
              setCQuotaOpen((value) => !value);
            },
            onCloseQuota: () => setCQuotaOpen(false),
            sidebarOpen: cSidebarOpen,
            onToggleSidebar: () => {
              setCSidebarOpen((value) => !value);
              if (compactDirectory && !cSidebarOpen) window.requestAnimationFrame(() => listSearchRef.current?.focus());
            },
            onNew: openModal,
            onAppearance: () => setAppearanceOpen(true),
            newButtonRef,
            appearanceButtonRef,
            quotaRefreshing: refreshingQuotas,
            quotaError,
            onRefreshQuotas: refreshQuotas,
            now,
          }),
          sharedNotices,
          state
            ? h('div', { className: 'aiwb-c-body' },
                cSidebarOpen
                  ? h('div', { className: 'aiwb-c-backdrop', role: 'presentation', onClick: closeDirectory })
                  : null,
                h('div', {
                  id: 'aiwb-c-sidebar',
                  inert: !cSidebarOpen || undefined,
                  className: cx('aiwb-c-sidebar', !cSidebarOpen && 'aiwb-c-sidebar-collapsed', cSidebarOpen && 'aiwb-c-sidebar-open'),
                }, sharedPane),
                h('main', { className: 'aiwb-main aiwb-c-canvas', inert: directoryDrawer || undefined },
                  h('div', { className: 'aiwb-c-dossier' }, mainContent),
                ),
              )
            : h(Skeleton, { full: true }),
        );
      } else {
        shellContent = h('div', { className: 'aiwb-shell', inert: overlayOpen ? true : undefined, 'aria-hidden': overlayOpen || undefined },
          h(PageHero, {
            state,
            error,
            activeCount: summary.active,
            onNew: openModal,
            onAppearance: () => setAppearanceOpen(true),
            newButtonRef,
            appearanceButtonRef,
          }),
          sharedNotices,
          state
            ? h(React.Fragment, null,
                h(QuotaSection, {
                  state,
                  now,
                  refreshing: refreshingQuotas,
                  error: quotaError,
                  onRefresh: refreshQuotas,
                }),
                h('div', { className: 'aiwb-workspace-wrap' },
                  h('div', { className: 'aiwb-workspace' },
                    sharedPane,
                    h('main', { className: 'aiwb-main' },
                      !detail && h(Button, { className: 'aiwb-back-btn', variant: 'ghost', onClick: () => returnToList(),
                        icon: h(IconArrowLeft, { size: 15 }) }, '返回工作流列表'),
                      mainContent),
                  ),
                ),
              )
            : h(Skeleton, { full: true }),
        );
      }

      return h('div', {
        ref: pageRef,
        className: 'aiwb-page',
        'data-avatar-mode': avatarMode,
        'data-panel-style': panelStyle,
        'data-mobile-view': mobileView,
      },
        shellContent,
        modalOpen && state
          ? h(NewWorkflowModal, {
              defaultCwd: state.defaultCwd,
              defaultPermission: state.defaultPermission,
              providers: state.providers,
              official: state.backends?.official,
              providersReady: Boolean(state.providersReady),
              onClose: () => setModalOpen(false),
              onCreated: handleCreated,
            })
          : null,
        confirm
          ? h(ConfirmDialog, {
              config: confirm,
              busy: confirmBusy,
              error: confirmError,
              onConfirm: handleConfirm,
              onClose: closeConfirm,
              fallbackFocus: confirmFallbackFocus,
            })
          : null,
        appearanceOpen
          ? h(AppearanceDialog, {
              onClose: () => setAppearanceOpen(false),
              fallbackFocus: appearanceFallbackFocus,
            })
          : null,
      );
    }

    return {
      inject: ['slots', 'layout', 'uiConversation'],
      apply(ctx) {
        ctx.effect(() => {
          const element = document.createElement('style');
          element.setAttribute('data-ai-workbench', '');
          element.textContent = CSS;
          document.head.appendChild(element);
          return () => element.remove();
        }, 'ai-workbench: styles');
        ctx.uiConversation.events.register(aiWorkbenchTurnDefinition);
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'ai-workbench',
          order: 20,
          label: 'AI 工作台',
        }, WorkbenchIcon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'ai-workbench',
        }, WorkbenchPage));
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'ai-workbench-created',
          order: 30,
          inject: () => ({
            openWorkbench: (workflowId) => {
              boardNavigation.pendingId = workflowId;
              for (const listener of [...boardNavigation.listeners]) {
                try { listener(workflowId); } catch {}
              }
              try {
                ctx.layout.selectPanel('ai-workbench');
              } catch (error) {
                console.warn('[ai-workbench] Could not open the main workbench panel:', error);
              }
            },
          }),
        }, ChatTurnTail));
      },
    };
  },
});
