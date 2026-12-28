# 架构说明

AI 工作台是一个安装在 DSH 当前 profile 里的本地 bundle：Host 侧负责持久化与执行，Client 侧负责群聊式展示与操作。没有独立服务端、数据库、npm 依赖或构建步骤。

## 模块

| 文件 | 职责 |
| --- | --- |
| `index.js` | Host 插件入口：注册工作台工具、`multi-ai` 技能、同源 API 路由、DSH 子代理执行器和完成回传。 |
| `lib/engine.js` | 工作流状态机：输入校验、排队、并行/接力执行、取消/继续/重跑、结果摘要与交接、额度缓存、完成回传。 |
| `lib/persistence.js` | 状态文件读写：原子替换、写入前刷新、最近有效备份、损坏隔离、旧版文件备份。 |
| `lib/providers.js` | 本机 Codex 与 Antigravity CLI 适配：探测、任务执行、额度查询、进程树终止、无 `close` 时的有界收尾。 |
| `lib/api.js` | 供 Client 使用的同源 HTTP API；只允许本机 DSH owner，拒绝浏览器伪造会话归属或权限快照。 |
| `client.js` | 浏览器端模块：左侧「AI 工作台」、对话内 turnTail 群聊看板、会话事件重建、轮询与交互。 |
| `skills/multi-ai/` | 项目总监操作手册与按需读取的执行者参考。 |

## 一次工作流的生命周期

1. 对话工具 `ai_workbench_create` 读取当前 DSH 会话与权限快照，校验执行者可用性和工作目录；浏览器手动创建只能生成无发起会话、使用工作台默认权限的工作流。
2. `WorkbenchEngine.createWorkflow()` 先持久化新记录；写入失败时回滚内存状态并返回 503，不启动任何执行器。
3. 调度器把工作流放入待运行队列，按两类约束启动：全局并发上限（默认 4，可配置 1–8）；同一规范化工作目录上有写入能力的工作流互斥，只读工作流可与只读工作流并行。同一工作流内部的独立并行成员不受目录锁限制。
4. 每个成员由 `runStep()` 构建自包含任务并调用对应执行器。`independent` 成员同时开始、互不可见；`relay` 成员按顺序执行，只接收前序成员的 `HANDOFF`（或显式标注的回退摘要），总量有硬上限。
5. 每个步骤的启动、日志、结果、摘要、交接、Token 用量、失败尝试均写入状态文件。失败重试/改派保留最近 3 次尝试。
6. 工作流进入终态后释放调度名额；成功或失败会尝试把结果回传发起对话。取消不自动回传，但可手动请求；手动工作流不自动回传。

## 持久化与恢复

- 状态位置：`%DSH_HOME%/ai-workbench/state.json`（未设置 `DSH_HOME` 时为 `%USERPROFILE%/.dsh/ai-workbench/state.json`）。当前格式为 v3。
- 写入：序列化到同目录临时文件 → `flush` → 原子重命名覆盖；Windows 上短暂锁定会重试，最后才退回直接复制。
- 备份：`state.json.bak` 保留最近一次有效的主文件；写入失败时保留原主文件与 `.bak` 不变，并记录 `storage` 状态供 UI/工具提示。
- 损坏：主文件不可解析时先复制为 `state.json.corrupt-<时间>`，再尝试 `.bak`；两者都不可用时以空状态启动但保留所有损坏副本，并在 UI 提示。
- 迁移：读取 v1/v2（包括旧插件 0.4.0 的 v2 记录）时，先复制为 `state.json.v2-<时间>.backup.json`，再写入 v3；旧字段归一化保持不变，7 条历史工作流在本次重建验收中完整保留。
- 启动恢复：`queued`/`running` 记录会被改为明确的失败/跳过并允许继续；终态但仍 `delivery=pending` 的遗留回传会改为可重试的 `failed`，避免无限等待。
- 卸载保护：`dispose()` 后实例不再更新内存状态或写盘；进行中的步骤晚到结果被丢弃，下一次启动按“执行被中断”恢复。
- 写入失败策略：创建、继续、重跑在首次状态保存失败时拒绝启动；运行中的临时保存失败会按指数退避重试并暴露在 `storage` 状态中，调度新步骤前也会检查运行状态是否成功持久化。

## 取消与进程生命周期

- 取消排队中的工作流：从队列移除并立即标记 `cancelled`，不启动任何成员。
- 取消运行中的工作流：中止 `AbortController`，终止已知子进程树；`cancelRequestedAt` 供 UI 显示“正在取消”。Codex / Antigravity 任务在进程未发出 `close` 时仍会在限定时间后结束 Promise，避免工作流永久卡住。
- Windows 使用同步等待的 `taskkill /T /F` 清理进程树后再兜底终止父进程；POSIX 子进程在独立进程组中启动，先发 `SIGTERM`，超时后 `SIGKILL`。
- 任务超时、主动取消都会先清理子进程，再进入确定终态；已保存的日志和此前尝试保留。

## 结果可信度

- Codex 成功必须同时满足：退出码 0、收到 `turn.completed`、存在非空最终文本；仅有零散文本或未知 JSON 不再算成功。
- Antigravity 成功必须收到状态为 `SUCCESS` 的 `result` 事件并产生非空最终文本。
- DSH 子代理只在 `stopReason === 'completed'` 且返回文本非空时算成功。
- 引擎独立再校验非空结果；空结果按失败处理，不触发下游继续。

## 权限边界

- 创建、继续、重跑时快照主对话的有效权限（`sandbox` + `approval`）。Codex 映射为 `--sandbox` 与 `approval_policy`；Antigravity 仅在继承“完全访问 + 不询问”时传 `--dangerously-skip-permissions`；DSH 子代理走 DSH 原生委托权限。
- 对话工具只允许顶层项目总监调用：失败关闭——调用者缺失、子代理身份查询失败或 `subagents` 服务不可用时都拒绝；工作流读取/控制还要求 `originSessionId` 精确等于当前会话。
- 浏览器 API 强制 `peer.principal.kind === 'owner'`；创建接口剥离客户端提交的 `originSessionId` 与 `permission`，防止伪造来源。

## Client 渲染

- 页面通过 `main` key `ai-workbench` 注册；左侧入口通过 `sidebar.panellist`；对话内看板通过 `conversation.chat.turnTail` 与自定义 Conversation 事件定义重建。三者都属于 DSH 原生槽位，不替换应用根节点、不读写其他插件 DOM。
- 只从浏览器模块表加载 `react`，不静态导入 Harness Client 包，也没有外部字体、图片或 CDN；界面图标与官方标识是内联 SVG，虚拟形象头像以 192×192 WebP data URI 内联。

### 04 青靛协同控制台主题

- v1.1 不再直接使用 DSH 的 `--dsw-alias-*` 作为界面色，而是在 `client.js` 的 `aiwb-palette` 区块内定义 24 个 `--aiwb-*` token：`bg / surface / elevated / border / border-strong / border-stronger / text / text-2 / text-3 / accent / accent-2 / info / success / warning / warning-fill / danger / codex / antigravity / dsh / on-accent / mask / official-deepseek / official-codex / official-antigravity`。浅色值定义在 `:root`，深色值定义在 `body[data-ds-dark-theme]`。
- DSH 的 `ThemePresenter` 根据 `ThemeSnapshot.active.colorScheme` 在 `body` 上切换 `data-ds-dark-theme`，并在根元素写入 `color-scheme`；插件只消费这一宿主状态，不维护第二套主题开关。自定义主题若仍基于 light/dark 调色板，也会自然跟随。
- 设计拒绝把身份色当状态色：Codex 青蓝、Antigravity 陶橙、DSH 靛紫只出现在头像、成员卡左侧细条、额度条指示与执行者选中态；成功/警告/危险/信息仍有独立语义。成员进度条按成员分段着色，失败不会覆盖已完成成员。
- 除 `:root` / `body[data-ds-dark-theme]` 的调色板声明外，CSS 中不出现原始 hex、rgb/hsl 或其它颜色函数、命名色；全部通过 `var(--aiwb-*)` 与 `color-mix()` 组合。`npm run check` 会逐项比对 24 个浅/深 token、要求调色板区块只含这些声明，并拒绝调色板之外的原始颜色（含大小写变体、命名色、oklch 等）与 `url()`/`@import`。
- 卡片与工作区移除大弥散阴影，层级主要依靠明度差与 1px 边框；仅弹窗/导出菜单保留轻量投影（暗色下移除），焦点环与状态光点作为例外保留。`prefers-reduced-motion` 下关闭分段呼吸、开关过渡与既有动画。

### 官方标识与虚拟形象模式

- 头像实体有四类：`director`（项目总监）、`codex`、`antigravity`、`dsh`（DSH 子代理）。`AgentMark` 根据设置渲染 `OfficialLogo`（内联的官方图标路径）或 `AVATAR_IMAGES` 中的 WebP 头像（`<img class="aiwb-avatar-img">`，带 data URI 与加载失败回退到官方标识）。
- 默认 `official`：DeepSeek 官方鲸鱼标识、Codex 官方图标、Antigravity 官方图标；项目总监在标识上带「总」徽标，DSH 子代理不带徽标。官方模式是方形小徽章。
- `virtual` 模式：项目总监 → 鲸鱼娘（蓝白女仆装）；DSH 子代理 → DeepSeek 娘 Q 版；Codex → 白龙娘；Antigravity → 星芒 Gemini 娘（四角星猫娘）。组件在成员卡、总监气泡、额度卡和新建弹窗中显示角色名标签；根节点写入 `data-avatar-mode`，CSS 据此切换圆形头像、Hero 标识与虚拟模式提示。
- 模式保存在浏览器 `localStorage['aiwb.avatarMode']`。`avatarModeStore` 在模块内缓存并在 `setAvatarMode()` 时向订阅者广播；`useAvatarMode()` 通过 `useState` + `useEffect` 订阅，因此侧栏页面与对话内看板会同步刷新。写入失败时仍更新内存值，并让外观弹窗显示“只在当前窗口内生效”。该偏好不进入工作流状态、不参与回传。
- 「外观设置」位于 Hero 操作区，打开 `AppearanceDialog`：`role="dialog"` + `aria-modal`、`role="switch"` + `aria-checked`、`aria-labelledby/describedby`、`aria-live` 状态行、四角色实时预览、焦点陷阱、Esc/背景关闭与焦点回流复用 `useModalBehavior`。弹窗同时说明官方标识的商标归属、社区二创头像的非官方性质与非商业许可。
- 许可、图形来源与作者署名集中在 `THIRD_PARTY_NOTICES.md` 与 `assets/avatars/README.md`；虚拟形象是社区画师二创头像（CC BY-NC-SA 4.0 / 非商业授权），不适用 MIT，不加载远程资源。`npm run check` 会校验四个 WebP 文件与来源说明存在。

### 额度折叠视图与内联看板

- `buildQuotaSummary` 把各组窗口归一化为「5 小时 / 每周」标签并排序，同时计算最低值、最近重置与完整 `aria-label`。折叠态 `QuotaSummaryChip` 直接显示每个窗口的剩余百分比；Antigravity 的多个额度组（Gemini Models、Claude and GPT models）各自成对展示；「查看明细」仍保留完整进度条、重置日期与错误信息。
- 对话内联看板通过 `conversation.chat.turnTail` 的 `ChatTurnTail` 与自定义 Conversation 节点 `aiWorkbenchTurnDefinition` 重建。`ai_workbench_create` 当前返回 `已开始「标题」（wf-…）`（而不是 `工作流编号：wf-…`），因此 `workflowIdsFromContent` 从成功创建结果中提取任意 `wf-…` 标识，`looksLikeCreateReport` 也识别 `已开始「` 前缀；这样完整历史、从结果开始的加载窗口与 PTC 嵌套调用都能生成看板。

## 测试

`test/` 使用 Node 内置测试运行器，不依赖外部服务；当前 49 项测试覆盖状态机、原子持久化、迁移与恢复、并发排队、取消竞速、CLI 结果判定、进程超时收尾、API 边界、界面事件重建（含当前真实创建报告格式）、04 调色板唯一性与深色跟随、关键文本/主按钮 WCAG AA 对比度、头像模式默认值/localStorage 持久化、总监官方与虚拟头像、四个社区头像映射、设置弹窗开关与四角色预览、存储不可用回退、分段进度、虚拟模式 Hero 与外观入口，以及折叠额度条同时展示 5 小时/每周窗口。真实 Codex / Antigravity 的端到端结果、界面预览与验收边界见仓库 README 的验收记录。
