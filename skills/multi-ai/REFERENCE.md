# 执行者参考（按需读取）

这些是经验性选型参考，不是硬排名；最终看当前可用性、工具权限与实际结果。

- **Codex — `codex`**：适合工程实现、仓库级分析、测试、调试和代码审查。按工作流权限快照传 `--sandbox read-only | workspace-write | danger-full-access`；`approval=never` 映射为 never，`ask` 在无交互 exec 中用 on-request，不能弹回 DSH。模型名只在 CLI 实际上报时记录。
- **Antigravity — `antigravity`**：适合产品/体验评审、替代方案、资料研究，可做异源复核。只有继承“完全访问 + 不询问”才加 `--dangerously-skip-permissions`；受限时用 `--sandbox`，永不追加绕过标志。无头模式不能可靠地交互批准。平台不等于模型家族：事件返回 `model` 才记录；否则只能称 Antigravity 平台，不能宣称已确认 Gemini。
- **DSH 子代理 — `dsh`**：适合需要“自己上手”的编码、测试、长文或资料整理。派生空对话的独立会话，不污染总监上下文；只适用于对话发起的工作流。继承 DSH 的委托权限：可继承的沙箱范围，子代理审批固定为拒绝提权；完全访问下仍有完整沙箱能力。运行期间主要提供开始/完成日志。

## 快速选型

- 同题评审：`independent`，`codex + antigravity` 同时盲审；不互传答案。
- 实现并复核：`relay`，`dsh` 实现 → `codex` 验证 → `antigravity` 复核体验。后续成员看到前位的交接摘要，完整报告由总监按需读取。
- 小任务 1–2 位即可；不要把同一角色无意义派给三个平台。某方不可用时 fallback 并告知用户。
