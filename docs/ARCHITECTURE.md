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
- 只从浏览器模块表加载 `react`；样式全部使用 `--dsw-alias-*` 与 `--dsw-specific-sidebar-fill` 主题 token，明暗主题由 DSH 提供。

## 测试

`test/` 使用 Node 内置测试运行器，不依赖外部服务；单元/集成测试覆盖状态机、原子持久化、迁移与恢复、并发排队、取消竞速、CLI 结果判定、进程超时收尾、API 边界与界面事件重建。真实 Codex / Antigravity 的端到端结果、界面预览与验收边界见仓库 README 的验收记录。
