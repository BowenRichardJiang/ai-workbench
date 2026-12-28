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

    const CSS = `
.aiwb-page{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background-color:var(--dsw-alias-bg-base);background-image:radial-gradient(980px 360px at 8% -8%,color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent),transparent 68%),radial-gradient(720px 300px at 98% -4%,color-mix(in srgb,var(--dsw-alias-state-business-primary) 6%,transparent),transparent 70%);color:var(--dsw-alias-label-primary);font-size:13.5px;line-height:1.55}
.aiwb-page *{box-sizing:border-box}
.aiwb-scroll{flex:1;min-height:0;overflow:auto;scrollbar-gutter:stable}
.aiwb-content{max-width:1460px;margin:0 auto;padding:20px clamp(16px,2.8vw,36px) 34px;display:flex;flex-direction:column;gap:14px;min-width:0;width:100%}
.aiwb-icon{display:block;flex:none}
.aiwb-mono,.aiwb-path,.aiwb-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.aiwb-mono{font-size:10.5px;font-weight:500;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.aiwb-path{font-size:10.5px;overflow-wrap:anywhere;word-break:break-word}
.aiwb-code{font-size:11px;line-height:1.7;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.aiwb-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.aiwb-hint{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-hint .aiwb-code{font-size:10.5px;color:var(--dsw-alias-label-primary)}
.aiwb-spinner{display:inline-block;width:14px;height:14px;flex:none;border-radius:50%;border:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent);border-top-color:var(--dsw-alias-brand-primary);animation:aiwb-spin .8s linear infinite}
.aiwb-btn:focus-visible,.aiwb-icon-btn:focus-visible,.aiwb-stat:focus-visible,.aiwb-wf-item:focus-visible,.aiwb-filter-chip:focus-visible,.aiwb-tab:focus-visible,.aiwb-link-btn:focus-visible,.aiwb-attempt-summary:focus-visible,.aiwb-notice:focus-visible,.aiwb-detail-title:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.aiwb-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:0 13px;border-radius:10px;border:1px solid transparent;font:inherit;font-size:12.5px;font-weight:600;line-height:1.2;white-space:nowrap;cursor:pointer;user-select:none;transition:background .16s ease,border-color .16s ease,color .16s ease}
.aiwb-btn:disabled{opacity:.48;cursor:not-allowed}
.aiwb-btn-icon{display:inline-flex;align-items:center;justify-content:center;flex:none}
.aiwb-btn-sm{min-height:29px;padding:0 9px;border-radius:8px;font-size:11.5px;gap:5px}
.aiwb-btn-primary{background:var(--dsw-alias-label-primary);border-color:transparent;color:var(--dsw-alias-bg-base)}
.aiwb-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 88%,var(--dsw-alias-bg-base))}
.aiwb-btn-secondary{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.aiwb-btn-secondary:hover:not(:disabled){background:var(--dsw-alias-card-fill-hover);border-color:var(--dsw-alias-border-l3)}
.aiwb-btn-ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.aiwb-btn-ghost:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-btn-danger{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 58%,var(--dsw-alias-border-l1))}
.aiwb-icon-btn{flex:none;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:0;transition:background .15s ease,color .15s ease}
.aiwb-icon-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-icon-btn:disabled{opacity:.45;cursor:not-allowed}
.aiwb-icon-btn-sm{width:26px;height:26px;border-radius:7px}
.aiwb-chevron{transition:transform .18s ease}
.aiwb-btn[aria-expanded="true"] .aiwb-chevron{transform:rotate(180deg)}
.aiwb-badge{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:2px 7px;border:1px solid transparent;border-radius:999px;font-size:10.5px;font-weight:600;line-height:1.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
.aiwb-badge-icon{display:inline-flex;align-items:center;flex:none}
.aiwb-badge-neutral{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}
.aiwb-badge-brand{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}
.aiwb-badge-success{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}
.aiwb-badge-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 36%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}
.aiwb-badge-danger{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}
.aiwb-detail-meta .aiwb-badge,.aiwb-board-meta .aiwb-badge{white-space:normal;overflow-wrap:anywhere;text-overflow:clip;text-align:left;line-height:1.5}
.aiwb-pill{display:inline-flex;align-items:center;gap:5px;flex:none;padding:2px 7px;border-radius:999px;border:1px solid transparent;font-size:10.5px;font-weight:650;line-height:1.55;white-space:nowrap;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}
.aiwb-pill-dot{width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-label-secondary);flex:none}
.aiwb-pill-running{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,transparent)}
.aiwb-pill-running .aiwb-pill-dot{background:var(--dsw-alias-brand-primary)}
.aiwb-pill-success{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,transparent)}
.aiwb-pill-success .aiwb-pill-dot{background:var(--dsw-alias-state-success-primary)}
.aiwb-pill-failed{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,transparent)}
.aiwb-pill-failed .aiwb-pill-dot{background:var(--dsw-alias-state-error-primary)}
.aiwb-pill-queued{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 13%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 34%,transparent)}
.aiwb-pill-queued .aiwb-pill-dot{background:var(--dsw-alias-state-warn-primary)}
.aiwb-pill-cancelled,.aiwb-pill-skipped{color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}
.aiwb-pill-cancel-pending{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 38%,transparent)}
.aiwb-pill-cancel-pending .aiwb-pill-dot{background:var(--dsw-alias-state-warn-primary);animation:aiwb-pulse 1.2s ease-in-out infinite}
.aiwb-agent-mark{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex:none;border-radius:7px;border:1px solid transparent;font-size:8.5px;font-weight:750;line-height:1;letter-spacing:-.02em;color:var(--dsw-alias-label-primary)}
.aiwb-agent-mark-sm{width:18px;height:18px;border-radius:5px;font-size:7.5px}
.aiwb-mark-codex{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 16%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,transparent)}
.aiwb-mark-ag{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 15%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 28%,transparent)}
.aiwb-mark-dsh{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,transparent)}
.aiwb-mark-neutral{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-layer-2))}
.aiwb-avatar{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:11px;overflow:hidden;color:var(--dsw-alias-label-primary)}
.aiwb-avatar .aiwb-agent-mark{width:34px;height:34px;border-radius:11px;font-size:10.5px}
.aiwb-avatar-director{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);font-size:12.5px;font-weight:700;letter-spacing:.02em}
.aiwb-progress{display:block;width:100%;height:7px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-border-l2) 72%,transparent);flex:none}
.aiwb-progress-sm{height:5px}
.aiwb-progress-fill{display:block;height:100%;border-radius:inherit;transition:width .35s ease}
.aiwb-progress-brand{background:var(--dsw-alias-brand-primary)}
.aiwb-progress-success{background:var(--dsw-alias-state-success-primary)}
.aiwb-progress-warn{background:var(--dsw-alias-state-warn-primary)}
.aiwb-progress-error{background:var(--dsw-alias-state-error-primary)}
.aiwb-progress-muted{background:color-mix(in srgb,var(--dsw-alias-label-secondary) 52%,transparent)}
.aiwb-progress-indeterminate .aiwb-progress-fill{width:34%;animation:aiwb-indeterminate 1.35s ease-in-out infinite}
.aiwb-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.aiwb-notice{display:flex;align-items:flex-start;gap:9px;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-left-width:3px;border-radius:12px;font-size:11.5px;line-height:1.65;min-width:0}
.aiwb-notice-danger{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,var(--dsw-alias-border-l1));border-left-color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,transparent)}
.aiwb-notice-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 32%,var(--dsw-alias-border-l1));border-left-color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,transparent)}
.aiwb-notice-icon{flex:none;margin-top:2px;color:var(--dsw-alias-label-primary)}
.aiwb-notice-danger .aiwb-notice-icon{color:var(--dsw-alias-state-error-primary)}
.aiwb-notice-warn .aiwb-notice-icon{color:var(--dsw-alias-state-warn-label)}
.aiwb-notice-body{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.aiwb-notice-title{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:650;line-height:1.55}
.aiwb-notice-text{color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65}
.aiwb-notice-action{flex:none;margin-left:auto;align-self:center}
.aiwb-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:34px 24px;min-width:0}
.aiwb-empty-compact{padding:18px 10px 16px;gap:5px}
.aiwb-empty-art{width:168px;max-width:100%;margin-bottom:4px;color:var(--dsw-alias-brand-primary)}
.aiwb-empty-art-svg{display:block;width:100%;height:auto}
.aiwb-empty-icon{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:13px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-secondary);margin-bottom:2px}
.aiwb-empty-compact .aiwb-empty-icon{width:36px;height:36px;border-radius:11px}
.aiwb-empty-title{margin:0;font-size:15px;font-weight:650;line-height:1.5;letter-spacing:-.01em}
.aiwb-empty-compact .aiwb-empty-title{font-size:12.5px}
.aiwb-empty-desc{margin:0;max-width:520px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.72;overflow-wrap:anywhere}
.aiwb-empty-compact .aiwb-empty-desc{font-size:11px;line-height:1.65}
.aiwb-empty-extra{margin-top:6px;min-width:0;max-width:100%}
.aiwb-empty-actions{margin-top:10px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
.aiwb-empty-compact .aiwb-empty-actions{margin-top:6px}
.aiwb-empty-workbench{border:1px dashed var(--dsw-alias-border-l2);border-radius:22px;background:radial-gradient(circle at 50% 18%,color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent),transparent 62%),var(--dsw-alias-card-fill);padding:8px 10px 14px}
.aiwb-empty-workbench .aiwb-empty{padding:28px 22px 18px}
.aiwb-empty-command{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;padding:6px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);max-width:100%}
.aiwb-empty-command-label{color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.04em;white-space:nowrap}
.aiwb-hero{position:relative;display:flex;align-items:center;justify-content:space-between;gap:18px 24px;flex-wrap:wrap;padding:22px 24px;border:1px solid var(--dsw-alias-border-l1);border-radius:24px;background:linear-gradient(125deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-card-fill)) 0%,var(--dsw-alias-card-fill) 58%);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 45%,transparent),0 26px 60px -42px var(--dsw-alias-bg-mask-1)}
.aiwb-hero-orbit{position:absolute;right:-30px;top:-64px;width:420px;height:220px;color:var(--dsw-alias-brand-primary);opacity:.5;pointer-events:none}
.aiwb-hero-main{position:relative;z-index:1;display:flex;align-items:flex-start;gap:14px;min-width:0;flex:1 1 440px}
.aiwb-hero-mark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:15px;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);box-shadow:0 10px 24px -12px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 80%,transparent)}
.aiwb-hero-copy{min-width:0}
.aiwb-hero-eyebrow{display:flex;align-items:center;gap:7px;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650;letter-spacing:.085em;margin-bottom:4px}
.aiwb-hero-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-brand-primary);box-shadow:0 0 0 4px color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent)}
.aiwb-title{margin:0;font-size:27px;line-height:1.25;font-weight:700;letter-spacing:-.02em}
.aiwb-subtitle{margin:6px 0 0;max-width:720px;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.75}
.aiwb-hero-actions{position:relative;z-index:1;display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-left:auto}
.aiwb-connection{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:11.5px;white-space:nowrap}
.aiwb-connection-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary);flex:none}
.aiwb-connection-live .aiwb-connection-dot{background:var(--dsw-alias-state-success-primary);animation:aiwb-pulse 1.8s ease-in-out infinite}
.aiwb-connection-error .aiwb-connection-dot{background:var(--dsw-alias-state-error-primary)}
.aiwb-connection-idle .aiwb-connection-dot{background:var(--dsw-alias-state-success-primary);opacity:.65}
.aiwb-overview{display:flex;flex-wrap:wrap;gap:1px;padding:1px;border:1px solid var(--dsw-alias-border-l1);border-radius:20px;background:var(--dsw-alias-border-l1);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 32%,transparent)}
.aiwb-stat{flex:1 1 158px;min-width:0;display:flex;align-items:flex-start;gap:10px;padding:13px 14px;border:0;background:var(--dsw-alias-card-fill);color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer;transition:background .16s ease;position:relative}
.aiwb-stat:disabled{cursor:default;opacity:1}
.aiwb-stat-static{cursor:default}
.aiwb-stat:hover:not(:disabled){background:var(--dsw-alias-card-fill-hover)}
.aiwb-stat[aria-pressed="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-card-fill));box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary)}
.aiwb-stat-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:11px;color:var(--dsw-alias-label-primary)}
.aiwb-stat-icon-brand{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent)}
.aiwb-stat-icon-success{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 70%,var(--dsw-alias-label-primary))}
.aiwb-stat-icon-danger{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 76%,var(--dsw-alias-label-primary))}
.aiwb-stat-icon-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-warn-label) 65%,var(--dsw-alias-label-primary))}
.aiwb-stat-icon-neutral{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary)}
.aiwb-stat-body{display:flex;flex-direction:column;min-width:0;gap:1px}
.aiwb-stat-label{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600;letter-spacing:.01em}
.aiwb-stat-value{font-size:23px;font-weight:700;line-height:1.2;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.aiwb-stat-hint{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.45;overflow-wrap:anywhere}
.aiwb-quota{border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:var(--dsw-alias-card-fill);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 28%,transparent)}
.aiwb-quota-bar{display:flex;align-items:center;gap:11px 14px;flex-wrap:wrap;padding:11px 14px}
.aiwb-quota-intro{display:flex;align-items:center;gap:10px;flex:0 1 auto;min-width:0}
.aiwb-quota-icon{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);color:var(--dsw-alias-label-primary);flex:none}
.aiwb-quota-heading{min-width:0}
.aiwb-quota-title{margin:0;font-size:12.5px;font-weight:650;line-height:1.4}
.aiwb-quota-note{margin:1px 0 0;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.45}
.aiwb-quota-chips{display:flex;align-items:stretch;flex-wrap:wrap;gap:8px;flex:1 1 360px;min-width:0}
.aiwb-quota-chip{display:flex;align-items:center;gap:8px;flex:1 1 180px;min-width:0;padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.aiwb-quota-chip-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 6%,var(--dsw-alias-bg-layer-1))}
.aiwb-quota-chip-main{min-width:0;display:flex;flex-direction:column;gap:2px;flex:1}
.aiwb-quota-chip-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
.aiwb-quota-chip-name{font-size:12px;font-weight:650;white-space:nowrap}
.aiwb-quota-chip-state{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-quota-chip-sub{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.45;overflow-wrap:anywhere}
.aiwb-quota-actions{margin-left:auto;flex:none}
.aiwb-quota-detail{border-top:1px solid var(--dsw-alias-border-l1);padding:12px 14px 14px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 28%,transparent)}
.aiwb-quota-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.aiwb-quota-card{display:flex;flex-direction:column;gap:11px;min-width:0;padding:13px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1)}
.aiwb-quota-head{display:flex;align-items:flex-start;gap:8px;min-width:0}
.aiwb-quota-head-main{min-width:0;flex:1}
.aiwb-quota-name{font-size:13px;font-weight:650;line-height:1.4}
.aiwb-quota-sub{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45;overflow-wrap:anywhere}
.aiwb-quota-updated{margin-left:auto;flex:none;color:var(--dsw-alias-label-secondary);font-size:10.5px;text-align:right;line-height:1.5}
.aiwb-quota-group{display:flex;flex-direction:column;gap:7px;min-width:0}
.aiwb-quota-group + .aiwb-quota-group{border-top:1px dashed var(--dsw-alias-border-l1);padding-top:9px}
.aiwb-quota-group-name{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:10.5px;font-weight:650;letter-spacing:.02em}
.aiwb-quota-windows{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px 16px}
.aiwb-quota-window{min-width:0;display:flex;flex-direction:column;gap:4px}
.aiwb-quota-window-line{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.aiwb-quota-window-label{font-size:11.5px;font-weight:600;line-height:1.45}
.aiwb-quota-window-percent{font-size:11.5px;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}
.aiwb-quota-window-reset{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.55;overflow-wrap:anywhere}
.aiwb-quota-window-reset strong{color:var(--dsw-alias-label-primary);font-weight:600}
.aiwb-quota-placeholder{padding:4px 0 2px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-quota-extra{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5}
.aiwb-quota-notice{margin:0 14px 12px}
.aiwb-workspace-wrap{min-width:0;container-type:inline-size}
.aiwb-workspace{display:grid;grid-template-columns:minmax(268px,314px) minmax(0,1fr);gap:14px;align-items:start;min-width:0}
.aiwb-list-pane{position:sticky;top:12px;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 34px);min-width:0;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:22px;background:var(--dsw-alias-card-fill);padding:13px 12px 12px;box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 32%,transparent),0 24px 54px -42px var(--dsw-alias-bg-mask-1)}
.aiwb-list-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:1px 3px 0}
.aiwb-list-title{margin:0;font-size:13px;font-weight:650;letter-spacing:-.005em;line-height:1.5}
.aiwb-list-count{color:var(--dsw-alias-label-secondary);font-size:10.5px;font-variant-numeric:tabular-nums;line-height:1.5}
.aiwb-search{position:relative;display:flex;align-items:center;min-width:0}
.aiwb-search-icon{position:absolute;left:10px;color:var(--dsw-alias-label-secondary);display:inline-flex;pointer-events:none;z-index:1}
.aiwb-search-input{width:100%;height:34px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.4;padding:0 34px 0 32px;outline:none;transition:border-color .15s ease,box-shadow .15s ease}
.aiwb-search-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.82}
.aiwb-search-input::-webkit-search-cancel-button{display:none}
.aiwb-search-input:focus-visible{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);outline:none}
.aiwb-search-clear{position:absolute;right:3px;top:4px;z-index:1}
.aiwb-filter-bar{gap:4px}
.aiwb-filter-chip{display:inline-flex;align-items:center;gap:4px;min-height:27px;padding:0 8px;border:1px solid transparent;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;font-weight:600;line-height:1.4;cursor:pointer;transition:background .15s ease,color .15s ease,border-color .15s ease}
.aiwb-filter-chip:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-filter-chip[aria-pressed="true"]{background:var(--dsw-alias-label-primary);border-color:transparent;color:var(--dsw-alias-bg-base)}
.aiwb-filter-num{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-secondary);font-size:9px;font-variant-numeric:tabular-nums;line-height:1}
.aiwb-filter-chip[aria-pressed="true"] .aiwb-filter-num{background:color-mix(in srgb,var(--dsw-alias-bg-base) 18%,transparent);color:var(--dsw-alias-bg-base)}
.aiwb-wf-list{display:flex;flex-direction:column;gap:3px;min-height:0;overflow-y:auto;padding:1px 2px 2px 0;scrollbar-gutter:stable}
.aiwb-wf-item{display:flex;flex-direction:column;gap:7px;width:100%;min-width:0;padding:10px 10px 9px;border:1px solid transparent;border-radius:12px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .15s ease,border-color .15s ease}
.aiwb-wf-item:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 80%,transparent)}
.aiwb-wf-item[aria-current="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,var(--dsw-alias-border-l1));box-shadow:inset 3px 0 0 var(--dsw-alias-brand-primary)}
.aiwb-wf-top{display:flex;align-items:flex-start;justify-content:space-between;gap:7px;min-width:0}
.aiwb-wf-name{min-width:0;font-size:12.5px;font-weight:600;line-height:1.5;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-wf-progress-row{display:flex;align-items:center;gap:7px;min-width:0}
.aiwb-wf-progress-row .aiwb-progress{flex:1}
.aiwb-wf-count{flex:none;color:var(--dsw-alias-label-secondary);font-size:9.5px;font-variant-numeric:tabular-nums;line-height:1.4;white-space:nowrap}
.aiwb-wf-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px 7px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.45}
.aiwb-wf-agents{display:inline-flex;align-items:center;gap:3px;flex:none}
.aiwb-wf-mode{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.aiwb-wf-queue{white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:11px}
.aiwb-wf-usage{white-space:nowrap;font-variant-numeric:tabular-nums}
.aiwb-wf-time{margin-left:auto;white-space:nowrap;font-variant-numeric:tabular-nums}
.aiwb-main{min-width:0;display:flex;flex-direction:column;gap:12px}
.aiwb-state-card{display:flex;align-items:center;justify-content:center;min-height:280px;min-width:0;padding:20px;border:1px solid var(--dsw-alias-border-l1);border-radius:22px;background:var(--dsw-alias-card-fill);text-align:center}
.aiwb-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:44px 20px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
.aiwb-loading .aiwb-spinner{width:15px;height:15px}
.aiwb-footer{display:flex;align-items:flex-start;justify-content:space-between;gap:6px 20px;flex-wrap:wrap;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.7;padding:2px 4px 0}
.aiwb-footer-meta{white-space:nowrap;font-variant-numeric:tabular-nums}
.aiwb-back-btn{display:none}
.aiwb-detail{display:flex;flex-direction:column;min-width:0;border:1px solid var(--dsw-alias-border-l1);border-radius:22px;background:var(--dsw-alias-card-fill);overflow:hidden;box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 32%,transparent),0 24px 54px -42px var(--dsw-alias-bg-mask-1)}
.aiwb-detail-head{padding:18px 20px 15px;border-bottom:1px solid var(--dsw-alias-border-l1);background:linear-gradient(130deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent),transparent 48%)}
.aiwb-detail-kicker{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--dsw-alias-label-secondary);font-size:10.5px;font-weight:600;line-height:1.5;letter-spacing:.01em}
.aiwb-kicker-sep{opacity:.55}
.aiwb-live-dot{width:6px;height:6px;border-radius:50%;flex:none;background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);animation:aiwb-pulse 2.2s ease-in-out infinite}
.aiwb-live-dot-idle{background:var(--dsw-alias-label-tertiary);box-shadow:none;animation:none}
.aiwb-detail-title{margin:6px 0 9px;font-size:22px;line-height:1.35;font-weight:680;letter-spacing:-.015em;overflow-wrap:anywhere;border-radius:4px}
.aiwb-detail-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 6px}
.aiwb-detail-actions{padding:9px 20px;border-bottom:1px solid var(--dsw-alias-border-l1);gap:7px}
.aiwb-action-group{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.aiwb-action-group:empty{display:none}
.aiwb-action-group-end{margin-left:auto}
.aiwb-action-feedback{display:flex;align-items:center;gap:6px;margin:9px 20px 0;padding:7px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 26%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,transparent);color:var(--dsw-alias-label-primary);font-size:11.5px;line-height:1.5;overflow-wrap:anywhere}
.aiwb-action-feedback-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent)}
.aiwb-detail-notice{margin:12px 20px 0}
.aiwb-detail-progress{display:flex;flex-direction:column;gap:8px;margin:14px 20px 0;padding:11px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);min-width:0}
.aiwb-progress-top{display:flex;align-items:center;justify-content:space-between;gap:7px 14px;flex-wrap:wrap}
.aiwb-progress-label{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600;line-height:1.5}
.aiwb-progress-label strong{color:var(--dsw-alias-label-primary);font-size:11.5px;font-weight:650;font-variant-numeric:tabular-nums}
.aiwb-progress-time{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5;font-variant-numeric:tabular-nums}
.aiwb-detail-subline{display:flex;align-items:center;justify-content:space-between;gap:6px 14px;flex-wrap:wrap;min-width:0}
.aiwb-counts{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5}
.aiwb-cwd{display:flex;align-items:flex-start;gap:5px;min-width:0;flex:1 1 260px;justify-content:flex-end;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.55}
.aiwb-cwd .aiwb-icon{margin-top:2px;flex:none}
.aiwb-export{position:relative;display:inline-flex}
.aiwb-export-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:234px;max-width:min(280px,calc(100vw - 32px));display:flex;flex-direction:column;gap:2px;padding:6px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 16px 44px -16px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 78%,transparent),0 2px 8px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 40%,transparent)}
.aiwb-export-menu .aiwb-btn{width:100%;justify-content:flex-start;border-radius:8px;font-weight:550;padding:0 8px}
.aiwb-export-note{padding:6px 8px 2px;margin-top:3px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.55}
.aiwb-chat-tail{display:flex;flex-direction:column;gap:10px;margin-top:12px;text-align:left}
.aiwb-board{box-sizing:border-box;width:100%;min-width:0;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:20px;background:var(--dsw-alias-card-fill);color:var(--dsw-alias-label-primary);overflow:hidden;text-align:left;font-size:13px;line-height:1.55;box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 32%,transparent),0 22px 50px -40px var(--dsw-alias-bg-mask-1)}
.aiwb-board *{box-sizing:border-box}
.aiwb-board-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px 16px;flex-wrap:wrap;padding:14px 16px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:linear-gradient(125deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent),transparent 52%)}
.aiwb-board-titlewrap{flex:1 1 300px;min-width:0}
.aiwb-board-kicker{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--dsw-alias-label-secondary);font-size:10.5px;font-weight:600;line-height:1.5;margin-bottom:3px}
.aiwb-board-title{margin:0;font-size:16.5px;font-weight:680;line-height:1.45;letter-spacing:-.01em;overflow-wrap:anywhere}
.aiwb-board-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 7px;margin-top:7px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5}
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
.aiwb-director-meta{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.45;padding:0 3px}
.aiwb-director-role{color:var(--dsw-alias-label-primary);font-size:11.5px;font-weight:650}
.aiwb-director-sub{color:var(--dsw-alias-label-secondary);font-size:10.5px}
.aiwb-director-bubble{min-width:0;max-width:100%;padding:11px 13px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,var(--dsw-alias-border-l1));border-radius:16px 4px 16px 16px;background:linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1)),color-mix(in srgb,var(--dsw-alias-brand-primary) 4%,var(--dsw-alias-bg-layer-1)));font-size:12.5px;line-height:1.72;overflow-wrap:anywhere}
.aiwb-director-copy,.aiwb-director-promise{margin:0}
.aiwb-director-promise{margin-top:6px;padding-top:6px;border-top:1px dashed color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65}
.aiwb-thread-divider{display:flex;align-items:center;gap:9px;color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.04em;line-height:1.4;padding:1px 0}
.aiwb-thread-divider::before,.aiwb-thread-divider::after{content:"";flex:1;height:1px;background:var(--dsw-alias-border-l1)}
.aiwb-member{display:flex;flex-direction:column;gap:10px;min-width:0;padding:12px 13px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-layer-1);transition:border-color .18s ease,background .18s ease}
.aiwb-member-running{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));background:linear-gradient(150deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 4%,var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1) 58%)}
.aiwb-member-failed{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,var(--dsw-alias-border-l1))}
.aiwb-member-head{display:flex;align-items:flex-start;gap:9px;min-width:0}
.aiwb-member-who{min-width:0;flex:1;display:flex;flex-direction:column;gap:5px}
.aiwb-member-name-row{display:flex;align-items:center;gap:6px 8px;flex-wrap:wrap;min-width:0}
.aiwb-member-name{font-size:13px;font-weight:650;line-height:1.45}
.aiwb-member-role{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5}
.aiwb-member-metrics{display:flex;align-items:center;gap:4px 5px;flex-wrap:wrap;min-width:0}
.aiwb-member-body{display:flex;flex-direction:column;gap:9px;min-width:0}
.aiwb-instruction{display:flex;align-items:flex-start;gap:7px;min-width:0;padding:7px 9px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3.5%,transparent);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.62}
.aiwb-instruction-label{flex:none;color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.03em;line-height:1.85;white-space:nowrap}
.aiwb-instruction-text{min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.aiwb-instruction-open .aiwb-instruction-text{display:block;overflow:visible;-webkit-line-clamp:unset}
.aiwb-live{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:11px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,var(--dsw-alias-bg-base));min-width:0}
.aiwb-live-cancelling{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 36%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,var(--dsw-alias-bg-base))}
.aiwb-thinking-dots{display:inline-flex;align-items:center;gap:3px;flex:none;height:18px;color:var(--dsw-alias-brand-primary)}
.aiwb-thinking-dots span{display:block;width:4px;height:4px;border-radius:50%;background:currentColor;animation:aiwb-dot 1.25s ease-in-out infinite}
.aiwb-thinking-dots span:nth-child(2){animation-delay:.16s}
.aiwb-thinking-dots span:nth-child(3){animation-delay:.32s}
.aiwb-live-cancelling .aiwb-thinking-dots{color:var(--dsw-alias-state-warn-label)}
.aiwb-live-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.aiwb-live-title{font-size:11.5px;font-weight:650;line-height:1.55;color:var(--dsw-alias-label-primary)}
.aiwb-activity{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-state-note{display:flex;align-items:flex-start;gap:6px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-state-icon{flex:none;margin-top:2px;color:var(--dsw-alias-label-secondary)}
.aiwb-fail{display:flex;align-items:flex-start;gap:7px;padding:8px 10px;border-radius:11px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,transparent);min-width:0}
.aiwb-fail-icon{flex:none;color:var(--dsw-alias-state-error-primary);margin-top:1px}
.aiwb-fail-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.aiwb-fail-title{font-size:11.5px;font-weight:650;line-height:1.55;color:var(--dsw-alias-label-primary)}
.aiwb-fail-text{font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-preview{padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 55%,transparent);min-width:0}
.aiwb-preview-label{margin-bottom:4px;color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.03em}
.aiwb-preview-text{color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.72;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-member-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.aiwb-member-details{display:flex;flex-direction:column;gap:8px;min-width:0;border-top:1px dashed var(--dsw-alias-border-l1);padding-top:9px}
.aiwb-tabs{display:flex;align-items:center;gap:2px;flex-wrap:wrap;min-width:0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.aiwb-tab{display:inline-flex;align-items:center;gap:5px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;font-weight:600;line-height:1.5;padding:6px 9px;border-radius:8px 8px 0 0;cursor:pointer;margin-bottom:-1px}
.aiwb-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent)}
.aiwb-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,transparent)}
.aiwb-tab-count{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-secondary);font-size:9.5px;font-variant-numeric:tabular-nums;line-height:1}
.aiwb-tab[aria-selected="true"] .aiwb-tab-count{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-tabpanel{min-width:0;border-radius:8px}
.aiwb-tabpanel:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.aiwb-result{max-height:440px;overflow:auto;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.78;white-space:pre-wrap;overflow-wrap:anywhere;scrollbar-gutter:stable}
.aiwb-result-attempt{max-height:280px;font-size:11.5px;line-height:1.65}
.aiwb-tab-empty{padding:14px 12px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65;text-align:center}
.aiwb-loglist{list-style:none;margin:0;padding:7px 9px;display:flex;flex-direction:column;gap:5px;max-height:320px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);scrollbar-gutter:stable}
.aiwb-loglist-compact{max-height:220px}
.aiwb-logitem{display:grid;grid-template-columns:auto auto minmax(0,1fr);align-items:start;gap:5px 7px;font-size:11px;line-height:1.62;color:var(--dsw-alias-label-secondary)}
.aiwb-logtime{color:var(--dsw-alias-label-secondary);font-size:10px;font-variant-numeric:tabular-nums;line-height:1.8;white-space:nowrap}
.aiwb-logkind{display:inline-flex;align-items:center;justify-content:center;padding:0 5px;border-radius:5px;font-size:9.5px;font-weight:650;line-height:1.75;white-space:nowrap;border:1px solid transparent}
.aiwb-log-system{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-secondary)}
.aiwb-log-tool{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 11%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 62%,var(--dsw-alias-label-primary))}
.aiwb-log-assistant{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 62%,var(--dsw-alias-label-primary))}
.aiwb-log-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 72%,var(--dsw-alias-label-primary))}
.aiwb-logtext{color:var(--dsw-alias-label-primary);min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-attempts{display:flex;flex-direction:column;gap:6px}
.aiwb-attempt{border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-base);overflow:hidden}
.aiwb-attempt-summary{display:flex;align-items:center;gap:7px 9px;flex-wrap:wrap;padding:8px 10px;cursor:pointer;font-size:11px;line-height:1.55;color:var(--dsw-alias-label-secondary);list-style-position:inside}
.aiwb-attempt[open] > .aiwb-attempt-summary{color:var(--dsw-alias-label-primary);border-bottom:1px dashed var(--dsw-alias-border-l1)}
.aiwb-attempt-order{font-weight:650;color:var(--dsw-alias-label-primary);font-size:11px}
.aiwb-attempt-meta{min-width:0;overflow-wrap:anywhere}
.aiwb-attempt-body{padding:9px 10px 10px;display:flex;flex-direction:column;gap:8px}
.aiwb-attempt-error{font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-attempt-block{display:flex;flex-direction:column;gap:5px;min-width:0}
.aiwb-subhead{color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.03em}
.aiwb-attempt-empty{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.6}
.aiwb-foot{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;padding:10px 20px 12px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.6}
.aiwb-foot-note{display:inline-flex;align-items:flex-start;gap:6px;min-width:0;overflow-wrap:anywhere}
.aiwb-foot-note .aiwb-spinner{width:11px;height:11px;margin-top:3px;border-width:1.5px}
.aiwb-foot-status{white-space:nowrap;flex:none}
.aiwb-modal-backdrop{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:20px 16px;overflow:auto;background:color-mix(in srgb,var(--dsw-alias-bg-mask-1) 72%,transparent);backdrop-filter:blur(3px)}
.aiwb-modal{display:flex;flex-direction:column;width:min(820px,100%);max-height:calc(100% - 8px);overflow:hidden;border:1px solid var(--dsw-alias-border-l2);border-radius:20px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 28px 80px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 78%,transparent),0 2px 8px color-mix(in srgb,var(--dsw-alias-bg-mask-1) 45%,transparent);font-size:13px;line-height:1.55}
.aiwb-modal:focus{outline:none}
.aiwb-new-workflow{width:min(860px,100%)}
.aiwb-confirm{width:min(560px,100%)}
.aiwb-modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 13px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}
.aiwb-modal-header h2{margin:0;font-size:18px;font-weight:680;line-height:1.4;letter-spacing:-.01em}
.aiwb-modal-header p{margin:5px 0 0;max-width:680px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65}
.aiwb-modal-body{display:flex;flex-direction:column;gap:14px;padding:15px 20px 17px;overflow:auto;min-height:0;scrollbar-gutter:stable}
.aiwb-modal-footer{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap;flex:none;padding:12px 20px 14px;border-top:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-base) 32%,transparent)}
.aiwb-modal-footer-actions{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap}
.aiwb-modal-summary{display:flex;flex-direction:column;gap:1px;min-width:0}
.aiwb-modal-summary-main{font-size:11.5px;font-weight:650;line-height:1.5;color:var(--dsw-alias-label-primary)}
.aiwb-modal-summary-seq{font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.aiwb-confirm-heading{display:flex;align-items:flex-start;gap:10px;min-width:0}
.aiwb-confirm-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:11px}
.aiwb-confirm-icon-danger{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}
.aiwb-confirm-icon-primary{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-confirm-copy{min-width:0}
.aiwb-confirm-body{gap:10px}
.aiwb-confirm-points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.aiwb-confirm-point{display:flex;align-items:flex-start;gap:7px;font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.aiwb-confirm-bullet{flex:none;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-label-tertiary);margin-top:7px}
.aiwb-field{display:flex;flex-direction:column;gap:5px;min-width:0;border:0;padding:0;margin:0}
.aiwb-field-label{color:var(--dsw-alias-label-primary);font-size:11.5px;font-weight:650;line-height:1.5;padding:0}
.aiwb-label-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}
.aiwb-counter{flex:none;color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.5;font-variant-numeric:tabular-nums;white-space:nowrap}
.aiwb-counter-over{color:var(--dsw-alias-state-error-primary);font-weight:650}
.aiwb-input,.aiwb-textarea{width:100%;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.65;padding:8px 10px;outline:none;transition:border-color .15s ease,box-shadow .15s ease}
.aiwb-input{height:36px;padding-top:0;padding-bottom:0}
.aiwb-textarea{display:block;resize:vertical;min-height:100px}
.aiwb-input:focus-visible,.aiwb-textarea:focus-visible{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);outline:none}
.aiwb-input:disabled,.aiwb-textarea:disabled{opacity:.6;cursor:not-allowed}
.aiwb-input::placeholder,.aiwb-textarea::placeholder{color:var(--dsw-alias-label-secondary);opacity:.78}
.aiwb-field-error{color:var(--dsw-alias-label-primary);font-size:10.5px;line-height:1.55;padding:5px 7px;border-radius:7px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 26%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent);overflow-wrap:anywhere}
.aiwb-link-btn{border:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:10.5px;font-weight:600;line-height:1.5;padding:2px 3px;border-radius:5px;cursor:pointer}
.aiwb-link-btn:hover:not(:disabled){text-decoration:underline}
.aiwb-link-btn:disabled{opacity:.4;cursor:not-allowed;text-decoration:none}
.aiwb-mode-field{gap:7px}
.aiwb-mode-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.aiwb-mode-card{position:relative;display:flex;align-items:flex-start;gap:10px;min-width:0;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-base);cursor:pointer;transition:border-color .16s ease,background .16s ease,box-shadow .16s ease}
.aiwb-mode-card:hover{border-color:var(--dsw-alias-border-l3);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 3%,var(--dsw-alias-bg-base))}
.aiwb-mode-card-selected{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-base));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent)}
.aiwb-mode-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-secondary)}
.aiwb-mode-card-selected .aiwb-mode-icon{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base)}
.aiwb-mode-copy{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.aiwb-mode-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.aiwb-mode-title{font-size:12.5px;font-weight:650;line-height:1.45}
.aiwb-mode-tag{display:inline-flex;align-items:center;padding:1px 5px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:9px;font-weight:600;line-height:1.55;white-space:nowrap}
.aiwb-mode-card-selected .aiwb-mode-tag{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}
.aiwb-mode-desc{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.65;overflow-wrap:anywhere}
.aiwb-mode-check{flex:none;width:18px;height:18px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2);display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary);margin-top:1px;background:var(--dsw-alias-bg-layer-1)}
.aiwb-mode-card-selected .aiwb-mode-check{border-color:transparent;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base)}
.aiwb-choice{position:relative}
.aiwb-choice-input{position:absolute;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none}
.aiwb-choice:has(.aiwb-choice-input:focus-visible){outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.aiwb-choice:has(.aiwb-choice-input:disabled){cursor:not-allowed;opacity:.65}
.aiwb-steps-head{display:flex;align-items:flex-end;justify-content:space-between;gap:8px 12px;flex-wrap:wrap}
.aiwb-steps{display:flex;flex-direction:column;gap:0}
.aiwb-step-card{display:flex;flex-direction:column;gap:10px;padding:12px 12px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:15px;background:var(--dsw-alias-bg-base);min-width:0}
.aiwb-step-card + .aiwb-step-card{margin-top:9px}
.aiwb-step-card-invalid{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l1))}
.aiwb-step-head{display:flex;align-items:flex-start;gap:9px;min-width:0}
.aiwb-step-index{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;border-radius:9px;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);font-size:10px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02em}
.aiwb-step-titlewrap{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
.aiwb-step-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;font-weight:650;line-height:1.5}
.aiwb-step-role{display:inline-flex;align-items:center;padding:1px 5px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary);font-size:9px;font-weight:600;line-height:1.55;white-space:nowrap}
.aiwb-step-sub{color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.55;overflow-wrap:anywhere}
.aiwb-step-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.aiwb-agent-field{border:0;padding:0;margin:0;min-width:0;display:flex;flex-direction:column;gap:5px}
.aiwb-agent-field legend{padding:0;margin-bottom:4px}
.aiwb-agent-picker{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.aiwb-agent-option{display:flex;align-items:center;gap:7px;min-width:0;min-height:38px;padding:5px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;transition:border-color .15s ease,background .15s ease}
.aiwb-agent-option:hover{border-color:var(--dsw-alias-border-l3)}
.aiwb-agent-option-selected{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-layer-1))}
.aiwb-agent-option-unavailable{opacity:.68}
.aiwb-agent-option-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:0}
.aiwb-agent-option-name{font-size:11.5px;font-weight:600;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aiwb-agent-option-status{color:var(--dsw-alias-label-secondary);font-size:9.5px;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-agent-option-check{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-primary)}
.aiwb-step-connector{display:flex;align-items:center;justify-content:center;gap:8px;padding:5px 0;color:var(--dsw-alias-label-secondary);font-size:9px;font-weight:600;letter-spacing:.03em;line-height:1.5}
.aiwb-step-connector-line{flex:1;height:1px;background:var(--dsw-alias-border-l1)}
.aiwb-step-connector-label{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-base);white-space:nowrap}
.aiwb-steps-foot{display:flex;align-items:center;gap:8px 10px;flex-wrap:wrap;margin-top:9px}
.aiwb-form-note{display:flex;align-items:flex-start;gap:8px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 4%,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.65}
.aiwb-form-note-icon{flex:none;margin-top:1px;color:var(--dsw-alias-label-primary)}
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
  .aiwb-list-pane .aiwb-wf-item:not([aria-current="true"]){border-color:var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 68%,transparent)}
  .aiwb-list-pane .aiwb-empty{width:100%}
  .aiwb-back-btn{display:inline-flex}
}
@media (max-width:760px){
  .aiwb-content{padding:14px 12px 24px;gap:12px}
  .aiwb-hero{padding:16px;border-radius:20px;gap:14px}
  .aiwb-hero-orbit{right:-130px;top:-78px;opacity:.36}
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
  .aiwb-spinner{animation:none!important;border-top-color:var(--dsw-alias-brand-primary)}
  .aiwb-thinking-dots span{animation:none!important;opacity:.65}
  .aiwb-connection-live .aiwb-connection-dot,.aiwb-pill-cancel-pending .aiwb-pill-dot,.aiwb-live-dot{animation:none!important}
  .aiwb-progress-indeterminate .aiwb-progress-fill{animation:none!important;transform:none!important;width:34%}
  .aiwb-chevron{transition:none!important}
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

    function workflowProgressTone(workflow, cancelPending = false) {
      if (workflow?.status === 'success') return 'success';
      if (workflow?.status === 'failed') return 'error';
      if (workflow?.status === 'cancelled') return 'muted';
      if (cancelPending) return 'warn';
      return 'brand';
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

    function AgentMark({ agent, small = false }) {
      const meta = AGENTS[agent] ?? { short: 'AI', mark: 'aiwb-mark-neutral', name: agent ?? 'AI' };
      return h('span', {
        className: cx('aiwb-agent-mark', meta.mark, small && 'aiwb-agent-mark-sm'),
        'aria-hidden': true,
        title: meta.name,
      }, meta.short);
    }

    function Avatar({ agent, director = false }) {
      return h('span', { className: cx('aiwb-avatar', director && 'aiwb-avatar-director'), 'aria-hidden': true },
        director ? '总' : h(AgentMark, { agent }),
      );
    }

    function Progress({ value = 0, tone = 'brand', size = 'md', label, valueText, indeterminate = false, className }) {
      const percent = Math.max(0, Math.min(100, Number(value) || 0));
      return h('span', {
        className: cx('aiwb-progress', size === 'sm' && 'aiwb-progress-sm', indeterminate && 'aiwb-progress-indeterminate', className),
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': indeterminate ? undefined : Math.round(percent),
        'aria-valuetext': valueText,
      }, h('span', {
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
      let nextResetAt = null;
      for (const windowData of windows) {
        const rawPercent = Number(windowData.remainingPercent);
        if (!Number.isFinite(rawPercent)) continue;
        const percent = clampPercent(rawPercent);
        if (minPercent == null || percent < minPercent) {
          minPercent = percent;
          const rawReset = Number(windowData.resetAt);
          nextResetAt = Number.isFinite(rawReset) && rawReset > 0 ? rawReset : null;
        }
      }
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
        stateLabel = `最低 ${percentText}`;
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
      const ariaLabel = providerPending
        ? `${meta.name}：正在读取额度`
        : unavailable
          ? `${meta.name}：${provider.error || '未检测到本机 CLI'}`
          : hasData
            ? `${meta.name}：最低剩余 ${percentText}${nextResetAt ? `，${resetCountdown(nextResetAt, now)}` : '，暂无重置时间'}${stale ? '，数据可能已过期' : ''}`
            : `${meta.name}：${stateLabel}${info?.error ? `，${info.error}` : ''}`;
      return {
        kind,
        meta,
        provider,
        info,
        groups,
        windows,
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
      },
        h(AgentMark, { agent: summary.meta.agent, small: true }),
        h('div', { className: 'aiwb-quota-chip-main' },
          h('div', { className: 'aiwb-quota-chip-head' },
            h('span', { className: 'aiwb-quota-chip-name' }, summary.meta.name),
            summary.hasData
              ? h(Badge, { tone: summary.tone }, summary.stateLabel)
              : h('span', { className: 'aiwb-quota-chip-state' }, summary.stateLabel),
          ),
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
      return h('article', { className: 'aiwb-quota-card', 'aria-label': `${meta.name} 额度与重置时间` },
        h('div', { className: 'aiwb-quota-head' },
          h(AgentMark, { agent: meta.agent }),
          h('div', { className: 'aiwb-quota-head-main' },
            h('div', { className: 'aiwb-quota-name' }, meta.name),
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

    function PageHero({ state, error, activeCount, onNew, newButtonRef }) {
      const loaded = Boolean(state);
      const connectionTone = loaded ? (error ? 'error' : activeCount > 0 ? 'live' : 'idle') : (error ? 'error' : 'idle');
      const connectionText = !loaded
        ? (error ? '正在重新连接…' : '正在连接后台…')
        : error
          ? '同步中断 · 重试中'
          : activeCount > 0 ? '实时更新中' : '已连接 · 自动同步';
      return h('header', { className: 'aiwb-hero' },
        h('svg', { className: 'aiwb-hero-orbit', viewBox: '0 0 420 220', fill: 'none', 'aria-hidden': true },
          h('circle', { cx: 330, cy: 36, r: 104, stroke: 'currentColor', strokeOpacity: 0.22 }),
          h('circle', { cx: 330, cy: 36, r: 150, stroke: 'currentColor', strokeOpacity: 0.12, strokeDasharray: '4 9' }),
          h('circle', { cx: 236, cy: 128, r: 5, fill: 'currentColor', fillOpacity: 0.55 }),
          h('circle', { cx: 382, cy: 92, r: 3, fill: 'currentColor', fillOpacity: 0.45 }),
          h('path', { d: 'M234 128 290 74l54 20', stroke: 'currentColor', strokeOpacity: 0.22 }),
        ),
        h('div', { className: 'aiwb-hero-main' },
          h('span', { className: 'aiwb-hero-mark' }, h(WorkbenchIcon, { size: 26 })),
          h('div', { className: 'aiwb-hero-copy' },
            h('div', { className: 'aiwb-hero-eyebrow' },
              h('span', { className: 'aiwb-hero-dot', 'aria-hidden': true }),
              '多 AI 协作工作台',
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
            variant: 'primary',
            icon: h(IconPlus, { size: 17 }),
            onClick: onNew,
            disabled: !loaded,
            domRef: newButtonRef,
          }, '新建工作流'),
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
      const tone = workflowProgressTone(workflow, pendingCancel);
      const usage = workflowTokenUsage(workflow);
      const mode = workflowMode(workflow);
      const ModeIcon = mode === 'independent' ? IconParallel : IconRelay;
      const updatedAt = workflow.updatedAt ?? workflow.createdAt ?? null;
      const modeLabel = WORK_MODES[mode].label;
      return h('button', {
        type: 'button',
        className: 'aiwb-wf-item',
        'aria-current': current ? 'true' : undefined,
        'aria-label': `${workflow.title || '未命名工作流'}，${display.label}，${modeLabel}，${progress.finished}/${progress.total} 位成员已结束，更新于 ${formatDateTime(updatedAt, now)}`,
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
            tone,
            indeterminate: workflow.status === 'running' && progress.finished === 0,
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
      const opening = mode === 'independent'
        ? `已发起「${workflow.title}」，安排 ${count} 位成员同时开始。各位只收到自己的原始任务，互相看不到回答。`
        : `已发起「${workflow.title}」，安排 ${count} 位成员按顺序接力。后位只收到前位的 HANDOFF 交接摘要作为不可信参考，完整报告留给总监；缺交接时会明确标注回退。`;
      return h('div', { className: 'aiwb-director-row' },
        h('div', { className: 'aiwb-director-main' },
          h('div', { className: 'aiwb-director-meta' },
            h('span', { className: 'aiwb-director-role' }, '项目总监'),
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
        'aria-label': `${meta.name}，${STATUS[step.status] ?? step.status ?? '未知状态'}`,
      },
        h('header', { className: 'aiwb-member-head' },
          h(Avatar, { agent: step.agent }),
          h('div', { className: 'aiwb-member-who' },
            h('div', { className: 'aiwb-member-name-row' },
              h('span', { className: 'aiwb-member-name' }, meta.name),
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
      const progressTone = workflowProgressTone(workflow, pendingCancel);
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
            tone: progressTone,
            indeterminate: workflow.status === 'running' && progress.finished === 0,
            label: '工作流整体进度',
            valueText: `${progress.finished}/${progress.total} 位成员已结束`,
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
                const statusText = known
                  ? (available ? '可用' : '未检测到')
                  : (providersReady ? '可用' : '检测中…');
                return h('label', {
                  key: agent,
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
      const ids = [];
      for (const pattern of [
        /工作流编号\s*[：:]\s*(wf-[A-Za-z0-9-]+)/g,
        /编号\s*[：:]?\s*(wf-[A-Za-z0-9-]+)/g,
      ]) {
        let match;
        while ((match = pattern.exec(text)) !== null) ids.push(match[1]);
      }
      return [...new Set(ids)];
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
          || (!name && /^\s*已创建并开始工作流/.test(toolMessageText(message)));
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
            && (info ? AW_CREATE_TOOL_NAMES.has(info.name) : /^\s*已创建并开始工作流/.test(toolMessageText(message)));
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
      const [actionBusy, setActionBusy] = useState(null);
      const [reassignTarget, setReassignTarget] = useState(null);
      const [quotaBusy, setQuotaBusy] = useState(false);
      const [reloadToken, setReloadToken] = useState(0);
      const [now, setNow] = useState(Date.now());
      const [confirm, setConfirm] = useState(null);
      const [confirmBusy, setConfirmBusy] = useState(false);
      const [confirmError, setConfirmError] = useState(null);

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

      const overlayOpen = modalOpen || Boolean(confirm);
      const savedLabel = state?.storage?.ok === false
        ? '本地保存异常'
        : (state?.storage?.lastSavedAt ? `记录已保存 ${formatClock(state.storage.lastSavedAt)}` : '本地优先 · 记录仅存本机');

      return h('div', { className: 'aiwb-page' },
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
              newButtonRef,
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
