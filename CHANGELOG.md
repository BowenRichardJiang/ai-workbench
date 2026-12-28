# Changelog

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
