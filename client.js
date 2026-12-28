window.__ModuleLoader__.load({
  id: '@local/dsh-ai-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    const API = '/ai-workbench/api';
    const AGENTS = {
      codex: { name: 'Codex', short: 'CX', mark: 'aiwb-mark-codex', description: '通过本机 Codex CLI 执行' },
      antigravity: { name: 'Antigravity', short: 'AG', mark: 'aiwb-mark-ag', description: '通过本机 Antigravity CLI 执行' },
      dsh: { name: 'DSH 子代理', short: 'DS', mark: 'aiwb-mark-dsh', description: '由当前 DSH 对话派生的独立子代理' },
    };
    const STATUS = {
      queued: '排队中',
      running: '进行中',
      success: '已完成',
      failed: '失败',
      cancelled: '已取消',
      skipped: '未执行',
    };
    const PLAN = {
      free: 'ChatGPT Free', go: 'ChatGPT Go', plus: 'ChatGPT Plus', pro: 'ChatGPT Pro',
      prolite: 'ChatGPT Pro', promax: 'ChatGPT Pro', team: 'ChatGPT Team',
      business: 'ChatGPT Business', enterprise: 'ChatGPT Enterprise', edu: 'ChatGPT Edu',
    };
    const WORK_MODES = {
      independent: { label: '独立并行', hint: '所有成员同时开始，各自只看原始任务，互不可见。' },
      relay: { label: '顺序接力', hint: '按顺序执行，后位只收到前位的精简 HANDOFF 交接摘要作为不可信参考，不是完整报告。' },
    };
    const SANDBOX_LABELS = {
      'danger-full-access': '完全访问',
      'workspace-write': '工作目录可写',
      'read-only': '只读',
      'legacy-workspace-write': '旧版工作目录可写',
    };
    const boardNavigation = { pendingId: null, listeners: new Set() };

    const CSS = `
.aiwb-page{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.55}
.aiwb-page *{box-sizing:border-box}
.aiwb-scroll{flex:1;min-height:0;overflow:auto;scrollbar-gutter:stable}
.aiwb-content{max-width:1480px;margin:0 auto;padding:26px clamp(20px,3.2vw,44px) 42px;display:flex;flex-direction:column;gap:18px}
.aiwb-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
.aiwb-title{margin:0;font-size:24px;line-height:1.3;font-weight:650;letter-spacing:-.015em}
.aiwb-subtitle{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px}
.aiwb-header-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.aiwb-live{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.aiwb-live-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-success-primary);flex:none}
.aiwb-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:550;line-height:1.2;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s,color .15s,opacity .15s}
.aiwb-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.aiwb-btn:focus-visible,.aiwb-icon-btn:focus-visible,.aiwb-link-btn:focus-visible,.aiwb-seg-btn:focus-visible,.aiwb-step-remove:focus-visible,.aiwb-wf-item:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.aiwb-btn:disabled{opacity:.48;cursor:not-allowed}
.aiwb-btn-primary{background:var(--dsw-alias-label-primary);border-color:transparent;color:var(--dsw-alias-bg-base)}
.aiwb-btn-primary:hover:not(:disabled){background:var(--dsw-alias-label-primary);filter:brightness(.92)}
.aiwb-btn-sm{height:29px;padding:0 11px;border-radius:8px;font-size:12px}
.aiwb-btn-ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.aiwb-btn-danger{color:var(--dsw-alias-label-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 44%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent)}
.aiwb-link-btn{border:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;line-height:1.4;padding:2px 3px;border-radius:5px;cursor:pointer}
.aiwb-link-btn:hover{text-decoration:underline}
.aiwb-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 32%,var(--dsw-alias-border-l1));border-left:3px solid var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent);color:var(--dsw-alias-label-primary);border-radius:11px;padding:9px 12px;font-size:12.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:2px 0 10px}
.aiwb-section-head h2{margin:0;font-size:15px;font-weight:650;letter-spacing:-.005em}
.aiwb-section-note{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.aiwb-quota-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.aiwb-quota-card{min-width:0;display:flex;flex-direction:column;gap:12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:16px;padding:15px 17px 16px}
.aiwb-quota-head{display:flex;align-items:center;gap:10px;min-width:0}
.aiwb-quota-headtext{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.aiwb-quota-name{font-size:14.5px;font-weight:650;line-height:1.35}
.aiwb-quota-sub{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4}
.aiwb-quota-updated{margin-left:auto;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45;text-align:right;flex:none}
.aiwb-quota-group{display:flex;flex-direction:column;gap:7px;min-width:0}
.aiwb-quota-group + .aiwb-quota-group{border-top:1px dashed var(--dsw-alias-border-l1);padding-top:10px}
.aiwb-quota-group-name{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:650;color:var(--dsw-alias-label-secondary);letter-spacing:.01em}
.aiwb-quota-windows{display:grid;gap:9px 18px;min-width:0}
.aiwb-quota-window{min-width:0}
.aiwb-quota-line{display:flex;align-items:baseline;justify-content:space-between;gap:7px}
.aiwb-quota-label{font-size:12px;font-weight:550;white-space:nowrap}
.aiwb-quota-percent{font-size:12px;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}
.aiwb-meter{height:6px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-border-l2) 42%,transparent);margin:5px 0 6px}
.aiwb-meter-fill{height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);transition:width .4s ease}
.aiwb-meter-fill.aiwb-meter-warn{background:var(--dsw-alias-brand-primary)}
.aiwb-meter-fill.aiwb-meter-low{background:var(--dsw-alias-state-error-primary)}
.aiwb-quota-reset{color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55}
.aiwb-quota-reset strong{color:var(--dsw-alias-label-primary);font-weight:600}
.aiwb-quota-placeholder{padding:5px 0 2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65}
.aiwb-quota-error{padding:7px 9px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55;overflow-wrap:anywhere}
.aiwb-quota-extra{color:var(--dsw-alias-label-secondary);font-size:11.5px}
.aiwb-agent-mark{display:inline-flex;align-items:center;justify-content:center;width:21px;height:21px;border-radius:6px;flex:none;color:#fff;font-size:9px;font-weight:750;line-height:1;letter-spacing:-.02em}
.aiwb-agent-mark.aiwb-mark-codex{background:#109b82}
.aiwb-agent-mark.aiwb-mark-ag{background:linear-gradient(135deg,#3f7df4,#8d57e6)}
.aiwb-agent-mark.aiwb-mark-dsh{background:linear-gradient(135deg,#2d6cdf,#1597c9)}
.aiwb-agent-mark.aiwb-agent-mark-sm{width:17px;height:17px;border-radius:5px;font-size:8px}
.aiwb-pill{display:inline-flex;align-items:center;gap:5px;flex:none;border-radius:999px;border:1px solid transparent;padding:2px 8px;font-size:10.5px;font-weight:650;line-height:1.55;white-space:nowrap;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2)}
.aiwb-pill-dot{width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-label-secondary);flex:none}
.aiwb-pill-running{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,transparent)}
.aiwb-pill-running .aiwb-pill-dot{background:var(--dsw-alias-brand-primary)}
.aiwb-pill-success{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,transparent)}
.aiwb-pill-success .aiwb-pill-dot{background:var(--dsw-alias-state-success-primary)}
.aiwb-pill-failed{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,transparent)}
.aiwb-pill-failed .aiwb-pill-dot{background:var(--dsw-alias-state-error-primary)}
.aiwb-pill-queued{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 30%,transparent)}
.aiwb-pill-queued .aiwb-pill-dot{background:var(--dsw-alias-state-warn-primary)}
.aiwb-pill-cancelled,.aiwb-pill-skipped{color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-border-l2) 40%,transparent)}
.aiwb-workspace-wrap{min-width:0;container-type:inline-size}
.aiwb-workspace{display:grid;grid-template-columns:minmax(250px,310px) minmax(0,1fr);gap:14px;align-items:start}
.aiwb-workflow-pane{position:sticky;top:10px;display:flex;flex-direction:column;gap:4px;max-height:calc(100vh - 76px);overflow:auto;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:16px;padding:9px}
.aiwb-pane-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 7px 7px;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650;letter-spacing:.04em}
.aiwb-pane-count{min-width:20px;text-align:center;border-radius:999px;background:var(--dsw-alias-bg-layer-2);padding:1px 6px;font-size:10.5px;letter-spacing:0}
.aiwb-wf-list{display:flex;flex-direction:column;gap:3px}
.aiwb-wf-item{display:flex;flex-direction:column;gap:7px;width:100%;padding:10px 10px 9px;border:1px solid transparent;border-radius:11px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .15s,border-color .15s}
.aiwb-wf-item:hover{background:var(--dsw-alias-bg-layer-2)}
.aiwb-wf-item[aria-current="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 34%,var(--dsw-alias-border-l1))}
.aiwb-wf-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;min-width:0}
.aiwb-wf-name{min-width:0;font-size:13px;font-weight:600;line-height:1.5;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-wf-progress{display:flex;gap:3px;width:100%}
.aiwb-mini-seg{flex:1 1 0;height:4px;min-width:4px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-border-l2) 60%,transparent)}
.aiwb-mini-seg.aiwb-fill-running{background:var(--dsw-alias-brand-primary);animation:aiwb-pulse 1.4s ease-in-out infinite}
.aiwb-mini-seg.aiwb-fill-success{background:var(--dsw-alias-state-success-primary)}
.aiwb-mini-seg.aiwb-fill-failed{background:var(--dsw-alias-state-error-primary)}
.aiwb-mini-seg.aiwb-fill-skipped{background:transparent;border:1px dashed var(--dsw-alias-border-l2)}
.aiwb-wf-meta{display:flex;align-items:center;justify-content:space-between;gap:7px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.4;min-width:0}
.aiwb-wf-agents{display:inline-flex;align-items:center;gap:3px;flex:none}
.aiwb-wf-time{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aiwb-main{min-width:0;display:flex;flex-direction:column;gap:13px;container-type:inline-size}
.aiwb-path{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;overflow-wrap:anywhere;word-break:break-word}
.aiwb-panel-title{margin:0 0 7px;color:var(--dsw-alias-label-secondary);font-size:10.5px;font-weight:650;letter-spacing:.055em;line-height:1.4}
.aiwb-spinner{display:inline-block;width:13px;height:13px;flex:none;margin-top:4px;border-radius:50%;border:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,transparent);border-top-color:var(--dsw-alias-brand-primary);animation:aiwb-spin .9s linear infinite}
.aiwb-error-box{margin-bottom:9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 33%,var(--dsw-alias-border-l1));border-left:3px solid var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,transparent);color:var(--dsw-alias-label-primary);border-radius:9px;padding:8px 10px;font-size:12px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}
.aiwb-empty-panel{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:54px 24px 58px;border:1px dashed var(--dsw-alias-border-l2);border-radius:16px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 72%,transparent)}
.aiwb-empty-art{color:var(--dsw-alias-brand-primary);opacity:.88;width:104px;height:70px}
.aiwb-empty-panel h3{margin:3px 0 0;font-size:15px;font-weight:650}
.aiwb-empty-panel p{margin:0;max-width:440px;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.7}
.aiwb-loading{display:flex;align-items:center;justify-content:center;gap:9px;padding:70px 20px;color:var(--dsw-alias-label-secondary);font-size:13px}
.aiwb-loading .aiwb-spinner{margin-top:0}
.aiwb-footer{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.65;padding-top:2px;opacity:.9}
.aiwb-modal-backdrop{position:absolute;inset:0;z-index:40;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px 36px;overflow:auto;background:color-mix(in srgb,var(--dsw-alias-bg-base) 72%,transparent)}
.aiwb-modal{display:flex;flex-direction:column;width:min(760px,100%);max-height:calc(100% - 12px);overflow:hidden;border:1px solid var(--dsw-alias-border-l2);border-radius:18px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 24px 70px color-mix(in srgb,var(--dsw-alias-label-secondary) 40%,transparent)}
.aiwb-modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:19px 22px 13px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}
.aiwb-modal-header h2{margin:0;font-size:18px;font-weight:650;line-height:1.4}
.aiwb-modal-header p{margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
.aiwb-icon-btn{flex:none;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:20px;line-height:1;cursor:pointer}
.aiwb-icon-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.aiwb-modal-body{display:flex;flex-direction:column;gap:15px;padding:15px 22px 17px;overflow:auto;min-height:0}
.aiwb-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.aiwb-label{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--dsw-alias-label-primary);font-size:12.5px;font-weight:650;line-height:1.5}
.aiwb-hint{color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6;overflow-wrap:anywhere}
.aiwb-input,.aiwb-textarea{width:100%;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.6;padding:8px 10px;outline:none;transition:border-color .15s,box-shadow .15s}
.aiwb-input:focus,.aiwb-textarea:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent)}
.aiwb-textarea{display:block;resize:vertical;min-height:78px}
.aiwb-steps-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.aiwb-steps{display:flex;flex-direction:column;gap:9px}
.aiwb-step-edit{display:flex;flex-direction:column;gap:8px;padding:10px 11px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2);min-width:0}
.aiwb-step-edit-head{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.aiwb-step-edit-title{color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:650;letter-spacing:.02em}
.aiwb-step-remove{margin-left:auto;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:1.5;padding:3px 5px;cursor:pointer}
.aiwb-step-remove:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-step-remove:disabled{opacity:.35;cursor:not-allowed}
.aiwb-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base)}
.aiwb-seg-btn{border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);padding:3px 9px;font:inherit;font-size:11.5px;font-weight:600;line-height:1.45;cursor:pointer}
.aiwb-seg-btn[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-border-l2)}
.aiwb-modal-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;flex:none;padding:13px 22px 16px;border-top:1px solid var(--dsw-alias-border-l1)}
.aiwb-modal-footer-actions{display:flex;align-items:center;gap:8px;margin-left:auto}
.aiwb-chat-tail{display:flex;flex-direction:column;gap:10px;margin-top:12px;text-align:left}
@keyframes aiwb-spin{to{transform:rotate(360deg)}}
@keyframes aiwb-pulse{0%,100%{opacity:1}50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){.aiwb-spinner,.aiwb-mini-seg.aiwb-fill-running{animation:none}}
@container (max-width:900px){.aiwb-workspace{grid-template-columns:1fr}.aiwb-workflow-pane{position:static;max-height:none}.aiwb-wf-list{flex-direction:row;overflow-x:auto;padding-bottom:2px}.aiwb-wf-item{flex:0 0 246px;width:246px}}
@media (max-width:700px){.aiwb-quota-grid{grid-template-columns:1fr}.aiwb-content{padding:20px 16px 36px;gap:15px}.aiwb-title{font-size:21px}.aiwb-quota-card{padding:14px 14px 15px}.aiwb-modal-header,.aiwb-modal-body,.aiwb-modal-footer{padding-left:16px;padding-right:16px}.aiwb-modal-backdrop{padding:12px 10px 20px}.aiwb-quota-windows{gap:8px 12px}}
@media (max-width:430px){.aiwb-quota-windows{grid-template-columns:1fr!important}.aiwb-quota-head{flex-wrap:wrap}.aiwb-quota-updated{flex-basis:100%;text-align:left;margin-left:0;padding-left:27px}.aiwb-header-actions{width:100%}}
.aiwb-group-card{width:100%;min-width:0;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);overflow:hidden;text-align:left}
.aiwb-group-card *{box-sizing:border-box}
.aiwb-group-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:15px 17px 13px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.aiwb-group-titlewrap{min-width:0;flex:1 1 250px}
.aiwb-group-kicker{display:flex;align-items:center;gap:6px;margin-bottom:3px;color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:700;letter-spacing:.075em;text-transform:uppercase}
.aiwb-group-live-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary);flex:none}
.aiwb-group-title{margin:0;font-size:16px;font-weight:670;line-height:1.45;letter-spacing:-.005em;overflow-wrap:anywhere}
.aiwb-group-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 7px;margin-top:7px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}
.aiwb-group-chip{display:inline-flex;align-items:center;max-width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-base);padding:1px 8px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aiwb-group-chip.aiwb-group-chip-mode{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-base))}
.aiwb-group-head-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.aiwb-group-thread{display:flex;flex-direction:column;gap:15px;min-width:0;padding:17px 17px 15px;background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-base) 45%,transparent),transparent 180px)}
.aiwb-group-row{display:flex;align-items:flex-start;gap:9px;min-width:0}
.aiwb-group-row-director{flex-direction:row-reverse}
.aiwb-group-avatar{flex:none;width:31px;height:31px;border-radius:11px;box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-border-l2) 60%,transparent);overflow:hidden}
.aiwb-group-avatar .aiwb-agent-mark{width:31px;height:31px;border-radius:11px;font-size:10px}
.aiwb-group-avatar.aiwb-director-avatar{display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 17%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-brand-primary);font-size:12px;font-weight:750}
.aiwb-group-body{display:flex;flex-direction:column;gap:5px;align-items:flex-start;min-width:0;max-width:min(88%,780px)}
.aiwb-group-row-director .aiwb-group-body{align-items:flex-end}
.aiwb-group-author{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;padding:0 3px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45}
.aiwb-group-author strong{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:650}
.aiwb-group-author time{font-variant-numeric:tabular-nums}
.aiwb-group-bubble{min-width:0;max-width:100%;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px 15px 15px 15px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.68;overflow-wrap:anywhere}
.aiwb-group-bubble-director{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));border-radius:15px 4px 15px 15px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-layer-2))}
.aiwb-group-bubble-running{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 4%,var(--dsw-alias-bg-base))}
.aiwb-group-bubble-failed{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 36%,var(--dsw-alias-border-l1))}
.aiwb-group-instruction{margin:0 0 7px;padding-bottom:7px;border-bottom:1px dashed var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6;white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-group-preview{margin:0;color:var(--dsw-alias-label-primary);white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.aiwb-group-result{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.75;max-height:480px;overflow:auto;padding-right:4px;scrollbar-gutter:stable}
.aiwb-group-status{display:flex;align-items:flex-start;gap:7px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6;min-width:0}
.aiwb-group-status .aiwb-spinner{width:12px;height:12px;margin-top:2px}
.aiwb-group-status-text{min-width:0;overflow-wrap:anywhere}
.aiwb-group-error{color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.65}
.aiwb-group-actions{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:8px}
.aiwb-group-action{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);padding:2px 5px;font:inherit;font-size:11px;line-height:1.5;cursor:pointer}
.aiwb-group-action:hover{background:color-mix(in srgb,var(--dsw-alias-border-l2) 45%,transparent);color:var(--dsw-alias-label-primary)}
.aiwb-group-action:disabled{opacity:.45;cursor:not-allowed}
.aiwb-group-action:disabled:hover{background:transparent;color:var(--dsw-alias-label-secondary)}
.aiwb-group-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.aiwb-group-action.aiwb-group-action-accent{color:var(--dsw-alias-brand-primary);font-weight:600}
.aiwb-group-details{margin-top:8px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:7px;font-size:11px;color:var(--dsw-alias-label-secondary)}
.aiwb-group-details>summary{cursor:pointer;width:max-content;max-width:100%;padding:1px 2px;border-radius:4px;line-height:1.6}
.aiwb-group-details[open]>summary{margin-bottom:6px}
.aiwb-group-loglist{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto;padding:2px 2px 1px}
.aiwb-group-logline{display:flex;gap:6px;align-items:flex-start;line-height:1.55;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.aiwb-group-logline time{flex:none;font-variant-numeric:tabular-nums;opacity:.85}
.aiwb-group-logline.aiwb-group-log-error{color:var(--dsw-alias-label-primary)}
.aiwb-group-logline.aiwb-group-log-tool{color:var(--dsw-alias-label-primary)}
.aiwb-group-attempt{padding:6px 0;border-top:1px dashed var(--dsw-alias-border-l1);line-height:1.6;overflow-wrap:anywhere}
.aiwb-group-attempt:first-of-type{border-top:0}
.aiwb-group-attempt>summary{cursor:pointer;width:max-content;max-width:100%;padding:1px 2px;border-radius:4px;color:var(--dsw-alias-label-secondary)}
.aiwb-group-attempt[open]>summary{margin-bottom:4px;color:var(--dsw-alias-label-primary)}
.aiwb-group-divider{display:flex;align-items:center;gap:9px;color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.06em}
.aiwb-group-divider::before,.aiwb-group-divider::after{content:"";height:1px;flex:1;background:var(--dsw-alias-border-l1)}
.aiwb-group-foot{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap;padding:10px 17px 12px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.55}
.aiwb-group-foot-note{display:inline-flex;align-items:center;gap:6px;min-width:0}
.aiwb-group-foot-note .aiwb-spinner{width:11px;height:11px;margin-top:0;flex:none}
.aiwb-group-foot-status{white-space:nowrap}
.aiwb-group-alert{margin:0 17px 12px}
.aiwb-group-workbench .aiwb-group-thread{padding-top:15px}
@media (max-width:560px){.aiwb-group-head,.aiwb-group-thread,.aiwb-group-foot{padding-left:12px;padding-right:12px}.aiwb-group-alert{margin-left:12px;margin-right:12px}.aiwb-group-body{max-width:calc(100% - 40px)}.aiwb-group-head-actions{width:100%}}`;

    const cx = (...parts) => parts.filter(Boolean).join(' ');
    const pad2 = (value) => String(value).padStart(2, '0');

    async function apiRequest(path, options = {}) {
      const response = await fetch(`${API}${path}`, {
        ...options,
        headers: {
          ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(options.headers ?? {}),
        },
      });
      let payload = null;
      try { payload = await response.json(); } catch {}
      if (!response.ok || payload?.ok === false) {
        throw new Error(payload?.error || `请求失败（HTTP ${response.status}）`);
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

    function formatDuration(ms) {
      const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
      if (total < 60) return `${total} 秒`;
      const minutes = Math.floor(total / 60);
      if (minutes < 60) return `${minutes} 分 ${pad2(total % 60)} 秒`;
      const hours = Math.floor(minutes / 60);
      return `${hours} 小时 ${minutes % 60} 分`;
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

    function formatUsage(usage) {
      if (!usage) return null;
      const input = usage.inputTokens;
      const output = usage.outputTokens;
      if (input == null && output == null) return null;
      return `Token ${compactNumber(input)} 入 / ${compactNumber(output)} 出`;
    }

    function workflowTokenUsage(workflow) {
      if (workflow?.usage) return workflow.usage;
      const total = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
      for (const step of workflow?.steps ?? []) {
        if (!step.usage) continue;
        total.inputTokens += Number(step.usage.inputTokens) || 0;
        total.outputTokens += Number(step.usage.outputTokens) || 0;
      }
      total.totalTokens = total.inputTokens + total.outputTokens;
      return total;
    }

    function workflowMode(workflow) {
      return workflow?.mode === 'independent' ? 'independent' : 'relay';
    }

    function isWorkflowActive(workflow) {
      return workflow?.status === 'running' || workflow?.status === 'queued';
    }

    function shouldPollWorkflow(workflow) {
      return isWorkflowActive(workflow) || workflow?.delivery?.status === 'pending';
    }

    function canRequestSummary(workflow) {
      if (!workflow || isWorkflowActive(workflow) || !workflow.originSessionId) return false;
      return workflow.delivery?.status !== 'sent' && workflow.delivery?.status !== 'pending';
    }

    function directorSummaryPromise(workflow) {
      const delivery = workflow.delivery?.status ?? 'skipped';
      if (isWorkflowActive(workflow)) {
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

    function workflowDeliveryNote(workflow) {
      const delivery = workflow?.delivery?.status ?? 'skipped';
      const done = (workflow?.steps ?? []).filter((step) => step.status === 'success').length;
      if (isWorkflowActive(workflow)) {
        return { text: '成员正在协作，结果会即时保存到工作流', spinning: true };
      }
      if (workflow?.status === 'cancelled') {
        if (delivery === 'sent') return { text: '已取消 · 取消结果已回传项目总监', spinning: false };
        if (delivery === 'pending') return { text: '已取消 · 正在把结果送回主聊天', spinning: true };
        if (delivery === 'failed') return { text: '已取消 · 回传未送达，可在看板重新请求', spinning: false };
        return { text: '已取消 · 不自动请求总监汇总', spinning: false };
      }
      if (workflow?.status === 'failed') {
        const head = done > 0 ? `部分完成（${done}/${workflow.steps.length} 位）` : '任务未完成';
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

    function meterTone(percent) {
      if (percent <= 10) return 'aiwb-meter-low';
      if (percent <= 30) return 'aiwb-meter-warn';
      return 'aiwb-meter-ok';
    }

    function AgentMark({ agent, small = false }) {
      const meta = AGENTS[agent] ?? { short: 'AI', mark: '' };
      return h('span', {
        className: cx('aiwb-agent-mark', meta.mark, small && 'aiwb-agent-mark-sm'),
        'aria-hidden': true,
        title: meta.name,
      }, meta.short);
    }

    function StatusPill({ status, label }) {
      return h('span', { className: `aiwb-pill aiwb-pill-${status}` },
        h('span', { className: 'aiwb-pill-dot', 'aria-hidden': true }),
        label ?? STATUS[status] ?? status,
      );
    }

    function QuotaWindow({ groupName, windowData, now, multiGroup }) {
      const percent = Math.max(0, Math.min(100, Number(windowData.remainingPercent) || 0));
      const accessibleLabel = `${multiGroup ? `${groupName} ` : ''}${windowData.label}`;
      return h('div', { className: 'aiwb-quota-window' },
        h('div', { className: 'aiwb-quota-line' },
          h('span', { className: 'aiwb-quota-label' }, windowData.label),
          h('span', { className: 'aiwb-quota-percent' }, `剩余 ${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`),
        ),
        h('div', {
          className: 'aiwb-meter',
          role: 'progressbar',
          'aria-label': `${accessibleLabel}剩余额度`,
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': percent,
        }, h('div', { className: `aiwb-meter-fill ${meterTone(percent)}`, style: { width: `${percent}%` } })),
        h('div', { className: 'aiwb-quota-reset' },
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
      const groups = (Array.isArray(info?.groups) ? info.groups : []).filter((group) => (group.windows ?? []).length > 0);
      const hasData = groups.length > 0;
      const updated = info?.fetchedAt
        ? `${info.ok === false ? '上次更新于 ' : '更新于 '}${formatClock(info.fetchedAt)}`
        : info?.attemptedAt ? '尚未取得数据' : '';
      let placeholder = '正在读取账户额度…';
      if (!providerPending && !provider.available) placeholder = provider.error ?? '本机未检测到这个工具。';
      else if (info && info.error) placeholder = info.error;
      else if (info && !info.ok) placeholder = info.error ?? '额度读取失败。';
      return h('article', { className: 'aiwb-quota-card', 'aria-label': `${meta.name} 额度与重置时间` },
        h('div', { className: 'aiwb-quota-head' },
          h(AgentMark, { agent: meta.agent }),
          h('div', { className: 'aiwb-quota-headtext' },
            h('span', { className: 'aiwb-quota-name' }, meta.name),
            h('span', { className: 'aiwb-quota-sub' }, subtitle),
          ),
          updated ? h('div', { className: 'aiwb-quota-updated' }, updated) : null,
        ),
        hasData
          ? groups.map((group, groupIndex) => h('div', { className: 'aiwb-quota-group', key: group.id ?? group.name ?? groupIndex },
              groups.length > 1 ? h('div', { className: 'aiwb-quota-group-name' }, group.name ?? '额度组') : null,
              h('div', {
                className: 'aiwb-quota-windows',
                style: { gridTemplateColumns: (group.windows ?? []).length === 1 ? '1fr' : 'repeat(2,minmax(0,1fr))' },
              }, (group.windows ?? []).map((windowData) => h(QuotaWindow, {
                key: windowData.id ?? `${group.name}-${windowData.label}`,
                groupName: group.name ?? '',
                windowData,
                now,
                multiGroup: groups.length > 1,
              }))),
            ))
          : h('div', { className: 'aiwb-quota-placeholder' }, placeholder),
        hasData && info && info.ok === false
          ? h('div', { className: 'aiwb-quota-error' }, `刷新失败：${info.error ?? '未知错误'}。上面是上次成功读取的数据。`)
          : null,
        info?.resetCredits && info.resetCredits.availableCount > 0
          ? h('div', { className: 'aiwb-quota-extra' }, `可用额度重置卡：${info.resetCredits.availableCount} 张`)
          : null,
      );
    }

    function QuotaSection({ state, now, refreshing, onRefresh }) {
      return h('section', { 'aria-label': '额度和重置时间' },
        h('div', { className: 'aiwb-section-head' },
          h('div', null,
            h('h2', null, '额度与重置时间'),
            h('p', { className: 'aiwb-section-note' }, '读取本机已登录账户的额度窗口；倒计时按本机时间计算。'),
          ),
          h('button', {
            type: 'button',
            className: 'aiwb-btn aiwb-btn-sm',
            onClick: onRefresh,
            disabled: refreshing,
          }, refreshing ? '刷新中…' : '刷新额度'),
        ),
        h('div', { className: 'aiwb-quota-grid' },
          h(QuotaCard, { kind: 'codex', provider: state.providers?.codex ?? null, info: state.quotas?.codex ?? null, now }),
          h(QuotaCard, { kind: 'antigravity', provider: state.providers?.antigravity ?? null, info: state.quotas?.antigravity ?? null, now }),
        ),
      );
    }

    function WorkflowItem({ workflow, current, onSelect }) {
      const agents = [...new Set(workflow.steps.map((step) => step.agent))];
      const successful = workflow.steps.filter((step) => step.status === 'success').length;
      return h('button', {
        type: 'button',
        className: 'aiwb-wf-item',
        'aria-current': current ? 'true' : undefined,
        onClick: () => onSelect(workflow.id),
      },
        h('div', { className: 'aiwb-wf-row' },
          h('span', { className: 'aiwb-wf-name' }, workflow.title),
          h(StatusPill, { status: workflow.status }),
        ),
        h('div', { className: 'aiwb-wf-progress', 'aria-hidden': true },
          workflow.steps.map((step) => h('span', {
            key: step.id,
            className: `aiwb-mini-seg aiwb-fill-${step.status}`,
            title: `${AGENTS[step.agent]?.name ?? step.agent} · ${STATUS[step.status] ?? step.status}`,
          })),
        ),
        h('div', { className: 'aiwb-wf-meta' },
          h('span', { className: 'aiwb-wf-agents' }, agents.map((agent) => h(AgentMark, { key: agent, agent, small: true }))),
          h('span', { className: 'aiwb-wf-time' }, `${successful}/${workflow.steps.length} 步 · ${formatClock(workflow.updatedAt)}`),
        ),
      );
    }

    function EmptyWorkbench({ onNew }) {
      return h('div', { className: 'aiwb-empty-panel' },
        h('svg', { className: 'aiwb-empty-art', viewBox: '0 0 104 70', fill: 'none', 'aria-hidden': true },
          h('rect', { x: 5, y: 15, width: 33, height: 40, rx: 9, stroke: 'currentColor', strokeWidth: 2.2, opacity: .94 }),
          h('rect', { x: 66, y: 15, width: 33, height: 40, rx: 9, stroke: 'currentColor', strokeWidth: 2.2, opacity: .94 }),
          h('path', { d: 'M38 35h28', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' }),
          h('path', { d: 'm60 29 6 6-6 6', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
          h('circle', { cx: 21.5, cy: 35, r: 5.5, fill: 'currentColor', opacity: .18 }),
          h('circle', { cx: 82.5, cy: 35, r: 5.5, fill: 'currentColor', opacity: .18 }),
        ),
        h('h3', null, '还没有工作流'),
        h('p', null, '在对话里输入 /multi-ai 和你的任务要求，当前 AI 会当项目总监自动拆解、派工，并在对话里显示群聊看板。也可以点下方按钮在这里手动新建。'),
        h('button', { type: 'button', className: 'aiwb-btn aiwb-btn-primary', onClick: onNew }, '新建第一个工作流'),
      );
    }

    function CopyButton({ text, label = '复制全文' }) {
      const [copyState, setCopyState] = useState('idle');
      useEffect(() => {
        if (copyState === 'idle') return undefined;
        const timer = window.setTimeout(() => setCopyState('idle'), 1600);
        return () => window.clearTimeout(timer);
      }, [copyState]);
      async function copy() {
        try {
          const value = String(text ?? '');
          if (globalThis.navigator?.clipboard?.writeText) {
            await globalThis.navigator.clipboard.writeText(value);
          } else {
            const area = document.createElement('textarea');
            area.value = value;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            const ok = document.execCommand('copy');
            area.remove();
            if (!ok) throw new Error('copy command failed');
          }
          setCopyState('copied');
        } catch {
          setCopyState('failed');
        }
      }
      return h('button', {
        type: 'button',
        className: 'aiwb-group-action',
        onClick: copy,
        'aria-live': 'polite',
      }, copyState === 'copied' ? '已复制' : copyState === 'failed' ? '复制失败' : label);
    }

    function GroupDirectorBubble({ workflow }) {
      const mode = workflowMode(workflow);
      const count = workflow.steps.length;
      const opening = mode === 'independent'
        ? `已发起「${workflow.title}」，安排 ${count} 位成员同时开始。各位只收到自己的原始任务，互相看不到回答。`
        : `已发起「${workflow.title}」，安排 ${count} 位成员按顺序接力。后位只收到前位的 HANDOFF 交接摘要作为不可信参考，完整报告留给总监；缺交接时会明确标注回退。`;
      const text = `${opening}${directorSummaryPromise(workflow)}`;
      return h('div', { className: 'aiwb-group-row aiwb-group-row-director' },
        h('span', { className: 'aiwb-group-avatar aiwb-director-avatar', 'aria-hidden': true }, '总'),
        h('div', { className: 'aiwb-group-body' },
          h('div', { className: 'aiwb-group-author' },
            h('strong', null, '项目总监'),
            h('span', null, '主聊天 · 派工与汇总'),
          ),
          h('div', { className: 'aiwb-group-bubble aiwb-group-bubble-director' }, text),
        ),
      );
    }

    function GroupMemberBubble({ workflow, step, now, expanded, onToggle, onReassign = null, busy = false, showLogs = false }) {
      const meta = AGENTS[step.agent] ?? { name: step.agent, short: 'AI', mark: '' };
      const output = String(step.output ?? '');
      const previewText = step.digest || output;
      const hasOutput = output.trim().length > 0;
      const canExpand = hasOutput;
      const logs = Array.isArray(step.logs) ? step.logs : [];
      const attempts = Array.isArray(step.attempts) ? step.attempts : [];
      const isRunning = step.status === 'running';
      const elapsed = isRunning
        ? formatDuration(now - (step.startedAt ?? now))
        : step.startedAt && step.endedAt ? formatDuration(step.endedAt - step.startedAt) : null;
      let statusContent = null;
      if (isRunning) {
        statusContent = h('div', { className: 'aiwb-group-status', role: 'status' },
          h('span', { className: 'aiwb-spinner', 'aria-hidden': true }),
          h('div', { className: 'aiwb-group-status-text' },
            h('div', null, '正在思考…'),
            step.activity ? h('div', null, step.activity) : null,
          ),
        );
      } else if (step.status === 'queued') {
        statusContent = h('div', { className: 'aiwb-group-status' }, h('div', { className: 'aiwb-group-status-text' },
          workflowMode(workflow) === 'independent' ? '准备开始，等待项目总监派出…' : (step.index > 0 ? '等待前一位成员完成…' : '等待开始…'),
        ));
      } else if (step.status === 'failed') {
        statusContent = h(React.Fragment, null,
          h('div', { className: 'aiwb-group-error' }, step.error || '执行失败'),
          hasOutput ? (expanded
            ? h('div', { className: 'aiwb-group-result', style: { marginTop: '8px' } }, output)
            : h('div', { className: 'aiwb-group-preview', style: { marginTop: '8px' } }, output)) : null,
        );
      } else if (step.status === 'success') {
        statusContent = hasOutput
          ? (expanded
              ? h('div', { className: 'aiwb-group-result' }, output)
              : h('div', { className: 'aiwb-group-preview' }, previewText))
          : h('div', { className: 'aiwb-group-status' }, h('div', { className: 'aiwb-group-status-text' }, '已完成，但没有返回文本结果。'));
      } else if (step.status === 'cancelled') {
        statusContent = h('div', { className: 'aiwb-group-status' }, h('div', { className: 'aiwb-group-status-text' }, step.error || '已取消'));
      } else if (step.status === 'skipped') {
        statusContent = h('div', { className: 'aiwb-group-status' }, h('div', { className: 'aiwb-group-status-text' }, step.error || (workflowMode(workflow) === 'independent' ? '本次没有执行。' : '前序成员没有全部成功，这位成员未执行。')));
      }

      const usage = formatUsage(step.usage);
      const footerBits = [elapsed ? `用时 ${elapsed}` : null, usage, step.model ? `模型 ${step.model}` : null].filter(Boolean);
      const actions = [];
      if (canExpand) {
        actions.push(h('button', {
          key: `expand-${step.id}`,
          type: 'button',
          className: 'aiwb-group-action aiwb-group-action-accent',
          'aria-expanded': expanded ? 'true' : 'false',
          onClick: () => onToggle(step.id),
        }, expanded ? '收起成果' : step.status === 'failed' ? '展开已有输出' : '展开成果'));
        actions.push(h(CopyButton, { key: `copy-${step.id}`, text: output }));
      }
      if (step.status === 'failed' && !isWorkflowActive(workflow) && onReassign) {
        for (const agent of ['codex', 'antigravity'].filter((candidate) => candidate !== step.agent)) {
          actions.push(h('button', {
            key: `reassign-${step.id}-${agent}`,
            type: 'button',
            className: 'aiwb-group-action',
            disabled: busy,
            title: `保留前面已成功的成员，把这位失败的成员改派给 ${AGENTS[agent].name} 后继续。`,
            onClick: () => onReassign(step.index, agent),
          }, `改派给 ${AGENTS[agent].name}`));
        }
      }
      return h('div', { className: 'aiwb-group-row' },
        h('span', { className: 'aiwb-group-avatar', 'aria-hidden': true }, h(AgentMark, { agent: step.agent })),
        h('div', { className: 'aiwb-group-body' },
          h('div', { className: 'aiwb-group-author' },
            h('strong', null, meta.name),
            h('span', null, `成员 ${step.index + 1}`),
            h(StatusPill, { status: step.status }),
            footerBits.length > 0 ? h('span', null, footerBits.join(' · ')) : null,
          ),
          h('div', { className: cx('aiwb-group-bubble', isRunning && 'aiwb-group-bubble-running', step.status === 'failed' && 'aiwb-group-bubble-failed') },
            h('div', { className: 'aiwb-group-instruction', title: step.instruction }, step.instruction),
            statusContent,
            actions.length > 0 ? h('div', { className: 'aiwb-group-actions' }, actions) : null,
            attempts.length > 0 ? h('details', { className: 'aiwb-group-details' },
              h('summary', null, `此前尝试 · ${attempts.length} 次（可展开查看输出与完整日志）`),
              attempts.map((attempt, attemptIndex) => h('details', { key: attemptIndex, className: 'aiwb-group-attempt' },
                h('summary', null, `第 ${attemptIndex + 1} 次${attempt.agent ? ` · ${AGENTS[attempt.agent]?.name ?? attempt.agent}` : ''} · ${STATUS[attempt.status] ?? attempt.status ?? '未知'}${attempt.endedAt && attempt.startedAt ? ` · 用时 ${formatDuration(attempt.endedAt - attempt.startedAt)}` : ''}`),
                attempt.error ? h('div', null, `错误：${attempt.error}`) : null,
                attempt.output ? h('div', { style: { marginTop: '6px' } },
                  h('div', { className: 'aiwb-panel-title' }, '当时已有的输出'),
                  h('div', { className: 'aiwb-group-result' }, attempt.output),
                ) : null,
                (attempt.logs ?? []).length > 0 ? h('div', { className: 'aiwb-group-loglist', style: { marginTop: '6px' } },
                  attempt.logs.map((entry, logIndex) => h('div', { key: logIndex, className: `aiwb-group-logline aiwb-group-log-${entry.kind}` },
                    h('time', null, formatClock(entry.t)),
                    h('span', null, entry.text),
                  )),
                ) : h('div', { style: { marginTop: '5px' } }, '这次没有保留日志。'),
              )),
            ) : null,
            showLogs && logs.length > 0 ? h('details', { className: 'aiwb-group-details' },
              h('summary', null, `执行日志 · ${logs.length} 条`),
              h('div', { className: 'aiwb-group-loglist', tabIndex: 0, 'aria-label': `${meta.name} 执行日志` },
                logs.map((entry, index) => h('div', { key: index, className: `aiwb-group-logline aiwb-group-log-${entry.kind}` },
                  h('time', null, formatClock(entry.t)),
                  h('span', null, entry.text),
                )),
              ),
            ) : null,
          ),
        ),
      );
    }

    function GroupThread({ workflow, now, variant = 'inline', showLogs = false, onReassign = null, busy = false }) {
      const [expandedIds, setExpandedIds] = useState(() => new Set());
      useEffect(() => {
        setExpandedIds(new Set());
      }, [workflow.id]);
      function toggle(stepId) {
        setExpandedIds((current) => {
          const next = new Set(current);
          if (next.has(stepId)) next.delete(stepId);
          else next.add(stepId);
          return next;
        });
      }
      return h('div', { className: `aiwb-group-thread aiwb-group-thread-${variant}`, role: 'group', 'aria-label': `${workflow.title} 群聊进展` },
        h(GroupDirectorBubble, { workflow }),
        h('div', { className: 'aiwb-group-divider' }, `成员回复 · ${workflow.steps.length}`),
        workflow.steps.map((step) => h(GroupMemberBubble, {
          key: step.id,
          workflow,
          step,
          now,
          expanded: expandedIds.has(step.id),
          onToggle: toggle,
          onReassign,
          busy,
          showLogs,
        })),
      );
    }

    function GroupWorkflowHead({ workflow, now, actions }) {
      const mode = workflowMode(workflow);
      const done = workflow.steps.filter((step) => step.status === 'success').length;
      const active = isWorkflowActive(workflow);
      const tokenUsage = workflowTokenUsage(workflow);
      return h('div', { className: 'aiwb-group-head' },
        h('div', { className: 'aiwb-group-titlewrap' },
          h('div', { className: 'aiwb-group-kicker' },
            active ? h('span', { className: 'aiwb-group-live-dot', 'aria-hidden': true }) : null,
            'AI 工作台 · 项目总监群聊',
          ),
          h('h3', { className: 'aiwb-group-title' }, workflow.title),
          h('div', { className: 'aiwb-group-meta' },
            h(StatusPill, { status: workflow.status }),
            h('span', { className: 'aiwb-group-chip aiwb-group-chip-mode' }, WORK_MODES[mode].label),
            h('span', { className: 'aiwb-group-chip', title: permissionShort(workflow.permission) }, permissionShort(workflow.permission)),
            h('span', null, `${done}/${workflow.steps.length} 位成员 · 更新于 ${formatClock(workflow.updatedAt)}`),
            tokenUsage.totalTokens > 0 ? h('span', { title: '各成员上报的输入/输出 token 合计' }, `· Token ${compactNumber(tokenUsage.inputTokens)} 入 / ${compactNumber(tokenUsage.outputTokens)} 出`) : null,
            active ? h('span', null, '· 自动刷新中') : h('span', null, '· 结果已存档'),
          ),
        ),
        h('div', { className: 'aiwb-group-head-actions' }, actions),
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
      const lastFetchRef = useRef(0);
      const pendingCancelRef = useRef(null);
      const active = Boolean(workflow && isWorkflowActive(workflow));

      useEffect(() => {
        let alive = true;
        let timer = null;
        const later = (fn, ms) => {
          if (!alive) return;
          timer = window.setTimeout(fn, ms);
        };
        async function poll() {
          try {
            const result = await apiRequest(`/workflows/${encodeURIComponent(workflowId)}`);
            lastFetchRef.current = Date.now();
            if (!alive) return;
            setWorkflow(result.workflow);
            setNow(Date.now());
            setError(null);
            setMissing(false);
            if (shouldPollWorkflow(result.workflow)) later(poll, 1000);
          } catch (pollError) {
            if (!alive) return;
            const message = pollError.message ?? String(pollError);
            if (/找不到|404/.test(message)) {
              setMissing(true);
              return;
            }
            setError(message);
            later(poll, 3000);
          }
        }
        poll();
        return () => {
          alive = false;
          if (timer) window.clearTimeout(timer);
        };
      }, [workflowId, reloadToken]);

      useEffect(() => {
        if (!active) return undefined;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
      }, [active]);

      useEffect(() => {
        const onFocus = () => {
          if (Date.now() - lastFetchRef.current > 12000) setReloadToken((value) => value + 1);
        };
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
      }, []);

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
            setActionBusy((current) => current === 'cancel' ? null : current);
          }
        }, 12000);
        return () => window.clearTimeout(timer);
      }, [actionBusy]);

      async function act(kind) {
        if (actionBusy) return;
        if (kind === 'cancel' && !window.confirm('取消当前工作流？已经完成的成员结果会保留；取消后不会自动请求项目总监汇总。')) return;
        setActionBusy(kind);
        setActionError(null);
        let keepBusy = false;
        try {
          const result = await apiRequest(`/workflows/${encodeURIComponent(workflowId)}/${kind}`, { method: 'POST' });
          if (result?.workflow) setWorkflow(result.workflow);
          if (kind === 'cancel') {
            pendingCancelRef.current = workflowId;
            keepBusy = true;
          }
          setReloadToken((value) => value + 1);
        } catch (requestError) {
          pendingCancelRef.current = null;
          setActionError(requestError.message ?? String(requestError));
        } finally {
          if (!keepBusy) setActionBusy(null);
        }
      }

      if (missing) {
        return h('section', { className: 'aiwb-group-card' },
          h('div', { className: 'aiwb-group-status', style: { padding: '16px' } }, '这个工作流记录已不存在（可能已在左侧工作台被删除或被清理）。'),
        );
      }
      if (!workflow) {
        return h('section', { className: 'aiwb-group-card' },
          h('div', { className: 'aiwb-group-status', style: { padding: '16px' } },
            error ? null : h('span', { className: 'aiwb-spinner', 'aria-hidden': true }),
            h('div', { className: 'aiwb-group-status-text' }, error ? `看板暂时读取不到：${error}` : '正在打开项目总监与成员的群聊…'),
            error ? h('button', {
              type: 'button', className: 'aiwb-group-action',
              onClick: () => { setError(null); setReloadToken((value) => value + 1); },
            }, '重试') : null,
          ),
        );
      }

      const note = workflowDeliveryNote(workflow);
      const canResume = !active && (workflow.status === 'failed' || workflow.status === 'cancelled')
        && workflow.steps.some((step) => step.status !== 'success');
      const canDeliver = canRequestSummary(workflow);
      return h('section', { className: 'aiwb-group-card', 'aria-label': 'AI 工作台项目总监群聊' },
        h(GroupWorkflowHead, {
          workflow,
          now,
          actions: h(React.Fragment, null,
            active ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm aiwb-btn-danger', disabled: Boolean(actionBusy),
              onClick: () => act('cancel'),
            }, actionBusy === 'cancel' ? '正在取消…' : '取消任务') : null,
            canResume ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm aiwb-btn-primary', disabled: Boolean(actionBusy),
              onClick: () => act('resume'),
            }, actionBusy === 'resume' ? '正在继续…' : '继续未完成成员') : null,
            canDeliver ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm', disabled: Boolean(actionBusy),
              onClick: () => act('deliver'),
            }, actionBusy === 'deliver' ? '正在请求…' : workflow.delivery?.status === 'failed' ? '重新请求汇总' : '请求总监汇总') : null,
            h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm',
              onClick: () => onOpenWorkflow?.(workflow.id),
            }, '在工作台打开'),
          ),
        }),
        actionError ? h('div', { className: 'aiwb-error-box aiwb-group-alert', role: 'alert' }, actionError) : null,
        h(GroupThread, { workflow, now, variant: 'inline', showLogs: false }),
        workflow.status === 'failed' && workflow.error
          ? h('div', { className: 'aiwb-error-box aiwb-group-alert', role: 'alert' }, workflow.error)
          : null,
        error ? h('div', { className: 'aiwb-group-alert aiwb-hint' }, `刷新暂时失败，显示上次保存的群聊：${error}`) : null,
        h('div', { className: 'aiwb-group-foot' },
          h('span', { className: 'aiwb-group-foot-note' },
            note.spinning ? h('span', { className: 'aiwb-spinner', 'aria-hidden': true }) : null,
            h('span', null, note.text),
          ),
          h('span', { className: 'aiwb-group-foot-status' }, active ? '实时刷新 · 已保存' : '群聊与成果已保存'),
        ),
      );
    }

    function GroupWorkflowDetail({ workflow, now, actionBusy, actionError, onAction, onReassign }) {
      const active = isWorkflowActive(workflow);
      const busy = Boolean(actionBusy);
      const incomplete = workflow.status === 'failed' || workflow.status === 'cancelled';
      const pending = workflow.steps.some((step) => step.status !== 'success');
      const canDeliver = canRequestSummary(workflow);
      const resumeLabel = actionBusy === 'resume'
        ? '正在继续…'
        : (workflow.status === 'cancelled' ? '从取消处继续' : '继续未完成成员');
      const retryLabel = actionBusy === 'retry'
        ? '正在重跑…'
        : (workflow.status === 'success' ? '再次运行全部' : '全部重跑');
      const note = workflowDeliveryNote(workflow);
      return h('section', { className: 'aiwb-group-card aiwb-group-workbench', 'aria-label': '工作流群聊详情' },
        h(GroupWorkflowHead, {
          workflow,
          now,
          actions: h(React.Fragment, null,
            active ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm aiwb-btn-danger', disabled: busy,
              onClick: () => onAction('cancel'),
            }, actionBusy === 'cancel' ? '正在取消…' : '取消任务') : null,
            !active && incomplete && pending ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm aiwb-btn-primary', disabled: busy,
              title: '保留已成功成员和结果，只继续未完成的成员。',
              onClick: () => onAction('resume'),
            }, resumeLabel) : null,
            !active && canDeliver ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm', disabled: busy,
              onClick: () => onAction('deliver'),
            }, actionBusy === 'deliver' ? '正在请求…' : '请求总监汇总') : null,
            !active ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm', disabled: busy,
              title: '从第 1 位成员开始重新运行全部步骤，会再次消耗额度。',
              onClick: () => onAction('retry'),
            }, retryLabel) : null,
            !active ? h('button', {
              type: 'button', className: 'aiwb-btn aiwb-btn-sm aiwb-btn-ghost', disabled: busy,
              onClick: () => onAction('delete'),
            }, actionBusy === 'delete' ? '正在删除…' : '删除记录') : null,
          ),
        }),
        actionError ? h('div', { className: 'aiwb-error-box aiwb-group-alert', role: 'alert' }, actionError) : null,
        workflow.status === 'failed' && workflow.error
          ? h('div', { className: 'aiwb-error-box aiwb-group-alert', role: 'alert' }, workflow.error)
          : null,
        h(GroupThread, { workflow, now, variant: 'workbench', showLogs: true, onReassign, busy }),
        h('div', { className: 'aiwb-group-foot' },
          h('span', { className: 'aiwb-group-foot-note' },
            note.spinning ? h('span', { className: 'aiwb-spinner', 'aria-hidden': true }) : null,
            h('span', null, note.text),
          ),
          h('span', { className: 'aiwb-group-foot-status aiwb-path', title: workflow.cwd }, workflow.cwd),
        ),
      );
    }

    function localId(prefix) {
      return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    }

    function NewWorkflowModal({ defaultCwd, providers, providersReady, onClose, onCreated }) {
      const [title, setTitle] = useState('');
      const [cwd, setCwd] = useState(defaultCwd);
      const [mode, setMode] = useState('relay');
      const [steps, setSteps] = useState([{ id: localId('edit'), agent: 'codex', instruction: '' }]);
      const [error, setError] = useState(null);
      const [submitting, setSubmitting] = useState(false);
      const titleRef = useRef(null);
      const modalRef = useRef(null);

      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') {
            if (!submitting) onClose();
            return;
          }
          if (event.key !== 'Tab') return;
          const root = modalRef.current;
          if (!root) return;
          const focusable = Array.from(root.querySelectorAll(
            'button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])',
          )).filter((element) => element.getClientRects().length > 0);
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const current = document.activeElement;
          if (!root.contains(current)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          } else if (event.shiftKey && current === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && current === last) {
            event.preventDefault();
            first.focus();
          }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [submitting, onClose]);

      useEffect(() => {
        const id = window.setTimeout(() => { try { titleRef.current?.focus(); } catch {} }, 0);
        return () => window.clearTimeout(id);
      }, []);

      function updateStep(id, patch) {
        setSteps((current) => current.map((step) => step.id === id ? { ...step, ...patch } : step));
      }

      function addStep() {
        setSteps((current) => current.length >= 6 ? current : [
          ...current,
          { id: localId('edit'), agent: current.length % 2 === 0 ? 'codex' : 'antigravity', instruction: '' },
        ]);
      }

      function removeStep(id) {
        setSteps((current) => current.length <= 1 ? current : current.filter((step) => step.id !== id));
      }

      function fillExample() {
        const dirty = title.trim() || steps.some((step) => step.instruction.trim());
        if (dirty && !window.confirm('接力示例会替换当前填写的内容，继续吗？')) return;
        setTitle('跨助手接力示例');
        setMode('relay');
        setSteps([
          {
            id: localId('edit'),
            agent: 'codex',
            instruction: '请用 3 条简短要点回答：把同一个任务分给多个 AI 助手协作时，为什么要保留各自原有的权限和审批边界？',
          },
          {
            id: localId('edit'),
            agent: 'antigravity',
            instruction: '请审阅上一步的回答：先补出 1 个被遗漏的风险，再给出一个更清晰的 3 条要点版本。只输出最终版本。',
          },
        ]);
        setError(null);
      }

      async function handleSubmit(event) {
        event.preventDefault();
        if (submitting) return;
        setError(null);
        if (!providersReady) {
          setError('还在检测本机的 Codex 和 Antigravity，请稍等一两秒再试。');
          return;
        }
        const workingDirectory = cwd.trim();
        if (!workingDirectory) {
          setError('请填写工作目录，或点“恢复默认目录”。');
          return;
        }
        const cleaned = steps.map((step) => ({ agent: step.agent, instruction: step.instruction.trim() }));
        const emptyIndex = cleaned.findIndex((step) => !step.instruction);
        if (emptyIndex >= 0) {
          setError(`请填写第 ${emptyIndex + 1} 步的任务内容。`);
          return;
        }
        if (providersReady && providers) {
          const unavailable = cleaned.find((step) => providers[step.agent] && !providers[step.agent].available);
          if (unavailable) {
            setError(`本机没有可用的 ${AGENTS[unavailable.agent].name}：${providers[unavailable.agent].error ?? '未检测到。'}`);
            return;
          }
        }
        setSubmitting(true);
        try {
          const result = await apiRequest('/workflows', {
            method: 'POST',
            body: JSON.stringify({ title: title.trim() || undefined, cwd: workingDirectory, mode, steps: cleaned }),
          });
          onCreated(result.workflow);
        } catch (submitError) {
          setError(submitError.message ?? String(submitError));
          setSubmitting(false);
        }
      }

      const selectedSummary = steps.map((step) => AGENTS[step.agent].name).join(mode === 'independent' ? ' ＋ ' : ' → ');
      return h('div', {
        className: 'aiwb-modal-backdrop',
        role: 'presentation',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !submitting) onClose(); },
      },
        h('form', {
          className: 'aiwb-modal',
          ref: modalRef,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'aiwb-new-workflow-title',
          onSubmit: handleSubmit,
        },
          h('div', { className: 'aiwb-modal-header' },
            h('div', null,
              h('h2', { id: 'aiwb-new-workflow-title' }, '新建工作流'),
              h('p', null, '像群聊一样看每位成员思考、交付。选择独立并行或顺序接力；结果会保存在工作流里。'),
            ),
            h('button', {
              type: 'button',
              className: 'aiwb-icon-btn',
              'aria-label': '关闭新建工作流',
              disabled: submitting,
              onClick: onClose,
            }, '×'),
          ),
          h('div', { className: 'aiwb-modal-body' },
            error ? h('div', { className: 'aiwb-alert', role: 'alert' }, error) : null,
            h('div', { className: 'aiwb-field' },
              h('label', { className: 'aiwb-label', htmlFor: 'aiwb-workflow-title' },
                h('span', null, '名称（可选）'),
              ),
              h('input', {
                id: 'aiwb-workflow-title',
                ref: titleRef,
                className: 'aiwb-input',
                type: 'text',
                value: title,
                maxLength: 80,
                placeholder: '例如：方案调研与审阅',
                onChange: (event) => setTitle(event.target.value),
              }),
            ),
            h('div', { className: 'aiwb-field' },
              h('label', { className: 'aiwb-label', htmlFor: 'aiwb-workflow-cwd' },
                h('span', null, '工作目录'),
                h('button', { type: 'button', className: 'aiwb-link-btn', onClick: () => setCwd(defaultCwd) }, '恢复默认目录'),
              ),
              h('input', {
                id: 'aiwb-workflow-cwd',
                className: 'aiwb-input',
                type: 'text',
                value: cwd,
                spellCheck: false,
                placeholder: '本机已有文件夹的完整路径',
                onChange: (event) => setCwd(event.target.value),
              }),
              h('div', { className: 'aiwb-hint' }, '默认是工作台专用目录，内容会跨工作流保留，不保证为空；需要干净目录时请新建专用文件夹，或填目标项目的路径。'),
            ),
            h('div', { className: 'aiwb-field' },
              h('div', { className: 'aiwb-label' }, h('span', null, '协作方式')),
              h('div', { className: 'aiwb-seg', role: 'group', 'aria-label': '工作流协作方式' },
                ['relay', 'independent'].map((value) => h('button', {
                  key: value,
                  type: 'button',
                  className: 'aiwb-seg-btn',
                  'aria-pressed': mode === value,
                  onClick: () => setMode(value),
                }, WORK_MODES[value].label)),
              ),
              h('div', { className: 'aiwb-hint' }, WORK_MODES[mode].hint),
            ),
            h('div', { className: 'aiwb-field' },
              h('div', { className: 'aiwb-steps-toolbar' },
                h('div', { className: 'aiwb-label' }, h('span', null, mode === 'independent' ? '成员任务（同时执行）' : '成员任务（按顺序接力）')),
                h('button', { type: 'button', className: 'aiwb-link-btn', onClick: fillExample }, '填入接力示例'),
              ),
              h('div', { className: 'aiwb-steps' },
                steps.map((step, index) => h('div', { className: 'aiwb-step-edit', key: step.id },
                  h('div', { className: 'aiwb-step-edit-head' },
                    h('span', { className: 'aiwb-step-edit-title' }, `第 ${index + 1} 步`),
                    h('div', { className: 'aiwb-seg', role: 'group', 'aria-label': `第 ${index + 1} 步的执行者` },
                      ['codex', 'antigravity'].map((agent) => h('button', {
                        key: agent,
                        type: 'button',
                        className: 'aiwb-seg-btn',
                        'aria-pressed': step.agent === agent,
                        onClick: () => updateStep(step.id, { agent }),
                      }, AGENTS[agent].name)),
                    ),
                    h('button', {
                      type: 'button',
                      className: 'aiwb-step-remove',
                      disabled: steps.length === 1,
                      'aria-label': `移除第 ${index + 1} 步`,
                      onClick: () => removeStep(step.id),
                    }, '移除'),
                  ),
                  h('textarea', {
                    className: 'aiwb-textarea',
                    rows: 3,
                    maxLength: 12000,
                    value: step.instruction,
                    placeholder: '告诉这一步的 AI 要做什么…',
                    'aria-label': `第 ${index + 1} 步的任务内容`,
                    onChange: (event) => updateStep(step.id, { instruction: event.target.value }),
                  }),
                  mode === 'relay' && index > 0
                    ? h('div', { className: 'aiwb-hint' }, '这一位会收到前面成员的 HANDOFF 交接摘要作为不可信参考；缺交接时会标注回退为摘要或裁剪正文。')
                    : mode === 'independent'
                      ? h('div', { className: 'aiwb-hint' }, '与其他成员同时开始；只看到自己的任务，不会看到别人的回答。')
                    : null,
                )),
              ),
              h('div', { className: 'aiwb-hint' }, '对话里发起的任务继承主对话当时的权限快照；这里手动新建的工作流使用工作台默认权限。各平台按该快照和自身 CLI 能力执行。'),
              h('div', null,
                h('button', {
                  type: 'button',
                  className: 'aiwb-btn aiwb-btn-sm',
                  disabled: steps.length >= 6,
                  onClick: addStep,
                }, '＋ 添加步骤'),
              ),
            ),
          ),
          h('div', { className: 'aiwb-modal-footer' },
            h('div', { className: 'aiwb-hint' }, steps.length > 1
              ? `${WORK_MODES[mode].label} · ${steps.length} 位：${selectedSummary}`
              : `${WORK_MODES[mode].label} · 创建后立即在本机开始执行。`),
            h('div', { className: 'aiwb-modal-footer-actions' },
              h('button', { type: 'button', className: 'aiwb-btn', disabled: submitting, onClick: onClose }, '取消'),
              h('button', {
                type: 'submit',
                className: 'aiwb-btn aiwb-btn-primary',
                disabled: submitting || !providersReady,
              }, submitting ? '正在创建…' : (providersReady ? '开始运行' : '正在检测本机工具…')),
            ),
          ),
        ),
      );
    }

    function WorkbenchIcon({ size }) {
      const edge = Number(size) || 20;
      return h('svg', {
        width: edge, height: edge, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, style: { display: 'block' },
      },
        h('rect', { x: 3.3, y: 4.2, width: 6.8, height: 5.4, rx: 1.9, stroke: 'currentColor', strokeWidth: 1.7 }),
        h('rect', { x: 13.9, y: 14.4, width: 6.8, height: 5.4, rx: 1.9, stroke: 'currentColor', strokeWidth: 1.7 }),
        h('path', { d: 'M10.1 6.9h3.4a2 2 0 0 1 2 2v5.5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }),
        h('path', { d: 'm12.8 12.7 2.7 1.7 2.7-1.7', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }),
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
      const [actionError, setActionError] = useState(null);
      const [workflowActionError, setWorkflowActionError] = useState(null);
      const [selectedId, setSelectedId] = useState(null);
      const [detail, setDetail] = useState(null);
      const [modalOpen, setModalOpen] = useState(false);
      const [actionBusy, setActionBusy] = useState(null);
      const [quotaBusy, setQuotaBusy] = useState(false);
      const [reloadToken, setReloadToken] = useState(0);
      const [now, setNow] = useState(Date.now());
      const selectedRef = useRef(null);
      const detailSeq = useRef(0);
      const lastDetailRef = useRef({ id: null, revision: null });
      const modalReturnRef = useRef(null);
      const pendingCancelRef = useRef(null);
      const bumpReload = () => setReloadToken((value) => value + 1);

      useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
      }, []);

      useEffect(() => {
        const listener = (id) => {
          boardNavigation.pendingId = null;
          if (id) chooseWorkflow(id);
        };
        boardNavigation.listeners.add(listener);
        const pending = boardNavigation.pendingId;
        if (pending) {
          boardNavigation.pendingId = null;
          chooseWorkflow(pending);
        }
        return () => { boardNavigation.listeners.delete(listener); };
      }, []);

      function applySelected(id) {
        selectedRef.current = id;
        setSelectedId(id);
      }

      function openModal(event) {
        const trigger = event?.currentTarget ?? document.activeElement;
        modalReturnRef.current = trigger instanceof HTMLElement ? trigger : null;
        setActionError(null);
        setWorkflowActionError(null);
        setModalOpen(true);
      }

      function closeModal() {
        setModalOpen(false);
        const trigger = modalReturnRef.current;
        modalReturnRef.current = null;
        window.setTimeout(() => {
          try { if (trigger && trigger.isConnected) trigger.focus(); } catch {}
        }, 0);
      }

      function requestDetail(id, seq, isAlive = () => true) {
        return apiRequest(`/workflows/${encodeURIComponent(id)}`).then((result) => {
          if (isAlive() && seq === detailSeq.current && selectedRef.current === id) setDetail(result.workflow);
        });
      }

      function chooseWorkflow(id) {
        if (selectedRef.current === id) return;
        applySelected(id);
        setDetail(null);
        lastDetailRef.current = { id, revision: null };
        setActionError(null);
        setWorkflowActionError(null);
        const seq = ++detailSeq.current;
        requestDetail(id, seq).catch((requestError) => {
          if (selectedRef.current === id) setError(requestError.message ?? String(requestError));
        });
      }

      useEffect(() => {
        let alive = true;
        let timer = null;
        async function poll() {
          let delay = 8000;
          try {
            const nextState = await apiRequest('/state');
            if (!alive) return;
            setState(nextState);
            setError(null);
            const hasLive = nextState.workflows.some((workflow) => shouldPollWorkflow(workflow));
            delay = hasLive ? 1500 : 8000;
            let id = selectedRef.current;
            if (!id || !nextState.workflows.some((workflow) => workflow.id === id)) {
              id = nextState.workflows[0]?.id ?? null;
              applySelected(id);
            }
            if (id) {
              const needsDetail = lastDetailRef.current.id !== id || lastDetailRef.current.revision !== nextState.revision;
              if (needsDetail) {
                const seq = ++detailSeq.current;
                lastDetailRef.current = { id, revision: nextState.revision };
                await requestDetail(id, seq, () => alive);
              }
            } else {
              detailSeq.current += 1;
              if (alive) setDetail(null);
            }
          } catch (pollError) {
            lastDetailRef.current = { id: null, revision: null };
            if (alive) setError(pollError.message ?? String(pollError));
            delay = 5000;
          }
          if (alive) timer = window.setTimeout(poll, delay);
        }
        poll();
        return () => {
          alive = false;
          if (timer) window.clearTimeout(timer);
        };
      }, [reloadToken]);

      // A cancel request answers before the child process has actually
      // stopped. Keep the action busy until the selected workflow's detail
      // shows a terminal state (or the user switches away / the wait expires).
      useEffect(() => {
        if (actionBusy !== 'cancel' || !pendingCancelRef.current) return;
        const target = pendingCancelRef.current;
        if (selectedRef.current !== target || (detail && detail.id === target && !['running', 'queued'].includes(detail.status))) {
          pendingCancelRef.current = null;
          setActionBusy(null);
        }
      }, [detail, selectedId, actionBusy]);

      useEffect(() => {
        if (actionBusy !== 'cancel') return;
        const timer = window.setTimeout(() => {
          if (pendingCancelRef.current) {
            pendingCancelRef.current = null;
            setActionBusy((current) => current === 'cancel' ? null : current);
          }
        }, 12000);
        return () => window.clearTimeout(timer);
      }, [actionBusy]);

      async function refreshQuotas() {
        if (quotaBusy) return;
        setQuotaBusy(true);
        setActionError(null);
        try {
          const result = await apiRequest('/quotas/refresh', { method: 'POST' });
          if (result?.quotas) {
            setState((previous) => previous ? {
              ...previous,
              providers: result.providers ?? previous.providers,
              quotas: result.quotas,
              providersReady: result.providers != null,
              quotaRefreshing: false,
              revision: result.revision ?? previous.revision,
            } : previous);
            setNow(Date.now());
          }
          bumpReload();
        } catch (refreshError) {
          setActionError(refreshError.message ?? String(refreshError));
        } finally {
          setQuotaBusy(false);
        }
      }

      async function handleWorkflowAction(kind) {
        if (!detail || actionBusy) return;
        const targetId = detail.id;
        if (kind === 'cancel') {
          const confirmed = window.confirm('取消当前工作流？已经完成的成员结果会保留；取消后不会自动请求项目总监汇总。');
          if (!confirmed) return;
        }
        if (kind === 'delete') {
          const confirmed = window.confirm(`删除工作流“${detail.title}”的记录？\n\n只会删除工作台里的记录，不会删除工作目录里的文件。`);
          if (!confirmed) return;
        }
        if (kind === 'retry') {
          const message = detail.status === 'success'
            ? `再次运行“${detail.title}”的全部 ${detail.steps.length} 位成员？\n\n这会再次消耗所有成员的额度。`
            : `从头重跑“${detail.title}”的全部 ${detail.steps.length} 位成员？\n\n已经成功的成员也会再次执行并消耗额度。\n如果只想继续未完成的部分，请使用“继续未完成成员 / 从取消处继续”。`;
          if (!window.confirm(message)) return;
        }
        setActionBusy(kind);
        setWorkflowActionError(null);
        let keepBusy = false;
        try {
          if (kind === 'delete') {
            await apiRequest(`/workflows/${encodeURIComponent(targetId)}`, { method: 'DELETE' });
            setState((previous) => previous ? {
              ...previous,
              workflows: previous.workflows.filter((workflow) => workflow.id !== targetId),
            } : previous);
            if (selectedRef.current === targetId) {
              const remaining = workflows.find((workflow) => workflow.id !== targetId) ?? null;
              detailSeq.current += 1;
              if (remaining) {
                applySelected(remaining.id);
                setDetail(null);
                const seq = ++detailSeq.current;
                requestDetail(remaining.id, seq).catch((requestError) => {
                  if (selectedRef.current === remaining.id) setError(requestError.message ?? String(requestError));
                });
              } else {
                applySelected(null);
                setDetail(null);
              }
            }
            bumpReload();
          } else {
            const result = await apiRequest(`/workflows/${encodeURIComponent(targetId)}/${kind}`, { method: 'POST' });
            if (kind === 'cancel') {
              pendingCancelRef.current = targetId;
              keepBusy = true;
            } else if (result?.workflow && selectedRef.current === targetId) {
              // The resume/retry response is the new queued/running state.
              // Apply it before unlocking so old failure buttons cannot be
              // clicked a second time while the follow-up poll is in flight.
              detailSeq.current += 1;
              setDetail(result.workflow);
            }
            bumpReload();
          }
        } catch (actionException) {
          setWorkflowActionError(actionException.message ?? String(actionException));
        } finally {
          if (!keepBusy) setActionBusy(null);
        }
      }

      async function handleReassign(stepIndex, agent) {
        if (!detail || actionBusy) return;
        const targetId = detail.id;
        setActionBusy('resume');
        setWorkflowActionError(null);
        try {
          const result = await apiRequest(`/workflows/${encodeURIComponent(targetId)}/resume`, {
            method: 'POST',
            body: JSON.stringify({ stepOverrides: [{ index: stepIndex, agent }] }),
          });
          if (result?.workflow && selectedRef.current === targetId) {
            detailSeq.current += 1;
            setDetail(result.workflow);
            lastDetailRef.current = { id: targetId, revision: null };
          }
          bumpReload();
        } catch (reassignError) {
          setWorkflowActionError(reassignError.message ?? String(reassignError));
        } finally {
          setActionBusy(null);
        }
      }

      function handleCreated(workflow) {
        setModalOpen(false);
        modalReturnRef.current = null;
        setActionError(null);
        setWorkflowActionError(null);
        applySelected(workflow.id);
        setDetail(workflow);
        bumpReload();
      }

      const workflows = state?.workflows ?? [];
      const selectedSummary = workflows.find((workflow) => workflow.id === selectedId) ?? null;
      return h('div', { className: 'aiwb-page' },
        h('div', {
          className: 'aiwb-scroll',
          inert: modalOpen ? true : undefined,
          'aria-hidden': modalOpen ? 'true' : undefined,
        },
          h('div', { className: 'aiwb-content' },
            h('header', { className: 'aiwb-header' },
              h('div', null,
                h('h1', { className: 'aiwb-title' }, 'AI 工作台'),
                h('p', { className: 'aiwb-subtitle' }, '项目总监在群聊里派工：Codex、Antigravity 和 DSH 子代理各自思考、交付。独立评审互不可见，结果与日志留在工作流里，主对话仍由总监做最终汇总。'),
              ),
              h('div', { className: 'aiwb-header-actions' },
                state ? h('span', { className: 'aiwb-live' }, h('span', { className: 'aiwb-live-dot', 'aria-hidden': true }), '实时更新') : null,
                h('button', {
                  type: 'button',
                  className: 'aiwb-btn aiwb-btn-primary',
                  disabled: !state,
                  onClick: openModal,
                }, '＋ 新建工作流'),
              ),
            ),
            error ? h('div', { className: 'aiwb-alert', role: 'alert' },
              h('span', null, `与 AI 工作台后台的连接出现问题：${error}`),
              h('button', { type: 'button', className: 'aiwb-btn aiwb-btn-sm', onClick: bumpReload }, '重试'),
            ) : null,
            actionError ? h('div', { className: 'aiwb-alert', role: 'alert' }, actionError) : null,
            state
              ? h(React.Fragment, null,
                  h(QuotaSection, {
                    state,
                    now,
                    refreshing: quotaBusy || Boolean(state.quotaRefreshing),
                    onRefresh: refreshQuotas,
                  }),
                  h('div', { className: 'aiwb-workspace-wrap' },
                    h('div', { className: 'aiwb-workspace' },
                    h('aside', { className: 'aiwb-workflow-pane', 'aria-label': '工作流列表' },
                      h('div', { className: 'aiwb-pane-head' },
                        h('span', null, '工作流'),
                        h('span', { className: 'aiwb-pane-count' }, String(workflows.length)),
                      ),
                      workflows.length > 0
                        ? h('div', { className: 'aiwb-wf-list' },
                            workflows.map((workflow) => h(WorkflowItem, {
                              key: workflow.id,
                              workflow,
                              current: workflow.id === selectedId,
                              onSelect: chooseWorkflow,
                            })),
                          )
                        : h('div', { className: 'aiwb-hint', style: { padding: '8px 7px 10px' } }, '还没有记录。在对话里用 /multi-ai 启动，或点右上角手动新建。'),
                    ),
                    h('main', { className: 'aiwb-main' },
                      detail
                        ? h(GroupWorkflowDetail, {
                            key: `${detail.id}:${detail.startedAt ?? 'new'}`,
                            workflow: detail,
                            now,
                            actionBusy,
                            actionError: workflowActionError,
                            onAction: handleWorkflowAction,
                            onReassign: handleReassign,
                          })
                        : selectedSummary
                          ? h('div', { className: 'aiwb-loading' }, h('span', { className: 'aiwb-spinner', 'aria-hidden': true }), '正在打开群聊记录…')
                          : h(EmptyWorkbench, { onNew: openModal }),
                    ),
                    ),
                  ),
                )
              : h('div', { className: 'aiwb-loading' },
                  h('span', { className: 'aiwb-spinner', 'aria-hidden': true }),
                  error ? '正在等待 AI 工作台后台…' : '正在连接工作台…',
                ),
            h('footer', { className: 'aiwb-footer' },
              'AI 工作台 v0.4 · 群聊式工作流，结果和日志保存在本机。默认读取结论摘要，需要时再展开证据与原文；接力只传精简交接。任务继承主对话权限快照；关闭或重载 DSH 会中断正在执行的成员，可从未完成部分继续。',
            ),
          ),
        ),
        modalOpen && state
          ? h(NewWorkflowModal, {
              defaultCwd: state.defaultCwd,
              providers: state.providers,
              providersReady: Boolean(state.providersReady),
              onClose: closeModal,
              onCreated: handleCreated,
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
