# 执行者参考（按需读取）

这些是经验性选型参考，不是硬排名；最终看当前可用性、工具权限与实际结果。

- **Codex — `codex`**
  - **本地 CLI（默认，`backend` 省略或 `cli`）**：适合工程实现、仓库级分析、测试、调试和代码审查。按工作流权限快照传 `--sandbox read-only | workspace-write | danger-full-access`；`approval=never` 映射为 `never`，`ask` 在无交互 exec 中用 `on-request`。最终答复按 `final_answer > partial_answer > 无阶段旧版` 选取，`commentary` 只作进度提示、不会作为最终答复；工具日志、用量与文件变更（provider 报告）可见；内部子代理只显示 `starting/running` 外壳，父任务结束时仍未终态标 `unknown`，不显示“已完成”。模型名只在 CLI 实际上报时记录。
  - **官方后端（`backend: "official"`）**：走 `@deepseek-ai/dsh-subagent-codex` 的 provider `codex`（工具名 `subagent_codex`）。仅返回最终答复或安全诊断，无用量、思考、工具时间线、内部子代理、文件清单或 diff；每次新起进程/线程，不支持续接。权限由官方插件行 `permissionMode` 决定（默认 `never`），不继承工作台权限快照；不接受 `model`/`effort`。需要发起会话在线；官方包未启用时失败并提示启用，**不回落本地 CLI**。随包自带 `@openai/codex@0.153.4`，与宿主 Codex CLI 不是同一路径、各自消耗额度；`available=true` 仅表示 provider 已加载，不代表实际可执行。
- **Claude Code — `claude`（仅官方后端）**：通过 `@deepseek-ai/dsh-subagent-claude-code` 的 provider `claude-code`（工具名 `subagent_claude_code`），**不依赖本机 `claude` CLI，也没有本地 CLI 后端可回落**。仅返回最终答复或安全诊断，无用量、思考、工具活动、内部子代理或文件清单；每次新 query/进程，不支持续接。权限由官方插件 `permissionMode` 决定（默认 `dontAsk`），不继承工作台权限快照；不接受 `model`/`effort`。需要发起会话在线；依赖宿主正常的 Claude 原生登录/设置（不复制/创建登录态），本机未登录时可能以 `invalid-result` 等安全诊断失败；官方包未启用时报错并给出启用提示。适合只要结论、偏无人值守的独立意见或与 Codex/Antigravity 异源复核；`available=true` 不代表已登录或可执行。手动工作台选择 Claude Code 会生成 `/multi-ai` 指令，需复制到在线对话发起。
- **Antigravity — `antigravity`**：适合产品/体验评审、替代方案、资料研究，可做异源复核。只有继承“完全访问 + 不询问”才加 `--dangerously-skip-permissions`；受限时用 `--sandbox`，永不追加绕过标志。无头模式不能可靠地交互批准。额度只展示 Gemini Models 分组，Claude/GPT 分组在多层被过滤；事件返回 `model` 才记录实际模型，否则只能称 Antigravity 平台。思考只有 `thinking_tokens` 计数、无思考文本；内部子代理只显示 ACTIVE（运行中）/ DONE（已完成与耗时）外壳及角色、任务提示预览，内部工具步骤/文本/用量不在父事件流；文件产出按命名 write/edit 工具参数（`requested`）与 provider 事件（`completed` 等）记录，未核实落盘。
- **WorkBuddy — `workbuddy`**：通过本机 WorkBuddy 桌面版自带的无头 CLI 执行。默认读取 WorkBuddy 的 `models.json`，使用第一个支持工具的本地自定义模型（通常是 DeepSeek，不扣 WorkBuddy credits）；成员 `model` 可传 `custom-local:<id>` 或云端模型（如 `glm-5.1`）。WorkBuddy 桌面端登录凭证被其加密，无头 CLI 不能直接复用；云端模型需先在独立的 CodeBuddy CLI 配置中登录。只有继承“完全访问 + 不询问”才传 `--dangerously-skip-permissions`；受限时只用 plan/acceptEdits，不绕过审批。无思考文本与内部子代理明细；文件变更按工具参数/事件报告（未核实落盘）。默认本地模型的会话会持久化到 WorkBuddy 的 `projects/<slug>/<sessionId>.jsonl` 并在 `workbuddy.db` 的 `sessions` 表登记，因此任务可在 WorkBuddy 桌面端原生会话历史中查看并打开（`workbuddy://chat/<sessionId>`）；已运行的桌面端可能需要刷新/重启才显示新会话；云端模型使用独立 `~/.codebuddy` 配置，不进入桌面历史。WorkBuddy credits 由插件通过桌面端 WBIPC 只读更新，与执行所用模型无关。
- **DSH 子代理 — `dsh`**：适合需要“自己上手”的编码、测试、长文或资料整理。派生空对话的独立会话，不污染总监上下文；**只适用于对话发起的工作流**，手动工作台不能直接创建。继承 DSH 的委托权限：可继承的沙箱范围，子代理审批固定为拒绝提权；完全访问下仍有完整沙箱能力。运行期间每 15 秒输出心跳；提示限制调研范围，优先最少文件和可核验结论。只返回最终文本与心跳，无内部工具步骤、思考、用量、子代理或文件清单；失败不会伪造内部过程。

## 官方后端可用性口径

- `ai_workbench_state` 与 `/ai-workbench/api/state` 的 `backends.official.{codex,claudeCode}` 中，`available=true` 仅表示官方 provider 已在 DSH 中注册；`reason: "not-enabled"` 与 `hint` 表示官方包未启用。
- 官方包：`@deepseek-ai/dsh-subagent-codex`（provider `codex`、工具 `subagent_codex`）与 `@deepseek-ai/dsh-subagent-claude-code`（provider `claude-code`、工具 `subagent_claude_code`），版本需与 DSH 匹配（当前 `0.4.0-rc.2`）。
- 官方后端与本地 CLI 路径互不回落；官方后端不继承工作台权限快照，权限由插件 `permissionMode` 配置；发起会话离线或手动工作流无法启动官方后端。
- 两条 Codex 路径各自消耗额度，官方 `subagent_codex` 与工作台 `ai_workbench_*` 可共存，但不要在同一步同时启用并期待合并结果。

## 手动/对话派工与快速选型

- **对话派工**：`/multi-ai` 或项目总监调用 `ai_workbench_create`，可用 `codex / claude / antigravity / workbuddy / dsh`；只有对话发起的工作流可用 `dsh` 与官方后端（需发起会话在线），完成后自动回传汇总。手动新建工作台可直接运行 `codex`（CLI）/ `antigravity` / `workbuddy`；选择 `claude` 或 Codex 官方后端时只生成 `/multi-ai ...` 指令供复制到对话发送（宿主限制），不自动回传。
- **同题评审**：`independent`，`codex + antigravity` 同时盲审；需要第三意见或 WorkBuddy 本地模型时加 `workbuddy`；需要异源最终意见且官方 Claude 已登录可用时可加 `claude`（仅最终答复）；成员互不传答案。
- **实现并复核**：`relay`，`dsh` 实现 → `codex` 验证 → `antigravity` 复核体验。后续成员只看到前位交接摘要，完整报告由总监按需读取。
- 小任务 1–2 位即可；不要把同一角色无意义派给三个平台。某方不可用时 fallback 并告知用户；官方后端失败不要静默改派，需说明原因并由用户决定是否改派本地成员。
