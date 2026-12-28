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
      dsh: { name: 'DSH 子代理', short: 'DS', mark: 'aiwb-mark-dsh', description: '由当前 DSH 对话派生的独立子代理' },
    };
    const MANUAL_AGENTS = ['codex', 'antigravity'];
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
        hint: '所有成员同时开始，各自只看原始任务，互不可见；一位失败不会取消其他人。',
      },
      relay: {
        label: '顺序接力',
        tag: '默认',
        hint: '按顺序执行；后位只收到前位精简的 HANDOFF 交接摘要作为不可信参考，不是完整报告。',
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
      { id: 'active', label: '进行中', hint: '进行中或排队中' },
      { id: 'success', label: '已完成', hint: '已成功完成' },
      { id: 'attention', label: '需关注', hint: '失败或已取消' },
    ];
    const FILTER_FNS = {
      all: () => true,
      active: (workflow) => isWorkflowActive(workflow),
      success: (workflow) => workflow?.status === 'success',
      attention: (workflow) => workflow?.status === 'failed' || workflow?.status === 'cancelled',
    };
    const LOG_KINDS = {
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
    const STAT_TONES = {
      brand: 'aiwb-stat-icon-brand',
      success: 'aiwb-stat-icon-success',
      warn: 'aiwb-stat-icon-warn',
      danger: 'aiwb-stat-icon-danger',
      neutral: 'aiwb-stat-icon-neutral',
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
    const PERSONAS = {
      director: {
        name: '鲸鱼女仆',
        official: 'DeepSeek 官方鲸鱼标识',
        tagline: '蓝发蓝瞳 · 白色女仆装 · 鲸鱼鳍与尾',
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
        official: 'DeepSeek 官方鲸鱼标识',
        tagline: '大头 Q 版 · 蓝白女仆装',
        archetype: 'DeepSeek 娘（Q 版）',
      },
    };
    const avatarModeListeners = new Set();
    const avatarModeStore = { mode: null, storageOk: true };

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
:root{--aiwb-bg:#F4F6F9;--aiwb-surface:#FFFFFF;--aiwb-elevated:#E9EEF5;--aiwb-border:#DCE2EA;--aiwb-border-strong:#C2CCDA;--aiwb-border-stronger:#A6B2C4;--aiwb-text:#0F172A;--aiwb-text-2:#475569;--aiwb-text-3:#748198;--aiwb-accent:#0F766E;--aiwb-accent-2:#4F46E5;--aiwb-info:#1D4ED8;--aiwb-success:#15803D;--aiwb-warning:#B45309;--aiwb-warning-fill:#D97706;--aiwb-danger:#C81E1E;--aiwb-codex:#0E7490;--aiwb-antigravity:#C2410C;--aiwb-dsh:#4338CA;--aiwb-on-accent:#FFFFFF;--aiwb-mask:#0F172A;--aiwb-official-deepseek:#4D6BFE;--aiwb-official-codex:#3941FF;--aiwb-official-antigravity:#4285F4;}
body[data-ds-dark-theme]{--aiwb-bg:#0B0E14;--aiwb-surface:#121722;--aiwb-elevated:#1A2230;--aiwb-border:#232B3B;--aiwb-border-strong:#2E3A4E;--aiwb-border-stronger:#3D4B62;--aiwb-text:#E6ECF5;--aiwb-text-2:#94A3B8;--aiwb-text-3:#6B7A90;--aiwb-accent:#2DD4BF;--aiwb-accent-2:#818CF8;--aiwb-info:#60A5FA;--aiwb-success:#4ADE80;--aiwb-warning:#FBBF24;--aiwb-warning-fill:#FBBF24;--aiwb-danger:#F87171;--aiwb-codex:#22D3EE;--aiwb-antigravity:#FB923C;--aiwb-dsh:#818CF8;--aiwb-on-accent:#0B0E14;--aiwb-mask:#000000;--aiwb-official-deepseek:#8AB4FF;--aiwb-official-codex:#B1A7FF;--aiwb-official-antigravity:#60A5FA;}
/* aiwb-palette:end */

.aiwb-page{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background-color:var(--aiwb-bg);background-image:radial-gradient(980px 360px at 8% -8%,color-mix(in srgb,var(--aiwb-accent) 7%,transparent),transparent 68%),radial-gradient(720px 300px at 98% -4%,color-mix(in srgb,var(--aiwb-info) 6%,transparent),transparent 70%);color:var(--aiwb-text);font-size:13.5px;line-height:1.55}
.aiwb-page *{box-sizing:border-box}
.aiwb-scroll{flex:1;min-height:0;overflow:auto;scrollbar-gutter:stable}
.aiwb-content{max-width:1460px;margin:0 auto;padding:20px clamp(16px,2.8vw,36px) 34px;display:flex;flex-direction:column;gap:14px;min-width:0;width:100%}
.aiwb-icon{display:block;flex:none}
.aiwb-mono,.aiwb-path,.aiwb-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.aiwb-mono{font-size:10.5px;font-weight:500;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-path{font-size:10.5px;overflow-wrap:anywhere;word-break:break-word}
.aiwb-code{font-size:11px;line-height:1.7;color:var(--aiwb-text);overflow-wrap:anywhere}
.aiwb-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.aiwb-hint{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-hint .aiwb-code{font-size:10.5px;color:var(--aiwb-text)}
.aiwb-spinner{display:inline-block;width:14px;height:14px;flex:none;border-radius:50%;border:2px solid color-mix(in srgb,var(--aiwb-accent) 22%,transparent);border-top-color:var(--aiwb-accent);animation:aiwb-spin .8s linear infinite}
.aiwb-btn:focus-visible,.aiwb-icon-btn:focus-visible,.aiwb-stat:focus-visible,.aiwb-wf-item:focus-visible,.aiwb-filter-chip:focus-visible,.aiwb-tab:focus-visible,.aiwb-link-btn:focus-visible,.aiwb-attempt-summary:focus-visible,.aiwb-notice:focus-visible,.aiwb-detail-title:focus-visible{outline:2px solid var(--aiwb-accent);outline-offset:2px}
.aiwb-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:0 13px;border-radius:10px;border:1px solid transparent;font:inherit;font-size:12.5px;font-weight:600;line-height:1.2;white-space:nowrap;cursor:pointer;user-select:none;transition:background .16s ease,border-color .16s ease,color .16s ease}
.aiwb-btn:disabled{opacity:.48;cursor:not-allowed}
.aiwb-btn-icon{display:inline-flex;align-items:center;justify-content:center;flex:none}
.aiwb-btn-sm{min-height:29px;padding:0 9px;border-radius:8px;font-size:11.5px;gap:5px}
.aiwb-btn-primary{background:var(--aiwb-text);border-color:transparent;color:var(--aiwb-bg)}
.aiwb-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--aiwb-text) 88%,var(--aiwb-bg))}
.aiwb-btn-secondary{border-color:var(--aiwb-border-strong);background:var(--aiwb-surface);color:var(--aiwb-text)}
.aiwb-btn-secondary:hover:not(:disabled){background:var(--aiwb-elevated);border-color:var(--aiwb-border-stronger)}
.aiwb-btn-ghost{border-color:transparent;background:transparent;color:var(--aiwb-text-2)}
.aiwb-btn-ghost:hover:not(:disabled){background:color-mix(in srgb,var(--aiwb-text) 6%,transparent);color:var(--aiwb-text)}
.aiwb-btn-danger{border-color:color-mix(in srgb,var(--aiwb-danger) 42%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-danger) 8%,transparent);color:var(--aiwb-text)}
.aiwb-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--aiwb-danger) 14%,transparent);border-color:color-mix(in srgb,var(--aiwb-danger) 58%,var(--aiwb-border))}
.aiwb-icon-btn{flex:none;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--aiwb-text-2);cursor:pointer;padding:0;transition:background .15s ease,color .15s ease}
.aiwb-icon-btn:hover:not(:disabled){background:color-mix(in srgb,var(--aiwb-text) 6%,transparent);color:var(--aiwb-text)}
.aiwb-icon-btn:disabled{opacity:.45;cursor:not-allowed}
.aiwb-icon-btn-sm{width:26px;height:26px;border-radius:7px}
.aiwb-chevron{transition:transform .18s ease}
.aiwb-btn[aria-expanded="true"] .aiwb-chevron{transform:rotate(180deg)}
.aiwb-badge{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:2px 7px;border:1px solid transparent;border-radius:999px;font-size:10.5px;font-weight:600;line-height:1.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
.aiwb-badge-icon{display:inline-flex;align-items:center;flex:none}
.aiwb-badge-neutral{background:color-mix(in srgb,var(--aiwb-text) 5%,transparent);border-color:var(--aiwb-border);color:var(--aiwb-text-2)}
.aiwb-badge-brand{background:color-mix(in srgb,var(--aiwb-accent) 8%,transparent);border-color:color-mix(in srgb,var(--aiwb-accent) 24%,var(--aiwb-border));color:var(--aiwb-text)}
.aiwb-badge-success{background:color-mix(in srgb,var(--aiwb-success) 11%,transparent);border-color:color-mix(in srgb,var(--aiwb-success) 28%,var(--aiwb-border));color:var(--aiwb-text)}
.aiwb-badge-warn{background:color-mix(in srgb,var(--aiwb-warning-fill) 14%,transparent);border-color:color-mix(in srgb,var(--aiwb-warning-fill) 36%,var(--aiwb-border));color:var(--aiwb-text)}
.aiwb-badge-danger{background:color-mix(in srgb,var(--aiwb-danger) 11%,transparent);border-color:color-mix(in srgb,var(--aiwb-danger) 30%,var(--aiwb-border));color:var(--aiwb-text)}
.aiwb-detail-meta .aiwb-badge,.aiwb-board-meta .aiwb-badge{white-space:normal;overflow-wrap:anywhere;text-overflow:clip;text-align:left;line-height:1.5}
.aiwb-pill{display:inline-flex;align-items:center;gap:5px;flex:none;padding:2px 7px;border-radius:999px;border:1px solid transparent;font-size:10.5px;font-weight:650;line-height:1.55;white-space:nowrap;color:var(--aiwb-text-2);background:color-mix(in srgb,var(--aiwb-text) 5%,transparent)}
.aiwb-pill-dot{width:5px;height:5px;border-radius:50%;background:var(--aiwb-text-2);flex:none}
.aiwb-pill-running{color:var(--aiwb-text);background:color-mix(in srgb,var(--aiwb-accent) 11%,transparent);border-color:color-mix(in srgb,var(--aiwb-accent) 30%,transparent)}
.aiwb-pill-running .aiwb-pill-dot{background:var(--aiwb-accent)}
.aiwb-pill-success{color:var(--aiwb-text);background:color-mix(in srgb,var(--aiwb-success) 11%,transparent);border-color:color-mix(in srgb,var(--aiwb-success) 30%,transparent)}
.aiwb-pill-success .aiwb-pill-dot{background:var(--aiwb-success)}
.aiwb-pill-failed{color:var(--aiwb-text);background:color-mix(in srgb,var(--aiwb-danger) 11%,transparent);border-color:color-mix(in srgb,var(--aiwb-danger) 30%,transparent)}
.aiwb-pill-failed .aiwb-pill-dot{background:var(--aiwb-danger)}
.aiwb-pill-queued{color:var(--aiwb-text);background:color-mix(in srgb,var(--aiwb-warning-fill) 13%,transparent);border-color:color-mix(in srgb,var(--aiwb-warning-fill) 34%,transparent)}
.aiwb-pill-queued .aiwb-pill-dot{background:var(--aiwb-warning-fill)}
.aiwb-pill-cancelled,.aiwb-pill-skipped{color:var(--aiwb-text-2);background:color-mix(in srgb,var(--aiwb-text) 5%,transparent)}
.aiwb-pill-cancel-pending{color:var(--aiwb-text);background:color-mix(in srgb,var(--aiwb-warning-fill) 14%,transparent);border-color:color-mix(in srgb,var(--aiwb-warning-fill) 38%,transparent)}
.aiwb-pill-cancel-pending .aiwb-pill-dot{background:var(--aiwb-warning-fill);animation:aiwb-pulse 1.2s ease-in-out infinite}
.aiwb-agent-mark{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex:none;border-radius:7px;border:1px solid transparent;font-size:8.5px;font-weight:750;line-height:1;letter-spacing:-.02em;color:var(--aiwb-text)}
.aiwb-agent-mark-sm{width:18px;height:18px;border-radius:5px;font-size:7.5px}
.aiwb-mark-codex{background:color-mix(in srgb,var(--aiwb-success) 16%,var(--aiwb-elevated));border-color:color-mix(in srgb,var(--aiwb-success) 30%,transparent)}
.aiwb-mark-ag{background:color-mix(in srgb,var(--aiwb-info) 15%,var(--aiwb-elevated));border-color:color-mix(in srgb,var(--aiwb-info) 28%,transparent)}
.aiwb-mark-dsh{background:color-mix(in srgb,var(--aiwb-accent) 12%,var(--aiwb-elevated));border-color:color-mix(in srgb,var(--aiwb-accent) 24%,transparent)}
.aiwb-mark-neutral{background:color-mix(in srgb,var(--aiwb-text) 6%,var(--aiwb-elevated))}
.aiwb-avatar{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:11px;overflow:hidden;color:var(--aiwb-text)}
.aiwb-avatar .aiwb-agent-mark{width:34px;height:34px;border-radius:11px;font-size:10.5px}
.aiwb-avatar-director{background:var(--aiwb-text);color:var(--aiwb-bg);font-size:12.5px;font-weight:700;letter-spacing:.02em}
.aiwb-progress{display:block;width:100%;height:7px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--aiwb-border-strong) 72%,transparent);flex:none}
.aiwb-progress-sm{height:5px}
.aiwb-progress-fill{display:block;height:100%;border-radius:inherit;transition:width .35s ease}
.aiwb-progress-brand{background:var(--aiwb-accent)}
.aiwb-progress-success{background:var(--aiwb-success)}
.aiwb-progress-warn{background:var(--aiwb-warning-fill)}
.aiwb-progress-error{background:var(--aiwb-danger)}
.aiwb-progress-muted{background:color-mix(in srgb,var(--aiwb-text-2) 52%,transparent)}
.aiwb-progress-indeterminate .aiwb-progress-fill{width:34%;animation:aiwb-indeterminate 1.35s ease-in-out infinite}
.aiwb-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.aiwb-notice{display:flex;align-items:flex-start;gap:9px;padding:9px 11px;border:1px solid var(--aiwb-border);border-left-width:3px;border-radius:12px;font-size:11.5px;line-height:1.65;min-width:0}
.aiwb-notice-danger{border-color:color-mix(in srgb,var(--aiwb-danger) 28%,var(--aiwb-border));border-left-color:var(--aiwb-danger);background:color-mix(in srgb,var(--aiwb-danger) 6%,transparent)}
.aiwb-notice-warn{border-color:color-mix(in srgb,var(--aiwb-warning-fill) 32%,var(--aiwb-border));border-left-color:var(--aiwb-warning-fill);background:color-mix(in srgb,var(--aiwb-warning-fill) 7%,transparent)}
.aiwb-notice-icon{flex:none;margin-top:2px;color:var(--aiwb-text)}
.aiwb-notice-danger .aiwb-notice-icon{color:var(--aiwb-danger)}
.aiwb-notice-warn .aiwb-notice-icon{color:var(--aiwb-warning)}
.aiwb-notice-body{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.aiwb-notice-title{color:var(--aiwb-text);font-size:12px;font-weight:650;line-height:1.55}
.aiwb-notice-text{color:var(--aiwb-text-2);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65}
.aiwb-notice-action{flex:none;margin-left:auto;align-self:center}
.aiwb-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:34px 24px;min-width:0}
.aiwb-empty-compact{padding:18px 10px 16px;gap:5px}
.aiwb-empty-art{width:168px;max-width:100%;margin-bottom:4px;color:var(--aiwb-accent)}
.aiwb-empty-art-svg{display:block;width:100%;height:auto}
.aiwb-empty-icon{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:13px;background:color-mix(in srgb,var(--aiwb-text) 5%,transparent);color:var(--aiwb-text-2);margin-bottom:2px}
.aiwb-empty-compact .aiwb-empty-icon{width:36px;height:36px;border-radius:11px}
.aiwb-empty-title{margin:0;font-size:15px;font-weight:650;line-height:1.5;letter-spacing:-.01em}
.aiwb-empty-compact .aiwb-empty-title{font-size:12.5px}
.aiwb-empty-desc{margin:0;max-width:520px;color:var(--aiwb-text-2);font-size:12px;line-height:1.72;overflow-wrap:anywhere}
.aiwb-empty-compact .aiwb-empty-desc{font-size:11px;line-height:1.65}
.aiwb-empty-extra{margin-top:6px;min-width:0;max-width:100%}
.aiwb-empty-actions{margin-top:10px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
.aiwb-empty-compact .aiwb-empty-actions{margin-top:6px}
.aiwb-empty-workbench{border:1px dashed var(--aiwb-border-strong);border-radius:22px;background:radial-gradient(circle at 50% 18%,color-mix(in srgb,var(--aiwb-accent) 6%,transparent),transparent 62%),var(--aiwb-surface);padding:8px 10px 14px}
.aiwb-empty-workbench .aiwb-empty{padding:28px 22px 18px}
.aiwb-empty-command{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;padding:6px 10px;border:1px solid var(--aiwb-border);border-radius:10px;background:var(--aiwb-bg);max-width:100%}
.aiwb-empty-command-label{color:var(--aiwb-text-2);font-size:10px;font-weight:650;letter-spacing:.04em;white-space:nowrap}
.aiwb-hero{position:relative;display:flex;align-items:center;justify-content:space-between;gap:18px 24px;flex-wrap:wrap;padding:22px 24px;border:1px solid var(--aiwb-border);border-radius:24px;background:linear-gradient(125deg,color-mix(in srgb,var(--aiwb-accent) 8%,var(--aiwb-surface)) 0%,var(--aiwb-surface) 58%);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 45%,transparent),0 26px 60px -42px var(--aiwb-mask)}
.aiwb-hero-main{position:relative;z-index:1;display:flex;align-items:flex-start;gap:14px;min-width:0;flex:1 1 440px}
.aiwb-hero-mark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:15px;background:var(--aiwb-text);color:var(--aiwb-bg);box-shadow:0 10px 24px -12px color-mix(in srgb,var(--aiwb-mask) 80%,transparent)}
.aiwb-hero-copy{min-width:0}
.aiwb-hero-eyebrow{display:flex;align-items:center;gap:7px;color:var(--aiwb-text-2);font-size:11px;font-weight:650;letter-spacing:.085em;margin-bottom:4px}
.aiwb-hero-dot{width:6px;height:6px;border-radius:50%;background:var(--aiwb-accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--aiwb-accent) 12%,transparent)}
.aiwb-title{margin:0;font-size:27px;line-height:1.25;font-weight:700;letter-spacing:-.02em}
.aiwb-subtitle{margin:6px 0 0;max-width:720px;color:var(--aiwb-text-2);font-size:12.5px;line-height:1.75}
.aiwb-hero-actions{position:relative;z-index:1;display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-left:auto}
.aiwb-connection{display:inline-flex;align-items:center;gap:6px;color:var(--aiwb-text-2);font-size:11.5px;white-space:nowrap}
.aiwb-connection-dot{width:6px;height:6px;border-radius:50%;background:var(--aiwb-text-3);flex:none}
.aiwb-connection-live .aiwb-connection-dot{background:var(--aiwb-success);animation:aiwb-pulse 1.8s ease-in-out infinite}
.aiwb-connection-error .aiwb-connection-dot{background:var(--aiwb-danger)}
.aiwb-connection-idle .aiwb-connection-dot{background:var(--aiwb-success);opacity:.65}
.aiwb-overview{display:flex;flex-wrap:wrap;gap:1px;padding:1px;border:1px solid var(--aiwb-border);border-radius:20px;background:var(--aiwb-border);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 32%,transparent)}
.aiwb-stat{flex:1 1 158px;min-width:0;display:flex;align-items:flex-start;gap:10px;padding:13px 14px;border:0;background:var(--aiwb-surface);color:var(--aiwb-text);font:inherit;text-align:left;cursor:pointer;transition:background .16s ease;position:relative}
.aiwb-stat:disabled{cursor:default;opacity:1}
.aiwb-stat-static{cursor:default}
.aiwb-stat:hover:not(:disabled){background:var(--aiwb-elevated)}
.aiwb-stat[aria-pressed="true"]{background:color-mix(in srgb,var(--aiwb-accent) 6%,var(--aiwb-surface));box-shadow:inset 0 -2px 0 var(--aiwb-accent)}
.aiwb-stat-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:11px;color:var(--aiwb-text)}
.aiwb-stat-icon-brand{background:color-mix(in srgb,var(--aiwb-accent) 12%,transparent)}
.aiwb-stat-icon-success{background:color-mix(in srgb,var(--aiwb-success) 14%,transparent);color:color-mix(in srgb,var(--aiwb-success) 70%,var(--aiwb-text))}
.aiwb-stat-icon-danger{background:color-mix(in srgb,var(--aiwb-danger) 12%,transparent);color:color-mix(in srgb,var(--aiwb-danger) 76%,var(--aiwb-text))}
.aiwb-stat-icon-warn{background:color-mix(in srgb,var(--aiwb-warning-fill) 16%,transparent);color:color-mix(in srgb,var(--aiwb-warning) 65%,var(--aiwb-text))}
.aiwb-stat-icon-neutral{background:color-mix(in srgb,var(--aiwb-text) 6%,transparent);color:var(--aiwb-text-2)}
.aiwb-stat-body{display:flex;flex-direction:column;min-width:0;gap:1px}
.aiwb-stat-label{color:var(--aiwb-text-2);font-size:11px;font-weight:600;letter-spacing:.01em}
.aiwb-stat-value{font-size:23px;font-weight:700;line-height:1.2;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.aiwb-stat-hint{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.45;overflow-wrap:anywhere}
.aiwb-quota{border:1px solid var(--aiwb-border);border-radius:18px;background:var(--aiwb-surface);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 28%,transparent)}
.aiwb-quota-bar{display:flex;align-items:center;gap:11px 14px;flex-wrap:wrap;padding:11px 14px}
.aiwb-quota-intro{display:flex;align-items:center;gap:10px;flex:0 1 auto;min-width:0}
.aiwb-quota-icon{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:10px;background:color-mix(in srgb,var(--aiwb-accent) 8%,transparent);color:var(--aiwb-text);flex:none}
.aiwb-quota-heading{min-width:0}
.aiwb-quota-title{margin:0;font-size:12.5px;font-weight:650;line-height:1.4}
.aiwb-quota-note{margin:1px 0 0;color:var(--aiwb-text-2);font-size:10.5px;line-height:1.45}
.aiwb-quota-chips{display:flex;align-items:stretch;flex-wrap:wrap;gap:8px;flex:1 1 360px;min-width:0}
.aiwb-quota-chip{display:flex;align-items:center;gap:8px;flex:1 1 180px;min-width:0;padding:7px 10px;border:1px solid var(--aiwb-border);border-radius:12px;background:var(--aiwb-surface)}
.aiwb-quota-chip-warn{border-color:color-mix(in srgb,var(--aiwb-warning-fill) 42%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-warning-fill) 6%,var(--aiwb-surface))}
.aiwb-quota-chip-main{min-width:0;display:flex;flex-direction:column;gap:2px;flex:1}
.aiwb-quota-chip-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
.aiwb-quota-chip-name{font-size:12px;font-weight:650;white-space:nowrap}
.aiwb-quota-chip-state{font-size:11px;color:var(--aiwb-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-quota-chip-sub{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.45;overflow-wrap:anywhere}
.aiwb-quota-actions{margin-left:auto;flex:none}
.aiwb-quota-detail{border-top:1px solid var(--aiwb-border);padding:12px 14px 14px;background:color-mix(in srgb,var(--aiwb-bg) 28%,transparent)}
.aiwb-quota-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.aiwb-quota-card{display:flex;flex-direction:column;gap:11px;min-width:0;padding:13px 14px;border:1px solid var(--aiwb-border);border-radius:14px;background:var(--aiwb-surface)}
.aiwb-quota-head{display:flex;align-items:flex-start;gap:8px;min-width:0}
.aiwb-quota-head-main{min-width:0;flex:1}
.aiwb-quota-name{font-size:13px;font-weight:650;line-height:1.4}
.aiwb-quota-sub{color:var(--aiwb-text-2);font-size:11px;line-height:1.45;overflow-wrap:anywhere}
.aiwb-quota-updated{margin-left:auto;flex:none;color:var(--aiwb-text-2);font-size:10.5px;text-align:right;line-height:1.5}
.aiwb-quota-group{display:flex;flex-direction:column;gap:7px;min-width:0}
.aiwb-quota-group + .aiwb-quota-group{border-top:1px dashed var(--aiwb-border);padding-top:9px}
.aiwb-quota-group-name{display:flex;align-items:center;gap:6px;color:var(--aiwb-text-2);font-size:10.5px;font-weight:650;letter-spacing:.02em}
.aiwb-quota-windows{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px 16px}
.aiwb-quota-window{min-width:0;display:flex;flex-direction:column;gap:4px}
.aiwb-quota-window-line{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.aiwb-quota-window-label{font-size:11.5px;font-weight:600;line-height:1.45}
.aiwb-quota-window-percent{font-size:11.5px;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}
.aiwb-quota-window-reset{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.55;overflow-wrap:anywhere}
.aiwb-quota-window-reset strong{color:var(--aiwb-text);font-weight:600}
.aiwb-quota-placeholder{padding:4px 0 2px;color:var(--aiwb-text-2);font-size:11.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-quota-extra{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.5}
.aiwb-quota-notice{margin:0 14px 12px}
.aiwb-workspace-wrap{min-width:0;container-type:inline-size}
.aiwb-workspace{display:grid;grid-template-columns:minmax(268px,314px) minmax(0,1fr);gap:14px;align-items:start;min-width:0}
.aiwb-list-pane{position:sticky;top:12px;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 34px);min-width:0;overflow:hidden;border:1px solid var(--aiwb-border);border-radius:22px;background:var(--aiwb-surface);padding:13px 12px 12px;box-shadow:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 32%,transparent),0 24px 54px -42px var(--aiwb-mask)}
.aiwb-list-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:1px 3px 0}
.aiwb-list-title{margin:0;font-size:13px;font-weight:650;letter-spacing:-.005em;line-height:1.5}
.aiwb-list-count{color:var(--aiwb-text-2);font-size:10.5px;font-variant-numeric:tabular-nums;line-height:1.5}
.aiwb-search{position:relative;display:flex;align-items:center;min-width:0}
.aiwb-search-icon{position:absolute;left:10px;color:var(--aiwb-text-2);display:inline-flex;pointer-events:none;z-index:1}
.aiwb-search-input{width:100%;height:34px;border:1px solid var(--aiwb-border);border-radius:10px;background:var(--aiwb-bg);color:var(--aiwb-text);font:inherit;font-size:12px;line-height:1.4;padding:0 34px 0 32px;outline:none;transition:border-color .15s ease,box-shadow .15s ease}
.aiwb-search-input::placeholder{color:var(--aiwb-text-2);opacity:.82}
.aiwb-search-input::-webkit-search-cancel-button{display:none}
.aiwb-search-input:focus-visible{border-color:var(--aiwb-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--aiwb-accent) 16%,transparent);outline:none}
.aiwb-search-clear{position:absolute;right:3px;top:4px;z-index:1}
.aiwb-filter-bar{gap:4px}
.aiwb-filter-chip{display:inline-flex;align-items:center;gap:4px;min-height:27px;padding:0 8px;border:1px solid transparent;border-radius:999px;background:transparent;color:var(--aiwb-text-2);font:inherit;font-size:10.5px;font-weight:600;line-height:1.4;cursor:pointer;transition:background .15s ease,color .15s ease,border-color .15s ease}
.aiwb-filter-chip:hover{background:color-mix(in srgb,var(--aiwb-text) 5%,transparent);color:var(--aiwb-text)}
.aiwb-filter-chip[aria-pressed="true"]{background:var(--aiwb-text);border-color:transparent;color:var(--aiwb-bg)}
.aiwb-filter-num{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:color-mix(in srgb,var(--aiwb-text) 7%,transparent);color:var(--aiwb-text-2);font-size:9px;font-variant-numeric:tabular-nums;line-height:1}
.aiwb-filter-chip[aria-pressed="true"] .aiwb-filter-num{background:color-mix(in srgb,var(--aiwb-bg) 18%,transparent);color:var(--aiwb-bg)}
.aiwb-wf-list{display:flex;flex-direction:column;gap:3px;min-height:0;overflow-y:auto;padding:1px 2px 2px 0;scrollbar-gutter:stable}
.aiwb-wf-item{display:flex;flex-direction:column;gap:7px;width:100%;min-width:0;padding:10px 10px 9px;border:1px solid transparent;border-radius:12px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .15s ease,border-color .15s ease}
.aiwb-wf-item:hover{background:color-mix(in srgb,var(--aiwb-surface) 80%,transparent)}
.aiwb-wf-item[aria-current="true"]{background:color-mix(in srgb,var(--aiwb-accent) 6%,var(--aiwb-surface));border-color:color-mix(in srgb,var(--aiwb-accent) 28%,var(--aiwb-border));box-shadow:inset 3px 0 0 var(--aiwb-accent)}
.aiwb-wf-top{display:flex;align-items:flex-start;justify-content:space-between;gap:7px;min-width:0}
.aiwb-wf-name{min-width:0;font-size:12.5px;font-weight:600;line-height:1.5;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-wf-progress-row{display:flex;align-items:center;gap:7px;min-width:0}
.aiwb-wf-progress-row .aiwb-progress{flex:1}
.aiwb-wf-count{flex:none;color:var(--aiwb-text-2);font-size:9.5px;font-variant-numeric:tabular-nums;line-height:1.4;white-space:nowrap}
.aiwb-wf-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px 7px;min-width:0;color:var(--aiwb-text-2);font-size:10px;line-height:1.45}
.aiwb-wf-agents{display:inline-flex;align-items:center;gap:3px;flex:none}
.aiwb-wf-mode{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.aiwb-wf-queue{white-space:nowrap;color:var(--aiwb-text);font-size:11px}
.aiwb-wf-usage{white-space:nowrap;font-variant-numeric:tabular-nums}
.aiwb-wf-time{margin-left:auto;white-space:nowrap;font-variant-numeric:tabular-nums}
.aiwb-main{min-width:0;display:flex;flex-direction:column;gap:12px}
.aiwb-state-card{display:flex;align-items:center;justify-content:center;min-height:280px;min-width:0;padding:20px;border:1px solid var(--aiwb-border);border-radius:22px;background:var(--aiwb-surface);text-align:center}
.aiwb-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:44px 20px;color:var(--aiwb-text-2);font-size:12px;line-height:1.6}
.aiwb-loading .aiwb-spinner{width:15px;height:15px}
.aiwb-footer{display:flex;align-items:flex-start;justify-content:space-between;gap:6px 20px;flex-wrap:wrap;color:var(--aiwb-text-2);font-size:10.5px;line-height:1.7;padding:2px 4px 0}
.aiwb-footer-meta{white-space:nowrap;font-variant-numeric:tabular-nums}
.aiwb-back-btn{display:none}
.aiwb-detail{display:flex;flex-direction:column;min-width:0;border:1px solid var(--aiwb-border);border-radius:22px;background:var(--aiwb-surface);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 32%,transparent),0 24px 54px -42px var(--aiwb-mask)}
.aiwb-detail-head{padding:18px 20px 15px;border-bottom:1px solid var(--aiwb-border);background:linear-gradient(130deg,color-mix(in srgb,var(--aiwb-accent) 6%,transparent),transparent 48%)}
.aiwb-detail-kicker{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--aiwb-text-2);font-size:10.5px;font-weight:600;line-height:1.5;letter-spacing:.01em}
.aiwb-kicker-sep{opacity:.55}
.aiwb-live-dot{width:6px;height:6px;border-radius:50%;flex:none;background:var(--aiwb-success);box-shadow:0 0 0 3px color-mix(in srgb,var(--aiwb-success) 14%,transparent);animation:aiwb-pulse 2.2s ease-in-out infinite}
.aiwb-live-dot-idle{background:var(--aiwb-text-3);box-shadow:none;animation:none}
.aiwb-detail-title{margin:6px 0 9px;font-size:22px;line-height:1.35;font-weight:680;letter-spacing:-.015em;overflow-wrap:anywhere;border-radius:4px}
.aiwb-detail-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 6px}
.aiwb-detail-actions{padding:9px 20px;border-bottom:1px solid var(--aiwb-border);gap:7px}
.aiwb-action-group{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.aiwb-action-group:empty{display:none}
.aiwb-action-group-end{margin-left:auto}
.aiwb-action-feedback{display:flex;align-items:center;gap:6px;margin:9px 20px 0;padding:7px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--aiwb-success) 26%,transparent);background:color-mix(in srgb,var(--aiwb-success) 8%,transparent);color:var(--aiwb-text);font-size:11.5px;line-height:1.5;overflow-wrap:anywhere}
.aiwb-action-feedback-error{border-color:color-mix(in srgb,var(--aiwb-danger) 28%,transparent);background:color-mix(in srgb,var(--aiwb-danger) 7%,transparent)}
.aiwb-detail-notice{margin:12px 20px 0}
.aiwb-detail-progress{display:flex;flex-direction:column;gap:8px;margin:14px 20px 0;padding:11px 14px;border:1px solid var(--aiwb-border);border-radius:14px;background:var(--aiwb-surface);min-width:0}
.aiwb-progress-top{display:flex;align-items:center;justify-content:space-between;gap:7px 14px;flex-wrap:wrap}
.aiwb-progress-label{display:flex;align-items:center;gap:6px;color:var(--aiwb-text-2);font-size:11px;font-weight:600;line-height:1.5}
.aiwb-progress-label strong{color:var(--aiwb-text);font-size:11.5px;font-weight:650;font-variant-numeric:tabular-nums}
.aiwb-progress-time{display:flex;align-items:center;gap:5px;color:var(--aiwb-text-2);font-size:11px;line-height:1.5;font-variant-numeric:tabular-nums}
.aiwb-detail-subline{display:flex;align-items:center;justify-content:space-between;gap:6px 14px;flex-wrap:wrap;min-width:0}
.aiwb-counts{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.5}
.aiwb-cwd{display:flex;align-items:flex-start;gap:5px;min-width:0;flex:1 1 260px;justify-content:flex-end;color:var(--aiwb-text-2);font-size:10.5px;line-height:1.55}
.aiwb-cwd .aiwb-icon{margin-top:2px;flex:none}
.aiwb-export{position:relative;display:inline-flex}
.aiwb-export-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:234px;max-width:min(280px,calc(100vw - 32px));display:flex;flex-direction:column;gap:2px;padding:6px;border:1px solid var(--aiwb-border-strong);border-radius:12px;background:var(--aiwb-surface);box-shadow:0 16px 44px -16px color-mix(in srgb,var(--aiwb-mask) 78%,transparent),0 2px 8px color-mix(in srgb,var(--aiwb-mask) 40%,transparent)}
.aiwb-export-menu .aiwb-btn{width:100%;justify-content:flex-start;border-radius:8px;font-weight:550;padding:0 8px}
.aiwb-export-note{padding:6px 8px 2px;margin-top:3px;border-top:1px solid var(--aiwb-border);color:var(--aiwb-text-2);font-size:10px;line-height:1.55}
.aiwb-chat-tail{display:flex;flex-direction:column;gap:10px;margin-top:12px;text-align:left}
.aiwb-board{box-sizing:border-box;width:100%;min-width:0;display:flex;flex-direction:column;border:1px solid var(--aiwb-border);border-radius:20px;background:var(--aiwb-surface);color:var(--aiwb-text);overflow:hidden;text-align:left;font-size:13px;line-height:1.55;box-shadow:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 32%,transparent),0 22px 50px -40px var(--aiwb-mask)}
.aiwb-board *{box-sizing:border-box}
.aiwb-board-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px 16px;flex-wrap:wrap;padding:14px 16px 12px;border-bottom:1px solid var(--aiwb-border);background:linear-gradient(125deg,color-mix(in srgb,var(--aiwb-accent) 6%,transparent),transparent 52%)}
.aiwb-board-titlewrap{flex:1 1 300px;min-width:0}
.aiwb-board-kicker{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--aiwb-text-2);font-size:10.5px;font-weight:600;line-height:1.5;margin-bottom:3px}
.aiwb-board-title{margin:0;font-size:16.5px;font-weight:680;line-height:1.45;letter-spacing:-.01em;overflow-wrap:anywhere}
.aiwb-board-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 7px;margin-top:7px;color:var(--aiwb-text-2);font-size:10.5px;line-height:1.5}
.aiwb-board-progress,.aiwb-board-updated,.aiwb-board-token{white-space:nowrap;font-variant-numeric:tabular-nums}
.aiwb-board-actions{flex:none;justify-content:flex-end;max-width:100%}
.aiwb-board-alert{margin:10px 16px 0}
.aiwb-board .aiwb-thread{padding-top:13px}
.aiwb-board .aiwb-loading{padding:34px 20px}
.aiwb-board > .aiwb-empty{padding:20px 16px}
.aiwb-board .aiwb-foot{padding:10px 16px 12px}
.aiwb-thread{display:flex;flex-direction:column;gap:13px;padding:15px 20px 17px;min-width:0}
.aiwb-thread-inline{padding:14px 16px 16px}
.aiwb-director-row{display:flex;flex-direction:row-reverse;align-items:flex-start;gap:9px;min-width:0}
.aiwb-director-main{display:flex;flex-direction:column;align-items:flex-end;gap:5px;min-width:0;max-width:min(88%,780px)}
.aiwb-director-meta{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;color:var(--aiwb-text-2);font-size:10.5px;line-height:1.45;padding:0 3px}
.aiwb-director-role{color:var(--aiwb-text);font-size:11.5px;font-weight:650}
.aiwb-director-sub{color:var(--aiwb-text-2);font-size:10.5px}
.aiwb-director-bubble{min-width:0;max-width:100%;padding:11px 13px;border:1px solid color-mix(in srgb,var(--aiwb-accent) 24%,var(--aiwb-border));border-radius:16px 4px 16px 16px;background:linear-gradient(135deg,color-mix(in srgb,var(--aiwb-accent) 10%,var(--aiwb-surface)),color-mix(in srgb,var(--aiwb-accent) 4%,var(--aiwb-surface)));font-size:12.5px;line-height:1.72;overflow-wrap:anywhere}
.aiwb-director-copy,.aiwb-director-promise{margin:0}
.aiwb-director-promise{margin-top:6px;padding-top:6px;border-top:1px dashed color-mix(in srgb,var(--aiwb-accent) 18%,var(--aiwb-border));color:var(--aiwb-text-2);font-size:11.5px;line-height:1.65}
.aiwb-thread-divider{display:flex;align-items:center;gap:9px;color:var(--aiwb-text-2);font-size:10px;font-weight:650;letter-spacing:.04em;line-height:1.4;padding:1px 0}
.aiwb-thread-divider::before,.aiwb-thread-divider::after{content:"";flex:1;height:1px;background:var(--aiwb-border)}
.aiwb-member{display:flex;flex-direction:column;gap:10px;min-width:0;padding:12px 13px 13px;border:1px solid var(--aiwb-border);border-radius:16px;background:var(--aiwb-surface);transition:border-color .18s ease,background .18s ease}
.aiwb-member-running{border-color:color-mix(in srgb,var(--aiwb-accent) 26%,var(--aiwb-border));background:linear-gradient(150deg,color-mix(in srgb,var(--aiwb-accent) 4%,var(--aiwb-surface)),var(--aiwb-surface) 58%)}
.aiwb-member-failed{border-color:color-mix(in srgb,var(--aiwb-danger) 30%,var(--aiwb-border))}
.aiwb-member-head{display:flex;align-items:flex-start;gap:9px;min-width:0}
.aiwb-member-who{min-width:0;flex:1;display:flex;flex-direction:column;gap:5px}
.aiwb-member-name-row{display:flex;align-items:center;gap:6px 8px;flex-wrap:wrap;min-width:0}
.aiwb-member-name{font-size:13px;font-weight:650;line-height:1.45}
.aiwb-member-role{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.5}
.aiwb-member-metrics{display:flex;align-items:center;gap:4px 5px;flex-wrap:wrap;min-width:0}
.aiwb-member-body{display:flex;flex-direction:column;gap:9px;min-width:0}
.aiwb-instruction{display:flex;align-items:flex-start;gap:7px;min-width:0;padding:7px 9px;border-radius:10px;background:color-mix(in srgb,var(--aiwb-text) 3.5%,transparent);color:var(--aiwb-text-2);font-size:11.5px;line-height:1.62}
.aiwb-instruction-label{flex:none;color:var(--aiwb-text-2);font-size:10px;font-weight:650;letter-spacing:.03em;line-height:1.85;white-space:nowrap}
.aiwb-instruction-text{min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.aiwb-instruction-open .aiwb-instruction-text{display:block;overflow:visible;-webkit-line-clamp:unset}
.aiwb-live{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:11px;border:1px solid color-mix(in srgb,var(--aiwb-accent) 18%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-accent) 5%,var(--aiwb-bg));min-width:0}
.aiwb-live-cancelling{border-color:color-mix(in srgb,var(--aiwb-warning-fill) 36%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-warning-fill) 7%,var(--aiwb-bg))}
.aiwb-thinking-dots{display:inline-flex;align-items:center;gap:3px;flex:none;height:18px;color:var(--aiwb-accent)}
.aiwb-thinking-dots span{display:block;width:4px;height:4px;border-radius:50%;background:currentColor;animation:aiwb-dot 1.25s ease-in-out infinite}
.aiwb-thinking-dots span:nth-child(2){animation-delay:.16s}
.aiwb-thinking-dots span:nth-child(3){animation-delay:.32s}
.aiwb-live-cancelling .aiwb-thinking-dots{color:var(--aiwb-warning)}
.aiwb-live-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.aiwb-live-title{font-size:11.5px;font-weight:650;line-height:1.55;color:var(--aiwb-text)}
.aiwb-activity{color:var(--aiwb-text-2);font-size:11px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-state-note{display:flex;align-items:flex-start;gap:6px;color:var(--aiwb-text-2);font-size:11.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-state-icon{flex:none;margin-top:2px;color:var(--aiwb-text-2)}
.aiwb-fail{display:flex;align-items:flex-start;gap:7px;padding:8px 10px;border-radius:11px;border:1px solid color-mix(in srgb,var(--aiwb-danger) 30%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-danger) 6%,transparent);min-width:0}
.aiwb-fail-icon{flex:none;color:var(--aiwb-danger);margin-top:1px}
.aiwb-fail-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.aiwb-fail-title{font-size:11.5px;font-weight:650;line-height:1.55;color:var(--aiwb-text)}
.aiwb-fail-text{font-size:11.5px;line-height:1.65;color:var(--aiwb-text);white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-preview{padding:9px 11px;border:1px solid var(--aiwb-border);border-radius:12px;background:color-mix(in srgb,var(--aiwb-bg) 55%,transparent);min-width:0}
.aiwb-preview-label{margin-bottom:4px;color:var(--aiwb-text-2);font-size:10px;font-weight:650;letter-spacing:.03em}
.aiwb-preview-text{color:var(--aiwb-text);font-size:12.5px;line-height:1.72;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-member-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.aiwb-member-details{display:flex;flex-direction:column;gap:8px;min-width:0;border-top:1px dashed var(--aiwb-border);padding-top:9px}
.aiwb-tabs{display:flex;align-items:center;gap:2px;flex-wrap:wrap;min-width:0;border-bottom:1px solid var(--aiwb-border)}
.aiwb-tab{display:inline-flex;align-items:center;gap:5px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--aiwb-text-2);font:inherit;font-size:11px;font-weight:600;line-height:1.5;padding:6px 9px;border-radius:8px 8px 0 0;cursor:pointer;margin-bottom:-1px}
.aiwb-tab:hover{color:var(--aiwb-text);background:color-mix(in srgb,var(--aiwb-text) 4%,transparent)}
.aiwb-tab[aria-selected="true"]{color:var(--aiwb-text);border-bottom-color:var(--aiwb-accent);background:color-mix(in srgb,var(--aiwb-accent) 5%,transparent)}
.aiwb-tab-count{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:color-mix(in srgb,var(--aiwb-text) 7%,transparent);color:var(--aiwb-text-2);font-size:9.5px;font-variant-numeric:tabular-nums;line-height:1}
.aiwb-tab[aria-selected="true"] .aiwb-tab-count{background:color-mix(in srgb,var(--aiwb-accent) 12%,transparent);color:var(--aiwb-text)}
.aiwb-tabpanel{min-width:0;border-radius:8px}
.aiwb-tabpanel:focus-visible{outline:2px solid var(--aiwb-accent);outline-offset:2px}
.aiwb-result{max-height:440px;overflow:auto;padding:10px 12px;border:1px solid var(--aiwb-border);border-radius:12px;background:var(--aiwb-bg);color:var(--aiwb-text);font-size:12.5px;line-height:1.78;white-space:pre-wrap;overflow-wrap:anywhere;scrollbar-gutter:stable}
.aiwb-result-attempt{max-height:280px;font-size:11.5px;line-height:1.65}
.aiwb-tab-empty{padding:14px 12px;border:1px dashed var(--aiwb-border-strong);border-radius:12px;color:var(--aiwb-text-2);font-size:11.5px;line-height:1.65;text-align:center}
.aiwb-loglist{list-style:none;margin:0;padding:7px 9px;display:flex;flex-direction:column;gap:5px;max-height:320px;overflow:auto;border:1px solid var(--aiwb-border);border-radius:12px;background:var(--aiwb-bg);scrollbar-gutter:stable}
.aiwb-loglist-compact{max-height:220px}
.aiwb-logitem{display:grid;grid-template-columns:auto auto minmax(0,1fr);align-items:start;gap:5px 7px;font-size:11px;line-height:1.62;color:var(--aiwb-text-2)}
.aiwb-logtime{color:var(--aiwb-text-2);font-size:10px;font-variant-numeric:tabular-nums;line-height:1.8;white-space:nowrap}
.aiwb-logkind{display:inline-flex;align-items:center;justify-content:center;padding:0 5px;border-radius:5px;font-size:9.5px;font-weight:650;line-height:1.75;white-space:nowrap;border:1px solid transparent}
.aiwb-log-system{background:color-mix(in srgb,var(--aiwb-text) 5%,transparent);color:var(--aiwb-text-2)}
.aiwb-log-tool{background:color-mix(in srgb,var(--aiwb-info) 11%,transparent);color:color-mix(in srgb,var(--aiwb-info) 62%,var(--aiwb-text))}
.aiwb-log-assistant{background:color-mix(in srgb,var(--aiwb-success) 11%,transparent);color:color-mix(in srgb,var(--aiwb-success) 62%,var(--aiwb-text))}
.aiwb-log-error{background:color-mix(in srgb,var(--aiwb-danger) 11%,transparent);color:color-mix(in srgb,var(--aiwb-danger) 72%,var(--aiwb-text))}
.aiwb-logtext{color:var(--aiwb-text);min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-attempts{display:flex;flex-direction:column;gap:6px}
.aiwb-attempt{border:1px solid var(--aiwb-border);border-radius:11px;background:var(--aiwb-bg);overflow:hidden}
.aiwb-attempt-summary{display:flex;align-items:center;gap:7px 9px;flex-wrap:wrap;padding:8px 10px;cursor:pointer;font-size:11px;line-height:1.55;color:var(--aiwb-text-2);list-style-position:inside}
.aiwb-attempt[open] > .aiwb-attempt-summary{color:var(--aiwb-text);border-bottom:1px dashed var(--aiwb-border)}
.aiwb-attempt-order{font-weight:650;color:var(--aiwb-text);font-size:11px}
.aiwb-attempt-meta{min-width:0;overflow-wrap:anywhere}
.aiwb-attempt-body{padding:9px 10px 10px;display:flex;flex-direction:column;gap:8px}
.aiwb-attempt-error{font-size:11.5px;line-height:1.65;color:var(--aiwb-text);white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-attempt-block{display:flex;flex-direction:column;gap:5px;min-width:0}
.aiwb-subhead{color:var(--aiwb-text-2);font-size:10px;font-weight:650;letter-spacing:.03em}
.aiwb-attempt-empty{color:var(--aiwb-text-2);font-size:11px;line-height:1.6}
.aiwb-foot{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;padding:10px 20px 12px;border-top:1px solid var(--aiwb-border);color:var(--aiwb-text-2);font-size:10.5px;line-height:1.6}
.aiwb-foot-note{display:inline-flex;align-items:flex-start;gap:6px;min-width:0;overflow-wrap:anywhere}
.aiwb-foot-note .aiwb-spinner{width:11px;height:11px;margin-top:3px;border-width:1.5px}
.aiwb-foot-status{white-space:nowrap;flex:none}
.aiwb-modal-backdrop{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:20px 16px;overflow:auto;background:color-mix(in srgb,var(--aiwb-mask) 72%,transparent);backdrop-filter:blur(3px)}
.aiwb-modal{display:flex;flex-direction:column;width:min(820px,100%);max-height:calc(100% - 8px);overflow:hidden;border:1px solid var(--aiwb-border-strong);border-radius:20px;background:var(--aiwb-surface);color:var(--aiwb-text);box-shadow:0 28px 80px color-mix(in srgb,var(--aiwb-mask) 78%,transparent),0 2px 8px color-mix(in srgb,var(--aiwb-mask) 45%,transparent);font-size:13px;line-height:1.55}
.aiwb-modal:focus{outline:none}
.aiwb-new-workflow{width:min(860px,100%)}
.aiwb-confirm{width:min(560px,100%)}
.aiwb-modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 13px;border-bottom:1px solid var(--aiwb-border);flex:none}
.aiwb-modal-header h2{margin:0;font-size:18px;font-weight:680;line-height:1.4;letter-spacing:-.01em}
.aiwb-modal-header p{margin:5px 0 0;max-width:680px;color:var(--aiwb-text-2);font-size:11.5px;line-height:1.65}
.aiwb-modal-body{display:flex;flex-direction:column;gap:14px;padding:15px 20px 17px;overflow:auto;min-height:0;scrollbar-gutter:stable}
.aiwb-modal-footer{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap;flex:none;padding:12px 20px 14px;border-top:1px solid var(--aiwb-border);background:color-mix(in srgb,var(--aiwb-bg) 32%,transparent)}
.aiwb-modal-footer-actions{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap}
.aiwb-modal-summary{display:flex;flex-direction:column;gap:1px;min-width:0}
.aiwb-modal-summary-main{font-size:11.5px;font-weight:650;line-height:1.5;color:var(--aiwb-text)}
.aiwb-modal-summary-seq{font-size:10.5px;line-height:1.5;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-confirm-heading{display:flex;align-items:flex-start;gap:10px;min-width:0}
.aiwb-confirm-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:11px}
.aiwb-confirm-icon-danger{background:color-mix(in srgb,var(--aiwb-danger) 10%,transparent);color:var(--aiwb-danger)}
.aiwb-confirm-icon-primary{background:color-mix(in srgb,var(--aiwb-accent) 9%,transparent);color:var(--aiwb-text)}
.aiwb-confirm-copy{min-width:0}
.aiwb-confirm-body{gap:10px}
.aiwb-confirm-points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.aiwb-confirm-point{display:flex;align-items:flex-start;gap:7px;font-size:11.5px;line-height:1.65;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-confirm-bullet{flex:none;width:5px;height:5px;border-radius:50%;background:var(--aiwb-text-3);margin-top:7px}
.aiwb-field{display:flex;flex-direction:column;gap:5px;min-width:0;border:0;padding:0;margin:0}
.aiwb-field-label{color:var(--aiwb-text);font-size:11.5px;font-weight:650;line-height:1.5;padding:0}
.aiwb-label-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}
.aiwb-counter{flex:none;color:var(--aiwb-text-2);font-size:10px;line-height:1.5;font-variant-numeric:tabular-nums;white-space:nowrap}
.aiwb-counter-over{color:var(--aiwb-danger);font-weight:650}
.aiwb-input,.aiwb-textarea{width:100%;border:1px solid var(--aiwb-border-strong);border-radius:10px;background:var(--aiwb-bg);color:var(--aiwb-text);font:inherit;font-size:12.5px;line-height:1.65;padding:8px 10px;outline:none;transition:border-color .15s ease,box-shadow .15s ease}
.aiwb-input{height:36px;padding-top:0;padding-bottom:0}
.aiwb-textarea{display:block;resize:vertical;min-height:100px}
.aiwb-input:focus-visible,.aiwb-textarea:focus-visible{border-color:var(--aiwb-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--aiwb-accent) 16%,transparent);outline:none}
.aiwb-input:disabled,.aiwb-textarea:disabled{opacity:.6;cursor:not-allowed}
.aiwb-input::placeholder,.aiwb-textarea::placeholder{color:var(--aiwb-text-2);opacity:.78}
.aiwb-field-error{color:var(--aiwb-text);font-size:10.5px;line-height:1.55;padding:5px 7px;border-radius:7px;border:1px solid color-mix(in srgb,var(--aiwb-danger) 26%,transparent);background:color-mix(in srgb,var(--aiwb-danger) 7%,transparent);overflow-wrap:anywhere}
.aiwb-link-btn{border:0;background:transparent;color:var(--aiwb-accent);font:inherit;font-size:10.5px;font-weight:600;line-height:1.5;padding:2px 3px;border-radius:5px;cursor:pointer}
.aiwb-link-btn:hover:not(:disabled){text-decoration:underline}
.aiwb-link-btn:disabled{opacity:.4;cursor:not-allowed;text-decoration:none}
.aiwb-mode-field{gap:7px}
.aiwb-mode-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.aiwb-mode-card{position:relative;display:flex;align-items:flex-start;gap:10px;min-width:0;padding:11px 12px;border:1px solid var(--aiwb-border);border-radius:14px;background:var(--aiwb-bg);cursor:pointer;transition:border-color .16s ease,background .16s ease,box-shadow .16s ease}
.aiwb-mode-card:hover{border-color:var(--aiwb-border-stronger);background:color-mix(in srgb,var(--aiwb-accent) 3%,var(--aiwb-bg))}
.aiwb-mode-card-selected{border-color:color-mix(in srgb,var(--aiwb-accent) 40%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-accent) 6%,var(--aiwb-bg));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--aiwb-accent) 18%,transparent)}
.aiwb-mode-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;border-radius:10px;background:color-mix(in srgb,var(--aiwb-text) 5%,transparent);color:var(--aiwb-text-2)}
.aiwb-mode-card-selected .aiwb-mode-icon{background:var(--aiwb-text);color:var(--aiwb-bg)}
.aiwb-mode-copy{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.aiwb-mode-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.aiwb-mode-title{font-size:12.5px;font-weight:650;line-height:1.45}
.aiwb-mode-tag{display:inline-flex;align-items:center;padding:1px 5px;border-radius:999px;border:1px solid var(--aiwb-border);color:var(--aiwb-text-2);font-size:9px;font-weight:600;line-height:1.55;white-space:nowrap}
.aiwb-mode-card-selected .aiwb-mode-tag{border-color:color-mix(in srgb,var(--aiwb-accent) 25%,var(--aiwb-border));color:var(--aiwb-text)}
.aiwb-mode-desc{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-mode-check{flex:none;width:18px;height:18px;border-radius:50%;border:1px solid var(--aiwb-border-strong);display:inline-flex;align-items:center;justify-content:center;color:var(--aiwb-text-2);margin-top:1px;background:var(--aiwb-surface)}
.aiwb-mode-card-selected .aiwb-mode-check{border-color:transparent;background:var(--aiwb-text);color:var(--aiwb-bg)}
.aiwb-choice{position:relative}
.aiwb-choice-input{position:absolute;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none}
.aiwb-choice:has(.aiwb-choice-input:focus-visible){outline:2px solid var(--aiwb-accent);outline-offset:2px}
.aiwb-choice:has(.aiwb-choice-input:disabled){cursor:not-allowed;opacity:.65}
.aiwb-steps-head{display:flex;align-items:flex-end;justify-content:space-between;gap:8px 12px;flex-wrap:wrap}
.aiwb-steps{display:flex;flex-direction:column;gap:0}
.aiwb-step-card{display:flex;flex-direction:column;gap:10px;padding:12px 12px 13px;border:1px solid var(--aiwb-border);border-radius:15px;background:var(--aiwb-bg);min-width:0}
.aiwb-step-card + .aiwb-step-card{margin-top:9px}
.aiwb-step-card-invalid{border-color:color-mix(in srgb,var(--aiwb-danger) 34%,var(--aiwb-border))}
.aiwb-step-head{display:flex;align-items:flex-start;gap:9px;min-width:0}
.aiwb-step-index{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;border-radius:9px;background:var(--aiwb-text);color:var(--aiwb-bg);font-size:10px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02em}
.aiwb-step-titlewrap{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
.aiwb-step-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;font-weight:650;line-height:1.5}
.aiwb-step-role{display:inline-flex;align-items:center;padding:1px 5px;border-radius:999px;background:color-mix(in srgb,var(--aiwb-text) 6%,transparent);color:var(--aiwb-text-2);font-size:9px;font-weight:600;line-height:1.55;white-space:nowrap}
.aiwb-step-sub{color:var(--aiwb-text-2);font-size:10.5px;line-height:1.55;overflow-wrap:anywhere}
.aiwb-step-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.aiwb-agent-field{border:0;padding:0;margin:0;min-width:0;display:flex;flex-direction:column;gap:5px}
.aiwb-agent-field legend{padding:0;margin-bottom:4px}
.aiwb-agent-picker{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.aiwb-agent-option{display:flex;align-items:center;gap:7px;min-width:0;min-height:38px;padding:5px 8px;border:1px solid var(--aiwb-border);border-radius:10px;background:var(--aiwb-surface);cursor:pointer;transition:border-color .15s ease,background .15s ease}
.aiwb-agent-option:hover{border-color:var(--aiwb-border-stronger)}
.aiwb-agent-option-selected{border-color:color-mix(in srgb,var(--aiwb-accent) 40%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-accent) 6%,var(--aiwb-surface))}
.aiwb-agent-option-unavailable{opacity:.68}
.aiwb-agent-option-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:0}
.aiwb-agent-option-name{font-size:11.5px;font-weight:600;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aiwb-agent-option-status{color:var(--aiwb-text-2);font-size:9.5px;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-agent-option-check{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;color:var(--aiwb-text)}
.aiwb-step-connector{display:flex;align-items:center;justify-content:center;gap:8px;padding:5px 0;color:var(--aiwb-text-2);font-size:9px;font-weight:600;letter-spacing:.03em;line-height:1.5}
.aiwb-step-connector-line{flex:1;height:1px;background:var(--aiwb-border)}
.aiwb-step-connector-label{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border:1px solid var(--aiwb-border);border-radius:999px;background:var(--aiwb-bg);white-space:nowrap}
.aiwb-steps-foot{display:flex;align-items:center;gap:8px 10px;flex-wrap:wrap;margin-top:9px}
.aiwb-form-note{display:flex;align-items:flex-start;gap:8px;padding:9px 10px;border:1px solid var(--aiwb-border);border-radius:11px;background:color-mix(in srgb,var(--aiwb-accent) 4%,var(--aiwb-bg));color:var(--aiwb-text-2);font-size:10.5px;line-height:1.65}
.aiwb-form-note-icon{flex:none;margin-top:1px;color:var(--aiwb-text)}
.aiwb-form-note p{margin:0;overflow-wrap:anywhere}
@keyframes aiwb-spin{to{transform:rotate(360deg)}}
@keyframes aiwb-pulse{0%,100%{opacity:1}50%{opacity:.42}}
@keyframes aiwb-dot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@keyframes aiwb-indeterminate{0%{transform:translateX(-110%)}100%{transform:translateX(330%)}}
@container (max-width:900px){
  .aiwb-workspace{grid-template-columns:minmax(0,1fr);gap:12px}
  .aiwb-list-pane{position:static;max-height:none;padding:11px 11px 10px;border-radius:18px}
  .aiwb-list-pane .aiwb-wf-list{flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:2px 2px 6px;scroll-snap-type:x proximity;gap:6px}
  .aiwb-list-pane .aiwb-wf-item{flex:0 0 264px;width:264px;scroll-snap-align:start}
  .aiwb-list-pane .aiwb-wf-item:not([aria-current="true"]){border-color:var(--aiwb-border);background:color-mix(in srgb,var(--aiwb-surface) 68%,transparent)}
  .aiwb-list-pane .aiwb-empty{width:100%}
  .aiwb-back-btn{display:inline-flex}
}
@media (max-width:760px){
  .aiwb-content{padding:14px 12px 24px;gap:12px}
  .aiwb-hero{padding:16px;border-radius:20px;gap:14px}
  .aiwb-hero-main{gap:10px;flex-basis:100%}
  .aiwb-hero-mark{width:40px;height:40px;border-radius:13px}
  .aiwb-title{font-size:24px}
  .aiwb-subtitle{font-size:12px;line-height:1.7}
  .aiwb-hero-actions{width:100%;justify-content:space-between}
  .aiwb-overview{border-radius:16px}
  .aiwb-stat{flex:1 1 138px;padding:10px 11px;gap:8px}
  .aiwb-stat-icon{width:30px;height:30px;border-radius:9px}
  .aiwb-stat-value{font-size:21px}
  .aiwb-quota{border-radius:16px}
  .aiwb-quota-bar{padding:10px 11px;gap:9px 10px}
  .aiwb-quota-intro{flex:1 1 100%}
  .aiwb-quota-chips{flex:1 1 100%}
  .aiwb-quota-actions{margin-left:0;flex:1 1 100%;justify-content:flex-start}
  .aiwb-quota-detail{padding:10px}
  .aiwb-quota-grid{grid-template-columns:1fr}
  .aiwb-quota-notice{margin:0 11px 10px}
  .aiwb-detail{border-radius:18px}
  .aiwb-detail-head{padding:14px 14px 12px}
  .aiwb-detail-title{font-size:20px}
  .aiwb-detail-actions{padding:9px 14px}
  .aiwb-action-group-end{margin-left:0;flex:1 1 100%}
  .aiwb-action-feedback{margin:9px 14px 0}
  .aiwb-detail-notice{margin:12px 14px 0}
  .aiwb-detail-progress{margin:12px 14px 0;padding:10px 11px}
  .aiwb-cwd{justify-content:flex-start}
  .aiwb-thread{padding:13px 14px 15px}
  .aiwb-foot{padding:10px 14px 11px}
  .aiwb-board-head{padding:13px 14px 11px}
  .aiwb-board-actions{width:100%;justify-content:flex-start}
  .aiwb-board-alert{margin:10px 14px 0}
  .aiwb-board .aiwb-thread{padding:13px 14px 15px}
  .aiwb-board .aiwb-foot{padding:10px 14px 11px}
  .aiwb-director-main{max-width:calc(100% - 40px)}
  .aiwb-export-menu{left:0;right:auto}
  .aiwb-modal-backdrop{padding:10px}
  .aiwb-modal{max-height:calc(100% - 4px);border-radius:18px}
  .aiwb-modal-header{padding:14px 14px 11px}
  .aiwb-modal-body{padding:12px 14px 14px;gap:12px}
  .aiwb-modal-footer{padding:10px 14px 12px}
  .aiwb-footer{font-size:10px}
}
@media (max-width:480px){
  .aiwb-modal-footer-actions{width:100%;margin-left:0}
  .aiwb-mode-grid{grid-template-columns:1fr}
  .aiwb-agent-picker{grid-template-columns:1fr}
  .aiwb-member{padding:11px 11px 12px}
  .aiwb-member .aiwb-avatar{width:30px;height:30px;border-radius:9px}
  .aiwb-member .aiwb-avatar .aiwb-agent-mark{width:30px;height:30px;border-radius:9px;font-size:9px}
  .aiwb-director-main{max-width:calc(100% - 32px)}
  .aiwb-thread{padding:12px 11px 13px}
  .aiwb-board .aiwb-thread{padding:12px 11px 13px}
  .aiwb-tab{padding:6px 7px;font-size:10.5px}
  .aiwb-export-menu{width:min(234px,calc(100vw - 44px))}
}
@media (prefers-reduced-motion:reduce){
  .aiwb-page *,.aiwb-board *,.aiwb-modal-backdrop *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}
  .aiwb-spinner{animation:none!important;border-top-color:var(--aiwb-accent)}
  .aiwb-thinking-dots span{animation:none!important;opacity:.65}
  .aiwb-connection-live .aiwb-connection-dot,.aiwb-pill-cancel-pending .aiwb-pill-dot,.aiwb-live-dot{animation:none!important}
  .aiwb-progress-indeterminate .aiwb-progress-fill{animation:none!important;transform:none!important;width:34%}
  .aiwb-chevron{transition:none!important}
}

/* ===== v1.1 · 04 青靛协同控制台 (Teal-Indigo Ops) ===== */
@keyframes aiwb-segment-breathe{0%,100%{opacity:1}50%{opacity:.55}}
.aiwb-page{background-image:none;background-color:var(--aiwb-bg);color:var(--aiwb-text);font-size:13px;line-height:1.55}
.aiwb-content{padding:18px clamp(14px,2.4vw,28px) 28px;gap:12px}
.aiwb-mono,.aiwb-path,.aiwb-code{font-variant-numeric:tabular-nums}
.aiwb-hero{padding:16px 18px;gap:14px 20px;border:1px solid var(--aiwb-border);border-top:2px solid var(--aiwb-accent);border-radius:14px;background:var(--aiwb-surface);box-shadow:none}
.aiwb-hero-virtual{background:linear-gradient(135deg,color-mix(in srgb,var(--aiwb-accent-2) 5%,var(--aiwb-surface)),var(--aiwb-surface) 48%);border-top-color:var(--aiwb-accent-2)}
.aiwb-hero-main{gap:12px;flex:1 1 420px}
.aiwb-hero-mark{width:44px;height:44px;border-radius:10px;border:1px solid color-mix(in srgb,var(--aiwb-accent) 28%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-accent) 11%,var(--aiwb-surface));color:var(--aiwb-accent);box-shadow:none}
.aiwb-hero-mark-virtual{width:46px;height:46px;border-radius:50%;border-color:color-mix(in srgb,var(--aiwb-accent-2) 34%,var(--aiwb-border));background:transparent;padding:0}
.aiwb-hero-mark .aiwb-agent-mark{width:44px;height:44px;border-radius:10px;padding:0;border:0}
.aiwb-hero-mark-virtual .aiwb-agent-mark{width:44px;height:44px;border-radius:50%;border:0;background:transparent}
.aiwb-hero-eyebrow{gap:6px;font-size:10.5px;letter-spacing:.09em;color:var(--aiwb-text-2)}
.aiwb-hero-dot{width:5px;height:5px;box-shadow:0 0 0 3px color-mix(in srgb,var(--aiwb-accent) 14%,transparent)}
.aiwb-title{font-size:24px;line-height:1.25;letter-spacing:-.025em}
.aiwb-subtitle{margin-top:5px;font-size:12.5px;line-height:1.7;color:var(--aiwb-text-2)}
.aiwb-hero-actions{gap:8px}
.aiwb-connection{font-size:11px;color:var(--aiwb-text-2)}
.aiwb-virtual-pill{display:inline-flex;align-items:center;gap:4px;flex:none;padding:2px 6px;border:1px solid color-mix(in srgb,var(--aiwb-accent-2) 32%,var(--aiwb-border));border-radius:5px;background:color-mix(in srgb,var(--aiwb-accent-2) 10%,transparent);color:color-mix(in srgb,var(--aiwb-accent-2) 78%,var(--aiwb-text));font-size:9.5px;font-weight:650;line-height:1.5;letter-spacing:.02em;white-space:nowrap}
.aiwb-virtual-pill-sm{padding:1px 5px;font-size:9px}

/* Controls, badges and focus */
.aiwb-btn{min-height:34px;padding:0 12px;border-radius:8px;font-size:12px;font-weight:600;letter-spacing:.005em}
.aiwb-btn-sm{min-height:28px;padding:0 9px;border-radius:7px;font-size:11px}
.aiwb-btn-primary{background:var(--aiwb-accent);border-color:var(--aiwb-accent);color:var(--aiwb-on-accent)}
.aiwb-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--aiwb-accent) 87%,var(--aiwb-text));border-color:transparent}
.aiwb-btn-secondary{border-color:var(--aiwb-border-strong);background:var(--aiwb-surface);color:var(--aiwb-text)}
.aiwb-btn-secondary:hover:not(:disabled){background:var(--aiwb-elevated);border-color:var(--aiwb-border-stronger)}
.aiwb-btn-ghost{color:var(--aiwb-text-2)}
.aiwb-btn-ghost:hover:not(:disabled){background:var(--aiwb-elevated);color:var(--aiwb-text)}
.aiwb-icon-btn{border-radius:8px;border-color:var(--aiwb-border);background:var(--aiwb-surface);color:var(--aiwb-text-2)}
.aiwb-icon-btn:hover:not(:disabled){background:var(--aiwb-elevated);border-color:var(--aiwb-border-strong);color:var(--aiwb-text)}
.aiwb-icon-btn-sm{border-radius:7px}
.aiwb-badge,.aiwb-pill{border-radius:6px;font-size:10.5px;letter-spacing:.005em}
.aiwb-pill{padding:2px 7px}
.aiwb-mode-tag,.aiwb-step-role,.aiwb-logkind,.aiwb-empty-command{border-radius:5px}
.aiwb-filter-chip{min-height:26px;border-radius:6px}
.aiwb-filter-chip[aria-pressed="true"]{background:color-mix(in srgb,var(--aiwb-accent) 11%,var(--aiwb-surface));border-color:color-mix(in srgb,var(--aiwb-accent) 36%,var(--aiwb-border));color:var(--aiwb-accent)}
.aiwb-filter-num{border-radius:4px;background:color-mix(in srgb,var(--aiwb-text) 6%,transparent)}
.aiwb-tab{border-radius:6px 6px 0 0;font-size:11px}
.aiwb-tab[aria-selected="true"]{color:var(--aiwb-accent);border-bottom-color:var(--aiwb-accent);background:color-mix(in srgb,var(--aiwb-accent) 6%,transparent)}
.aiwb-tab[aria-selected="true"] .aiwb-tab-count{background:color-mix(in srgb,var(--aiwb-accent) 14%,transparent);color:var(--aiwb-accent)}
.aiwb-link-btn{font-size:11px;color:var(--aiwb-accent)}
.aiwb-input,.aiwb-textarea,.aiwb-search-input{border-radius:8px;background:var(--aiwb-bg);border-color:var(--aiwb-border-strong);font-size:12px}
.aiwb-search-input{height:33px;padding:0 32px 0 31px}
.aiwb-input:focus-visible,.aiwb-textarea:focus-visible,.aiwb-search-input:focus-visible{border-color:var(--aiwb-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--aiwb-accent) 18%,transparent);outline:none}
.aiwb-counts,.aiwb-hint,.aiwb-quota-note,.aiwb-wf-count,.aiwb-board-kicker,.aiwb-detail-kicker,.aiwb-board-meta{font-size:10.5px}

/* Overview */
.aiwb-overview{border-radius:14px;box-shadow:none;background:var(--aiwb-border)}
.aiwb-stat{padding:12px 13px;gap:9px}
.aiwb-stat[aria-pressed="true"]{background:color-mix(in srgb,var(--aiwb-accent) 7%,var(--aiwb-surface));box-shadow:inset 0 -2px 0 var(--aiwb-accent)}
.aiwb-stat-icon{width:32px;height:32px;border-radius:9px}
.aiwb-stat-icon-brand{background:color-mix(in srgb,var(--aiwb-accent) 12%,transparent);color:var(--aiwb-accent)}
.aiwb-stat-label{font-size:11px;color:var(--aiwb-text-2)}
.aiwb-stat-value{font-size:22px;font-variant-numeric:tabular-nums}
.aiwb-stat-hint{font-size:10.5px;color:var(--aiwb-text-2)}

/* Quota strip and identity cues */
.aiwb-quota{border-radius:14px;background:var(--aiwb-surface);box-shadow:none}
.aiwb-quota-bar{padding:10px 12px;gap:9px 12px}
.aiwb-quota-icon{border-radius:8px;background:color-mix(in srgb,var(--aiwb-accent) 12%,transparent);color:var(--aiwb-accent)}
.aiwb-quota-heading .aiwb-quota-title{font-size:12.5px}
.aiwb-quota-chips{flex:1 1 440px;gap:7px}
.aiwb-quota-chip{position:relative;align-items:flex-start;flex:1 1 260px;padding:8px 9px 8px 11px;border-radius:8px;background:var(--aiwb-bg);border-color:var(--aiwb-border);box-shadow:inset 3px 0 0 var(--aiwb-identity,var(--aiwb-border-strong))}
.aiwb-quota-chip > .aiwb-agent-mark{margin-top:1px}
.aiwb-quota-chip[data-kind="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-quota-chip[data-kind="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-quota-chip-warn{border-color:color-mix(in srgb,var(--aiwb-warning-fill) 48%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-warning-fill) 8%,var(--aiwb-surface))}
.aiwb-quota-chip-main{gap:3px;width:100%}
.aiwb-quota-summary-groups{display:flex;flex-direction:column;gap:6px;width:100%;margin-top:4px}
.aiwb-quota-summary-group{display:flex;flex-direction:column;gap:3px;min-width:0}
.aiwb-quota-summary-group + .aiwb-quota-summary-group{padding-top:6px;border-top:1px dashed var(--aiwb-border)}
.aiwb-quota-summary-group-name{display:block;font-size:9.5px;font-weight:600;line-height:1.35;letter-spacing:.02em;color:var(--aiwb-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-quota-summary-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.aiwb-quota-mini{display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;padding:4px 7px;border:1px solid var(--aiwb-border);border-radius:6px;background:var(--aiwb-surface)}
.aiwb-quota-mini-label{font-size:10px;font-weight:550;line-height:1.4;color:var(--aiwb-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-quota-mini-value{font-size:11.5px;font-weight:650;line-height:1.4;font-variant-numeric:tabular-nums;color:var(--aiwb-text);white-space:nowrap}
.aiwb-quota-mini-value.aiwb-quota-tone-warn{color:var(--aiwb-warning)}
.aiwb-quota-mini-value.aiwb-quota-tone-danger{color:var(--aiwb-danger)}
.aiwb-quota-detail{padding:11px 12px 12px;background:color-mix(in srgb,var(--aiwb-bg) 60%,transparent)}
.aiwb-quota-card{--aiwb-identity:var(--aiwb-border-strong);position:relative;padding:12px;border-radius:10px;background:var(--aiwb-bg);border-color:var(--aiwb-border);box-shadow:inset 3px 0 0 var(--aiwb-identity)}
.aiwb-quota-card[data-kind="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-quota-card[data-kind="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-quota-name-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
.aiwb-quota-name{font-size:12.5px}
.aiwb-quota-sub,.aiwb-quota-chip-sub,.aiwb-quota-window-reset,.aiwb-quota-extra{font-size:10.5px;color:var(--aiwb-text-2)}
.aiwb-quota-chip-name{font-size:11.5px}

/* Workflow list */
.aiwb-list-pane{border-radius:14px;padding:11px 10px 10px;background:var(--aiwb-surface);box-shadow:none}
.aiwb-list-title{font-size:12.5px}
.aiwb-wf-list{gap:2px}
.aiwb-wf-item{padding:9px 9px 8px;border-radius:9px;gap:6px}
.aiwb-wf-item:hover{background:var(--aiwb-elevated)}
.aiwb-wf-item[aria-current="true"]{background:color-mix(in srgb,var(--aiwb-accent) 8%,var(--aiwb-surface));border-color:color-mix(in srgb,var(--aiwb-accent) 32%,var(--aiwb-border));box-shadow:inset 3px 0 0 var(--aiwb-accent)}
.aiwb-wf-name{font-size:12.5px;font-weight:600}
.aiwb-wf-meta{font-size:10.5px;color:var(--aiwb-text-2)}
.aiwb-list-head{padding:1px 3px 2px}

/* Detail and inline group chat */
.aiwb-detail{border-radius:14px;box-shadow:none;background:var(--aiwb-surface)}
.aiwb-detail-head{padding:16px 18px 13px;background:var(--aiwb-surface)}
.aiwb-detail-title{margin:5px 0 8px;font-size:19px;font-weight:650;letter-spacing:-.015em}
.aiwb-detail-actions{padding:8px 18px}
.aiwb-action-feedback{margin:8px 18px 0;border-radius:8px}
.aiwb-detail-notice{margin:10px 18px 0}
.aiwb-detail-progress{margin:12px 18px 0;padding:10px 12px;border-radius:10px;background:var(--aiwb-bg)}
.aiwb-progress-label{font-size:11px}
.aiwb-progress-time{font-size:10.5px}
.aiwb-cwd{gap:5px;font-size:10.5px}
.aiwb-state-card{border-radius:14px}
.aiwb-board{border-radius:14px;background:var(--aiwb-surface);box-shadow:none}
.aiwb-board-head{padding:12px 14px 10px;background:var(--aiwb-surface)}
.aiwb-board-title{font-size:15px;font-weight:650}
.aiwb-board-meta{font-size:10.5px}
.aiwb-board .aiwb-thread{padding:12px 13px 14px}
.aiwb-thread{padding:13px 16px 15px;gap:11px}
.aiwb-director-row{gap:8px}
.aiwb-director-bubble{padding:10px 12px;border:1px solid color-mix(in srgb,var(--aiwb-accent-2) 34%,var(--aiwb-border));border-radius:11px 4px 11px 11px;background:color-mix(in srgb,var(--aiwb-accent-2) 7%,var(--aiwb-surface));font-size:12px;line-height:1.7}
.aiwb-director-promise{border-top-color:color-mix(in srgb,var(--aiwb-accent-2) 24%,var(--aiwb-border))}
.aiwb-director-role{font-size:11.5px}
.aiwb-director-sub{font-size:10.5px}
.aiwb-member{--aiwb-identity:var(--aiwb-border-strong);gap:9px;padding:11px 12px 12px;border-radius:10px;background:var(--aiwb-surface);box-shadow:inset 3px 0 0 var(--aiwb-identity)}
.aiwb-member[data-agent="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-member[data-agent="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-member[data-agent="dsh"]{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-member-running{border-color:color-mix(in srgb,var(--aiwb-accent) 30%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-accent) 4%,var(--aiwb-surface))}
.aiwb-member-failed{border-color:color-mix(in srgb,var(--aiwb-danger) 32%,var(--aiwb-border))}
.aiwb-member-name{font-size:12.5px}
.aiwb-member-role{font-size:10.5px}
.aiwb-instruction,.aiwb-preview,.aiwb-result,.aiwb-loglist,.aiwb-tab-empty,.aiwb-attempt{border-radius:8px}
.aiwb-instruction{background:color-mix(in srgb,var(--aiwb-bg) 72%,transparent)}
.aiwb-preview-label,.aiwb-instruction-label,.aiwb-subhead{font-size:10px}
.aiwb-live,.aiwb-fail{border-radius:8px}
.aiwb-export-menu{border-radius:10px}
.aiwb-foot{padding:9px 16px 11px;font-size:10.5px}
.aiwb-footer{font-size:10.5px}

/* Avatars: official monotone marks and original virtual portraits */
.aiwb-agent-mark{position:relative;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;flex:none;overflow:visible;border:1px solid var(--aiwb-border);border-radius:6px;background:var(--aiwb-surface);color:var(--aiwb-text);font-size:0;line-height:1}
.aiwb-art-wrap{display:inline-flex;align-items:center;justify-content:center;flex:none;width:100%;height:100%;overflow:hidden;border-radius:inherit}
.aiwb-avatar-img{display:block;width:100%;height:100%;object-fit:cover;object-position:center;border-radius:inherit;pointer-events:none;user-select:none}
.aiwb-agent-mark svg{display:block;width:100%;height:100%}
.aiwb-agent-mark-sm{width:18px;height:18px;border-radius:5px}
.aiwb-mark-codex{--aiwb-identity:var(--aiwb-codex);background:color-mix(in srgb,var(--aiwb-codex) 10%,var(--aiwb-surface));border-color:color-mix(in srgb,var(--aiwb-codex) 38%,var(--aiwb-border))}
.aiwb-mark-ag{--aiwb-identity:var(--aiwb-antigravity);background:color-mix(in srgb,var(--aiwb-antigravity) 10%,var(--aiwb-surface));border-color:color-mix(in srgb,var(--aiwb-antigravity) 38%,var(--aiwb-border))}
.aiwb-mark-dsh{--aiwb-identity:var(--aiwb-dsh);background:color-mix(in srgb,var(--aiwb-dsh) 10%,var(--aiwb-surface));border-color:color-mix(in srgb,var(--aiwb-dsh) 38%,var(--aiwb-border))}
.aiwb-mark-neutral{--aiwb-identity:var(--aiwb-text-3);background:var(--aiwb-elevated);border-color:var(--aiwb-border)}
.aiwb-agent-mark-official{padding:3px;background:var(--aiwb-surface);color:var(--aiwb-text)}
.aiwb-agent-mark-sm.aiwb-agent-mark-official{padding:2px}
.aiwb-agent-mark-official.aiwb-mark-codex{border-color:color-mix(in srgb,var(--aiwb-codex) 48%,var(--aiwb-border))}
.aiwb-agent-mark-official.aiwb-mark-ag{border-color:color-mix(in srgb,var(--aiwb-antigravity) 48%,var(--aiwb-border))}
.aiwb-agent-mark-official.aiwb-mark-dsh{border-color:color-mix(in srgb,var(--aiwb-dsh) 48%,var(--aiwb-border))}
.aiwb-logo-deepseek{color:var(--aiwb-official-deepseek)}
.aiwb-logo-codex{color:var(--aiwb-official-codex)}
.aiwb-logo-antigravity{color:var(--aiwb-official-antigravity)}
.aiwb-agent-mark-virtual{padding:0;border-color:color-mix(in srgb,var(--aiwb-identity) 52%,var(--aiwb-border))}
.aiwb-avatar{width:34px;height:34px;border-radius:9px;overflow:visible;background:transparent;color:inherit}
.aiwb-avatar .aiwb-agent-mark{width:34px;height:34px;border-radius:9px}
.aiwb-avatar .aiwb-agent-mark.aiwb-agent-mark-official{padding:5px}
.aiwb-avatar .aiwb-agent-mark.aiwb-agent-mark-director.aiwb-agent-mark-official{padding:6px}
.aiwb-avatar-director{background:transparent;color:inherit;font-size:inherit;font-weight:inherit;letter-spacing:0}
.aiwb-avatar-director .aiwb-agent-mark{border-color:color-mix(in srgb,var(--aiwb-accent-2) 46%,var(--aiwb-border))}
.aiwb-avatar-badge{position:absolute;right:1px;bottom:1px;z-index:2;display:inline-flex;align-items:center;justify-content:center;min-width:12px;height:12px;padding:0 2px;border:1px solid var(--aiwb-surface);border-radius:999px;background:var(--aiwb-accent-2);color:var(--aiwb-surface);font-size:8px;font-weight:750;line-height:1;letter-spacing:0;pointer-events:none}
.aiwb-hero-mark .aiwb-avatar-badge{min-width:14px;height:14px;font-size:9px}
.aiwb-page[data-avatar-mode="virtual"] .aiwb-agent-mark,.aiwb-page[data-avatar-mode="virtual"] .aiwb-avatar,.aiwb-board[data-avatar-mode="virtual"] .aiwb-agent-mark,.aiwb-board[data-avatar-mode="virtual"] .aiwb-avatar{border-radius:50%}
.aiwb-page[data-avatar-mode="virtual"] .aiwb-agent-mark-virtual{border-color:color-mix(in srgb,var(--aiwb-identity) 58%,var(--aiwb-surface))}
.aiwb-page[data-avatar-mode="virtual"] .aiwb-avatar .aiwb-agent-mark,.aiwb-board[data-avatar-mode="virtual"] .aiwb-avatar .aiwb-agent-mark{box-shadow:0 0 0 1px color-mix(in srgb,var(--aiwb-surface) 80%,transparent),0 2px 6px -3px color-mix(in srgb,var(--aiwb-mask) 42%,transparent)}
.aiwb-persona-tag{display:inline-flex;align-items:center;padding:1px 6px;border:1px solid color-mix(in srgb,var(--aiwb-accent-2) 28%,var(--aiwb-border));border-radius:5px;background:color-mix(in srgb,var(--aiwb-accent-2) 8%,transparent);color:color-mix(in srgb,var(--aiwb-accent-2) 78%,var(--aiwb-text));font-size:10px;font-weight:650;line-height:1.5;letter-spacing:.01em;white-space:nowrap}
.aiwb-persona-tag-compact{padding:0 5px;font-size:9.5px}
.aiwb-progress-segmented{display:flex;gap:3px;padding:0;background:transparent;border-radius:3px;overflow:visible}
.aiwb-progress-sm.aiwb-progress-segmented{gap:2px}
.aiwb-progress-segment{display:block;flex:1 1 0;min-width:2px;height:100%;border-radius:3px;transition:background-color .2s ease,opacity .2s ease}
.aiwb-progress-segment.aiwb-progress-muted{background:color-mix(in srgb,var(--aiwb-border-strong) 82%,transparent)}
.aiwb-progress-segment-running{animation:aiwb-segment-breathe 1.8s ease-in-out infinite}

/* New workflow modal */
.aiwb-modal{border-radius:14px;border-color:var(--aiwb-border-strong);background:var(--aiwb-surface)}
.aiwb-modal-header{padding:16px 18px 12px}
.aiwb-modal-header h2{font-size:17px;font-weight:650}
.aiwb-modal-header p{font-size:11.5px}
.aiwb-modal-body{padding:14px 18px 16px;gap:12px}
.aiwb-modal-footer{padding:11px 18px 13px}
.aiwb-field-label{font-size:12px}
.aiwb-mode-card{border-radius:10px;background:var(--aiwb-surface)}
.aiwb-mode-card-selected{border-color:color-mix(in srgb,var(--aiwb-accent) 42%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-accent) 7%,var(--aiwb-surface));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--aiwb-accent) 20%,transparent)}
.aiwb-mode-icon{border-radius:8px}
.aiwb-mode-card-selected .aiwb-mode-icon{background:var(--aiwb-accent);color:var(--aiwb-on-accent)}
.aiwb-mode-check{border-radius:6px}
.aiwb-mode-card-selected .aiwb-mode-check{border-color:transparent;background:var(--aiwb-accent);color:var(--aiwb-on-accent)}
.aiwb-step-card{border-radius:10px;background:var(--aiwb-bg)}
.aiwb-step-index{border:1px solid color-mix(in srgb,var(--aiwb-accent) 28%,var(--aiwb-border));border-radius:7px;background:color-mix(in srgb,var(--aiwb-accent) 10%,var(--aiwb-surface));color:var(--aiwb-accent)}
.aiwb-agent-option{--aiwb-identity:var(--aiwb-border-strong);min-height:40px;border-radius:8px;background:var(--aiwb-surface)}
.aiwb-agent-option[data-agent="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-agent-option[data-agent="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-agent-option-selected{border-color:color-mix(in srgb,var(--aiwb-identity) 46%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-identity) 8%,var(--aiwb-surface))}
.aiwb-agent-option-selected .aiwb-agent-option-check{color:var(--aiwb-identity)}
.aiwb-agent-option-name{font-size:11.5px}
.aiwb-agent-option-status{font-size:10px}
.aiwb-form-note{border-radius:8px}

/* Appearance and virtual persona dialog */
.aiwb-appearance{width:min(760px,100%)}
.aiwb-appearance-heading{display:flex;align-items:flex-start;gap:10px;min-width:0}
.aiwb-appearance-body{gap:11px}
.aiwb-setting-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:13px 14px;border:1px solid var(--aiwb-border);border-radius:12px;background:var(--aiwb-bg)}
.aiwb-setting-copy{min-width:0;display:flex;flex-direction:column;gap:3px}
.aiwb-setting-title{font-size:13px;font-weight:650;line-height:1.5;color:var(--aiwb-text)}
.aiwb-setting-desc{margin:0;font-size:11.5px;line-height:1.7;color:var(--aiwb-text-2)}
.aiwb-switch{position:relative;display:inline-flex;align-items:center;flex:none;width:48px;height:28px;padding:3px;border:1px solid var(--aiwb-border-stronger);border-radius:999px;background:var(--aiwb-elevated);cursor:pointer;transition:background .18s ease,border-color .18s ease}
.aiwb-switch[aria-checked="true"]{background:var(--aiwb-accent);border-color:var(--aiwb-accent)}
.aiwb-switch:focus-visible{outline:2px solid var(--aiwb-accent);outline-offset:2px}
.aiwb-switch-thumb{display:block;width:20px;height:20px;border-radius:50%;border:1px solid color-mix(in srgb,var(--aiwb-border-stronger) 70%,transparent);background:var(--aiwb-surface);box-shadow:0 1px 2px color-mix(in srgb,var(--aiwb-mask) 28%,transparent);transition:transform .18s ease,background-color .18s ease}
.aiwb-switch[aria-checked="true"] .aiwb-switch-thumb{transform:translateX(20px);border-color:transparent;background:var(--aiwb-on-accent)}
.aiwb-appearance-status{display:flex;align-items:center;gap:6px;font-size:11px;line-height:1.5;color:var(--aiwb-text-2)}
.aiwb-status-dot{width:6px;height:6px;flex:none;border-radius:50%;background:var(--aiwb-accent)}
.aiwb-status-dot-virtual{background:var(--aiwb-accent-2)}
.aiwb-appearance-preview{display:flex;flex-direction:column;gap:9px;padding:11px;border:1px solid var(--aiwb-border);border-radius:12px;background:var(--aiwb-bg)}
.aiwb-appearance-preview-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px 12px;flex-wrap:wrap}
.aiwb-appearance-preview-title{font-size:11px;font-weight:650;letter-spacing:.04em;color:var(--aiwb-text)}
.aiwb-appearance-preview-hint{font-size:10px;color:var(--aiwb-text-2)}
.aiwb-appearance-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.aiwb-appearance-card{--aiwb-identity:var(--aiwb-border-strong);display:flex;align-items:center;gap:10px;min-width:0;padding:10px;border:1px solid var(--aiwb-border);border-radius:10px;background:var(--aiwb-surface);box-shadow:inset 3px 0 0 var(--aiwb-identity)}
.aiwb-appearance-card[data-entity="director"]{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-appearance-card[data-entity="codex"]{--aiwb-identity:var(--aiwb-codex)}
.aiwb-appearance-card[data-entity="antigravity"]{--aiwb-identity:var(--aiwb-antigravity)}
.aiwb-appearance-card[data-entity="dsh"]{--aiwb-identity:var(--aiwb-dsh)}
.aiwb-appearance-avatar{display:inline-flex;align-items:center;justify-content:center;flex:none}
.aiwb-appearance-avatar .aiwb-agent-mark{width:46px;height:46px;border-radius:11px}
.aiwb-appearance-avatar .aiwb-agent-mark.aiwb-agent-mark-official{padding:7px;border-radius:11px}
.aiwb-appearance-copy{min-width:0;display:flex;flex-direction:column;gap:1px}
.aiwb-appearance-platform{font-size:10.5px;font-weight:650;letter-spacing:.02em;color:var(--aiwb-text-2)}
.aiwb-appearance-name{font-size:12px;font-weight:650;line-height:1.5;color:var(--aiwb-text);overflow-wrap:anywhere}
.aiwb-appearance-tagline{font-size:10px;line-height:1.5;color:var(--aiwb-text-2);overflow-wrap:anywhere}
.aiwb-appearance-note{display:flex;align-items:flex-start;gap:7px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--aiwb-accent) 18%,var(--aiwb-border));border-radius:8px;background:color-mix(in srgb,var(--aiwb-accent) 5%,transparent);color:var(--aiwb-text-2);font-size:10.5px;line-height:1.65}
.aiwb-appearance-note > svg{flex:none;margin-top:2px;color:var(--aiwb-accent)}
.aiwb-appearance-note p{margin:0;overflow-wrap:anywhere}
.aiwb-appearance-note-warn{border-color:color-mix(in srgb,var(--aiwb-warning-fill) 32%,var(--aiwb-border));background:color-mix(in srgb,var(--aiwb-warning-fill) 7%,transparent);color:color-mix(in srgb,var(--aiwb-warning) 72%,var(--aiwb-text))}
.aiwb-appearance-note-warn > svg{color:var(--aiwb-warning)}

/* Shadows: only overlays keep a light elevation, dark mode relies on borders. */
.aiwb-modal-backdrop{background:color-mix(in srgb,var(--aiwb-mask) 46%,transparent);backdrop-filter:blur(2px)}
.aiwb-modal{box-shadow:0 22px 54px -28px color-mix(in srgb,var(--aiwb-mask) 62%,transparent),0 2px 6px color-mix(in srgb,var(--aiwb-mask) 24%,transparent)}
.aiwb-export-menu{box-shadow:0 14px 36px -18px color-mix(in srgb,var(--aiwb-mask) 58%,transparent),0 2px 6px color-mix(in srgb,var(--aiwb-mask) 22%,transparent)}
body[data-ds-dark-theme] .aiwb-modal-backdrop{background:color-mix(in srgb,var(--aiwb-mask) 72%,transparent)}
body[data-ds-dark-theme] .aiwb-modal,body[data-ds-dark-theme] .aiwb-export-menu{box-shadow:none}
.aiwb-appearance .aiwb-modal-body{scrollbar-gutter:auto}

@media (max-width:760px){
  .aiwb-content{padding:12px 10px 22px;gap:10px}
  .aiwb-hero{padding:13px 14px;gap:11px;border-radius:12px}
  .aiwb-hero-main{gap:10px;flex-basis:100%}
  .aiwb-hero-mark{width:40px;height:40px;border-radius:9px}
  .aiwb-hero-mark-virtual{width:42px;height:42px;border-radius:50%}
  .aiwb-hero-mark .aiwb-agent-mark,.aiwb-hero-mark-virtual .aiwb-agent-mark{width:38px;height:38px}
  .aiwb-hero-mark-virtual .aiwb-agent-mark{width:40px;height:40px}
  .aiwb-title{font-size:21px}
  .aiwb-subtitle{font-size:12px;line-height:1.68}
  .aiwb-hero-actions{width:100%;justify-content:flex-start;gap:7px}
  .aiwb-hero-actions .aiwb-btn-primary{margin-left:auto}
  .aiwb-overview{border-radius:12px}
  .aiwb-stat{padding:10px 10px;gap:8px}
  .aiwb-stat-icon{width:30px;height:30px;border-radius:8px}
  .aiwb-stat-value{font-size:20px}
  .aiwb-quota{border-radius:12px}
  .aiwb-quota-bar{padding:10px 10px;gap:8px 9px}
  .aiwb-quota-chip{flex:1 1 100%}
  .aiwb-detail,.aiwb-board,.aiwb-list-pane,.aiwb-state-card{border-radius:12px}
  .aiwb-detail-head{padding:13px 13px 11px}
  .aiwb-detail-title{font-size:18px}
  .aiwb-detail-actions{padding:8px 13px}
  .aiwb-action-feedback{margin:8px 13px 0}
  .aiwb-detail-notice{margin:10px 13px 0}
  .aiwb-detail-progress{margin:10px 13px 0;padding:10px}
  .aiwb-board-head{padding:11px 13px 10px}
  .aiwb-board .aiwb-thread{padding:11px 11px 13px}
  .aiwb-thread{padding:12px 12px 14px}
  .aiwb-modal{border-radius:12px;max-height:calc(100% - 4px)}
  .aiwb-modal-header{padding:14px 14px 11px}
  .aiwb-modal-body{padding:12px 14px 14px}
  .aiwb-modal-footer{padding:10px 14px 12px}
  .aiwb-appearance-grid{grid-template-columns:1fr}
  .aiwb-setting-row{align-items:flex-start;padding:12px}
  .aiwb-footer{font-size:10px}
}
@media (max-width:480px){
  .aiwb-hero-actions .aiwb-connection{flex:1 1 100%}
  .aiwb-hero-actions .aiwb-btn-primary{flex:1 1 auto}
  .aiwb-appearance-avatar .aiwb-agent-mark{width:42px;height:42px}
  .aiwb-member{padding:11px 11px 12px}
  .aiwb-member .aiwb-avatar{width:30px;height:30px;border-radius:8px}
  .aiwb-member .aiwb-avatar .aiwb-agent-mark{width:30px;height:30px;border-radius:8px}
  .aiwb-member .aiwb-avatar .aiwb-agent-mark.aiwb-agent-mark-official{padding:4px}
  .aiwb-director-main{max-width:calc(100% - 32px)}
  .aiwb-thread{padding:11px 10px 12px}
  .aiwb-board .aiwb-thread{padding:11px 10px 12px}
  .aiwb-tab{padding:6px 7px;font-size:10.5px}
  .aiwb-export-menu{width:min(234px,calc(100vw - 44px))}
}
@media (prefers-reduced-motion:reduce){
  .aiwb-progress-segment-running{animation:none!important;opacity:1}
  .aiwb-switch,.aiwb-switch-thumb{transition:none!important}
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
      return { inputTokens, outputTokens, totalTokens };
    }

    function formatUsage(usage) {
      const normalized = normalizeUsage(usage);
      if (!normalized) return null;
      if (normalized.inputTokens === 0 && normalized.outputTokens === 0 && normalized.totalTokens > 0) {
        return `Token ${compactNumber(normalized.totalTokens)}`;
      }
      return `Token ${compactNumber(normalized.inputTokens)} 入 / ${compactNumber(normalized.outputTokens)} 出`;
    }

    function usageTitle(usage) {
      const normalized = normalizeUsage(usage);
      if (!normalized) return '尚未收到成员的 Token 上报';
      return `输入 ${compactNumber(normalized.inputTokens)} · 输出 ${compactNumber(normalized.outputTokens)} · 合计 ${compactNumber(normalized.totalTokens)} tokens（由成员 CLI 上报）`;
    }

    function workflowTokenUsage(workflow) {
      const explicit = normalizeUsage(workflow?.usage);
      if (explicit) return explicit;
      const total = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
      for (const step of safeSteps(workflow)) {
        const usage = normalizeUsage(step.usage);
        if (!usage) continue;
        total.inputTokens += usage.inputTokens;
        total.outputTokens += usage.outputTokens;
      }
      total.totalTokens = total.inputTokens + total.outputTokens;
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
        ['权限快照', permissionShort(workflow?.permission)],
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
    const IconGauge = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M4.5 18a8.5 8.5 0 1 1 15 0M12 15l4.2-4.2M12 18h.01' }));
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
    const IconFolder = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' }));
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
    const IconPlayCircle = ({ size = 16, className } = {}) => h(SvgIcon, { size, className }, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'm10 8 6 4-6 4V8z' }));

    function WorkbenchIcon({ size = 20 } = {}) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
        className: 'aiwb-icon',
      },
        h('rect', { x: 3.3, y: 4.2, width: 6.8, height: 5.4, rx: 1.9, stroke: 'currentColor', strokeWidth: 1.7 }),
        h('rect', { x: 13.9, y: 14.4, width: 6.8, height: 5.4, rx: 1.9, stroke: 'currentColor', strokeWidth: 1.7 }),
        h('path', { d: 'M10.1 6.9h3.4a2 2 0 0 1 2 2v5.5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }),
        h('path', { d: 'm12.8 12.7 2.7 1.7 2.7-1.7', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      );
    }

    const OFFICIAL_LOGO_PATHS = {
      deepseek: "M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45",
      codex: "M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z",
      antigravity: "M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z",
    };
    const OFFICIAL_LOGO_CLASSES = {
      deepseek: 'aiwb-logo-deepseek',
      codex: 'aiwb-logo-codex',
      antigravity: 'aiwb-logo-antigravity',
    };

    const AVATAR_IMAGES = {
      director: "data:image/webp;base64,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",
      codex: "data:image/webp;base64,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",
      antigravity: "data:image/webp;base64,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",
      dsh: "data:image/webp;base64,UklGRm4hAABXRUJQVlA4IGIhAABwZQCdASrAAMAAPkkei0OioaEX7IVcKASEoA1T5Q3V6WZo/W7m/95/dvNV18xzrZfo3233mK82z0of270qupu9Dvpdv79gIHar/hvBP8Y+f/xP5hcf7pL/s+hP8g+6n6r++fu37O96vxz/zvUI/Hf6L/oN6ztF+wnsC+0/17/e+GJqfeAvYA/mX9V/3/9k9ov9x/1fFa/Gf7z2BP55/bP+9/fvzM+mD+r/9n+r/M/20foH+L/8P+W+Af+bf2H/m/4X/Q++r/9Pc3+8vsnftN/60xrxJkCZlmXG0T1Qp40E4WxrWta00rdP2vltNRpV2rNTq/kCsovgDHLKfjhru7uLD/8RUpSf9rCxXDd0B8weL1uD2uQ1sNuChYuVXTx9j0n95eWGn5hCO32MW/h17CpSWvQDli6TmmfxE9pUq9OzPleiEC8M6/7ZEV+moCg5MM5ErM1k+HOc0O0ElbtePinpMghXoyyF4PDtwa/J2bv0NtRFPPeOlO05cTI2lDipZV6IPcs5dxRnGvPDZTDqS6K9Z9FC902iDMNbUXI+KyHWb+R1wYeBmdfgyW9obuSL13at/cVrNt72o13C0S47HjfeUE/zPegv6iARA/Zc9nsHZCRnM/9s9/uDw4641SGitEhyPg7kW4Hq8ZIUj7ksNjW+EIghQnKsRcRAJV3fIhNZBx/+65yEbsDKDasjWnKWaQ8W3FUR7kOK0EOVUu5jKdqGbgkEYeUINFunIxLp6RJwzDqxaA1qWsfxFP96gZJvBTkWKx3tkrK6zVBn7o3oa6wdfLcA3lyTsPeoxbfOcrSsBAK9kMvagAreAKx+AsyZNTTnCJ9ntDPdDxRgABO4RGKhnYrCnt65LjwXO/n8zSt/ugXsQdp+/ntYjPejRWlzU0yqAEdcI24KwwR0sMcFFhCpSKZOJAqdx7oYBXidQ5zIQFJpNYJmBOnJRgCawu9zRdTf6uc1rmRGrYXUwkRRUPJpf8wMYbpr9RZu8wKOcbrsPGCdIKsdlGPtbbgwEfVfTHhXpFMkVkO74diT3yFQ818/BDk+BgoBBgaG1fQJGNccGdjrYsz8wt0dfFt1nNFiX2SH7mdAAP7+eCAfKU+Oavgs+Q7L+rwaCBM8ZJ7+Y7FTIUYlOWruEjrXObUV/rU/IfSD5F/f7tfMj7hnc5U8j9C7Zj/i9nOLY30X3n1Lx3ClUXMGRhnj+kL+8uGpvejda2HMjR03P5NPRREFAn0h4l/JtDrTlnzClvBs+biYyy5zv4AIZmiMGaXa5zytVFwnlfxl/oaiuUSupr/E4TCmVDFsyMDIB998yIUsxrtESSwD1coplQPPR6Qbhw23ngQyWVNcux6RO9IcT3ToOAFJgCs29suIUePw1TQ4CdAfj9ckf5mfZyZGCw29Nafqk5I3F5+3MiWAaY4z3p1gteVCnzXE4Of3u8yXm8E0rTLPMHy67J7Be4EhKCIqvraTWZm5oaaj1hVzS4Em410EDWMREFQtLuqoVz8eR4i2/cTqahgp//EXaxoNdVUBDO6NWDXNgqVYUUQpQSlVNev/PauUoZDboPBsBdO+XVWO6ek5F8W2gvYXKgjvkmq+ilKeDH/B/FP0G5lT0IxNdvfdTHBpa0YkcIG+yQyArqcYSNLWZQ6TakzRQxUTzsWwlNunsVDe52gmAeIIQ/Hnx0FBUBCBAIraibKV7U7HQiu1jIl569ICASXnNloWTdWfsfgJHUuUq4LFrpEkGREHGo2UMy8C3NftlLJC2A3TXGyatB8dI2osavnrMndz62llcDr/+3AL/BXOS7Zt3oSv03J4EaKYHLecHz7EM8rbvzwolWe6viiARn/yuPoRUP95hdcr+kljBtvZsLGmv1uVMSyJMIzgsVeGq6PL7K9T7Sn/7o4C06bTAV6jjGq8wKeqm0tQyZQRWvqysPfRIgbfm06CBGHr4xbdaF9xKdj0S/oaqLRuxGXv077aYuI58ArzwX52zE6EKIqdcEGAFqWkDmYe8NesrOGH//XGhtO+snsahrVdWz1Y3HVesSFF9Xgbs0grE5xZode60roJM2+hegj9rKCtr9AcRAAWlxALkwrmiZB95FYHVsZsLdZtTVkK1caJ7c/JGI+q/NCl9AfDksm6ELkDwxJypR/tLQcSwueJsgTptL9fV+FGNde9N26erHr3IMXY5dfN8PaXiHRxVLjeDWiCvLnSTh9mdhMDztUQ/pvmO0/jLRThYdTgR+BixnbhLuXbZQEbrfJw5Sy+nNpa5FugsYWBAoAegvtfXFCRr7QAZ3t55M1mhbLz4XzOhrrYI4XMFKo9Pwnz6TbKq+YgfwUbjjm+9Dc1rwTqDRLgGnW9pbTRtxqp3UE0H8Kg3PxrsO8qaJfoeCn0nTGGNQqjEfyrOcASfcAFJBcyTuQ2Oq6cP+3lC7HVrkJKCz0zNZGAz+tc+xn7I0hRB7OB5pH5GWpbI62zfOngiwAXHCZFDJpYPLrTb7uAyq6AHb6BcB74j02j235AySKVaBlq1Gpf7ougHLkfbldH3cN8GvmTDSrfXghVF/kFJXozbOjjQoFcopV96ZcETISH6tTKDUEGNFQ94fvxhI2tUREyvoDhfsnX1fSBKHPTJi03heiU41jIQnJR9sAyt94hU4VyU7aPD5429z5gKQvulGUQmulHUgb92kubv4rHCoKwy7F9vlW97PomUO+9MO6w7Dnu9kDS5MT0bza9Ofm6Hx52usCIp/3oS9TH0vC4i0b6XmgpbQnm4PIta2S2l8fIYvB5IPx0BlDJ6mozSJ0BOb9EZupPIKvj9Zehs3FvaDMxq2tRxYhYdn6G2OXP8MszZweIRNdeBHhNYJKblML1xgE1lpBdNKWCd8y80ocqLiiqcnQppxvu+BGpo4uhXNJSaB+jDoqJmp8ZPu1ik0Bzg+g91EsgayK2TAEGURrSja05vPj4INW0fSxuRzI0hi93ISNDtAr+wot4XU5/xGQs83y3JnsrrgllEg5rd2Zocq/5t1NxqUIiujPwQ3O1R/w7vN/lCcLA2eDp8WCxhuGq4QNwLqsiMzPoCA6QtHC3p+Hk526RXuDyvfl4WvMx+LGQjc/p3K+I1NKeiL8iWOfogr6q1KzAkLyWb0xH1AId5Ju3/QZewCwchal6VaYp/KlVdVrhNHGNeYiB+tjLPtdOa5t0F2BVRkP567zvoWupNfIe1WN34EXCPnh4M8F/HdBpuJ1CVqGqMMaEtxX9LoJRTklUYf4Y1GUsTm+md7JLlRmvXC8tiCdtRMnelEyG5xDRXXRoYkaOVOd8BQsXipAyYvKB6fMzhEVFN4/1nNfds4oKRKKZdRYLK8zUjhZAf2Eigz4wWZWYWD7X18jdladSsAJxa5dp5eKMU289itSO9u+Lxou1mbcY1MDd523ux49GYhf8VGmDbIBACr0srG+W8lbMinNfWFikNSbYqrCRqtzWZWP2GPmjww4ZbWpl1zbZ37hDgrCnkGSIfcwlHT9mrbSFBVF6qQThJkA7jBMadC9hlA8/mfN62DLDYlB/5VshBOR++tJUgz1ZlQCEc/6r/RkLgJrn4CBDGo2VZfdNnyRm9yBTca9eWaW2IJ+0oHPjZcxLSnNCgHaN+mIxtazjUe+o/YcAP9Um2yGjE4KrfRecuUjVexCMOduuxFZpq8n7bCi/lHR5rFxu0lvsOssOsQJWyNeaXyvaFeoOJfYZ4iFH/tpxKe8H69wMd8zlSzKw2BLsX8pIf9Pi6jpyOzgK3HwOpD/1mmrwTSBmQAAgyHK8Ld7401eFDcqjy0HeqwjZbpQRj58IHO6MGGa7R2X/+nbHmkXgIDUaukSRjpw2ch/VkojG5yPd/2HdXejhUVFI4rZ9KN/TWEIP3pMgWMM3sACLcoqud0eV/vQLKBmLeLxFCi6e8OQKjlSzRHYRrlcOSefeOEyDSovNLTICtDLpKXIFt9dopKu4JC7NTRNwfufHj+bOp6NDsWQOWmwMJz7YSxJvQS6DOvpVEkjgoB5p94eRWfpRWpeLE6tM1WM+QvP+IMRNqgoKBbo7rDPrJLXZXFL49+jYebI9YmNLrWFINjNI4q3/z0oaynHkDKYsYX7RNGcHHit03SkibQp/iwYB3KNf+X3Tdmt+CLjMDPkFhvVfGx9/D+MCqYH48pacTC81nTv21u7bs6IEo7AJY4aiPlFXChpR5AKW+DDxAXMUqJZs66Q2GjL2zOOh4taEGwd2XI0+xgvUlZmHV4Vnbujwt9/IML29yMAKxAiFZqbiVgYgEc+up5wz0spi6KZVMnf5v7f7b3qHTUgZ90QJNDrHjof6LLjEckyrBwLLijlFjTHVK1gzqGhokAxqaje8PptL7+1a7avAo8cMPkOa10op1oPMUXxZX+iSDunhRT2v0i0U/yrIpL+nrvbQRHg/5GPmFf51sUNR6kuU12CYg9GjFNOFcPPmdUd1xDzpkSFim7l2SMx82YW+g7MJZeR7qbg7rjId4bKeR9YN6dwVxx5r5deDaYUqnmk7TQJ/YpEmv/kvrR25Ou8+Sw0jlIMN9Gn0AApe+yJ9oq0BNQLW/mPqimTa29f/MQCa5qg5sldUxEaphF1HgNt/ovCSAUMl4e9nC8PHLr0NG3Dqro8sSEOm9bI24h3A3QLLwbeyS/6cpBon+JCNIyDjmmiR9VN1c6NUQD2EtouMvv5oSy17/XTE0DIZnh3ODhg2rt+TofzOAttr3+sLU9so2A8hLTgXoueYE7eYQPTPlKoYzqVHfdIhmbDbLCsJJRc88+RWWDxKd52zOkc23meJgO+4JQmNFtmbwEY3BDTiEJ66egEyXZ3zh3jEOAf5Hvc562NrUKc+lyz5KYK8b//ngTJK5522dh/IlxTElFi0Zz38qGNoGNtpSWtoUNC0G3vveMIphaYVd2E+q3RMmXyJ3bU9EQmHNIOgai7kgYuluhNNQrs/KBxuaNx1k1B0GHmdMscI/dFLXBFuVdUWnxQG8CQi3xMVqVMsFJJDr/gtWE1SeHAIfymI7RlNyN1PQF9ZiF8P8WuUG/DhXiEnBSLB9Uxx43WQjUCjfFXlT9uqLHiHAmGjRYMNS0lGqhGrb6BEX8zjrjwdmAIH4nsowoINHKleRF7DMp6ih+tXT2XWqXSuOrpQpTZLbjm/bb21Y9XLwECo/u3QDClUHvUwyU7igECAwo8EKbNunQHM7gCUJ2rc0mmGv+F/W3q9UyvPew+K0a62+Dvnj37Gs/YWFV/RcIy5xRgm5LGncXFJQF3tLwmSvM773OyimfqkqXfRFVH1Wx2PRN9XIBb3anZUFWWrf9rnu71HXLlomeLuaepBgG3qgrQabpdHoyjJfxy1NPm+OAEy3BEXFzHa6s1XGNGJ2Z2w6BBtNLLYwLRH02Fbp/G/afi0TLLhoLrRHbswDV7eGEuN/QkSOzVm1QhgsyVcjnTIY04X/vE9YjOEGK+x6tfCIv80RWjDsr8wYF6we8gfx9i5JeOG9gRmNTesxYc7jBcCGw0fAKLruz6BUD42ONOZMfspbBAmi4l83yjRdkSRaPezW+Ip8DqTTclavef2nEMnspNfutnul/RbW2ugbo6i9iZBL3cBc2nBggwMqyGcKG1wKL1/0onabCzJybCn7BnA9dsBO12mhJkZInceFnVrLwlUpk33qMgAW2PvLy9OJgh7nxvMKNSMgNEGvovzYn7lwrIY8/foAqmXaqRYjNXW+Eb87OkRddU4JX3UGpHA3cid3prI0DO4R2k2aoFzQwbzXL+0ffNlFjlfanBMzj78W+AqFyKdCWKi/LRN77sTknZCJky+JPOR82xOYlpgcp0r/ulWRZUGQMqiKThnoIdLrktHTIbk99JzkAQjvg8yfoJapr6PcTv+X35WsL0OX6+/RHLgyfLcjrynjuin/oIZVNRmT1gwOS81ArUBAC+5Y4k7WDh07vZql28NfxTETqP2umU9G875Gqb8PPd6PaPKBZT0cVZt3RxHdfJh3pH6cVO5SCA1rn/xg2vKElhWALHqsn31ZJvPZf91j4L0Y0f/3Ntc7iLUg+OIx0V7S6UXLUWv3cJggziyAc2723+nhSBWfhIFaLnVGXi2n5WPtt5TWMWalf6PcX2tu0M3xe2AO03y3fbhi25vPbch0Batul27II/3k+jWpFHCOljzjdBlzvUe/JWfGDzmoGWhMWP7G2i/RrI3fzp9+HBlGrBAwrM9Icm7rCSww42Glcxd6wxhosGBvLDjsT5JQ/uoPP9WhnWgNzLz40Sg+MuHjI+OCBzm56SaapLlZ1PM7KBD9j/lLfGp6uSmHScoGesHRwJqUeg5kVfA3lb07kCv3JxUxxUhiPqkYTaC7VGHYvTAIIEQnvKlrIJCaKKtMGB8oWCgbRpgrdg4aGHLd8Htk3kSiO7xG6Cih5uf0ij/M/GfopwSBc4NUZUbD6O3749ZrX9UywjCnBY+2IdOOdVWlwjw8/SG9z9C1LA+VIBk1ZioJ9oKTgN6UbxTI6YsSkcy0fFCEjpSl80IGrXfYcuF2C3Dg9P3aQEs82N5Vu8O1odN+eds82EjbXS418r3ooKMww1Z6rHGNCMvUEetGYKKKWeSBfLQ9C+TInpX8TBE1AF+13+0ITPB2pc5+Z+/wepWSeVD9QFXTGbDNxBev1em5pfAmh74g6LsNWCIcdr/xWWpaSzTjn5N20Dgv1v9EDH/yOSP9+woj6WQrJhfhrHYWknB40oSKAipdkaXxIIhpNGClCJNCVA/LxkHGUPEnhxR7luyFtziCjwpdYa9BsHYH/qFIDyqJaDUWtqjjhweN3yK/OL29hChhLKN/XHaRfA82T1yHJXLDHFWe916g2fJeRY++9qgULM3dXUDcUkbMvOV0IbiPNO/itLXoZmNQtYkHxgkeSe0PvDXyKAcyC92FHQdRtFYQ4xrbIQdCj+sWNnhgl0R6xCWOWWM7rfsk/bJCmnPnKbazo5g0DIb5i01roWOMAL1gzfzlemMJPmwRLeEvAqo4mDZdKVOh930y/7IP2+H0AMrsyDvUk/WGLgYZ7rvYNZbgwD8mULZWJmGcfbI8Dv0ZANXST4kah/dfbTCuQitriIAnLI3kbiDNXI+ELlcL2i7V7YsFLQPCwtEiH3PwBEiu3aIhnbvuDDRMELyOKnhHyICBA4BYAjwmrx2k6wJeBJfNk6qoDc87SZsXHUojpPBfVPE0OBn8Pl4N0JjTQvOkFAI7oJXqjitDW5P8Emv7yw9QJPqKyvJsmOdet9YcIRbjnkhTMRfUQTvhQLcQEzBAncDX3rc5qjJLr2miY0ZlYwrU2Praf3/yaTQDHQohBmJIPh3zIMTnHVmtmKA9ilghK87dCd3K267ZLnMhcMGiSrA/H754HdR7SPXrfwHspfK+8nV4FLYuNqtkVWQWGr3SFqb1Q6Qjr8KGEjk58ip+1uco1mOT8t3mECxAvoEYwQG/rQC724FImmLosj4DHLhOMKkt2TLR/kFYBGQwSkEONs9XbsxW3EoJIaPjEu+Iu/Bsc8hXAXmxR44hl/59+suCRa0d6HJalrybFpRvDJn0yv4MWl6uYlMTEvJsGKteUg6DV8lGt2SXVFIOTNMeWVpo3AngJuUHzb1ErCAzlep+rP9hoaNP5f8MG6zYGI4F810fjNiHS1xVVgAX2gnoQMEShsIF8j2NeLyqTh9QPT5TSCYl68TiiiGs8RmrlphOogDM/2p5k5KcOfFix1cxoSL1ITCGubCy8TtySQDZRpAo/Xn6df9CQ680i4ec8V5Mrjznq2ThQTVQ9x8yaCORZVK1Use6fuqwUKC3OpNtLVuoMl/3y+d/lmRp2dyYycCFTmjUWYZhBwE6x5VThXjuEi3SpUQjYLNtQu/lCpqbYg2yrlO/MYN0HK9+PKp/FrQakZNN0OQtyBWj9IBxcQ90Y1XRYiS2Mm1XberWzdp/lFPdcEqU3pSlZT5/7WVVi2KW9iw9jHdRCOnhspX68J/pfdo6VnZotxA0+lDeYFWPv7cKhsjgsNV+Ub3u6GaCcfjQU7adZIab+Vm90ofSYDorergPrDjI3Ufn6fWTQ/+dKfd152osrXdRIsXEQF8Q3B7hB8NBSlAdXLpouT3BoAQaY3f/W05qO+9KHx2eX1LpQyD4cVuyJUAN7WATb0k5NSiqq3Dr26SZLYy9uk6UG6DgIfxH/8Da1VRPUtT5lSL07TCunlZed2Y+HPG6GvP/5rjbOWycf2C8edW3YiFSFVnOud9tEYFqZtgdI9U/dqYM8IvHRUt5C8ivl6tNGf8wBhxS6a/8WuUau7tOyinqeese2mDV07zxiQr/TxMMzL7mgbbH7MPkC4Low802Oz6MtkNQdG8nbYP+znU7cuwB3yoWyFuK0WNKaSaKPJmV+dSmzFRyxMMm1Z7+hcSS1YWwSdmlLhD5NbED7KHdPsTPa+WH/fIw8GV3MHcblkmUexHXgVSIaZ/19MqCl3In0YdAbFRDDsZnp7yfJD3MwfS60tN0vHOURiHwKaf/wnNX8FmfBEiwLkvaSWGpsNWj0/kkQyztQTcrD72ox07VVM/+BL4FALFeaOjIioAzWB9383d3RMhsxTB+q+1F+pwfuAiwlqtC/T5G0qwe3i5zfQsbRkd3vvcNVoBQxju5QJkQ8NYpzX7gqT6HHQXQYCiGm4wIEIKwyyzw489ztsTrNpSdLdLtPdcCfRMr5xBh7oRBRLqiihLuf7KEq/zryAGFs2863EaNrFjXUgX2V2cYrHHIBqbxCEFZFDq7fj5/bns4ykrsVJboINEOiMgYmBBqAW9HOroedf2O3ce4sfqjwtI/dyVWLz/2QS3RRmg7WY+jzkDf3l6fCDM1AEuXi2pifxXn/1D4qTJB/eDyfidHKdt10x9JJH2rIiNIPG1bERaCsZhaThuk5HQOE4wzaKDaTqegSMj0F+WaMNo0eCmtjv0jfc/OLV1Y0DvUjClAt5w4KVP/fLKzDJgC7BD+O+aYW7KcHFmbuLgyrfQw1+t445kXGHyRe+A4Y66b5zP97PL1NHIHDq4QoGbcGbgbaCCZ+Sp4Le65TBQlRo2pONRYzKU/QgDz7X6MC9DUuRbTcgcT7uvKIibrLN2E0XcZ+5lNb/YyHyXfDP/XJekUwYHykS17IGZCMDnN5tnIJPu/+QaPKwTSdPUQGPNoESTUQhSchDGna7kpQyz6N716SXIxy3Pv0w4e9X5ZwV/CAynBr6ZftytW26vDUw5R3q8ddO12vYxSdoKDHGWEoIlz/7eKEZ8T1iMmSxf7IWcCVYG/3ZEO5bxHL5Eg5CJp6tOazY2YgSGTY5Zryt6jZRwY69WCHDyVKYbqVrPAUcnKcZCWQ+AgHftDyoYAJK2C0gJg7Boz84C2xHzqG1WfXlcLIzN5I3nWnq09MW7mt3r+6Vs3S9I/89fdMp8+jPBIIJlW3JTPVUtH7iOmuHUZN8s1LftBlIvoBCBTarwlYfalyY4bvRkJFNu4eLPbVKV4kNT23mkqNp/62Jq2bUK7q9/uyUgMWWh0lOsg27V1CA1VI2Bt2yg/Pi4riZKXDZplHImpqZB39D4FUDnNw2qo/TsrIgYs8l5o1nIVCiYdg88ZFdyTwNzxwJMGc8j3BuDIZmuMajsZlMkzy3Rn/8yWU/XGu1GdYMbGGU9eJyyGwLPBcORDXcf4J3EgMsHC6Yz6JSkrASKY5mxJODLvkQ5BkZjGl9cbj/Y4zkV3+SyzTGhSbbbzJr8Sbzifl1ylKNv6PLhZuIEI5rehLV6wpTF9g+n49FNMOIJ0AR/tl9uyM27T9CKydGZmU7mapX8KZ8DvUIfS514GX0f2Sak9kza9AI6A9XJghNXXAJppzEyM+ZJf9NKeoIT6qkL5TWaiqeXrUXx+qusJ7ryMPfZPWa6JmqJTl2jDPdt+l8Sebijuz1hjt3nrrQXLHTiDNPZqdx/wT61U/eLyUk2AxOxBfmBKjt1K/EiW35WrIrM9iG1iQ1e162hUvqwI6EbFJeAZU92MTbdPT4t6XNkRt5apUhEJuLB3on4VLQIWgVNnS4PUDNnttEQ7I7p3NdjqnhEnffRcMUupJL3HDypeTkBGIYOOOISYiYqT4eDvP7cDgUMjPHUcFPvqypD1aZvzBbw6w4LIgeGf0WDVYlqqXCh/BySLVJqGgxOpQXa1Av95fPOSstNbqMLOKau6TZQ+Vo02cxfrC6mo/cfXdmP63jaNVwcJohRYUgosqEUHya4SorRAFbNZ++5h1oN+6rwVu6pGVlfm5sTM/lY5xQA+cHKQMkSblEjJVF9hEtXmEbP7OPMD8O5jhS/dZUDR+uvXECLfHsnaAN9vPTjpsdGJrsiXSfyEKz8Fxi/6yZMymh97CBVS2IgDi+E5AUU6SJz8HtweFp8V/NfvWUUhc992bYtm056hrxDy/Iex+2iB3EXyhhMXe9flfv+LrkrTDDtOH31qUYjABTS9LmGvpNFlZ/VewHmkoVVhMZlArvZYH35d7g6MUNfE+QOp+vmh9koFxA0O7iHcuIxu2OysZbU1oNeGi8xsqhkV/85tcrcdzZ55s03BOqa5bllaKOjX6dnMx/Sg/6fogfC8h5A8qHTKKVXgSHCWsCgTGcJY0xREdRhSbYaoWzKTQQ136girZWykZPmkSnu/nv//D66QQyF85saxbiknXvfpP0JViu+qWt+7M5OVMD1Mgaq8GMDs0c4qmzsI9hWT4Ao4umj1Raaib6kcuyHgpBHmcxkFSXXw+hf8UuNF5mSh43hiuaGSTWew4xtGn73UPEa6L/N0FLMQe8UN8xs0mh7yVVkttlrtTSF6gNRV5+Hx/H6iwEh2lye48jPkZBC6lVzjJ3vxmOtaQXkchqzGuJ9OuA+sE3SMTPK65oMLEKujf0XDuRNTVBPMHjsTvy/iuC3fyajOYqFfCpxXuHUXQpRLbzzkrYM9MoDmKMQmGU/4uZ64mJhPXvGPMlINuX88RpHksN5yrQhJL1H6mPG8fQ4Wl+uSuOfsgxEO+3KGBD+CDCACuFh2ZqxlN+fq8UJ8ewcdzXqc9oXPnCafpCRYjlmxfJc5bT52GYftdUhbz5EAmcw/ErYHuI5jmJmuSo/R/ermrAnTQQBsgOiboVspxKM6qed7WuQYly6/g0XzfOHzF8jIIvHN8yH02KZQs0sYThhqOOxiujPvHvht/HYU/otKwOuaxx8OrPduu5LgLOl+syBf/Trd0XrNjuIgUkz8p7cqEv5z31wJT+wvD0YQbn7mEf5HofbNERSZaAgoun5Cki8P53FyE2pAvVcct0xczR4wdUNLja+fvM6gy2YnF8QETSIZg0vxTYpV94Y2cLMTvTn8jXf+Z8nP+lzH5n4lFOi+W+AlDR+v7rW//L04zZ9Dnt/wbM04rVVNVvonApfyIQuN5r80x3NNRmugXbZuNoYbRmjhEc1SjpELcldLAAAAA==",
    };

    function OfficialLogo({ entity }) {
      const kind = entity === 'director' ? 'deepseek' : entity;
      const path = OFFICIAL_LOGO_PATHS[kind] ?? OFFICIAL_LOGO_PATHS.deepseek;
      return h('svg', {
        viewBox: '0 0 24 24',
        className: cx('aiwb-logo', OFFICIAL_LOGO_CLASSES[kind] ?? OFFICIAL_LOGO_CLASSES.deepseek),
        'aria-hidden': true,
        focusable: 'false',
      },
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
      if (!persona) return null;
      return h('span', {
        className: cx('aiwb-persona-tag', compact && 'aiwb-persona-tag-compact'),
        title: `${persona.archetype} · ${persona.tagline}`,
      }, persona.name);
    }

    function AgentMark({ agent, small = false, entity = null, director = false, className }) {
      const virtual = useAvatarMode() === 'virtual';
      const [imageFailed, setImageFailed] = useState(false);
      const key = entity ?? agent;
      const meta = key === 'director'
        ? { name: '项目总监', mark: 'aiwb-mark-dsh', description: '由 DeepSeek Harness 主对话担任' }
        : AGENTS[agent] ?? { short: 'AI', mark: 'aiwb-mark-neutral', name: agent ?? 'AI' };
      const persona = PERSONAS[key];
      const avatarSrc = AVATAR_IMAGES[key] ?? '';
      const showVirtual = virtual && Boolean(avatarSrc) && !imageFailed;
      return h('span', {
        className: cx(
          'aiwb-agent-mark',
          meta.mark,
          showVirtual ? 'aiwb-agent-mark-virtual' : 'aiwb-agent-mark-official',
          small && 'aiwb-agent-mark-sm',
          director && 'aiwb-agent-mark-director',
          className,
        ),
        'aria-hidden': true,
        title: showVirtual ? `${meta.name} · ${persona?.name ?? '虚拟形象'}` : `${meta.name} · 官方标识`,
      },
        h('span', { className: 'aiwb-art-wrap', 'aria-hidden': true },
          showVirtual
            ? h('img', {
                src: avatarSrc,
                alt: '',
                className: 'aiwb-avatar-img',
                draggable: false,
                decoding: 'async',
                onError: () => setImageFailed(true),
              })
            : h(OfficialLogo, { entity: key }),
        ),
        director ? h('span', { className: 'aiwb-avatar-badge' }, '总') : null,
      );
    }

    function Avatar({ agent, director = false }) {
      return h('span', { className: cx('aiwb-avatar', director && 'aiwb-avatar-director'), 'aria-hidden': true },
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

    function EmptyArt() {
      return h('svg', { className: 'aiwb-empty-art-svg', viewBox: '0 0 168 116', fill: 'none', 'aria-hidden': true },
        h('ellipse', { cx: 84, cy: 58, rx: 70, ry: 32, stroke: 'currentColor', strokeOpacity: 0.16, strokeDasharray: '3 6' }),
        h('circle', { cx: 84, cy: 58, r: 43, stroke: 'currentColor', strokeOpacity: 0.2 }),
        h('path', { d: 'M32 58h14M122 58h14M84 18v13M84 85v13', stroke: 'currentColor', strokeOpacity: 0.3 }),
        h('circle', { cx: 24, cy: 58, r: 11, fill: 'currentColor', fillOpacity: 0.08, stroke: 'currentColor', strokeOpacity: 0.45 }),
        h('circle', { cx: 144, cy: 58, r: 11, fill: 'currentColor', fillOpacity: 0.08, stroke: 'currentColor', strokeOpacity: 0.45 }),
        h('circle', { cx: 84, cy: 12, r: 8, fill: 'currentColor', fillOpacity: 0.08, stroke: 'currentColor', strokeOpacity: 0.4 }),
        h('circle', { cx: 84, cy: 104, r: 8, fill: 'currentColor', fillOpacity: 0.08, stroke: 'currentColor', strokeOpacity: 0.4 }),
        h('rect', { x: 57, y: 34, width: 54, height: 48, rx: 15, fill: 'currentColor', fillOpacity: 0.1, stroke: 'currentColor', strokeOpacity: 0.55, strokeWidth: 1.6 }),
        h('path', { d: 'M71 49h26M71 58h18M71 67h22', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeOpacity: 0.8 }),
        h('circle', { cx: 31.5, cy: 54, r: 1.8, fill: 'currentColor' }),
        h('circle', { cx: 37.5, cy: 54, r: 1.8, fill: 'currentColor' }),
        h('circle', { cx: 43.5, cy: 54, r: 1.8, fill: 'currentColor' }),
        h('path', { d: 'M135 55h13M135 59h9M135 63h11', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeOpacity: 0.8 }),
      );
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

    function CopyButton({ text, label = '复制成果', className, variant = 'ghost', size = 'sm', disabled = false }) {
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
          className,
          icon: copied ? h(IconCheck, { size: 15 }) : failed ? h(IconAlertTriangle, { size: 15 }) : h(IconCopy, { size: 15 }),
          onClick: handleCopy,
          disabled,
          'aria-live': 'polite',
          title: failed ? '浏览器未允许写入剪贴板，可展开成果后手动选择复制' : undefined,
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
            if (!(target instanceof HTMLElement) || !target.isConnected || target.disabled) target = fallback;
            try { target?.focus?.(); } catch {}
          }, 0);
        };
      }, []);
    }

    function quotaTone(percent) {
      if (percent == null) return 'neutral';
      if (percent <= 10) return 'danger';
      if (percent <= 30) return 'warn';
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

    function buildQuotaSummary(kind, provider, info, now) {
      const meta = kind === 'codex'
        ? { name: 'Codex', agent: 'codex' }
        : { name: 'Antigravity', agent: 'antigravity' };
      const providerPending = provider == null;
      const unavailable = Boolean(provider && provider.available === false);
      const rawGroups = Array.isArray(info?.groups) ? info.groups : [];
      const groups = rawGroups.filter((group) => group && Array.isArray(group.windows) && group.windows.length > 0);
      const windows = groups.flatMap((group) => group.windows.filter((windowData) => windowData && typeof windowData === 'object'));
      const hasData = windows.length > 0;
      const stale = hasData && info?.ok === false;
      let minPercent = null;
      for (const windowData of windows) {
        const rawPercent = Number(windowData.remainingPercent);
        if (!Number.isFinite(rawPercent)) continue;
        const percent = clampPercent(rawPercent);
        if (minPercent == null || percent < minPercent) minPercent = percent;
      }
      const resetCandidates = windows
        .map((windowData) => Number(windowData.resetAt))
        .filter((value) => Number.isFinite(value) && value > 0);
      const futureResets = resetCandidates.filter((value) => value > now);
      const nextResetAt = futureResets.length > 0
        ? Math.min(...futureResets)
        : (resetCandidates.length > 0 ? Math.min(...resetCandidates) : null);
      const groupSummaries = groups.map((group, groupIndex) => {
        const entries = (Array.isArray(group.windows) ? group.windows : [])
          .filter((windowData) => windowData && typeof windowData === 'object')
          .map((windowData, windowIndex) => {
            const rawPercent = Number(windowData.remainingPercent);
            const percent = Number.isFinite(rawPercent) ? clampPercent(rawPercent) : null;
            const rawReset = Number(windowData.resetAt);
            const resetAt = Number.isFinite(rawReset) && rawReset > 0 ? rawReset : null;
            return {
              key: windowData.id ?? `${group.id ?? groupIndex}-${windowIndex}`,
              fullLabel: windowData.label || '额度窗口',
              shortLabel: quotaWindowShortLabel(windowData),
              order: quotaWindowOrder(windowData),
              percent,
              percentText: percent == null ? '—' : formatPercentValue(percent),
              tone: quotaTone(percent),
              resetAt,
              resetText: resetAt ? resetCountdown(resetAt, now) : '暂无重置时间',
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
      if (providerPending) {
        stateLabel = '读取中';
        subText = '正在检测本机 CLI…';
      } else if (unavailable) {
        stateLabel = '未检测到';
        subText = provider.error || '本机未检测到该工具。';
      } else if (hasData) {
        stateLabel = minPercent == null ? '暂无百分比' : `最低 ${percentText}`;
        subText = [
          nextResetAt ? resetCountdown(nextResetAt, now) : '暂无重置时间',
          stale ? '上次数据 · 可能已过期' : null,
        ].filter(Boolean).join(' · ');
      } else if (info?.error) {
        stateLabel = '读取失败';
        subText = info.error;
      } else {
        stateLabel = '暂无数据';
        subText = '展开明细查看读取状态';
      }
      const windowAria = groupSummaries.map((group) => {
        const prefix = groupSummaries.length > 1 && group.name ? `${group.name} ` : '';
        return group.windows.map((windowData) => (
          `${prefix}${windowData.fullLabel} 剩余 ${windowData.percentText}${windowData.resetAt ? `，${windowData.resetText}` : ''}`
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
        tone: quotaTone(minPercent),
        stateLabel,
        subText,
        ariaLabel,
      };
    }

    function QuotaSummaryChip({ summary }) {
      return h('div', {
        className: cx('aiwb-quota-chip', summary.stale && 'aiwb-quota-chip-warn'),
        role: 'group',
        'aria-label': summary.ariaLabel,
        'data-kind': summary.kind,
      },
        h(AgentMark, { agent: summary.meta.agent, small: true }),
        h('div', { className: 'aiwb-quota-chip-main' },
          h('div', { className: 'aiwb-quota-chip-head' },
            h('span', { className: 'aiwb-quota-chip-name' }, summary.meta.name),
            summary.hasData
              ? h(Badge, { tone: summary.tone }, summary.stateLabel)
              : h('span', { className: 'aiwb-quota-chip-state' }, summary.stateLabel),
          ),
          summary.hasData && summary.groupSummaries?.length > 0
            ? h('div', { className: 'aiwb-quota-summary-groups' },
                summary.groupSummaries.map((group) => h('div', { key: group.key, className: 'aiwb-quota-summary-group' },
                  summary.groupSummaries.length > 1 && group.name
                    ? h('span', { className: 'aiwb-quota-summary-group-name', title: group.name }, group.name)
                    : null,
                  h('div', { className: 'aiwb-quota-summary-pair' },
                    group.windows.map((windowData) => h('div', {
                      key: windowData.key,
                      className: 'aiwb-quota-mini',
                      title: `${windowData.fullLabel}：剩余 ${windowData.percentText}，${windowData.resetText}`,
                    },
                      h('span', { className: 'aiwb-quota-mini-label' }, windowData.shortLabel),
                      h('span', {
                        className: cx(
                          'aiwb-quota-mini-value',
                          windowData.tone === 'warn' && 'aiwb-quota-tone-warn',
                          windowData.tone === 'danger' && 'aiwb-quota-tone-danger',
                        ),
                      }, windowData.percentText),
                    )),
                  ),
                )),
              )
            : null,
          h('div', { className: 'aiwb-quota-chip-sub' }, summary.subText),
        ),
      );
    }

    function QuotaWindow({ groupName, windowData, now, multiGroup }) {
      const percent = clampPercent(windowData.remainingPercent);
      const label = windowData.label || '额度窗口';
      const accessibleLabel = `${multiGroup && groupName ? `${groupName} ` : ''}${label}`;
      return h('div', { className: 'aiwb-quota-window' },
        h('div', { className: 'aiwb-quota-window-line' },
          h('span', { className: 'aiwb-quota-window-label' }, label),
          h('span', { className: 'aiwb-quota-window-percent' }, `剩余 ${formatPercentValue(percent)}`),
        ),
        h(Progress, {
          value: percent,
          tone: quotaTone(percent),
          size: 'sm',
          label: `${accessibleLabel}剩余额度`,
          valueText: `剩余 ${formatPercentValue(percent)}`,
        }),
        h('div', { className: 'aiwb-quota-window-reset' },
          windowData.resetAt
            ? h(React.Fragment, null,
                h('strong', null, resetCountdown(windowData.resetAt, now)),
                ` · ${formatDateTime(windowData.resetAt, now)}`,
              )
            : '暂无重置时间',
        ),
      );
    }

    function QuotaCard({ kind, provider, info, now }) {
      const virtual = useAvatarMode() === 'virtual';
      const meta = kind === 'codex'
        ? { name: 'Codex', agent: 'codex', accountLabel: 'ChatGPT 账户' }
        : { name: 'Antigravity', agent: 'antigravity', accountLabel: 'Google Antigravity' };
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
      const rawGroups = Array.isArray(info?.groups) ? info.groups : [];
      const groups = rawGroups.filter((group) => group && Array.isArray(group.windows) && group.windows.length > 0);
      const hasData = groups.length > 0;
      const updated = info?.fetchedAt
        ? `${info.ok === false ? '上次更新于 ' : '更新于 '}${formatClock(info.fetchedAt)}`
        : info?.attemptedAt ? '尚未取得数据' : '';
      let placeholder = '正在读取账户额度…';
      if (!providerPending && !provider.available) placeholder = provider.error ?? '本机未检测到这个工具。';
      else if (info?.error) placeholder = info.error;
      else if (info && !info.ok) placeholder = info.error ?? '额度读取失败。';
      return h('article', { className: 'aiwb-quota-card', 'aria-label': `${meta.name} 额度与重置时间`, 'data-kind': kind },
        h('div', { className: 'aiwb-quota-head' },
          h(AgentMark, { agent: meta.agent }),
          h('div', { className: 'aiwb-quota-head-main' },
            h('div', { className: 'aiwb-quota-name-row' },
              h('span', { className: 'aiwb-quota-name' }, meta.name),
              virtual ? h(PersonaTag, { entity: meta.agent, compact: true }) : null,
            ),
            h('div', { className: 'aiwb-quota-sub' }, subtitle),
          ),
          updated ? h('div', { className: 'aiwb-quota-updated' }, updated) : null,
        ),
        hasData
          ? groups.map((group, groupIndex) => h('div', { className: 'aiwb-quota-group', key: group.id ?? group.name ?? groupIndex },
              groups.length > 1 ? h('div', { className: 'aiwb-quota-group-name' }, group.name ?? '额度组') : null,
              h('div', { className: 'aiwb-quota-windows' },
                (group.windows ?? []).map((windowData) => h(QuotaWindow, {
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

    function QuotaSection({ state, now, refreshing, error, onRefresh }) {
      const [expanded, setExpanded] = useState(false);
      const providers = state.providers ?? {};
      const quotas = state.quotas ?? {};
      const summaries = [
        buildQuotaSummary('codex', providers.codex ?? null, quotas.codex ?? null, now),
        buildQuotaSummary('antigravity', providers.antigravity ?? null, quotas.antigravity ?? null, now),
      ];
      return h('section', { className: 'aiwb-quota', 'aria-labelledby': 'aiwb-quota-title' },
        h('div', { className: 'aiwb-quota-bar' },
          h('div', { className: 'aiwb-quota-intro' },
            h('span', { className: 'aiwb-quota-icon', 'aria-hidden': true }, h(IconGauge, { size: 18 })),
            h('div', { className: 'aiwb-quota-heading' },
              h('h2', { id: 'aiwb-quota-title', className: 'aiwb-quota-title' }, '账户额度'),
              h('p', { className: 'aiwb-quota-note' }, '查看还能跑多少；倒计时按本机时间计算'),
            ),
          ),
          h('div', { className: 'aiwb-quota-chips' }, summaries.map((summary) => h(QuotaSummaryChip, { key: summary.kind, summary }))),
          h(Toolbar, { label: '额度操作', className: 'aiwb-quota-actions' },
            h(Button, {
              variant: 'ghost',
              size: 'sm',
              icon: h(IconChevronDown, { size: 15, className: 'aiwb-chevron' }),
              'aria-expanded': expanded ? 'true' : 'false',
              'aria-controls': 'aiwb-quota-detail',
              onClick: () => setExpanded((value) => !value),
            }, expanded ? '收起明细' : '查看明细'),
            h(Button, {
              variant: 'secondary',
              size: 'sm',
              icon: refreshing ? h(Spinner) : h(IconRefresh, { size: 15 }),
              onClick: onRefresh,
              disabled: refreshing,
              title: '重新读取本机账户额度；可能会调用对应 CLI',
            }, refreshing ? '刷新中…' : '刷新额度'),
          ),
        ),
        error ? h(Notice, { tone: 'warn', title: '额度刷新失败', className: 'aiwb-quota-notice' }, error) : null,
        expanded
          ? h('div', { id: 'aiwb-quota-detail', className: 'aiwb-quota-detail' },
              h('div', { className: 'aiwb-quota-grid' },
                h(QuotaCard, { kind: 'codex', provider: providers.codex ?? null, info: quotas.codex ?? null, now }),
                h(QuotaCard, { kind: 'antigravity', provider: providers.antigravity ?? null, info: quotas.antigravity ?? null, now }),
              ),
            )
          : null,
      );
    }

    function PageHero({ state, error, activeCount, onNew, onAppearance, newButtonRef, appearanceButtonRef }) {
      const loaded = Boolean(state);
      const virtual = useAvatarMode() === 'virtual';
      const connectionTone = loaded ? (error ? 'error' : activeCount > 0 ? 'live' : 'idle') : (error ? 'error' : 'idle');
      const connectionText = !loaded
        ? (error ? '正在重新连接…' : '正在连接后台…')
        : error
          ? '同步中断 · 重试中'
          : activeCount > 0 ? '实时更新中' : '已连接 · 自动同步';
      return h('header', { className: cx('aiwb-hero', virtual && 'aiwb-hero-virtual') },
        h('div', { className: 'aiwb-hero-main' },
          h('span', { className: cx('aiwb-hero-mark', virtual && 'aiwb-hero-mark-virtual') },
            virtual
              ? h(AgentMark, { agent: 'dsh', entity: 'director', director: true, className: 'aiwb-hero-agent' })
              : h(WorkbenchIcon, { size: 26 }),
          ),
          h('div', { className: 'aiwb-hero-copy' },
            h('div', { className: 'aiwb-hero-eyebrow' },
              h('span', { className: 'aiwb-hero-dot', 'aria-hidden': true }),
              '多 AI 协作工作台',
              virtual ? h('span', { className: 'aiwb-virtual-pill' }, '虚拟形象') : null,
            ),
            h('h1', { className: 'aiwb-title' }, 'AI 工作台'),
            h('p', { className: 'aiwb-subtitle' }, '把任务交给一场由项目总监主持的 AI 群聊。每位成员独立思考、交付，过程留在工作流里；对话发起的任务完成后会回到主对话汇总，手动创建的任务只在工作台查看。'),
          ),
        ),
        h('div', { className: 'aiwb-hero-actions' },
          h('span', {
            className: cx(
              'aiwb-connection',
              connectionTone === 'live' && 'aiwb-connection-live',
              connectionTone === 'error' && 'aiwb-connection-error',
              connectionTone === 'idle' && 'aiwb-connection-idle',
            ),
            role: 'status',
          },
            h('span', { className: 'aiwb-connection-dot', 'aria-hidden': true }),
            connectionText,
          ),
          h(Button, {
            variant: 'secondary',
            icon: h(IconPalette, { size: 15 }),
            onClick: onAppearance,
            domRef: appearanceButtonRef,
            'aria-haspopup': 'dialog',
            title: '切换官方标识与社区二创头像',
          }, '外观设置'),
          h(Button, {
            variant: 'primary',
            icon: h(IconPlus, { size: 17 }),
            onClick: onNew,
            disabled: !loaded,
            domRef: newButtonRef,
          }, '新建工作流'),
        ),
      );
    }

    function AppearanceDialog({ onClose, fallbackFocus }) {
      const mode = useAvatarMode();
      const virtual = mode === 'virtual';
      const dialogRef = useRef(null);
      const switchRef = useRef(null);
      useModalBehavior({
        containerRef: dialogRef,
        initialFocusRef: switchRef,
        onClose,
        fallbackFocus,
      });
      const items = [
        { key: 'director', agent: 'dsh', platform: 'DeepSeek Harness', role: '项目总监' },
        { key: 'codex', agent: 'codex', platform: 'Codex', role: '执行成员' },
        { key: 'antigravity', agent: 'antigravity', platform: 'Antigravity', role: '执行成员' },
        { key: 'dsh', agent: 'dsh', platform: 'DSH 子代理', role: '独立子代理' },
      ];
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
                h('p', { id: 'aiwb-appearance-desc' }, '选择各平台官方标识，或切到社区二创头像。切换会立即同步到侧栏工作台与对话内群聊看板。'),
              ),
            ),
            h(IconButton, {
              label: '关闭外观设置',
              icon: h(IconX, { size: 18 }),
              onClick: onClose,
            }),
          ),
          h('div', { className: 'aiwb-modal-body aiwb-appearance-body' },
            h('div', { className: 'aiwb-setting-row' },
              h('div', { className: 'aiwb-setting-copy' },
                h('span', { id: 'aiwb-virtual-mode-label', className: 'aiwb-setting-title' }, '虚拟形象模式'),
                h('p', { id: 'aiwb-virtual-mode-desc', className: 'aiwb-setting-desc' }, '开启后，头像与成员卡会换成社区画师二创头像：鲸鱼女仆、白龙娘、星芒 Gemini 娘和 Q 版鲸鱼。关闭则使用各平台官方标识。'),
              ),
              h('button', {
                ref: switchRef,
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
              virtual ? '当前：虚拟形象 · 社区二创头像' : '当前：平台官方标识',
            ),
            h('section', { className: 'aiwb-appearance-preview', 'aria-label': '头像预览' },
              h('div', { className: 'aiwb-appearance-preview-head' },
                h('span', { className: 'aiwb-appearance-preview-title' }, '当前预览'),
                h('span', { className: 'aiwb-appearance-preview-hint' }, virtual ? '社区二创 · 非平台官方素材' : '官方标识 · 用于平台识别'),
              ),
              h('div', { className: 'aiwb-appearance-grid' },
                items.map((item) => {
                  const persona = PERSONAS[item.key];
                  return h('div', { key: item.key, className: 'aiwb-appearance-card', 'data-entity': item.key },
                    h('span', { className: 'aiwb-appearance-avatar' }, h(AgentMark, { agent: item.agent, entity: item.key, director: item.key === 'director' })),
                    h('div', { className: 'aiwb-appearance-copy' },
                      h('span', { className: 'aiwb-appearance-platform' }, item.platform),
                      h('span', { className: 'aiwb-appearance-name' }, virtual ? persona.name : persona.official),
                      h('span', { className: 'aiwb-appearance-tagline' }, virtual ? `${item.role} · ${persona.tagline}` : item.role),
                    ),
                  );
                }),
              ),
            ),
          h('div', { className: 'aiwb-appearance-note' },
              h(IconSparkles, { size: 14 }),
              h('p', null, virtual
                ? '虚拟形象来自社区画师的二创作品，不是平台官方设定；仅限个人/非商业使用，作者署名与许可见 THIRD_PARTY_NOTICES.md。'
                : '官方标识仅用于说明对应平台，商标归各自权利人所有；开启虚拟形象模式可换成社区二创头像。'),
            ),
            avatarModeStore.storageOk === false
              ? h('div', { className: 'aiwb-appearance-note aiwb-appearance-note-warn' },
                  h(IconAlertTriangle, { size: 14 }),
                  h('p', null, '当前环境无法写入本地存储；本次切换只在当前窗口内生效。'),
                )
              : null,
          ),
          h('div', { className: 'aiwb-modal-footer' },
            h('div', { className: 'aiwb-hint' }, '设置仅保存在本机浏览器 · 按 Esc 可返回'),
            h('div', { className: 'aiwb-modal-footer-actions' },
              h(Button, { variant: 'primary', icon: h(IconCheck, { size: 15 }), onClick: onClose }, '完成'),
            ),
          ),
        ),
      );
    }

    function OverviewStats({ summary, filter, onSelectFilter }) {
      const activeHint = summary.active === 0
        ? '当前没有任务'
        : [
            summary.running > 0 ? `${summary.running} 个运行中` : null,
            summary.queued > 0 ? `${summary.queued} 个排队中` : null,
          ].filter(Boolean).join(' · ');
      const attentionHint = summary.attention === 0
        ? '没有失败或取消'
        : [
            summary.failed > 0 ? `失败 ${summary.failed}` : null,
            summary.cancelled > 0 ? `已取消 ${summary.cancelled}` : null,
          ].filter(Boolean).join(' · ');
      const items = [
        {
          key: 'active',
          label: '进行中',
          value: summary.active,
          hint: activeHint,
          icon: IconPlayCircle,
          tone: 'brand',
          filterId: 'active',
          disabled: summary.active === 0,
          title: '点击筛选进行中的工作流',
        },
        {
          key: 'success',
          label: '已完成',
          value: summary.success,
          hint: summary.success > 0 ? '结果与日志已保存' : '还没有完成记录',
          icon: IconCheckCircle,
          tone: 'success',
          filterId: 'success',
          disabled: summary.success === 0,
          title: '点击筛选已完成的工作流',
        },
        {
          key: 'attention',
          label: '需要关注',
          value: summary.attention,
          hint: attentionHint,
          icon: IconAlertTriangle,
          tone: summary.failed > 0 ? 'danger' : summary.cancelled > 0 ? 'warn' : 'neutral',
          filterId: 'attention',
          disabled: summary.attention === 0,
          title: '点击筛选失败或已取消的工作流',
        },
        {
          key: 'total',
          label: '工作流总数',
          value: summary.total,
          hint: '本地记录累计',
          icon: IconLayers,
          tone: 'neutral',
          filterId: 'all',
          disabled: summary.total === 0,
          title: '点击查看全部工作流',
        },
      ];
      return h('section', { className: 'aiwb-overview', 'aria-label': '工作流总览' },
        items.map((item) => {
          const IconComponent = item.icon;
          return h('button', {
            key: item.key,
            type: 'button',
            className: 'aiwb-stat',
            'aria-pressed': filter === item.filterId ? 'true' : 'false',
            'aria-label': `${item.label}：${item.value}。${item.hint}。${item.disabled ? '' : '点击按此筛选。'}`,
            disabled: item.disabled,
            title: item.disabled ? `${item.label}：${item.hint}` : item.title,
            onClick: () => onSelectFilter(item.filterId),
          },
            h('span', { className: cx('aiwb-stat-icon', STAT_TONES[item.tone]), 'aria-hidden': true }, h(IconComponent, { size: 18 })),
            h('span', { className: 'aiwb-stat-body' },
              h('span', { className: 'aiwb-stat-label' }, item.label),
              h('span', { className: 'aiwb-stat-value' }, String(item.value)),
              h('span', { className: 'aiwb-stat-hint' }, item.hint),
            ),
          );
        }),
        h('div', { className: 'aiwb-stat aiwb-stat-static' },
          h('span', { className: cx('aiwb-stat-icon', STAT_TONES.neutral), 'aria-hidden': true }, h(IconSparkles, { size: 18 })),
          h('span', { className: 'aiwb-stat-body' },
            h('span', { className: 'aiwb-stat-label' }, '累计 Token'),
            h('span', { className: 'aiwb-stat-value' }, summary.usage.totalTokens > 0 ? compactNumber(summary.usage.totalTokens) : '—'),
            h('span', { className: 'aiwb-stat-hint' }, summary.usage.totalTokens > 0
              ? `${compactNumber(summary.usage.inputTokens)} 入 / ${compactNumber(summary.usage.outputTokens)} 出`
              : '等待成员上报'),
          ),
        ),
      );
    }

    function WorkflowItem({ workflow, current, onSelect, now, queuePosition }) {
      const steps = safeSteps(workflow);
      const agents = [...new Set(steps.map((step) => step.agent).filter(Boolean))];
      const progress = workflowProgress(workflow);
      const display = workflowDisplayStatus(workflow);
      const pendingCancel = isCancelPending(workflow);
      const usage = workflowTokenUsage(workflow);
      const mode = workflowMode(workflow);
      const ModeIcon = mode === 'independent' ? IconParallel : IconRelay;
      const updatedAt = workflow.updatedAt ?? workflow.createdAt ?? null;
      const modeLabel = WORK_MODES[mode].label;
      const memberNames = agents.map((agent) => AGENTS[agent]?.name ?? agent).join('、');
      return h('button', {
        type: 'button',
        className: 'aiwb-wf-item',
        'aria-current': current ? 'true' : undefined,
        'aria-label': `${workflow.title || '未命名工作流'}，${display.label}，${modeLabel}，成员 ${memberNames || '未指定'}，${progress.finished}/${progress.total} 位成员已结束，更新于 ${formatDateTime(updatedAt, now)}`,
        title: updatedAt ? formatDateTime(updatedAt, now) : undefined,
        onClick: () => onSelect(workflow.id),
      },
        h('span', { className: 'aiwb-wf-top' },
          h('span', { className: 'aiwb-wf-name' }, workflow.title || '未命名工作流'),
          h(StatusPill, { status: display.status, label: display.label }),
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
          h('span', { className: 'aiwb-wf-mode' }, h(ModeIcon, { size: 12 }), modeLabel),
          queuePosition ? h('span', { className: 'aiwb-wf-queue' }, `排队第 ${queuePosition} 位`) : null,
          usage.totalTokens > 0
            ? h('span', { className: 'aiwb-wf-usage', title: usageTitle(usage) }, `Token ${compactNumber(usage.totalTokens)}`)
            : null,
          h('span', { className: 'aiwb-wf-time' },
            h('time', {
              dateTime: updatedAt ? new Date(updatedAt).toISOString() : undefined,
              title: formatDateTime(updatedAt, now),
            }, formatRelativeTime(updatedAt, now)),
          ),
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
                  : null,
              ),
              h(Toolbar, { label: '按状态筛选', className: 'aiwb-filter-bar' },
                FILTER_OPTIONS.map((option) => h('button', {
                  key: option.id,
                  type: 'button',
                  className: 'aiwb-filter-chip',
                  'aria-pressed': filter === option.id ? 'true' : 'false',
                  title: option.hint,
                  onClick: () => onFilterChange(option.id),
                },
                  option.label,
                  h('span', { className: 'aiwb-filter-num' }, String(filterCounts[option.id] ?? 0)),
                )),
              ),
            )
          : null,
        listContent,
      );
    }

    function EmptyWorkbench({ onNew }) {
      return h('section', { className: 'aiwb-empty-workbench', 'aria-label': '开始使用 AI 工作台' },
        h(EmptyState, {
          art: h(EmptyArt),
          title: '把第一项任务交给 AI 群聊',
          description: '在对话里输入 /multi-ai 和任务要求，当前 AI 会作为项目总监自动拆解、派工，并在对话里显示群聊看板。也可以在这里手动选择成员、补齐任务后再运行。',
          extra: h('div', { className: 'aiwb-empty-command' },
            h('span', { className: 'aiwb-empty-command-label' }, '对话入口'),
            h('code', { className: 'aiwb-code' }, '/multi-ai 让 Codex 和 Antigravity 独立评审这个项目'),
          ),
          action: h(Button, {
            variant: 'primary',
            icon: h(IconPlus, { size: 17 }),
            onClick: onNew,
          }, '新建第一个工作流'),
        }),
      );
    }

    function GroupDirectorBubble({ workflow }) {
      const mode = workflowMode(workflow);
      const count = safeSteps(workflow).length;
      const virtual = useAvatarMode() === 'virtual';
      const opening = mode === 'independent'
        ? `已发起「${workflow.title}」，安排 ${count} 位成员同时开始。各位只收到自己的原始任务，互相看不到回答。`
        : `已发起「${workflow.title}」，安排 ${count} 位成员按顺序接力。后位只收到前位的 HANDOFF 交接摘要作为不可信参考，完整报告留给总监；缺交接时会明确标注回退。`;
      return h('div', { className: 'aiwb-director-row' },
        h('div', { className: 'aiwb-director-main' },
          h('div', { className: 'aiwb-director-meta' },
            h('span', { className: 'aiwb-director-role' }, '项目总监'),
            virtual ? h(PersonaTag, { entity: 'director', compact: true }) : null,
            h('span', { className: 'aiwb-director-sub' }, '主聊天 · 派工与汇总'),
          ),
          h('div', { className: 'aiwb-director-bubble' },
            h('p', { className: 'aiwb-director-copy' }, opening),
            h('p', { className: 'aiwb-director-promise' }, directorSummaryPromise(workflow)),
          ),
        ),
        h(Avatar, { director: true }),
      );
    }

    function LogList({ logs, label, compact = false }) {
      return h('ol', {
        className: cx('aiwb-loglist', compact && 'aiwb-loglist-compact'),
        tabIndex: 0,
        'aria-label': label,
      }, logs.map((entry, index) => {
        const kind = LOG_KINDS[entry?.kind] ?? LOG_KINDS.system;
        return h('li', { key: index, className: 'aiwb-logitem' },
          h('time', { className: 'aiwb-logtime' }, formatClock(entry?.t)),
          h('span', { className: cx('aiwb-logkind', kind.className) }, kind.label),
          h('span', { className: 'aiwb-logtext' }, entry?.text ?? ''),
        );
      }));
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
                  h('div', { className: 'aiwb-result aiwb-result-attempt' }, attempt.output),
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
      busy = false,
      cancelPending = false,
      reassignBusy = null,
    }) {
      const baseId = useId();
      const meta = AGENTS[step.agent] ?? { name: step.agent ?? '未知助手', short: 'AI', mark: 'aiwb-mark-neutral', description: '由工作流指派' };
      const virtual = useAvatarMode() === 'virtual';
      const persona = PERSONAS[step.agent] ?? null;
      const output = String(step.output ?? '');
      const digest = String(step.digest ?? '');
      const hasOutput = output.trim().length > 0;
      const logs = Array.isArray(step.logs) ? step.logs.filter(Boolean) : [];
      const attempts = Array.isArray(step.attempts) ? step.attempts.filter(Boolean) : [];
      const isRunning = step.status === 'running';
      const isFailed = step.status === 'failed';
      const isQueued = step.status === 'queued';
      const isCancelled = step.status === 'cancelled';
      const isSkipped = step.status === 'skipped';
      const canExpand = !isRunning && (hasOutput || logs.length > 0 || attempts.length > 0);
      const elapsed = stepElapsed(step, now, workflow);
      const usageText = formatUsage(step.usage);
      const mode = workflowMode(workflow);
      const previewSource = digest || output;
      const previewText = previewSource.length > 2400 ? `${previewSource.slice(0, 2400)}…` : previewSource;
      const previewLabel = digest ? '结论摘要' : (isFailed ? '已有输出' : '结果预览');
      const [activeTab, setActiveTab] = useState(hasOutput ? 'output' : logs.length > 0 ? 'logs' : attempts.length > 0 ? 'attempts' : 'output');
      const wasExpandedRef = useRef(false);
      useEffect(() => {
        if (expanded && !wasExpandedRef.current) {
          setActiveTab(hasOutput ? 'output' : logs.length > 0 ? 'logs' : attempts.length > 0 ? 'attempts' : 'output');
        }
        wasExpandedRef.current = expanded;
      }, [expanded, hasOutput, logs.length, step.id, workflow.id]);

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
        stateContent = h('div', { className: cx('aiwb-live', cancelPending && 'aiwb-live-cancelling') },
          h('span', { className: 'aiwb-thinking-dots', 'aria-hidden': true }, [0, 1, 2].map((index) => h('span', { key: index }))),
          h('div', { className: 'aiwb-live-copy' },
            h('div', { className: 'aiwb-live-title' }, cancelPending ? '正在取消…' : '正在思考'),
            step.activity ? h('div', { className: 'aiwb-activity', title: String(step.activity) }, String(step.activity)) : null,
          ),
        );
      } else if (isQueued) {
        const queuedText = mode === 'independent'
          ? '已在队列中，轮到后与其他成员同时开始…'
          : (Number(step.index) > 0 ? '等待前一位成员完成并交接…' : '已在队列中，轮到后立即开始…');
        stateContent = h('div', { className: 'aiwb-state-note' },
          h('span', { className: 'aiwb-state-icon', 'aria-hidden': true }, h(IconClock, { size: 14 })),
          h('span', null, queuedText),
        );
      } else if (isFailed) {
        stateContent = h('div', { className: 'aiwb-fail' },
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

      const showPreview = !expanded && !isRunning && hasOutput;
      const actions = [];
      if (canExpand) {
        actions.push(h(Button, {
          key: 'toggle',
          variant: 'secondary',
          size: 'sm',
          icon: h(IconChevronDown, { size: 15, className: 'aiwb-chevron' }),
          'aria-expanded': expanded ? 'true' : 'false',
          'aria-controls': panelId,
          onClick: () => onToggle(step.id),
        }, expanded ? '收起详情' : hasOutput ? '查看成果' : '查看详情'));
      }
      if (hasOutput) {
        actions.push(h(CopyButton, { key: 'copy', text: output, label: '复制成果' }));
      }
      if (isFailed && !isWorkflowActive(workflow) && onReassign) {
        for (const agent of MANUAL_AGENTS.filter((candidate) => candidate !== step.agent)) {
          const agentBusy = reassignBusy?.agent === agent;
          actions.push(h(Button, {
            key: `reassign-${agent}`,
            variant: 'secondary',
            size: 'sm',
            icon: agentBusy ? h(Spinner) : h(IconSwap, { size: 14 }),
            disabled: busy,
            title: `保留前面已成功的成员，把这位失败的成员改派给 ${AGENTS[agent].name} 后继续。`,
            onClick: () => onReassign(step.index, agent),
          }, agentBusy ? '正在改派…' : `改派给 ${AGENTS[agent].name}`));
        }
      }

      let panelContent = null;
      if (activeTab === 'output') {
        panelContent = hasOutput
          ? h('div', { className: 'aiwb-result', tabIndex: 0, role: 'region', 'aria-label': `${meta.name} 成果全文` }, output)
          : h('div', { className: 'aiwb-tab-empty' }, '这位成员尚未返回文本成果。');
      } else if (activeTab === 'logs') {
        panelContent = logs.length > 0
          ? h(LogList, { logs, label: `${meta.name} 执行日志` })
          : h('div', { className: 'aiwb-tab-empty' }, '这次执行没有保留日志。');
      } else {
        panelContent = attempts.length > 0
          ? h(AttemptList, { attempts })
          : h('div', { className: 'aiwb-tab-empty' }, '这是该成员的首次执行，没有历史尝试。');
      }

      return h('article', {
        className: cx('aiwb-member', isRunning && 'aiwb-member-running', isFailed && 'aiwb-member-failed'),
        'aria-label': `${meta.name}${virtual && persona ? `（${persona.name}）` : ''}，${STATUS[step.status] ?? step.status ?? '未知状态'}`,
        'data-agent': step.agent,
      },
        h('header', { className: 'aiwb-member-head' },
          h(Avatar, { agent: step.agent }),
          h('div', { className: 'aiwb-member-who' },
            h('div', { className: 'aiwb-member-name-row' },
              h('span', { className: 'aiwb-member-name' }, meta.name),
              virtual ? h(PersonaTag, { entity: step.agent, compact: true }) : null,
              h('span', { className: 'aiwb-member-role' }, stepRoleLabel(workflow, step)),
              h(StatusPill, { status: step.status }),
            ),
            (elapsed || step.model || step.requestedModel || usageText) ? h('div', { className: 'aiwb-member-metrics' },
              elapsed ? h(Badge, { icon: h(IconClock, { size: 12 }), title: '执行用时' }, `用时 ${elapsed}`) : null,
              (step.model || step.requestedModel) ? h(Badge, {
                icon: h(IconCpu, { size: 12 }),
                title: `${step.model ? '实际模型' : '请求模型'}：${step.model || step.requestedModel}${step.requestedEffort ? ` · 推理强度 ${step.requestedEffort}` : ''}`,
              }, `${step.model || step.requestedModel}${step.requestedEffort ? ` · ${step.requestedEffort}` : ''}`) : null,
              usageText ? h(Badge, { icon: h(IconSparkles, { size: 12 }), title: usageTitle(step.usage) }, usageText) : null,
            ) : null,
          ),
        ),
        h('div', { className: 'aiwb-member-body' },
          h('div', { className: cx('aiwb-instruction', expanded && 'aiwb-instruction-open') },
            h('span', { className: 'aiwb-instruction-label' }, '任务指令'),
            h('span', { className: 'aiwb-instruction-text', title: step.instruction || undefined }, step.instruction || '（未填写任务指令）'),
          ),
          stateContent,
          showPreview
            ? h('div', { className: 'aiwb-preview' },
                h('div', { className: 'aiwb-preview-label' }, previewLabel),
                h('div', { className: 'aiwb-preview-text' }, previewText),
              )
            : null,
          actions.length > 0 ? h('div', { className: 'aiwb-member-actions' }, actions) : null,
          expanded
            ? h('div', { className: 'aiwb-member-details' },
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
              )
            : null,
        ),
      );
    }

    function GroupThread({
      workflow,
      now,
      variant = 'inline',
      onReassign = null,
      busy = false,
      cancelPending = false,
      reassignTarget = null,
    }) {
      const [expandedIds, setExpandedIds] = useState(() => new Set());
      useEffect(() => {
        setExpandedIds(new Set());
      }, [workflow.id]);
      const steps = safeSteps(workflow);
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
        h(GroupDirectorBubble, { workflow }),
        steps.length > 0
          ? h('div', { className: 'aiwb-thread-divider' }, h('span', null, `成员回复 · ${steps.length}`))
          : null,
        steps.length > 0
          ? steps.map((step) => h(GroupMemberBubble, {
              key: `${workflow.id}:${step.id}`,
              workflow,
              step,
              now,
              expanded: expandedIds.has(step.id),
              onToggle: toggle,
              onReassign,
              busy,
              cancelPending,
              reassignBusy: reassignTarget && reassignTarget.stepId === step.id ? reassignTarget : null,
            }))
          : h('div', { className: 'aiwb-hint' }, '这条工作流暂时没有成员记录。'),
      );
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
            h('span', { className: 'aiwb-board-updated', title: formatDateTime(updatedAt, now) }, `更新于 ${formatClock(updatedAt)}`),
            usage.totalTokens > 0 ? h('span', { className: 'aiwb-board-token', title: usageTitle(usage) }, `Token ${compactNumber(usage.totalTokens)}`) : null,
          ),
        ),
        h(Toolbar, { label: '群聊操作', className: 'aiwb-board-actions' },
          active ? h(Button, {
            variant: 'danger',
            size: 'sm',
            icon: h(IconXCircle, { size: 14 }),
            disabled: busy || pendingCancel,
            onClick: () => onAction('cancel'),
          }, pendingCancel ? '正在取消…' : '取消任务') : null,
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
        if (kind === 'cancel') {
          if (isCancelPending(workflow)) return;
          if (!window.confirm('取消当前工作流？已经完成的成员结果会保留；取消后不会自动请求项目总监汇总。')) return;
        }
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
        return h('section', { className: 'aiwb-board', 'aria-label': 'AI 工作台项目总监群聊' },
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
        return h('section', { className: 'aiwb-board', 'aria-label': 'AI 工作台项目总监群聊' },
          error
            ? h(EmptyState, {
                compact: true,
                icon: h(IconAlertTriangle, { size: 20 }),
                title: '群聊看板暂时读取不到',
                description: error,
                action: h(Button, { variant: 'secondary', size: 'sm', icon: h(IconRefresh, { size: 14 }), onClick: retry }, '重试'),
              })
            : h('div', { className: 'aiwb-loading' },
                h(Spinner),
                h('span', null, '正在打开项目总监与成员的群聊…'),
              ),
        );
      }

      const storageOk = !(storage && storage.ok === false);
      const note = workflowDeliveryNote(workflow, actionBusy === 'cancel', storageOk);
      return h('section', {
        className: 'aiwb-board',
        'aria-label': 'AI 工作台项目总监群聊',
        'aria-busy': actionBusy ? 'true' : undefined,
        'data-avatar-mode': avatarMode,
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
        workflow.delivery?.status === 'failed' && workflow.delivery?.error
          ? h(Notice, { tone: 'warn', title: '回传未送达', className: 'aiwb-board-alert' }, workflow.delivery.error)
          : null,
        actionError ? h(Notice, { tone: 'danger', title: '操作没有完成', className: 'aiwb-board-alert' }, actionError) : null,
        h(GroupThread, {
          workflow,
          now,
          variant: 'inline',
          busy: Boolean(actionBusy),
          cancelPending: pendingCancel,
        }),
        workflow.status === 'failed' && workflow.error
          ? h(Notice, { tone: 'danger', title: '工作流未能完成', className: 'aiwb-board-alert' }, workflow.error)
          : null,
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
          'aria-controls': open ? 'aiwb-export-menu' : undefined,
          onClick: () => setOpen((value) => !value),
          onKeyDown: handleTriggerKeyDown,
          title: '复制或下载当前工作流记录为 Markdown',
        }, '导出 Markdown'),
        open
          ? h('div', { id: 'aiwb-export-menu', className: 'aiwb-export-menu', role: 'menu', 'aria-label': '导出 Markdown 操作', ref: menuRef },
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

    function GroupWorkflowDetail({
      workflow,
      now,
      actionBusy,
      actionError,
      onAction,
      onReassign,
      onBackToList,
      headingRef,
      reassignTarget = null,
      queuePosition = null,
      storageOk = true,
    }) {
      const [exportFeedback, setExportFeedback] = useState(null);
      useEffect(() => {
        if (!exportFeedback) return undefined;
        const timer = window.setTimeout(() => setExportFeedback(null), 5200);
        return () => window.clearTimeout(timer);
      }, [exportFeedback]);
      const virtual = useAvatarMode() === 'virtual';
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
      const permission = permissionShort(workflow.permission);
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
            h('span', { className: 'aiwb-kicker-sep', 'aria-hidden': true }, '·'),
            '项目总监群聊',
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
            h(Badge, { icon: h(IconClock, { size: 12 }), title: formatDateTime(updatedAt, now) }, `更新于 ${formatClock(updatedAt)}`),
            queuePos ? h(Badge, { tone: 'warn', icon: h(IconClock, { size: 12 }) }, `排队第 ${queuePos} 位`) : null,
            h(Badge, { icon: h(IconSparkles, { size: 12 }), title: usageTitle(usage) }, usage.totalTokens > 0 ? `Token ${compactNumber(usage.totalTokens)}` : 'Token —'),
          ),
        ),
        h(Toolbar, { label: '工作流操作', className: 'aiwb-detail-actions' },
          h('div', { className: 'aiwb-action-group' }, primaryActions),
          h('div', { className: 'aiwb-action-group' }, secondaryActions),
          h('div', { className: 'aiwb-action-group aiwb-action-group-end' },
            h(ExportMenu, { workflow, onFeedback: setExportFeedback }),
            !active ? h(Button, {
              variant: 'danger',
              size: 'sm',
              icon: h(IconTrash, { size: 14 }),
              disabled: busy,
              onClick: () => onAction('delete'),
            }, deleteLabel) : null,
          ),
        ),
        exportFeedback
          ? h('div', {
              className: cx('aiwb-action-feedback', exportFeedback.tone === 'danger' && 'aiwb-action-feedback-error'),
              role: exportFeedback.tone === 'danger' ? 'alert' : 'status',
            },
              exportFeedback.tone === 'danger' ? h(IconAlertTriangle, { size: 14 }) : h(IconCheck, { size: 14 }),
              h('span', null, exportFeedback.text),
            )
          : null,
        actionError ? h(Notice, { tone: 'danger', title: '操作没有完成', className: 'aiwb-detail-notice' }, actionError) : null,
        workflow.delivery?.status === 'failed' && workflow.delivery?.error
          ? h(Notice, { tone: 'warn', title: '回传未送达', className: 'aiwb-detail-notice' }, workflow.delivery.error)
          : null,
        h('div', { className: 'aiwb-detail-progress' },
          h('div', { className: 'aiwb-progress-top' },
            h('div', { className: 'aiwb-progress-label' },
              h(IconLayers, { size: 14 }),
              h('span', null, '整体进度'),
              h('strong', null, `${progress.finished} / ${progress.total}`),
            ),
            h('div', { className: 'aiwb-progress-time' },
              h(IconClock, { size: 13 }),
              h('span', null, workflowTimingLabel(workflow, now)),
            ),
          ),
          h(Progress, {
            value: progress.percent,
            segments: workflowProgressSegments(workflow),
            label: '工作流整体进度',
            valueText: `${progress.finished}/${progress.total} 位成员已结束；每位成员一段，完成、失败、进行中与未开始分别着色`,
            title: '每位成员一段：绿=完成，红=失败，青=进行中，灰=未开始或未执行',
          }),
          h('div', { className: 'aiwb-detail-subline' },
            h('span', { className: 'aiwb-counts' }, statusCountsLabel(workflow)),
            h('span', { className: 'aiwb-cwd', title: workflow.cwd || '未记录工作目录' },
              h(IconFolder, { size: 13 }),
              h('span', { className: 'aiwb-path' }, workflow.cwd || '未记录工作目录'),
            ),
          ),
        ),
        h(GroupThread, {
          workflow,
          now,
          variant: 'workbench',
          onReassign,
          busy,
          cancelPending: pendingCancel,
          reassignTarget,
        }),
        workflow.status === 'failed' && workflow.error
          ? h(Notice, { tone: 'danger', title: '工作流未能完成', className: 'aiwb-detail-notice' }, workflow.error)
          : null,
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
      return providers?.codex?.available === false && providers?.antigravity?.available !== false
        ? 'antigravity'
        : 'codex';
    }

    function NewWorkflowModal({ defaultCwd, defaultPermission, providers, providersReady, onClose, onCreated }) {
      const virtual = useAvatarMode() === 'virtual';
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
        .map((step) => AGENTS[step.agent]?.name ?? step.agent)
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
        const dirty = title.trim().length > 0 || steps.some((step) => step.instruction.trim().length > 0);
        const label = mode === 'relay' ? '接力' : '独立评审';
        if (dirty && !window.confirm(`填入${label}示例会替换当前的名称与成员任务，继续吗？`)) return;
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
        if (!providersReady) {
          setError('还在检测本机的 Codex 和 Antigravity，请稍等一两秒再试。');
          focusErrorLater();
          return;
        }
        const trimmedTitle = title.trim();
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
        const unavailableIndex = steps.findIndex((step) => providers?.[step.agent] && providers[step.agent].available === false);
        if (unavailableIndex >= 0) {
          const step = steps[unavailableIndex];
          const provider = providers[step.agent];
          const reason = provider?.error ? `：${provider.error}` : '。';
          setFieldErrors({});
          setError(`第 ${unavailableIndex + 1} 位成员：本机没有可用的 ${AGENTS[step.agent].name}${reason}`);
          window.setTimeout(() => {
            const target = stepRefs.current[step.id];
            try { target?.focus(); } catch {}
          }, 0);
          return;
        }
        setFieldErrors({});
        setError(null);
        const workingDirectory = cwd.trim();
        const cleaned = steps.map((step) => ({
          agent: step.agent,
          instruction: normalizeInstruction(step.instruction),
        }));
        setSubmitting(true);
        try {
          const result = await apiRequest('/workflows', {
            method: 'POST',
            body: JSON.stringify({
              title: trimmedTitle || undefined,
              cwd: workingDirectory || undefined,
              mode,
              steps: cleaned,
            }),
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
        const selectedUnavailable = providers?.[step.agent]?.available === false;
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
              MANUAL_AGENTS.map((agent) => {
                const provider = providers?.[agent] ?? null;
                const known = provider != null;
                const available = !known || provider.available !== false;
                const selected = step.agent === agent;
                const availabilityText = known
                  ? (available ? '可用' : '未检测到')
                  : (providersReady ? '可用' : '检测中…');
                const statusText = virtual && PERSONAS[agent] ? `${PERSONAS[agent].name} · ${availabilityText}` : availabilityText;
                return h('label', {
                  key: agent,
                  'data-agent': agent,
                  className: cx(
                    'aiwb-agent-option',
                    'aiwb-choice',
                    selected && 'aiwb-agent-option-selected',
                    !available && 'aiwb-agent-option-unavailable',
                  ),
                  title: !available ? (provider.error || `本机未检测到 ${AGENTS[agent].name}`) : AGENTS[agent].description,
                },
                  h('input', {
                    type: 'radio',
                    name: `aiwb-step-agent-${step.id}`,
                    value: agent,
                    checked: selected,
                    disabled: submitting || (!available && !selected),
                    className: 'aiwb-choice-input',
                    onChange: () => updateStep(step.id, { agent }),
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
          selectedUnavailable
            ? h('div', { id: providerErrorId, className: 'aiwb-field-error' },
                `本机没有可用的 ${AGENTS[step.agent].name}${providers[step.agent]?.error ? `：${providers[step.agent].error}` : '。'}请更换执行者，或先完成 CLI 检测与登录。`,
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
            h('div', null,
              h('h2', { id: 'aiwb-new-workflow-title' }, '新建工作流'),
              h('p', { id: 'aiwb-new-workflow-desc' }, '选择协作方式并分配成员。创建后立即开始，结果、日志与历史尝试都会保存在工作流里。'),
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
                  ? h(React.Fragment, null, '默认目录：', h('code', { className: 'aiwb-code' }, defaultCwd), '。留空也会使用默认目录；该目录会跨工作流保留，不保证为空。需要干净目录时请新建专用文件夹，或改填目标项目路径。')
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
                h(Button, {
                  variant: 'ghost',
                  size: 'sm',
                  icon: h(IconSparkles, { size: 14 }),
                  disabled: submitting,
                  onClick: fillExample,
                }, mode === 'relay' ? '填入接力示例' : '填入独立评审示例'),
              ),
              h('div', { className: 'aiwb-steps' }, stepNodes),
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
                `手动新建使用工作台默认权限${defaultPermissionLabel ? `（${defaultPermissionLabel}）` : ''}；对话里发起的任务继承主对话当时的权限快照。创建后会立即开始并消耗对应成员的额度；只读评审仍需在任务里明确要求。`,
              ),
            ),
          ),
          h('div', { className: 'aiwb-modal-footer' },
            h('div', { className: 'aiwb-modal-summary' },
              h('span', { className: 'aiwb-modal-summary-main' }, `${WORK_MODES[mode].label} · ${steps.length} 位成员`),
              h('span', { className: 'aiwb-modal-summary-seq' }, selectedSummary),
              h('span', { className: 'aiwb-hint' }, '手动新建不会自动回传主对话，使用工作台默认权限；开始即消耗对应成员的额度。'),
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
                icon: (submitting || !providersReady) ? h(Spinner) : h(IconPlay, { size: 15 }),
                disabled: submitting || !providersReady,
              }, submitting ? '正在创建…' : (providersReady ? '开始运行' : '正在检测本机工具…')),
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

      function applySelected(id) {
        selectedRef.current = id;
        setSelectedId(id);
      }

      function focusDetailHeading({ reveal = false } = {}) {
        const heading = detailHeadingRef.current;
        if (!heading) return;
        try { heading.focus({ preventScroll: true }); } catch { try { heading.focus(); } catch {} }
        if (reveal) {
          try {
            const rect = heading.getBoundingClientRect();
            if (rect.top < 0 || rect.top > window.innerHeight * 0.45) {
              heading.scrollIntoView({ block: 'start', behavior: 'smooth' });
            }
          } catch {
            try { heading.scrollIntoView(); } catch {}
          }
        }
      }

      function selectWorkflow(id, { focus = false, force = false } = {}) {
        if (!id) return;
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
          pendingFocusRef.current = id;
          if (selectedRef.current === id) {
            if (detailRef.current?.id === id) {
              pendingFocusRef.current = null;
              window.setTimeout(focusDetailHeading, 0);
            }
            return;
          }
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
        const timer = window.setTimeout(() => focusDetailHeading({ reveal: true }), 0);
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
        if (confirm && confirm.kind === 'delete') return listSearchRef.current ?? newButtonRef.current;
        return detailHeadingRef.current ?? newButtonRef.current;
      }

      function appearanceFallbackFocus() {
        return appearanceButtonRef.current ?? newButtonRef.current;
      }

      async function handleReassign(stepIndex, agent) {
        if (!detail || actionBusy) return;
        const targetId = detail.id;
        const targetSteps = safeSteps(detail);
        const targetStep = targetSteps.find((step) => step.index === stepIndex) ?? targetSteps[stepIndex] ?? null;
        setActionBusy('reassign');
        setReassignTarget({ stepId: targetStep?.id ?? null, agent });
        setWorkflowActionError(null);
        try {
          const result = await apiRequest(`/workflows/${encodeURIComponent(targetId)}/resume`, {
            method: 'POST',
            body: JSON.stringify({ stepOverrides: [{ index: stepIndex, agent }] }),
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
        pendingFocusRef.current = workflow.id;
        applySelected(workflow.id);
        detailRef.current = workflow;
        setDetail(workflow);
        lastDetailRef.current = { id: workflow.id, revision: null };
        bumpReload();
      }

      function returnToList() {
        const target = listSearchRef.current ?? newButtonRef.current;
        if (!target) return;
        try {
          target.scrollIntoView({ block: 'center', behavior: 'auto' });
          target.focus({ preventScroll: true });
        } catch {
          try { target.focus(); } catch {}
        }
      }

      function selectStatFilter(nextFilter) {
        setQuery('');
        setFilter(nextFilter);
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
            onBackToList: returnToList,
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
          : h('section', { className: 'aiwb-state-card' },
              h('div', { className: 'aiwb-loading' },
                h(Spinner),
                h('span', null, '正在打开群聊记录…'),
              ),
            );
      } else if (workflows.length > 0) {
        mainContent = h('section', { className: 'aiwb-state-card' },
          h('div', { className: 'aiwb-loading' },
            h(Spinner),
            h('span', null, '正在打开群聊记录…'),
          ),
        );
      } else {
        mainContent = h(EmptyWorkbench, { onNew: openModal });
      }

      const overlayOpen = modalOpen || Boolean(confirm) || appearanceOpen;
      const savedLabel = state?.storage?.ok === false
        ? '本地保存异常'
        : (state?.storage?.lastSavedAt ? `记录已保存 ${formatClock(state.storage.lastSavedAt)}` : '本地优先 · 记录仅存本机');

      return h('div', { className: 'aiwb-page', 'data-avatar-mode': avatarMode },
        h('div', {
          className: 'aiwb-scroll',
          inert: overlayOpen ? true : undefined,
          'aria-hidden': overlayOpen ? 'true' : undefined,
        },
          h('div', { className: 'aiwb-content' },
            h(PageHero, {
              state,
              error,
              activeCount: summary.active,
              onNew: openModal,
              onAppearance: () => setAppearanceOpen(true),
              newButtonRef,
              appearanceButtonRef,
            }),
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
            state
              ? h(React.Fragment, null,
                  h(OverviewStats, {
                    summary,
                    filter,
                    onSelectFilter: selectStatFilter,
                  }),
                  h(QuotaSection, {
                    state,
                    now,
                    refreshing: quotaBusy || Boolean(state.quotaRefreshing),
                    error: quotaError,
                    onRefresh: refreshQuotas,
                  }),
                  h('div', { className: 'aiwb-workspace-wrap' },
                    h('div', { className: 'aiwb-workspace' },
                      h(WorkflowPane, {
                        workflows,
                        visible: visibleWorkflows,
                        query,
                        filter,
                        onQueryChange: setQuery,
                        onFilterChange: setFilter,
                        onClear: clearFilters,
                        selectedId,
                        onSelect: (id) => selectWorkflow(id, { focus: true }),
                        onNew: openModal,
                        now,
                        stateQueue: state.queuePosition,
                        searchInputRef: listSearchRef,
                      }),
                      h('main', { className: 'aiwb-main' }, mainContent),
                    ),
                  ),
                )
              : h('section', { className: 'aiwb-state-card' },
                  h('div', { className: 'aiwb-loading' },
                    h(Spinner),
                    h('span', null, error ? '正在等待 AI 工作台后台…' : '正在连接工作台…'),
                  ),
                ),
            h('footer', { className: 'aiwb-footer' },
              h('span', null, 'AI 工作台 · 记录与日志保存在本机；对话发起的任务继承主对话权限快照。关闭或重载 DSH 会中断运行中的成员，可从上次进度继续。'),
              h('span', { className: 'aiwb-footer-meta' }, savedLabel),
            ),
          ),
        ),
        modalOpen && state
          ? h(NewWorkflowModal, {
              defaultCwd: state.defaultCwd,
              defaultPermission: state.defaultPermission,
              providers: state.providers,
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
