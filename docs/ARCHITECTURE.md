# 架构说明

AI 工作台是一个安装在 DSH 当前 profile 里的本地 bundle：Host 侧负责持久化、执行与官方后端编排，Client 侧负责群聊式展示、进度/文件预览与操作。没有独立服务端、数据库、npm 运行依赖或构建步骤。当前包版本 `1.4.0`（2027-01-02 发布），验收环境 DSH `0.4.0-rc.2`。

## 模块

| 文件 | 职责 |
| --- | --- |
| `index.js` | Host 插件入口：注册工作台工具、`multi-ai` 技能、同源 API 路由、DSH 子代理执行器（心跳与范围约束）、**官方后端 runner**（`ctx.subagents` 动态探测与 `startActivation`）、DeepSeek 余额读取和完成回传。 |
| `lib/engine.js` | 工作流状态机：输入校验、排队、并行/接力执行、取消/继续/重跑、结果摘要与交接、四类额度缓存、完成回传；新增步骤数据 `backend/reasoning/subagents/artifacts` 归一化与进度事件存储。 |
| `lib/persistence.js` | 状态文件读写：原子替换、写入前刷新、最近有效备份、损坏隔离、旧版文件备份；`CURRENT_STATE_VERSION = 3`。 |
| `lib/providers.js` | Codex、Antigravity、WorkBuddy CLI 适配：探测、任务执行、额度查询、进程树终止、无 `close` 时有界收尾；Codex 默认经 `codex app-server` 的 `thread/start` + `turn/start` 执行（与桌面端共用 `~/.codex` 会话库，`source: vscode` 使任务出现在原生会话列表），保留 `runCodexExecTask` 作为旧无头通道；Antigravity 默认经官方 ACP stdio（`agy acp --stdio --app-data-dir antigravity`）写入桌面端原生会话库，保留 `runAntigravityStreamTask` 旧 stream-json 通道；WorkBuddy 持久化 transcript 并登记 `workbuddy.db` 会话行；子进程环境清洗、错误脱敏、阶段过滤、内部子代理/思考/文件产出事件归一化。 |
| `lib/workbuddy-ipc.js` | 通过 WorkBuddy 桌面端 WBIPC 只读读取 credits：发现端点、双向 HMAC 握手、验证对端、`http.fetch` 调用与聚合。 |
| `lib/workbuddy-sessions.js` | WorkBuddy 会话原生可见：计算项目目录 slug、校验持久化 transcript（`~/.workbuddy/projects/<slug>/<sessionId>.jsonl`）、只读取账号 uid 并向 `workbuddy.db` 的 `sessions` 表 upsert 单行；失败只返回原因，不影响任务。 |
| `lib/api.js` | 同源 HTTP API：owner 鉴权、工作流 CRUD/控制，以及 artifact `meta/preview/open` 只读文件路由与安全校验。 |
| `client.js` | 浏览器端模块：左侧「AI 工作台」、对话内 turnTail 群聊看板、会话事件重建、轮询与交互；A/B/C 面板、统一云母视觉 token、头像语义、进度/思维链折叠、安全轻量 Markdown、文件预览与子代理卡。 |
| `skills/multi-ai/` | 项目总监操作手册（`SKILL.md` 需 <2400 字符）与按需读取的执行者参考 `REFERENCE.md`。 |
| `assets/previews/` | A/B/C 三套面板真实风格缩略图（480×300 WebP，`client.js` 内联，外观设置展示）。 |
| `docs/design/` | 面板重构设计、Apple 视觉方案探索、官方后端与子代理规格、隔离 profile 共存实测报告。 |

## 一次工作流的生命周期

1. 对话工具 `ai_workbench_create` 读取当前 DSH 会话与权限快照，校验执行者/官方后端可用性和工作目录；浏览器手动创建只能生成无发起会话、使用工作台默认权限的工作流。手动弹窗选择官方成员时不直接创建，而是生成 `/multi-ai ...` 指令供复制到在线对话发起（官方后端要求在线父会话）。
2. `WorkbenchEngine.createWorkflow()` 先持久化新记录；写入失败时回滚内存状态并返回 503，不启动任何执行器。步骤可选 `backend: 'cli' | 'official'`：Codex 默认 `cli`、可选 `official`；Claude Code（`agent: "claude"`）仅 `official`；官方后端拒绝 `model/effort`。
3. 调度器把工作流放入待运行队列，按两类约束启动：全局并发上限（默认 4，可配置 1–8）；同一规范化工作目录上有写入能力的工作流互斥，只读工作流可并行。官方后端步骤按“可写”参与目录互斥；同一工作流内部的独立并行成员不受目录锁限制。
4. 每个成员由 `runStep()` 构建自包含任务并调用对应执行器（Codex app-server / Antigravity CLI / WorkBuddy CLI / DSH 子代理 / 官方 `claude-code` 或 `codex` provider）。`independent` 成员同时开始、互不可见；`relay` 成员按顺序执行，只接收前序成员的 `HANDOFF`（或显式标注的回退摘要），总量硬上限 6000 字，分隔符每轮随机。
5. 每个步骤的启动、日志、结果、摘要、交接、Token 用量、思考、内部子代理、文件产出、失败尝试均写入状态文件。失败重试/改派保留最近 3 次尝试。
6. 工作流进入终态后释放调度名额；成功或失败会尝试把结果回传发起对话。取消不自动回传，但可手动请求；手动工作流不自动回传。

## 持久化、数据模型与事件存储

- 状态位置：`%DSH_HOME%/ai-workbench/state.json`（未设置 `DSH_HOME` 时为 `%USERPROFILE%/.dsh/ai-workbench/state.json`）。格式保持 **v3**，本轮只增加可选字段，旧步骤读取时归一化为兼容默认值。
- 步骤新增字段：
  - `step.backend`：`{ id, agent, provider?, tool?, streaming, capabilities: { reasoning, toolActivity, usage, subagents, artifacts }, startedAt? }`。旧步骤归一化为 `id: 'legacy'`、能力多为 `unknown`；官方后端为 `*-official`、`streaming: false`，能力均为 `none`/`false`。
  - `step.reasoning[]`：仅 provider 真正提供的思考摘要/文本（单条裁剪，step 上限 160 条 / 64 KiB，超限先截断再淘汰旧条目）。
  - `step.subagents[]`：内部子代理外壳（`id/parentId/source/nativeId/name/role/promptPreview/status/startedAt/endedAt/lastActivityAt/durationMs/tool/detail`），step 上限 64 条 / 32 KiB；`promptPreview` 脱敏裁剪；`detail.uri` 仅服务端保存，不作为客户端路径参数。状态只在协议明确终态时标 `completed`，否则 `unknown`。
  - `step.artifacts[]`：文件产出索引（`id/path/action/status/source/firstSeenAt/lastSeenAt/bytes/mtimeMs/exists/kind`），路径规范化并拒绝绝对路径/越界/危险段，step 上限 300 条 / 24 KiB；`id` 为步骤内稳定哈希，不暴露文件名。
- 事件输入：兼容旧 `{kind, text}` 与 `v:1`/`step/*` 信封；`onEvent` 统一脱敏裁剪后写 `step.logs`（最多 180 条 × 800 字符）并分派到 reasoning/subagent/artifact 记录。Codex 阶段过滤：`final_answer > partial_answer > 无阶段旧版`，`commentary` 仅进度提示、绝不作为最终答复；`sub_agent_activity.completed` 不单独判定 Codex 子代理完成。
- 写入：序列化到同目录临时文件 → `flush` → 原子重命名覆盖；Windows 短暂锁定会重试，最后才退回直接复制。
- 备份：`state.json.bak` 保留最近一次有效主文件；写入失败时保留原主文件与 `.bak`，并记录 `storage` 状态供 UI/工具提示。
- 损坏：主文件不可解析时先复制为 `state.json.corrupt-<时间>`，再尝试 `.bak`；两者都不可用时以空状态启动但保留损坏副本并提示。
- 迁移：读 v1/v2 时先备份为 `state.json.v2-<时间>.backup.json` 再写 v3；旧字段归一化保持不变。
- 启动恢复：`queued`/`running` 记录改为明确的失败/跳过并允许继续；终态仍 `delivery=pending` 的遗留回传改为可重试 `failed`。未终态子代理恢复时保持原状/`unknown`，不置 `completed`。
- 卸载保护：`dispose()` 后实例不再更新内存状态或写盘；进行中的步骤晚到结果被丢弃。
- 写入失败策略：创建、继续、重跑首次保存失败拒绝启动；运行中保存失败按指数退避重试并暴露在 `storage` 状态。

## 取消与进程生命周期

- 取消排队中工作流：从队列移除并立即标记 `cancelled`。
- 取消运行中工作流：中止 `AbortController`，终止已知子进程树；`cancelRequestedAt` 供 UI 显示“正在取消”。官方后端取消时调用 `activation.dispose()`（发布前由 signal 中止，发布后精确取消该次 activation，至少清理一次）。Codex 取消/超时会先发 `turn/interrupt` 给 app-server，短暂等待后结束进程树并让原生会话记录为中断；Codex / Antigravity 在进程未发出 `close` 时仍在限定时间后结束 Promise。
- Windows 使用同步 `taskkill /T /F` 清理进程树后再兜底终止父进程；POSIX 子进程在独立进程组中启动，先发 `SIGTERM`，超时后 `SIGKILL`。
- 外部 CLI 由 `sanitizeChildEnv(provider)` 清洗无关凭据环境变量，仅保留对应 provider 原生认证变量；WorkBuddy 额外剔除会话文件描述符类变量。
- 错误与安全诊断：`redactSecrets`/`redactProgress` 脱敏凭据样式文本；CLI 错误只映射为安全类别与 OS 码，减少 raw stderr 曝光。

## 官方后端 runner

- 依赖注入：`index.js` 的 `inject = ['webServer', 'tools', 'skills', 'subagents']`；通过 `ctx.subagents.getProvider(name)` 动态探测（无 `listProviders`），并订阅 `subagent/provider-added` / `provider-removed` 刷新。默认 provider 名 `codex` 与 `claude-code`，对应工具名 `subagent_codex` / `subagent_claude_code`。
- 可用性：`GET /ai-workbench/api/state` 的 `backends.official.{codex,claudeCode}` 暴露 `{ available, providerName, toolName, requiresParent: true, inheritsPermission: false, reason, hint }`。包缺失时 `available=false, reason="not-enabled"` 并给出启用提示；**零硬依赖、不回落本地 CLI**。`available=true` 仅表示 provider 已注册，不代表认证/执行可用。
- 执行：`installOfficialRunner` 用 `ctx.get('agents').get(workflow.originSessionId)` 取同一个在线父 Agent（离线或手动工作流直接失败并提示），调用 `ctx.subagents.startActivation({ provider, parent, prompt, cwd, signal, delivery: 'caller', label })`，不传 `childId/name/agentPreset`。只接受 `stopReason === 'completed'` 且文本非空为成功；其它情况保留部分文本并失败，安全诊断脱敏后截断展示。`NO_PROVIDER/PROVIDER_CHANGED/UNAUTHORIZED/UNSUPPORTED_CAPABILITY` 等映射为安全文案，不暴露原始错误。
- 限制：官方后端每次新建进程/线程，不支持续接/恢复；只返回最终文本或安全诊断，`usage = null`、`reasoning = []`、`subagents = []`、`artifacts = []`；权限由官方 provider 插件 `permissionMode` 决定（Codex 默认 `never`，Claude 默认 `dontAsk`），不继承工作台权限快照；与本地 Codex CLI 是不同路径、各自消耗额度。官方包自带载荷（如 Codex `@openai/codex@0.153.4`）与宿主 CLI 版本不一定相同。
- 与官方工具共存：工作台工具仍为 `ai_workbench_*`，官方工具为 `subagent_codex` / `subagent_claude_code`；两者可同 profile 共存，名称不冲突。工作台定位是编排与审计层；官方工具适合单次委派/只要最终答案。工作台引擎直接走 `ctx.subagents`，不受聊天工具预设是否暴露官方工具的限制。

## 权限边界

- 创建、继续、重跑时快照主对话的有效权限（`sandbox` + `approval`）。Codex 映射为 `thread/start` 的 `sandbox` 与 `approvalPolicy`（`approval: never` → `never`，其余 → `on-request`）；工作台无交互审批界面，`on-request` 时收到的命令/文件/权限/用户输入/MCP 交互/动态工具请求一律自动拒绝或返回空答案（fail-closed），保持与旧 `codex exec` 无头路径相同的安全语义；Antigravity 仅在继承“完全访问 + 不询问”时传 `--dangerously-skip-permissions`，受限时用 `--sandbox`；WorkBuddy 同样只在完全访问 + 不询问时传 `--dangerously-skip-permissions`，受限时只用 `plan`/`acceptEdits`；DSH 子代理走 DSH 原生委托权限，审批固定拒绝提权；官方后端不继承该快照，权限由官方插件配置决定。
- 对话工具只允许顶层项目总监调用：失败关闭——调用者缺失、子代理身份查询失败或 `subagents` 服务不可用时都拒绝；工作流读取/控制还要求 `originSessionId` 精确等于当前会话。
- 浏览器 API 强制 `peer.principal.kind === 'owner'`；创建接口剥离客户端提交的 `originSessionId` 与 `permission`，防止伪造来源。

## API 与只读文件预览

- 前缀 `/ai-workbench/api`，所有路由先做 owner 校验，非 owner 403；响应统一安全头（`Cache-Control: no-store`、`X-Content-Type-Options: nosniff`、`Content-Security-Policy: default-src 'none'; sandbox`、`Cross-Origin-Resource-Policy: same-origin`）。
- 现有路由：`GET /state`、`GET /workflows/:id`、`POST /workflows`、`POST /workflows/:id/{cancel,resume,retry,deliver}`、`DELETE /workflows/:id`、`POST /quotas/refresh`。
- 新增文件路由（同源校验；只接受服务端 `(workflowId, stepId, artifactId)` 索引，不接受客户端路径或额外查询参数/请求体）：
  - `GET /workflows/:workflowId/steps/:stepId/artifacts/:artifactId/meta`
  - `GET /workflows/:workflowId/steps/:stepId/artifacts/:artifactId/preview?offset=0&limit=65536`
  - `POST /workflows/:workflowId/steps/:stepId/artifacts/:artifactId/open`
- 路径安全：`realpath(workflow.cwd)` 为根，逐段 `lstat` 拒绝符号链接/目录联接、绝对路径、`..`、NUL 与非普通文件；打开时使用 `O_RDONLY | O_NOFOLLOW` 并校验 dev/ino 未被替换；`OpenDefault` 在 Windows 仅通过固定 PowerShell `.NET ProcessStartInfo` 以环境变量传入路径，POSIX 使用 `open`/`xdg-open`，并拒绝可执行文件、脚本、快捷方式与可执行位文件。错误响应不回显绝对路径。
- 预览：单次最多 64 KiB（`limit` 上限 64 KiB），总预览上限 256 KiB，超出返回 `truncated`/`nextOffset`；按 UTF-8 字符边界分页；含 NUL/非法 UTF-8/控制字符过多判定为二进制，仅返回元数据并以 415 拒绝文本预览。**不提供 diff、download 或图片内联预览。**
- 不提供任意文件读接口；只有 `step.artifacts` 收录的文件可访问，跨工作流/跨步骤/未索引返回 404。

## Client 渲染

- 页面通过 `main` key `ai-workbench` 注册；左侧入口通过 `sidebar.panellist`；对话内看板通过 `conversation.chat.turnTail` 与自定义 Conversation 事件定义重建。三者都属于 DSH 原生槽位，不替换应用根节点、不读写其他插件 DOM。
- 只从浏览器模块表加载 `react`，不静态导入 Harness Client 包，也没有外部字体、图片或 CDN；界面图标、平台标识与 Claude 图标是内联 SVG，WorkBuddy 平台图标以 PNG data URI 内联，虚拟形象头像以 192×192 WebP data URI 内联，三张面板缩略图以 480×300 WebP data URI 内联。

### 三套面板风格与云母视觉 token

三套面板在「外观设置」中通过 `panelStyleStore` / `usePanelStyle()` + `localStorage['aiwb.panelStyle']` 实时切换（默认 `precision`，存储失败退回内存并提示），同步写入 `.aiwb-page[data-panel-style]` 与 `.aiwb-board[data-panel-style]`。外观设置缩略图使用 `PANEL_STYLE_PREVIEWS`（`assets/previews/style-{a-precision,b-mission,c-editorial}.webp` 内联）。

- 统一视觉语言（方案一「云母浮岛」）：`.aiwb-page` / `.aiwb-board` 定义同心圆角阶梯 `--aiwb-r-window/island/card/inner/control/chip`（20/18/14/10/8/6px）、`--aiwb-hairline` 发丝边、`--aiwb-rim` 顶部内高光、`--aiwb-shadow-island/card/popover/thumb` 柔和分层阴影、`--aiwb-ease` 缓动与 `--aiwb-font-sans/mono`。A/B/C 共用这些 token 与通用组件样式，同时各自保留布局结构、调色板与主题色人格。
- **方案 A（`precision` · 静默精工台，默认）**：双栏浮岛壳层（`aiwb-list-pane` + `aiwb-main`）、52px 顶栏、紧凑额度区；Apple 系统蓝（浅 `#0071E3` / 深 `#0A84FF`），列表与主区独立滚动，≤900px 单栏切换。
- **方案 B（`mission` · 智核指挥舱）**：冷白／深碳三栏驾驶舱：左任务栏 + 底部 `MissionQuotaDock` 额度坞；中央 `MissionStage` 拓扑/并排对比/时间流；右侧 `MissionInspector`。901–1279px 检查器转抽屉；≤900px（含 390px）退化为「任务 / 执行 / 额度」底部三标签栏；浅色强调色 `#036894`，深色 `#38BDF8`。
- **方案 C（`editorial` · 编辑部画布）**：暖纸浅色／暖焦炭深色研报画布：48px 顶栏 + 额度胶囊浮层 + 可收合目录侧栏 + 居中 860px 无框长文流；暖琥珀主色（浅 `#A14607` / 深 `#E59A46`），≤1023px 侧栏转滑出抽屉。
- 调色板共 **6 套 × 29 token**（A/B/C × 浅/深，包含新增 `claude` 身份色与 3 个官方标识色）；`npm run check` 逐项比对全部调色板、拒绝区块外原始颜色/外部资源/低于 11px 字号，并校验对比度测试。`prefers-reduced-motion` 关闭动画、过渡与平滑跳转。

### 头像语义

- 头像实体：`director`（项目总监）、`dsh`（DSH 子代理）、`codex`、`antigravity`、`claude`、`workbuddy`。`AgentMark` 统一渲染：
  - **官方模式（默认）**：项目总监与 DSH 子代理共用 DeepSeek 官方鲸鱼标识，DSH 子代理在左下角加「子」徽标（`.aiwb-avatar-badge`，容器 `overflow: visible`）；Codex / Antigravity 使用各自官方图标；Claude Code 使用内联平台风格 SVG（`aiwb-logo-claude`）；WorkBuddy 使用内联 PNG 平台图标。
  - **虚拟形象模式**：项目总监 = 鲸鱼娘 `deepseek_anime_avatar.webp`（无角标）；DSH 子代理 = Q 版鲸鱼娘 `deepseek_chibi_avatar.webp`（无角标）；Codex = 白龙娘 `chatgpt_anime_avatar.webp`；Antigravity = 星芒 Gemini 娘 `gemini_anime_avatar.webp`；WorkBuddy 与 Claude Code 无虚拟形象，仍用平台图标。
- 外观偏好写入 `localStorage['aiwb.avatarMode']` / `['aiwb.panelStyle']`，通过模块内 store + 订阅广播同步工作台、弹窗与内联看板；不进入工作流状态、不参与回传、不发往模型。加载失败回退官方标识（DSH 回退时仍显示「子」徽标与提示）。
- 许可、来源与署名集中在 `THIRD_PARTY_NOTICES.md` 与 `assets/avatars/README.md`；虚拟形象为社区画师二创（不适用 MIT），不加载远程资源；`npm run check` 校验四个 WebP、三张预览图、WorkBuddy 图标与来源说明存在且内联一致。

### 进度、成果、文件与子代理 UI

- 运行中成员卡默认折叠，状态条显示最近活动/日志摘要；点击「查看进度」展开详情，`stepProgress()` 合并 `step.logs`、`step.reasoning`（思考/摘要）与 `step.subagents` 事件，按时间倒序去重展示；并按 `step.backend.capabilities` 给出诚实说明（官方后端仅最终答复、DSH 仅心跳、仅 token 计数不显示思考文本、Codex 子代理状态仅外壳等）。
- 成果区：产出说明摘要（`digest || output` 截断 200 字）与「成果」分页中的安全轻量 Markdown（`ResultMarkdown` 仅文本节点，支持标题、列表、代码围栏、行内代码/加粗，不渲染 HTML/链接/图片），长内容可复制。
- 文件产出：`Artifacts` 列表展示动作与报告状态，点击打开原生 `<dialog>` 只读预览（`/preview?offset=&limit=32768` 分页、截断提示、二进制/读取失败提示、返回按钮焦点回流），并提供「用系统默认应用打开」（`POST .../open`，403/404 时禁用）。
- 子代理卡：`ChildAgents` 显示内部子代理外壳（名称/角色、状态、耗时、任务提示预览）；Codex 显示 `starting/running` 并在 `agentsStates` 给出终态时更新（否则父任务结束显示未知），Antigravity 通过 ACP `tool_call` 显示名称/角色/提示预览/状态/耗时（旧 stream-json 的 ACTIVE/DONE 继续支持），DSH/官方后端不显示内部过程。WorkBuddy/官方后端无子代理数据时不显示空区块或错误断言。
- 对话内联看板按 `ai-workbench-created` 自定义事件从 `已开始「标题」（wf-…）` 或任意 `wf-…` 标识重建，支持完整历史、结果窗口与 PTC 嵌套调用。

### 额度/余额视图与内联看板

- 折叠态 `QuotaSummaryChip` 使用 26px 百分比圆环、窗口短标签与本地重置时间；展开后四张明细卡排成两列（窄屏单列），显示进度条、预计重置日期与倒计时；极低额度映射危险色。Antigravity 在 providers、缓存归一化、工具报告与 Client 四层过滤 `Claude and GPT models`，只保留 Gemini Models。
- WorkBuddy 摘要显示剩余/总量 credits 与百分比进度条，展开显示套餐、积分构成、刷新时间与“本地模型不扣 credits”说明；DeepSeek 分列充值余额与赠金，不伪造百分比或重置时间；读取失败、未登录时显示明确错误并保留可用旧数据。
- WorkBuddy 执行默认本地模型（读取 `models.json` 的 id/名称，不读取 Key 值），云端模型改用独立 `~/.codebuddy` 配置；`stream-json` 解析为活动日志、成果与 Token。任务不再传 `--no-session-persistence`，改为生成/指定 `--session-id` 使内置 CLI 持久化 transcript，结束后在 `workbuddy.db` 登记会话行（标题取自工作流标题/任务首行），桌面端原生历史即可列出并通过 `workbuddy://chat/<id>` 打开；云端模型 transcript 位于 `~/.codebuddy`，不进入桌面历史。
- 对话内联看板通过 `conversation.chat.turnTail` 的 `ChatTurnTail` 与 `aiWorkbenchTurnDefinition` 重建；`workflowIdsFromContent` 提取成功创建结果中的 `wf-…` 标识，`looksLikeCreateReport` 兼容 `已开始「` 前缀。

### DSH 子代理的边界

- `installDshRunner` 使用 DSH 原生 `ctx.subagents.startActivation({ provider:'spawn', delivery:'caller' })`；只允许对话发起工作流，审批由 DSH 固定拒绝提权。
- 运行期间每 15 秒通过 `onEvent` 写心跳；派工提示限制范围、优先最少文件与可核验结论；推送给 UI 的 DSH 能力为 `FINAL_ONLY`（无思考/工具/用量/子代理/产出明细），因此只显示心跳与开始/结束，不伪造内部步骤。
- 超时与取消仍会 dispose activation 并中止步骤。

## 测试

`test/` 使用 Node 内置测试运行器，不依赖外部服务；当前 **125 项测试**覆盖状态机、原子持久化、迁移与恢复、并发排队、取消竞速、CLI 结果判定、进程超时收尾、环境变量清洗、错误脱敏、Codex app-server 会话握手/审批拒绝/阶段过滤/中断、Antigravity ACP 会话与权限、WorkBuddy 会话持久化登记、内部子代理与 artifact 事件、artifact API 路径/符号链接/权限/分页/二进制与 open 安全校验、官方后端动态探测/不回落/权限不继承/取消清理/脱敏诊断、API owner 边界、界面事件重建、6 套 29-token 调色板与 WCAG 对比度、头像语义与六角色预览、进度/文件/外观 UI、额度圆环/进度条/重置时间、Antigravity Claude/GPT 过滤、WorkBuddy credits 与 DeepSeek 余额、WBIPC 握手与拒绝对端、DSH 心跳与范围约束。真实后端/隔离 profile 共存实测及限制见仓库 README 验收记录与 `docs/design/official-provider-coexist-test.md`。
