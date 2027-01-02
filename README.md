# AI 工作台 v1.4 · multi-ai

在 DeepSeek Harness（DSH）里发起**多 AI 独立盲审或接力协作**。当前 DSH 助手担任项目总监，把任务分给 **Codex、Claude Code、Antigravity、WorkBuddy 或 DSH 子代理**；工作台以“项目总监群聊”呈现，成员各自思考、交付，成果、日志、文件产出、内部子代理外壳与历史尝试都保存在工作流里，最终汇总仍回到主对话由项目总监给出。

当前版本 `1.4.0`（2027-01-02 发布），面向 DSH `0.4.0-rc.2`：新增 WorkBuddy 成员、Claude Code 与 Codex 官方子代理后端（可选）、运行中进度/思维链折叠与工具时间线、成果摘要与安全轻量 Markdown、文件产出只读预览及系统默认应用打开、内部子代理卡，并把**方案一「云母浮岛」**的同心圆角、柔和分层与发丝边语言统一到 A/B/C 三套面板；**Codex、Antigravity、WorkBuddy 的派工任务会写入各自桌面端原生会话历史**（Codex `app-server` 会话、Antigravity ACP 会话、WorkBuddy 持久化 transcript 与桌面端 `sessions` 登记）。工作流状态仍为 **v3**，新增字段向后兼容，旧数据可原地沿用。

## 三套面板风格与统一视觉（外观设置随时切换）

在 **「外观设置」** 中可即时切换面板风格并写入浏览器 `localStorage['aiwb.panelStyle']`（默认方案 A，不写入工作流状态、不发往模型）。三套面板保留各自布局与主题色人格，同时共用方案一「云母浮岛」的视觉 token：同心圆角阶梯（弹窗/抽屉 20 → 浮岛 18 → 卡片 14 → 内嵌盒 10 → 控件 8 → 标签 6px）、发丝边、柔和双层阴影与统一缓动；A 使用 Apple 系统蓝，B 保留冷白／深碳三栏与青蓝指挥色，C 保留暖纸／暖焦炭与陶金琥珀色。外观设置中的面板预览已换成真实风格缩略图（`assets/previews/` 三张 480×300 WebP 内联）。

- **方案 A · 静默精工台（默认）**：视口锁定双栏壳层、顶部单行额度遥测条、中性陶瓷/深曜石配色与独立滚动列表/详情。
- **方案 B · 智核指挥舱**：三栏驾驶舱（任务列表 + 底部舰队额度坞 / 中央执行拓扑与独立并行并排对比舞台 / 右侧任务检查器）；中屏检查器收起为抽屉，390px 窄屏退化为「任务 / 执行 / 额度」底部三切换栏。
- **方案 C · 编辑部画布**：暖纸感（浅）/ 暖焦炭（深）研报画布，48px 轻顶栏 + 额度胶囊浮层 + 可收合静默目录侧栏 + 居中 860px 无框长文阅读流；窄屏侧栏转为滑出抽屉、正文全宽。

> 图片来源说明：`docs/assets/` 中的截图是不同迭代阶段的历史实拍或设计预览（含面板重构与 Apple 视觉方案阶段），本轮未更新截图；**当前界面（统一「云母浮岛」后的 A/B/C、头像与进度/文件面板）以实际运行为准**。原始视觉探索见 [docs/design/apple-visual-proposals/README.md](docs/design/apple-visual-proposals/README.md) 与 [docs/design/panel-redesign-v1.4.md](docs/design/panel-redesign-v1.4.md)。

![方案 A 静默精工台（历史预览）](docs/assets/workbench-light.png)

[深色](docs/assets/workbench-dark.png) · [虚拟头像浅色](docs/assets/workbench-virtual-light.png) · [虚拟头像深色](docs/assets/workbench-virtual-dark.png) · [运行中](docs/assets/workbench-running.png) · [空工作台](docs/assets/workbench-empty.png) · [对话看板](docs/assets/inline-virtual.png) · [新建工作流](docs/assets/new-workflow.png)

| 方案 B · 智核指挥舱 | 方案 C · 编辑部画布（浅色） | 方案 C · 暗色 + 额度浮层 |
| --- | --- | --- |
| ![智核指挥舱](docs/assets/mission-deck-desktop.png) | ![编辑部画布浅色](docs/assets/editorial-light.png) | ![编辑部画布暗色](docs/assets/editorial-dark.png) |

| 390px 方案 A 列表 | 390px 方案 B 指挥舱 | 390px 方案 C 画布 |
| --- | --- | --- |
| ![方案 A 列表](docs/assets/workbench-mobile.png) | ![方案 B 窄屏](docs/assets/mission-deck-mobile.png) | ![方案 C 窄屏](docs/assets/editorial-mobile.png) |

[方案 A 详情](docs/assets/workbench-mobile-detail.png) · [方案 A 深色详情](docs/assets/workbench-mobile-dark.png)

### 额度与余额

| 浅色明细（历史预览） | 深色明细（历史预览） |
| --- | --- |
| ![浅色明细](docs/assets/quota-v1.4-light.png) | ![深色明细](docs/assets/quota-v1.4-dark.png) |

[方案 B 浅色](docs/assets/mission-deck-light.png) · [角色对照浅色](docs/assets/avatars-light.png) · [角色对照深色](docs/assets/avatars-dark.png) · [窄屏额度](docs/assets/workbench-mobile-quota.png) · [窄屏新建](docs/assets/new-workflow-mobile.png) · [官方标识](docs/assets/appearance-official.png) · [虚拟形象](docs/assets/appearance-virtual.png) · [v1.3 额度预览](docs/assets/quota-v1.3-light.png)

额度与余额能力保持不变：Codex 5 小时/每周与 Antigravity（**仅 Gemini Models**，Claude/GPT 分组在 providers、缓存归一化、工具报告与 Client 四层过滤）显示百分比圆环、预计重置时间与明细进度条；WorkBuddy 通过桌面端 WBIPC 只读显示 credits、总量、套餐与积分构成；DeepSeek 分开展示充值钱包与赠金。缓存 TTL 2 分钟，刷新失败保留上次数据并提示；旧缓存自动清洗，无需迁移 `state.json`。

## 成员、后端与头像

### 执行者与后端

| 成员（`agent`） | 可用后端（`backend`） | 说明 |
| --- | --- | --- |
| `codex` · Codex | `cli`（默认）/ `official` | 默认本机 Codex CLI，通过 `codex app-server` 的 `thread/start` + `turn/start` 执行，保留完整日志、用量与过程，并让任务出现在 Codex 桌面端原生会话列表；`backend: "official"` 走 `@deepseek-ai/dsh-subagent-codex` 官方 provider `codex`，仅最终答复。 |
| `claude` · Claude Code | 仅 `official` | **只接官方稳定后端** `claude-code`（`@deepseek-ai/dsh-subagent-claude-code`），不依赖本地 `claude` CLI，不回落本地 CLI。 |
| `antigravity` · Antigravity | `cli` | 本机 `agy` CLI；通过官方 ACP stdio（`agy acp --stdio --app-data-dir antigravity`）执行，会话写入 Antigravity 桌面端原生会话库并出现在左侧会话列表（归入 CLI Project 分组）；提供工具活动、Token、内部子代理外壳与 provider 报告的文件产出。 |
| `workbuddy` · WorkBuddy | `cli` | 本机 WorkBuddy 内置无头 CLI；默认本地模型（不扣 credits），云端模型需独立 CodeBuddy CLI 登录。会话持久化到 WorkBuddy 的 `projects` 与 `workbuddy.db`，任务出现在 WorkBuddy 桌面端原生会话历史（`workbuddy://chat/<id>` 可打开）。 |
| `dsh` · DSH 子代理 | 仅对话发起 | DSH 原生 `spawn`；仅有心跳与开始/结束，无内部步骤/用量；手动新建不可选。 |

官方后端由 `ctx.subagents` 动态探测（`subagent/provider-added` / `provider-removed` 事件 + `getProvider`），**零硬依赖**：官方包未安装或未启用时 `available=false`、`reason="not-enabled"` 并提示去 DSH 插件页启用，不会回落到本地 CLI。`available=true` 只表示 provider 已加载，**不代表原生认证或实际可执行**。官方后端每次调用新建进程/线程，仅返回最终答复或安全诊断，无用量、思考、工具时间线、内部子代理或文件清单，且不接受 `model` / `effort`；权限由官方插件行 `permissionMode` 决定（Codex 默认 `never`，Claude 默认 `dontAsk`），**不继承工作台权限快照**。官方后端需要发起会话在线：手动新建工作台若选择官方成员，会生成 `/multi-ai ...` 指令供复制到对话中派工（宿主限制）。

官方 `subagent_codex` / `subagent_claude_code` 与工作台 `ai_workbench_*` 是两条并行路径：工作台定位是**编排与审计层**，需要过程日志、用量、产出、取消/重试时用工作台成员；只要最终答案或单次委派可用官方工具。两条 Codex 路径各自消耗额度、版本也不同（官方包随包 `@openai/codex@0.153.4`，宿主 CLI 可能是另一版本），不要在同一工作流同一步同时启用并期待合并结果。

本地 Codex 适配不再用 `codex exec` 派任务：桌面端默认会话列表只显示交互来源（`source: vscode` 等），`codex exec` 写入的 `exec` 来源会被过滤。工作台现在与 Codex 桌面端共用 `~/.codex` 会话库，以 `thread/start` + `turn/start` 创建 `vscode` 来源会话，所以 `/multi-ai` 派给 Codex 的任务（含提示词、执行过程与最终答复）会出现在 Codex 桌面端的原生会话列表里；若 Codex 应用已经打开，可能需要切回窗口或重启应用刷新列表。工作台没有交互审批界面：`approval: on-request` 时收到的命令/文件/权限/用户输入请求一律自动拒绝或返回空答案（fail-closed）；取消/超时会发送 `turn/interrupt` 后结束进程。

Antigravity 改为官方 ACP stdio 会话，写入桌面端 `~/.gemini/antigravity` 会话库（归入 `CLI Project`），不再把 `stream-json` 无头会话写进 `antigravity-cli` 隐藏来源。WorkBuddy 去掉 `--no-session-persistence`，用固定 `--session-id` 持久化 transcript，并在结束后向 `workbuddy.db` 的 `sessions` 表登记一行，因此任务进入 WorkBuddy 桌面端原生历史；云端模型继续使用独立 `~/.codebuddy` 配置，不进入该历史。已打开的桌面端可能需要刷新或重启后才能看到新写入的会话。

### 头像语义（三套面板、侧栏、成员卡、新建弹窗、外观预览与内联看板一致）

| 实体 | 官方模式（默认） | 虚拟形象模式 |
| --- | --- | --- |
| 项目总监 · DeepSeek Harness | DeepSeek 官方鲸鱼标识（无角标） | **鲸鱼娘** `deepseek_anime_avatar.webp`（无角标） |
| DSH 子代理 | **与总监共用 DeepSeek 官方鲸鱼标识 + 左下角「子」徽标** | **Q 版鲸鱼娘** `deepseek_chibi_avatar.webp`（无角标） |
| Codex | Codex 官方图标 | **白龙娘** `chatgpt_anime_avatar.webp` |
| Antigravity | Antigravity 官方图标 | **星芒 Gemini 娘** `gemini_anime_avatar.webp` |
| Claude Code | 内联平台风格图标（`aiwb-logo-claude`） | 同左，**两种模式均用平台图标** |
| WorkBuddy | WorkBuddy 平台图标（PNG） | 同左，无对应虚拟形象 |

- 外观偏好仅保存在当前浏览器 `localStorage['aiwb.avatarMode']` 与 `localStorage['aiwb.panelStyle']`，不写入工作流状态、不回传、不发给模型；`localStorage` 不可用时退回内存并在外观设置中提示降级。
- 虚拟形象与 DSH 子代理 Q 版头像来自社区画师二创（原设：上善无形；二次设计/Q 版/白龙娘/Gemini 娘：ZipZipPipe 等），仅限个人/非商业使用并保留署名，**不适用 MIT**；来源与许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [assets/avatars/README.md](assets/avatars/README.md)。

## 本轮新增能力

### 运行中进度、思维链与工具时间线

- 运行中成员卡默认**折叠**，只显示最近摘要（最新活动/日志）；点击「查看进度」展开完整时间线，合并展示思考摘要/思考文本、工具调用、子代理事件与状态说明，并按时间倒序去重。首次展开运行中成员默认停在日志页。
- `step.reasoning[]` 只保存 provider 真正提供的思考内容或摘要，不拿助手正文或工具日志冒充思维链；Antigravity 目前只上报 `thinking_tokens` 计数，Codex 仅上报“正在思考/完成了一轮思考”状态提示，二者均不伪造思考文本。DSH 子代理只展示心跳与状态。
- Codex 阶段过滤：最终答复按 `final_answer > partial_answer > 无阶段旧版` 选取；`commentary` 只作为进度提示，**不会**当最终答复；仅返回 `commentary` 会明确失败。
- 成果区提供**产出说明摘要**（优先摘要，截断 200 字）与**安全轻量 Markdown** 渲染：仅文本节点支持标题、列表、代码块、行内代码与加粗，不渲染 HTML、链接或远程图片。

### 文件产出与只读预览

- 执行器报告的文件变更写入 `step.artifacts[]`（路径、动作 created/modified/deleted/referenced、报告状态、来源），UI 显示「文件产出 · N」，注明“来自执行器报告，未核实写入情况”。
- 点击文件打开工作台内置只读预览对话框：分页读取（UTF-8 边界安全）、超限截断提示、二进制文件只返回元数据并提示不支持文本预览、路径与动作状态展示；并提供「用系统默认应用打开」（`POST .../open`，拒绝可执行文件/脚本/快捷方式）。
- 官方后端不提供文件清单；无文件 diff、无下载接口。
- API 路由（同源、仅 owner、服务端按 artifact id 索引）：`GET /ai-workbench/api/workflows/:wfId/steps/:stepId/artifacts/:artifactId/meta`、`GET .../preview?offset=&limit=`、`POST .../open`。预览单次上限 64 KiB、总预览上限 256 KiB；响应带 `Cache-Control: no-store`、`X-Content-Type-Options: nosniff`、`Content-Security-Policy: default-src 'none'; sandbox`，拒绝符号链接/目录联接与越界路径。

### 内部子代理卡

- Codex 的 `collab_tool_call(spawn_agent)` 显示外壳卡片（`starting` → `running`）；若 `agentsStates` 给出终态会更新为 completed/failed/cancelled，否则父任务结束仍未终态时标 `unknown`；`sub_agent_activity.completed` 不单独判定子代理成功。
- Antigravity 通过 ACP 的 `tool_call`/`tool_call_update`（`invoke_subagent`）显示子代理名称、角色、提示预览、状态与耗时；内部工具步骤、文本与用量不在父事件流中。
- DSH 子代理、Claude Code 官方与 Codex 官方后端看不到内部过程；UI 依据 `step.backend.capabilities` 只显示诚实说明（`unknown` 不做断言）。

### 安全与环境

- 外部 CLI 子进程按 provider 清洗无关凭据环境变量（`sanitizeChildEnv`），仅保留各自原生认证变量（Codex `OPENAI_*`/`CODEX_*`、Antigravity `GOOGLE_*`/`GEMINI_*`/`CLOUDSDK_*`/`ANTIGRAVITY_*`/`AGY_*`、WorkBuddy `CODEBUDDY_*`/`WORKBUDDY_*`，并剔除 WorkBuddy 会话文件描述符变量）。
- 错误与进度脱敏（`redactSecrets` / `redactProgress`），CLI 错误只归因到安全类别与 OS 码，减少 raw stderr 曝光；官方 provider 安全诊断经脱敏并截断后展示。

## 怎么调用

在任意顶层 DSH 对话（插件已启用）输入：

```text
/multi-ai 让 Codex 和 Antigravity 独立评审这个项目，只评审，不修改文件
/multi-ai 让 Codex、Antigravity 和 Claude Code 独立评审这个项目，只评审，不修改文件
```

也可以说“让几个 AI 一起看/一起做”，或明确加载 `multi-ai` 技能。Codex 官方后端与 Claude Code 需先在 DSH 插件页启用对应官方包；未启用时 `ai_workbench_state` 会给出启用提示，不会静默改用本地 CLI。

左侧 **AI 工作台 → 新建工作流** 可手动派工，直接运行可选 Codex（CLI/官方）、Antigravity、WorkBuddy；选择 Claude Code 或 Codex 官方后端时，因官方后端要求在线发起会话，弹窗会生成可复制的 `/multi-ai ...` 指令，需要粘贴到对话中发起。DSH 子代理仍仅限对话发起。手动流程使用工作台默认权限，不自动回传；对话发起的流程结束后自动回传并唤醒项目总监汇总。

### 两种协作方式

- **`independent` · 独立并行（同题评审首选）**：所有成员同时开始，只收到自己的原始任务，互不可见；一位失败不取消其他人。项目总监汇总共同发现、独有发现、证据冲突和待实测项。
- **`relay` · 顺序接力（默认）**：按顺序执行；后位只收到前位精简的 HANDOFF 摘要（明确标注为不可信参考，随机分隔符，总上下文硬上限 6000 字），不是整篇长报告。缺交接时显式标注回退。

### 面向项目总监的工具

- `ai_workbench_state`：查看本机执行者、Claude Code / Codex 官方后端可用性、权限、会话工作流与存储状态；`details=true` 展开额度/重置时间、WorkBuddy credits 与 DeepSeek 余额。
- `ai_workbench_create`：一次创建并启动工作流；`agent` 支持 `codex / claude / antigravity / workbuddy / dsh`，`backend` 支持 `cli / official`（Codex 默认 `cli` 可选 `official`，Claude 仅 `official`，官方后端不接受 `model/effort`）；可传 `model`、`effort`。
- `ai_workbench_read`：读取本会话工作流的结论摘要、Token、成员结果长度、**文件清单摘要**（provider 报告，未核实落盘）与官方后端说明；`step + offset + limit` 分页读全文（单页最多 30,000 字符）。
- `ai_workbench_control`：`cancel / resume / retry / deliver / delete / refresh_quotas`；取消、删除、重跑由用户决定。

## 权限、安全与数据外发

- 创建/继续/重跑时快照主对话的有效权限（`sandbox` + `approval`）；主对话受限时不擅自升权。**官方后端成员不继承该快照**，权限由官方 provider 插件配置的 `permissionMode` 决定，界面与工具报告都会明确提示。
- **Codex CLI**：传 `--sandbox read-only | workspace-write | danger-full-access`；`approval=never` 映射为 `never`，`ask` 映射为 `on-request`。
- **Antigravity**：仅继承“完全访问 + 不询问”时传 `--dangerously-skip-permissions`；受限时传 `--sandbox`。
- **WorkBuddy**：仅继承“完全访问 + 不询问”时传绕过标志；受限时使用 plan/acceptEdits，无绕过；无头审批能力取决于 WorkBuddy CLI。
- **DSH 子代理**：走 DSH 原生委托权限，审批固定为拒绝提权；仅对话发起的流程可用。
- **官方后端**：通过 `ctx.subagents.startActivation` 以 `delivery: "caller"` 调用 `codex` / `claude-code` provider，要求父 Agent 在线；provider 缺失或身份/能力错误映射为安全文案失败，原始堆栈与诊断不暴露。
- **凭据**：插件不读取、不落盘、不记录 WorkBuddy/DeepSeek 的明文令牌或 API Key；WorkBuddy 的 `models.json` 只解析模型 id/名称/是否支持工具，会话登记只从 `auth/workbuddy-desktop.info` 读取当前账号 uid（不读 token 字段）。DeepSeek 余额由 DSH 既有 `deepseekAccount` 服务查询。
- **数据外发**：任务与可读资料会发给所选外部模型服务；接力交接是模型生成文本，不应视为技术隔离边界；不要把密钥或令牌写进任务。
- **外观偏好**：只写浏览器 `localStorage`，不影响执行、权限、回传或外发范围；不加载远程图片、字体或 CDN。

## 安装与可选官方包启用

本地 DSH bundle，不需要构建，也没有运行时 npm 依赖。在 DSH 插件管理中使用 **Plugins → Add plugin** 添加本地目录，或使用 `plugin_manager` 的 `install_bundle` 安装绝对路径。`@local/dsh-ai-workbench` + `private: true` 避免与公开 npm 包混淆。

要求：

- DSH `^0.4.0-rc.1`（`engines.dsh`，当前验收环境为 `0.4.0-rc.2`）。
- Node.js 24（测试使用内置 `node:test`；DSH 自带运行时亦可）。
- 已安装并登录的 Codex CLI/桌面版（可选 `CODEX_EXE`）。
- 官方 Antigravity CLI `agy`（可选 `AGY_EXE`）。
- WorkBuddy 桌面版（可选；用于 WorkBuddy 执行与 credits），或通过 `WORKBUDDY_CLI` 指定其内置 CLI。
- DSH 自带 `subagents`、`skills`、`deepseekAccount` 服务（用于子代理/官方后端、技能与 DeepSeek 余额）。

可选官方子代理包（与 DSH 版本匹配，当前为 `0.4.0-rc.2`）：

- `@deepseek-ai/dsh-subagent-codex`：注册 provider `codex`，工具 `subagent_codex`；
- `@deepseek-ai/dsh-subagent-claude-code`：注册 provider `claude-code`，工具 `subagent_claude_code`。

在 DSH 插件页安装/启用后，工作台动态探测会显示对应官方后端可用；未安装时保持 `available=false / not-enabled` 并给出启用提示，**不硬依赖、不回落本地 CLI**。Claude Code 成员不要求本机安装或配置 `claude` CLI，但官方包依赖宿主正常的 Claude 原生登录/设置；Codex 官方包自带固定版本 `@openai/codex@0.153.4`，与宿主 Codex CLI 不是同一路径。

```powershell
# 在本仓库根目录
npm test
npm run check
```

**请把源码放在安装目录之外**（例如独立源码目录）；把源码放进 DSH 安装目录会在下次桌面更新时被整体替换。

### 发布约定

- **默认只在本地修改与测试**：没有用户明确的“发版”指令时，不 `git push`、不创建 GitHub Release、不上传新版本。本次 `v1.4.0` 已按用户明确的发版指令完成本地验证后提交、打标签并推送 GitHub。
- 后续发版流程仍是：更新版本号与 CHANGELOG → `npm test` / `npm run check` → 本地插件重载验收 → 按用户要求提交、打标签并上传。任何历史发布记录都不是自动发版的授权。

## 验收记录（2027-01-02）

### 本轮自动化与界面验证

- **自动化测试 125/125 通过**：`npm test`（Node 24，`node --test --test-timeout=20000 test/*.test.mjs`）。测试覆盖状态机、持久化/恢复、调度、取消竞速、CLI 协议与结果判定、环境清洗与错误脱敏、Codex app-server 会话与阶段过滤、Antigravity ACP 会话与权限、WorkBuddy 会话持久化登记、内部子代理事件、artifact 路径与预览 API 安全边界、官方后端动态探测/不回落/权限不继承/取消清理、历史创建报告重建、6 套 29-token 调色板与对比度、头像语义、进度/文件/外观 UI 等。
- **`npm run check` 通过**：校验 bundle 元数据、必需文件、内联素材哈希（4 张头像 + 3 张面板预览）、6×29-token A/B/C 调色板、禁用原始颜色与外部资源、JS 语法、`SKILL.md` 长度 < 2400 字符、README/CHANGELOG/THIRD_PARTY_NOTICES 关键内容。
- **无头 Chrome 界面验证通过**：桌面 A/B/C 三套面板与 390px 内联看板场景通过；组件级测试另覆盖头像切换、进度折叠/展开、文件预览对话框与语义渲染。
- **三端原生会话显示验收通过（2027-01-02）**：真实工作流 `wf-dd994794` 三端返回暗号；Codex 线程 `01a2d539…` 写入 `source=vscode` 且默认 `thread/list` 可见；Antigravity 会话 `807552f4…` 写入 `app_data_dir=antigravity` 原生会话库（`source=""`、IDLE）；WorkBuddy 会话 `8a0d5a5c…` 登记进 `workbuddy.db` 的 `sessions` 表且 transcript 存在。未做桌面端 GUI 实际点击，已打开的桌面端可能需要刷新/重启。
- **未实测项**：「用系统默认应用打开」的真实桌面联动未实测；三端原生会话已做数据层与最小真实任务验收，但未做桌面端 GUI 实际点击；真实模型事件流取决于各后端是否上报。

### 官方子代理包隔离 profile 共存实测（不夸大）

详见 [docs/design/official-provider-coexist-test.md](docs/design/official-provider-coexist-test.md)（报告未在本轮修改）：

- **已证实**：在独立 `DSH_HOME` 的隔离测试 profile 中，`@deepseek-ai/dsh-subagent-codex`、`@deepseek-ai/dsh-subagent-claude-code` 与工作台三插件可同时加载；工具名（`subagent_codex` / `subagent_claude_code` vs `ai_workbench_*`）与 provider 名（`codex` / `claude-code`）不冲突；`GET /ai-workbench/api/state` 能发现两个官方后端 `available=true`；仅装工作台的对照 profile 正确返回 `available=false`、`reason="not-enabled"` 与启用提示。
- **真实调用均失败**：Codex 官方 provider 在 `turn` 阶段返回 `stopReason=error`，`category=product-error`（随包 CLI 0.153.4 自检为已登录，根因未定位）；Claude 官方 provider 返回 `stage=query-run; category=invalid-result; exit code: 1`（本机缺少原生 `~/.claude/.credentials.json` / 设置，需用户登录后复测）。**`available=true` 只代表 provider 已加载，不代表可执行**；失败时保留 `stopReason` + 脱敏诊断，不回落本地 CLI。
- **桌面 profile 未安装**：当前 desktop profile 未安装/未启用两个官方包；未改动桌面 profile 或全局 npm。

### 历史验收（保留摘要）

- **v1.3.0 本地面板迭代（2026-12-31）**：本地 React 与示例 API 验证三种面板、两种头像偏好与两种宿主主题的 12 种组合、桌面与 390px 溢出/对比度/抽屉/额度浮层/外观同步/存储失败，并下载核对示例 Markdown；当时测试 75 项通过。
- **v1.3.0 功能验收（面板重构前）**：测试 63 项通过；真实 WorkBuddy 本地模型任务（`WORKBUDDY_PROVIDER_OK`）、真实 WorkBuddy credits、DeepSeek 余额、Antigravity 仅保留 Gemini 分组，以及 WorkBuddy + DSH 端到端工作流 `wf-4b6f916b` 成功自动回传 `sent`。
- **v1.0.1 真实双模型工作流（保留）**：`wf-72ff585f`（Codex + Antigravity）与 `wf-a7e5adb5`（DSH 子代理）真实成功并完成回传；旧记录在 v3 状态中完整保留。
- 历史记录中真实 WorkBuddy 使用本地 DeepSeek 模型，不消耗 WorkBuddy credits；WorkBuddy 云端模型登录路径仅做错误映射与配置隔离测试。桌面控制曾返回 `APP_ACCESS_TIMED_OUT`，未取得真实宿主窗口截图。

## 已知限制

- **官方后端可用性**：`available=true` 仅表示 provider 已加载；当前隔离实测中 Codex 随包 0.153.4 的 turn `product-error` 根因未定位，Claude 需本机原生登录后复测；官方后端未在工作台内完成真实端到端跑通。
- **官方后端边界**：仅返回最终答复或安全诊断，无用量、思维链、工具时间线、内部子代理、文件清单或 diff；每次新起进程/线程，不支持续接/恢复；不继承工作台权限快照，权限由官方插件 `permissionMode` 决定；需要发起会话在线，手动新建需复制 `/multi-ai` 指令到对话派工。
- **子代理可见性**：DSH 子代理只有心跳、开始/结束与最终文本，无内部步骤/用量/思考；Codex 内部子代理显示 `starting/running`，协议给出终态时更新，否则父任务结束为 `unknown`；Antigravity 内部子代理通过 ACP `tool_call` 外壳上报名称、角色、提示预览、状态与耗时，内部工具、文本与用量不可见；官方后端与 WorkBuddy 无内部子代理明细。
- **文件与产物**：文件清单来自 provider 报告、未核实落盘；只有被 `step.artifacts` 收录的文件可预览；无 diff、无下载、无内联图片预览；二进制文件只给元数据；系统默认应用打开与真实宿主交互未实测；文件被替换/删除时返回 403/404。
- **事件与过程**：真实模型事件流取决于各后端实际上报；Codex reasoning 当前仅状态提示（低强度样本未出现思考文本），Antigravity 只有 `thinking_tokens` 计数，不伪造思维链；本地面板验证使用示例数据，未连接真实服务执行任务。
- **既有后端限制**：WorkBuddy 桌面端登录凭证加密，内置无头 CLI 不能复用，云端模型需独立 CodeBuddy CLI 登录；WorkBuddy 默认本地模型消耗 DeepSeek 余额而非 credits；受限权限只映射 plan/acceptEdits，不声称 Codex 级强沙箱；WBIPC 接口随桌面版升级可能变化；WorkBuddy 任务会话写入 `~/.workbuddy/projects/<slug>/<sessionId>.jsonl` 并在 `workbuddy.db` 的 `sessions` 表登记当前账号行以出现在原生历史，桌面端已运行时可能需要刷新或重启才显示新行，云端模型走独立 `~/.codebuddy` 配置不会进入桌面历史；DeepSeek 余额按当前登录账号显示，不伪造 0；Antigravity 额度只显示 Gemini Models；内联看板在 Turn 结束位置挂载。
- **视觉与截图**：`docs/assets/` 截图为历史/设计预览，未反映本轮统一「云母浮岛」后的最终界面；统一视觉与新增进度/文件面板仅通过无头 Chrome 组件渲染验证，未做真实宿主窗口截图验收。
- **许可**：虚拟形象为社区二创素材，不适用 MIT 且仅限非商业使用；WorkBuddy 与 Claude Code 无对应虚拟形象。

## 项目结构

```text
ai-workbench/
  index.js                  Host 入口：工具、技能、API 注册、DSH 子代理执行与心跳、官方后端 runner、DeepSeek 余额
  client.js                 Client 界面：槽位、React、6 套 29-token 调色板、云母视觉 token、进度/文件/子代理/头像
  cordis.patch.yml          bundle 行
  lib/
    engine.js               工作流状态机、调度、进度事件存储（backend/reasoning/subagents/artifacts）、额度缓存
    providers.js            Codex / Antigravity / WorkBuddy 适配：环境清洗、脱敏、阶段过滤、子代理/产出事件、进程生命周期
    api.js                  同源 owner API（含 artifact meta/preview/open 路由）
    workbuddy-ipc.js        WorkBuddy 桌面端 WBIPC 只读 credits 客户端
    workbuddy-sessions.js   WorkBuddy 会话持久化登记：项目 slug、transcript 校验、workbuddy.db sessions 行 upsert 与原生 deep link
    persistence.js          原子状态存储/备份/恢复（state v3）
  skills/multi-ai/          项目总监技能（SKILL.md 精简 <2400 字符；按需读 REFERENCE.md）
  locale/                   插件展示文案
  assets/workbuddy-logo.png WorkBuddy 平台图标（识别用途）
  assets/avatars/           社区二创头像 WebP 与来源/许可
  assets/previews/          A/B/C 面板真实风格缩略图（WebP，内联）
  docs/ARCHITECTURE.md      详细架构
  docs/design/              面板重构、Apple 视觉探索、官方后端规格与隔离共存实测报告
  docs/assets/              历史界面预览（当前视觉以实际界面为准）
  test/                     Node 内置测试（125 项）
  scripts/check-bundle.mjs  发布校验
  THIRD_PARTY_NOTICES.md    平台标识、Claude 图标、WorkBuddy 图标与社区头像许可/署名
```

## 卸载

在 DSH 插件管理中停用或移除 **AI Workbench**；不会删除工作目录文件、WorkBuddy 数据或浏览器外观偏好。彻底删除历史前先备份 `state.json` 及其 `.bak`；当前未提供一键清空全部工作流数据。

## License

插件代码与界面样式以 [MIT](LICENSE) 发布。平台官方标识、Claude Code 图标与 WorkBuddy 图标是各自权利人的商标/品牌资产；仓库保留的四张头像是社区画师二创作品，适用 CC BY-NC-SA 4.0 或作者开放分享/非商业再创作条件，**不适用 MIT**；商业使用前请移除或替换。完整署名、出处与许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [assets/avatars/README.md](assets/avatars/README.md)。
