# Changelog

## 1.4.0 — 2027-01-02

> 按用户明确的发版指令发布 `1.4.0`：版本号、README、CHANGELOG 与测试同步更新，并推送至 GitHub。

### Changed · Codex 任务出现在原生会话列表

- **Codex 默认执行通道改为 `codex app-server` 会话**：用 `thread/start` + `turn/start` 创建交互来源（`source: vscode`）的会话，与 Codex 桌面端共用 `~/.codex` 会话库，因此 `/multi-ai` 派给 Codex 的任务（提示词、过程、最终答复）会出现在 Codex 桌面端原生会话列表；旧 `codex exec` 的 `source: exec` 会被桌面端默认过滤，保留为 `runCodexExecTask` 旧无头通道。
- **能力保持**：模型/effort、权限快照（`sandbox` + `approvalPolicy`）、阶段过滤、用量（取 `tokenUsage.total`）、推理状态、文件产出、内部子代理（`spawnAgent` starting/running + 终态更新）、取消/超时 `turn/interrupt` 与进程树清理。无交互审批界面时，命令/文件/权限/用户输入/MCP 交互/动态工具请求一律自动拒绝或返回空答案（fail-closed）。
- **测试与验收**：新增 `test/providers-codex-appserver.test.mjs`（9 项）；真实本机验收：新 `runCodexTask` 跑通 `WORKBENCH-VISIBLE-OK`，`~/.codex/state_5.sqlite` 记录 `source=vscode`、`originator=dsh-ai-workbench`，默认 `thread/list`（`sourceKinds: []`）可见该会话；`codex.exe` 探测进程已清理。

### Changed · Antigravity 任务进入桌面端原生会话

- **根因**：`agy --input-format stream-json` 默认写入 `~/.gemini/antigravity-cli`（`app_data_dir=antigravity-cli`、`source=CLI (17)`、`cliInvocationMode=STREAM_JSON (2)`），而 Antigravity Desktop 只把 `app_data_dir=antigravity` 的交互来源会话放进左侧栏；CLI 摘要仅用于 `@` 搜索，不进入原生会话列表。
- **改造**：`runAntigravityTask` 改用官方 ACP stdio 协议 `agy acp --stdio --app-data-dir antigravity`（`antigravityAcpArgs`），会话写入桌面端 `~/.gemini/antigravity/conversations/<id>.db` 与 `conversation_summaries.db`，独立 `agy acp` `session/list` / `session/load` 可恢复；旧 stream-json 实现保留为 `runAntigravityStreamTask`。真实端到端验证会话已清理。
- **保留**：流式事件、权限 fail-closed、模型/effort、Token 用量、内部子代理（`invoke_subagent`）、显式文件产出、取消/超时与 `session/cancel`、错误脱敏；新增 `test/providers-antigravity-acp.test.mjs`（5 组）并更新通用 provider 回归。

### Changed · WorkBuddy 任务出现在原生会话历史

- **WorkBuddy 会话持久化并登记到桌面端原生历史**：`workbuddyTaskArgs` 移除 `--no-session-persistence` 并生成/传入 `--session-id`，内置 CLI 将 transcript 写入 `~/.workbuddy/projects/<cwd-slug>/<sessionId>.jsonl`；任务结束（成功、失败、取消有 transcript 时）由 `lib/workbuddy-sessions.js` 校验 transcript 后向 `workbuddy.db` 的 `sessions` 表 upsert 当前账号的一行（标题取工作流标题/任务首行），桌面端历史即可列出并通过 `workbuddy://chat/<id>` 打开。登记失败不影响任务结果；云端模型仍使用独立 `~/.codebuddy` 配置，不进入桌面历史。
- **保留**：本地模型不扣 credits、云端独立登录与凭据隔离、`sanitizeChildEnv`、流式事件、Token 用量、文件产出、超时/取消、错误脱敏与既有测试语义；新增 `test/workbuddy-sessions.test.mjs` 与 WorkBuddy 注册集成测试。

### Added · 官方后端与 Claude Code 成员

- **新成员 `claude`（Claude Code）**：仅接官方稳定后端 `claude-code`（`@deepseek-ai/dsh-subagent-claude-code`），不依赖本地 `claude` CLI；官方包缺失时明确失败，不回落本地 CLI。
- **Codex 可选官方后端**：`agent: "codex"` 默认本地 CLI，可选 `backend: "official"`，通过 `ctx.subagents.startActivation` 调用 provider `codex`（`@deepseek-ai/dsh-subagent-codex`）。
- **动态探测、零硬依赖**：按 `ctx.subagents.getProvider` 与 `subagent/provider-added|removed` 事件刷新，`/ai-workbench/api/state` 暴露 `backends.official.{codex,claudeCode}`（`available / providerName / toolName / requiresParent / inheritsPermission / reason / hint`）；`available=true` 仅表示 provider 已加载。
- **官方后端边界**：仅返回最终答复或脱敏安全诊断，无用量/思考/工具时间线/内部子代理/文件清单，不接受 `model`/`effort`，不支持续接；权限由官方插件 `permissionMode` 决定、不继承工作台权限快照；要求发起会话在线，手动工作台选择官方成员生成 `/multi-ai` 指令供复制到对话派工。
- **与官方工具共存**：工作台保持编排与审计层定位，`ai_workbench_*` 与官方 `subagent_codex` / `subagent_claude_code` 工具名和 provider 名不冲突，两条 Codex 路径各自消耗额度。

### Added · 进度、成果、文件与子代理可视化

- **步骤数据契约扩展（state 仍为 v3，向后兼容）**：`step` 新增 `backend`（含能力位）、`reasoning[]`、`subagents[]`、`artifacts[]`；旧状态归一化为兼容默认值，畸形字段容错丢弃；引擎为新建步骤写入默认值并按上限裁剪。
- **运行中进度/思维链与工具时间线**：成员卡默认折叠，仅显示最近摘要；展开后合并展示思考/摘要、工具事件、子代理事件与能力说明；不伪造思维链，Codex 仅状态提示、Antigravity 仅 thinking token 计数。
- **成果摘要与安全轻量 Markdown**：产出说明摘要 + 只渲染文本节点的标题/列表/代码/行内强调，不渲染 HTML、链接或远程图片。
- **文件产出与只读预览**：`step.artifacts[]` 记录 provider 报告的文件路径/动作/报告状态；工作台提供只读预览对话框（分页、UTF-8 边界、截断提示、二进制提示、错误提示、焦点回流）与「用系统默认应用打开」。
- **只读文件 API**：新增 `GET .../artifacts/:artifactId/meta`、`GET .../preview?offset=&limit=`、`POST .../open`；owner + 同源校验、服务端 artifact id 索引、realpath/lstat 拒绝符号链接与越界、`O_NOFOLLOW`、64 KiB 预览上限/256 KiB 总上限、415 二进制、安全响应头；拒绝打开可执行/脚本/快捷方式。无 diff、无下载。
- **内部子代理卡**：Codex 解析 `collab_tool_call(spawn_agent)` 的 `starting/running` 与 `agentsStates` 终态（父任务结束未终态为 `unknown`，`sub_agent_activity.completed` 不单独判定成功）；Antigravity 通过 ACP `tool_call`/`tool_call_update`（`invoke_subagent`）显示角色、提示预览、状态与耗时（旧 stream-json 的 `step_type: "subagent"` ACTIVE/DONE 继续支持）；DSH、官方后端、WorkBuddy 无内部明细。

### Changed · 视觉与头像

- **统一视觉语言「云母浮岛」**：方案一的同心圆角阶梯（20/18/14/10/8/6px）、发丝边、柔和分层阴影与缓动 token 统一应用到 A/B/C 三套面板，保留各自布局与主题色人格（A 系统蓝、B 冷白/深碳青蓝、C 暖纸/暖焦炭琥珀）；外观设置 A/B/C 预览改用三张真实风格缩略图（`assets/previews/` 480×300 WebP 内联）。
- **头像语义调整**：官方模式下项目总监与 DSH 子代理共用 DeepSeek 官方鲸鱼标识、子代理加左下「子」徽标；虚拟模式下项目总监=鲸鱼娘、DSH 子代理=Q 版鲸鱼娘（无角标）、Codex=白龙娘、Antigravity=星芒 Gemini 娘；Claude Code 两种模式使用内联平台风格图标；WorkBuddy 始终平台图标。
- **调色板**：6 套调色板由 28 增至 **29 token**（新增 `claude` 身份色与官方标识色相关校验）；`npm run check` 同步校验 6×29-token 调色板与内联预览图。

### Security

- 外部 CLI 子进程按 provider 清洗无关凭据环境变量（`sanitizeChildEnv`），保留各自原生认证变量，并剔除 WorkBuddy 会话文件描述符变量。
- 错误与进度统一脱敏（`redactSecrets` / `redactProgress`），CLI 错误归因为安全类别与 OS 码，减少 raw stderr 曝光；官方安全诊断脱敏并截断。
- Codex 最终答复阶段过滤：`final_answer > partial_answer > 无阶段旧版`；`commentary` 只作进度提示，不作最终答复，仅返回 commentary 明确失败。

### Verification（如实记录）

- 自动化测试 **125/125 通过**；`npm run check` 通过；无头 Chrome 桌面 A/B/C 与 390px 内联场景通过。
- 隔离测试 profile 共存实测：三插件可同时加载、工具/provider 名不冲突、工作台 state 可发现 `codex`/`claude-code` 可用；但真实调用均失败：Codex 随包 `0.153.4` 在 `turn` 阶段 `product-error`（已登录，根因未定位），Claude 因本机缺原生 Claude 登录/设置而 `invalid-result`（需用户登录后复测）；`available=true` 不代表可执行。详见 `docs/design/official-provider-coexist-test.md`。
- 当前 desktop profile 未安装官方包；系统默认应用打开与真实宿主内交互未实测；真实模型事件流取决于各后端；无文件 diff/下载；DSH 子代理只有心跳、无内部步骤/用量；Codex/Antigravity 自身子代理只能看到外壳。
- 版本升至 `1.4.0`；自动化测试 **125/125 通过**、`node scripts/check-bundle.mjs` 通过；三端原生会话验收工作流 `wf-dd994794` 成功；已按用户明确发版指令提交并推送 GitHub。

## 1.3.0 — 2026-12-30

### Changed · 本地面板迭代

- 完整实现设计 v1.4 全部三套面板风格并纳入「外观设置」实时切换与持久化（`localStorage['aiwb.panelStyle']`，默认方案 A，存储不可用时退回内存并提示）：
  - **方案 A · 静默精工台（默认）**：紧凑顶栏与单行额度遥测条、独立滚动列表与详情、窄屏列表/详情单视图切换。
  - **方案 B · 智核指挥舱**：冷白／深碳三栏驾驶舱（左任务栏 + 底置舰队额度坞 / 中央执行拓扑与独立并行双栏对比舞台 / 右侧任务检查器）；中屏检查器收起为抽屉，390px 窄屏切为「任务 / 执行 / 额度」底部三标签栏。
  - **方案 C · 编辑部画布**：暖纸感（浅）/ 暖焦炭（深）研报画布，48px 轻顶栏 + 额度胶囊浮层 + 可收合静默目录侧栏 + 居中 860px 无框长文流；窄屏侧栏转为滑出抽屉、正文全宽。
- 调整头像与徽标语义并全端统一（三套面板、列表、成员卡、新建弹窗、外观预览、对话内联看板）：
  - 项目总监始终显示正常 DeepSeek 平台官方标识，移除旧「总」徽标，不再参与虚拟形象切换（移除鲸鱼女仆头像）。
  - DSH 子代理在官方与虚拟模式下均固定使用二次元 Q 版鲸鱼娘头像，并在头像左下角显示「子」徽标（带高对比描边与 `overflow: visible` 防裁切）。
  - Codex / Antigravity 继续随虚拟形象开关切换；WorkBuddy 始终使用平台图标。
- 方案 A 的额度摘要和四卡明细互斥显示。保留重置时间、WorkBuddy 积分构成、DeepSeek 充值与赠金、旧值警告和刷新重试。
- 增加成员速跳、可折叠总监简报、目录与示例命令复制、键盘搜索和内联二次确认。统一新建、确认、外观和对话看板的浅深主题及减少动态效果支持。
- 复核修正（2026-12-31）包括 B 的浅色主题、可收起检查器、新建节点预览、成员对比与内联展开，以及 C 的容器内额度浮层与目录焦点回流。同步修正窄屏导出菜单、五角色预览和小头像角标，增加外观切换订阅与内联素材回归检查。
- 扩展 `aiwb-palette` 与 `scripts/check-bundle.mjs` 校验全部 6 套 28-token 调色板（A/B/C × 浅/深）与实算 WCAG 对比度。更新真实 Client 无头 Chrome 示例数据预览（含 B/C 桌面与 390px）。Host、API、CLI 适配及 v3 工作流格式保持不变。

### Added

- **WorkBuddy 成为第四类执行者**：自动探测 WorkBuddy 桌面版内置的无头 CLI，支持 `codex / antigravity / workbuddy / dsh` 派工、手动新建与改派；解析 `stream-json` 事件并记录工具活动、最终结果、实际模型与 Token。
- **WorkBuddy 本地模型优先**：读取 WorkBuddy `models.json` 中第一个支持工具的本地自定义模型作为默认值（本机为 `custom-local:deepseek-v4-flash`），以 WorkBuddy 自己的配置目录运行，不消耗 WorkBuddy credits，也不读取/记录 API Key；指定云端模型时改用独立 `~/.codebuddy` 配置，避免覆盖桌面端加密登录。
- **WorkBuddy credits 提示**：新增 `lib/workbuddy-ipc.js`，通过 WorkBuddy 桌面端 WBIPC 的 `wb.request/http.fetch` 只读读取 `/billing/meter/get-user-resource-summary`；完成双向 HMAC 握手、端点身份验证与坏对端拒绝，展示剩余/总量、百分比进度条、套餐名与积分构成。
- **DeepSeek 账户余额提示**：Host 通过 DSH 的 `deepseekAccount.getBalance` 读取充值钱包与赠金，状态报告与工作台卡片分开展示；未登录/读取失败不伪造 0 余额。
- **额度可视化与预计重置时间**：折叠额度条改为百分比圆环，并直接显示各窗口“预计 YYYY年M月D日 HH:mm 重置”；展开明细使用进度条，显示预计重置时间与倒计时。低额度圆环/进度条使用警示色。
- **WorkBuddy 平台图标**：新增 `assets/workbuddy-logo.png` 与 25 号身份色 token `--aiwb-workbuddy`；WorkBuddy 不参与虚拟形象切换，在两种头像模式下使用其平台图标。
- **DSH 子代理心跳与范围约束**：运行中每 15 秒记录“仍在运行，已用 X 秒”；派工提示要求优先可核验结论、最少文件、不要整文件通读超大源码、范围过大时说明覆盖边界。
- 新增 `test/workbuddy-ipc.test.mjs` 与 `test/quota.test.mjs`；测试由 49 项扩展到 63 项，覆盖 WBIPC 协议、WorkBuddy 参数/解析、额度缓存清洗、额度刷新、状态报告、额度 UI、WorkBuddy 图标、DSH 心跳。

### Changed

- **Antigravity 只显示 Gemini 额度**：`fetchAntigravityQuota` 过滤 `Claude and GPT models` 分组；缓存归一化、`ai_workbench_state` 与 Client 渲染再次防御性过滤，旧缓存中的 Claude/GPT 数据重载后不会显示。
- 状态仍为 v3 工作流结构；`quotaCache` 新增 `workbuddy`、`deepseek` 键，旧缓存自动补齐/清洗，无需迁移或删除状态文件。
- `ai_workbench_create` 的 `agent` 支持 `workbuddy`；状态/创建工具说明、新建弹窗、额度区与技能文档同步更新。
- 调色板由 24 个扩展为 25 个 token，新增 WorkBuddy 身份色（浅色 `#047857` / 深色 `#34D399`）。
- **发布流程改为本地优先**：未收到用户明确发版指令时只在本地修改与测试，不推 GitHub、不发 Release；README 新增发布约定与 WorkBuddy 故障排查。
- 版本升至 `1.3.0`；`npm run check` 更新版本、25-token 调色板、WorkBuddy 图标/模块/文档断言。

### Fixed / Diagnosed

- **历史 DSH 子代理“不成功”原因**：`wf-f0dbeff1` 不是启动或协议失败；子会话日志显示它在第 11 步、24 次工具调用后仍在调研，约 3 分 44 秒时被父级取消（`turn/end` reason `aborted/parent`）。更早的 `wf-a7e5adb5`、`wf-8ecef800`、`wf-74b57df5` 均成功。v1.3 用范围约束与心跳降低“长调研看起来像卡死”的概率，并让用户可以据此决定是否取消；未更改取消与 30 分钟超时保护。
- 修复额度明细进度条在极低额度时 `danger` 未映射到 `--aiwb-danger`、退回品牌色的问题（`danger → error` 映射）。

### Notes / Verification

- 自动化 63/63 通过；真实 WorkBuddy 默认本地模型最小任务成功返回 `WORKBUDDY_PROVIDER_OK`；真实 WorkBuddy credits、DeepSeek 余额与 Antigravity 过滤均读取成功（具体账户数值不写入仓库）；真实 DSH 子代理验收见 README 验收记录。
- **未上传 GitHub**：本次仅本地修改与测试。WorkBuddy 云端模型登录路径未做真实调用（本机未登录独立 CodeBuddy CLI），只验证了本地模型与错误映射。

## 1.2.0 — 2026-12-28

### Added

- **头像库虚拟形象**：虚拟形象模式改用指定 AI 头像库的四张社区二创头像——项目总监 = DeepSeek 娘（鲸鱼娘，蓝白女仆装）、DSH 子代理 = DeepSeek 娘 Q 版、Codex = ChatGPT 娘（白龙娘）、Antigravity = Gemini 娘（四角星猫娘）。图片压缩为 192×192 WebP 并以 data URI 内联，离线可用；同时保留 `assets/avatars/` 原图副本与逐项署名。
- **额度条折叠态展示双窗口**：无需展开明细，Codex 直接显示「5 小时 / 每周」百分比；Antigravity 按 `Gemini Models`、`Claude and GPT models` 两组各显示 5 小时与每周百分比。组名、窗口标签、剩余值与最近重置时间同时写入 `aria-label`，低额度用警示色，展开明细仍保留完整进度条与重置日期。
- 新增社区头像来源/许可文档 `assets/avatars/README.md`；`THIRD_PARTY_NOTICES.md` 改为按作者、原出处、许可逐项列明。
- 回归测试扩展到 49 项：新增当前创建报告格式（`已开始「…」（wf-…）`）的内联看板重建、四头像唯一映射、折叠额度条六窗口展示等用例。

### Fixed

- **对话内联看板不显示**：`ai_workbench_create` 实际返回 `已开始「标题」（wf-…）`，而旧解析器只识别 `工作流编号：wf-…`，导致 `ChatTurnTail` 的 Turn 数据为空。现在从成功创建结果中提取任意 `wf-…` 标识，结果窗口回溯也识别 `已开始「` 前缀；已用真实会话日志验证 turn 2（`wf-72ff585f`、`wf-a7e5adb5`）与 turn 5（`wf-f0dbeff1`）可重建看板。
- 移除 v1.1 的原创 SVG 虚拟角色（用户反馈不像对应角色）；`AgentMark` 改为图库头像 `<img>`，加载失败时回退官方标识。`avatar` 的「总」徽标、圆形裁剪与 390px 布局保持修复后的行为。

### Changed

- 版本升至 `1.2.0`；README、架构文档、locale 文案、界面预览与 `npm run check` 同步更新。发布校验新增四个 WebP 文件、头像来源说明与 `AVATAR_IMAGES`/`aiwb-avatar-img` 断言。
- **许可提示**：四张虚拟形象是社区画师同人二创，分别适用 CC BY-NC-SA 4.0 或作者开放分享/非商业再创作条件，**不适用 MIT**；代码与界面样式仍为 MIT。商业使用前请移除或替换头像，或联系原作者。

## 1.1.0 — 2026-12-28

### Added

- **04「青靛协同控制台」主题**：新增 24 个 `--aiwb-*` 浅/深色调色板 token，并逐项校验；深色跟随 DSH `body[data-ds-dark-theme]`。
- **官方头像**：项目总监与 DSH 子代理使用 DeepSeek 官方鲸鱼标识（总监带「总」徽标），Codex 与 Antigravity 使用各自官方图标；与初始缩写币完全替换。
- **虚拟形象模式**：Hero「外观设置」弹窗内新增可持久化开关；开启后显示原创矢量重绘的蓝白女仆鲸鱼娘（总监）、Q 版鲸鱼娘（DSH 子代理）、白龙娘（Codex）、星芒 Gemini 娘（Antigravity）；官方模式下恢复平台标识。
- **角色风格与标签**：虚拟模式使用圆形头像、Hero 鲸鱼女仆标识、总监/成员/额度卡/新建弹窗中的角色名标签，以及「虚拟形象」提示；并同步到对话内群聊看板。
- **可访问设置弹窗**：`role="dialog"` / `aria-modal` / `role="switch"` / `aria-checked` / `aria-live`、四角色实时预览、Esc/背景关闭、焦点陷阱与焦点回流；存储不可用时给出降级提示。
- **分段进度**：每位成员一段，完成/失败/进行中/未开始分别着色；修复一位失败时整条进度条变红的问题。
- **身份色解耦**：Codex 青蓝、Antigravity 陶橙、DSH 靛紫仅用于身份线索，不再复用成功/业务状态色。
- **开源与署名**：新增 `THIRD_PARTY_NOTICES.md`，说明官方标识来源许可、商标归属与社区二创灵感；四套虚拟角色均为原创内联 SVG，不打包第三方同人素材。

### Changed

- Hero 以 2px 强调线替代径向光晕和大渐变；主按钮统一深青；圆角、阴影、字号与间距按 04 收敛；额度条/列表/总监气泡/成员卡/弹窗统一新视觉。
- 深色模式移除卡片与弹窗的大阴影，改用边框与背景层级；窄屏 390px 与 `prefers-reduced-motion` 同步适配。
- 工作流列表按钮的无障碍名称补上成员名；头像仍为装饰性隐藏，信息不依赖图像传达。
- 版本升至 `1.1.0`；新增 `test/theme-avatar.test.mjs` 8 项测试（含关键文本/主按钮 WCAG AA 对比度），测试总数 46；`npm run check` 新增调色板逐项校验、头像设置关键实现与文档/预览文件检查。
- README、架构文档、locale 文案、界面预览图与 GitHub 仓库信息更新；公开仓库为 <https://github.com/BowenRichardJiang/ai-workbench>。

### Fixed

- 修复 ≤760px 时虚拟形象 Hero 外框被媒体查询覆盖成 9px 圆角方框的问题；390px 下恢复完整圆形外框。
- 修复「总」徽标被头像 `overflow:hidden` 与圆角裁切的问题：艺术主体由内层 `.aiwb-art-wrap` 裁剪，徽标独立叠加在头像边缘；官方/虚拟模式、总监气泡、Hero 与外观预览均可见。
- 发布校验加固：调色板区块只允许两条各 24 个声明；调色板外拒绝大小写 hex/rgb/hsl、命名色、hwb/lab/lch/oklab/oklch/color/device-cmyk/light-dark 等颜色函数以及 `url()`/`@import`。用临时副本注入 `color:red`、`RGB(...)`、`oklch(...)`、调色板内额外 raw color 验证均被拒绝。

### Notes

- 虚拟形象模式是纯 UI 偏好，只写入当前浏览器 `localStorage['aiwb.avatarMode']`；不进入工作流状态、不回传、不影响执行与权限。
- v1.1 未重跑真实模型调用；既有 v1.0.1 真实 Codex + Antigravity 与 DSH 子代理验收记录保留在 README。真实宿主窗口截图仍受桌面控制授权限制，使用真实组件静态预览补证。

## 1.0.1 — 2026-12-28

### Added

- 每个成员可选指定 `model` 与 `effort`：Codex 映射为 `--model/--effort`，Antigravity 映射为 `--model/--effort`，DSH 子代理通过 `agentOptions.reasoningEffort` 降低思考强度。
- UI 成员卡展示请求模型与强度（实际模型未上报时回退显示请求值）；工具 schema、API 校验、状态持久化与尝试历史同步保存请求值。
- 用于轻量模型并行方案征集：Codex `gpt-6-luna`、Antigravity `gemini-helium-low`、DSH 子代理 `deepseek-flash` + `low`。
- 测试扩展到 38 项。

## 1.0.0 — 2026-12-28

### Upgrade notes

- 适配 DSH `0.4.0-rc.1`；`engines.dsh` 从 `^0.3.0-rc.4` 更新为 `^0.4.0-rc.1`。
- 保留插件 ID `@local/dsh-ai-workbench`、`/multi-ai` 入口、`multi-ai` 技能与「AI 工作台」入口；已有工作流记录自动从 v2 迁移到 v3。

### Reliability and recoverability

- 新增 `lib/persistence.js`：状态临时文件 + `flush` + 原子重命名；保留有效 `.bak`；损坏主文件先隔离为 `.corrupt-<时间>` 再回退备份；v2 升级前另存 `state.json.v2-<时间>.backup.json`。
- 修复卸载竞态：`dispose()` 后实例不再写入内存状态或覆盖状态文件；晚到步骤结果被丢弃并由下次启动恢复为中断状态。
- 首次持久化失败拒绝启动任务（503）并回滚内存；运行中保存失败按指数退避重试并暴露 `storage` 状态。
- 重启后终态且 `delivery=pending` 的记录转为可重试失败，避免 UI 永久等待；中断的 `queued/running` 仍按失败/跳过恢复。
- 调度队列：同目录有写入能力的工作流互斥，只读工作流可并行；全局并发默认 4，可用 `maxConcurrentWorkflows` 配置（1–8）。
- 取消/超时现在会中止执行器、清理进程树；Windows 同步等待 `taskkill /T /F`，POSIX 使用进程组与 `SIGTERM`→`SIGKILL` 升级；CLI 不发出 `close` 也会在有界时间内结束。
- Codex 成功必须收到 `turn.completed` 且文本非空；修复额度查询 stdin 异步错误；项目总监身份校验失败关闭。

### Experience and visuals

- 工作台重设计：Hero、可点击概览统计、搜索与状态筛选、进度/成员/Token/时间元数据。
- 额度区改为可折叠摘要条，展开查看明细与重置时间；过期数据有警示。
- 群聊成员卡重做：头像、角色、状态、用时、模型、Token 芯片；运行中三点动画与当前活动；成果 / 执行日志 / 历史尝试 ARIA tabs；可复制成果。
- 工作流详情强化权限、来源、排队位次、耗时与目录展示；操作分层；工作台内使用可访问确认弹窗；新增前端导出 Markdown。
- 存储异常时，内联看板/详情不再误报“已保存”并显示警告；回传失败的原因直接可见，重试失败会立即反馈；手动新建弹窗常驻说明不会自动回传主对话。
- 新建工作流弹窗使用模式卡片与成员编辑器，实时字符计数且不再静默截断；兼容明暗主题、窄屏、减少动态效果偏好。
- 轮询改为可见性感知：隐藏暂停、恢复立即刷新、错误指数退避、单定时器无重叠。

### Engineering and release

- 测试从 21 项扩展到 36 项：新增持久化/备份恢复/迁移测试、引擎故障注入与调度队列测试、CLI 协议/超时/取消/管道错误模拟测试。
- 新增 `scripts/check-bundle.mjs`（`npm run check`）、GitHub Actions CI、`docs/ARCHITECTURE.md`、`docs/assets/` 界面预览、CONTRIBUTING、SECURITY。
- 真实环境验收：DSH `0.4.0-rc.1` 安装应用成功；7 条历史工作流无损迁移；Codex + Antigravity 独立并行工作流与 DSH 子代理工作流均成功并完成回传。

## 0.4.0 — 2026-12-25

### Breaking changes

- 调用名由 `multi-ai-review` 改为 **`multi-ai`**，旧技能名与旧 `/multi-ai-review` 命令不再注册；历史工作流记录仍可读取。
- 新工作流最多 6 位成员（与技能一致；已有历史记录不受影响）。

### Token efficiency

- 技能改为按需分层：默认只加载精简 `SKILL.md`，`REFERENCE.md` 仅在选型/排障时读取。
- 工具描述、状态输出与创建结果精简；`ai_workbench_state(details=true)` 才展开完整额度细节。
- 引擎自动附加输出协议：开头 `## 结论摘要`，有下游的接力成员末尾 `## HANDOFF`。
- relay 只传递上一位的 HANDOFF（≤1000 字）而非长报告全文；总上下文硬上限 6000 字，分隔符每轮随机防止伪造，缺交接时显式标明回退。
- `ai_workbench_read` 默认返回结论摘要与累计 Token；完整原文按 `step/offset/limit` 分页读取。
- 只读评审的执行纪律：先定位、只读必要文件，不重复读取、不跑无关实验。
- 删除 v0.2 遗留组件与全部不可达 CSS。

### Quality and reliability

- 修复 Markdown 摘要提取：支持标题行内结论、代码围栏、HTML 注释，避免把示例误当摘要。
- 工作流 Token 汇总包含历史尝试与 total-only 回退；新增每个成员 `promptChars` 审计字段。
- 修复会话隔离：对话工具只能访问本会话创建的工作流，手动工作台与其他会话记录不可见。
- `getWorkflow` 返回深拷贝，避免调用方修改内部状态；摘要/交接仍保留全文。
- 超长工作流截断预算与重试累计测试补齐；测试从 13 项扩展到 21 项。
- 新增 MIT LICENSE、CHANGELOG，更新 README。

## 0.3.0

- 新增独立并行与顺序接力；群聊式对话/工作台看板；可展开成果、日志与历史尝试；权限快照继承主对话；回传状态机；分页读全文；失败成员改派；正式测试套件。

## 0.2.1

- 初始可用的对话派工、Codex/Antigravity 适配、DSH 子代理、额度显示、自动回传与左侧工作台。
