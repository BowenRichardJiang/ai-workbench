# Changelog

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
