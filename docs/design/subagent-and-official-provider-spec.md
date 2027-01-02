# 内部子代理可见性、官方子代理后端与第二波数据契约

> 状态：调研结论 + 接口规格（只读调研，未改源码/测试/配置/profile）
> 日期：2026-12-31
> 适用：AI 工作台插件 v1.3.0；DSH 0.4.0-rc.2；Codex 0.180.0-alpha.5.1；agy 1.6.7
> 调研范围：Codex / Antigravity 自身启动 subagent 时父进程流式输出；官方 `@deepseek-ai/dsh-subagent-codex`、`@deepseek-ai/dsh-subagent-claude-code` 与 `ctx.subagents`；第二波 state/API 契约。
> 未覆盖：官方插件在运行中的 profile 里启用后的动态联调；Claude 本地 CLI 实测；Codex `ephemeral` 之外的产品配置矩阵；私有存储格式的稳定性承诺。

## 结论摘要

1. **两个引擎都只把“子代理的外壳”放进父进程流式输出，不给内部进度。** Codex 实测只多出 `collab_tool_call`（`spawn_agent`、子线程 `receiver_thread_ids`）与无 ID 的 `sub_agent_activity{kind:"completed"}`；agy 多出 `step_update.step_type:"subagent"`，运行中只有 `role/initial_prompt`，**结束后**才给子 `conversation_id`、`log_uri`、`workspace_uris` 与 `duration_seconds`。子代理自己的工具调用、文本、用量都不在父进程事件流里。（已证实，见 §1）
2. **工作台代码目前直接丢弃了这些事件。** `runCodexTask` 只处理 `thread.started/turn.*/item.*(agent_message、command_execution 等)`，未处理 `collab_tool_call`、`sub_agent_activity`；`runAntigravityTask` 未处理 `step_type:"subagent"`、`text_delta`、`thinking_tokens`。不改引擎也能展示“子代理卡”的最短路径是：事件归一化 + 持久化 `step.subagents[]`。（已证实，见 §1.4、§3）
3. **官方 Codex/Claude Code provider 是“一次性、只看最终答案”的后端。** provider 名默认 `codex` / `claude-code`，工具名 `subagent_codex` / `subagent_claude_code`；每次 run 新建进程/线程，不支持续接/恢复；结果只有最终文本 + `stopReason` + 安全诊断（≤4096 UTF-8 字节），**没有**推理、工具活动、用量、工作区 diff；不回落宿主 CLI。Codex 包内置 `@openai/codex@0.153.4`（宿主是 0.180.0-alpha.5.1），不是同一条路径。（已证实，见 §2.1–2.2）
4. **`ctx.subagents` 可以给工作台调用，但只适合“稳定模式”。** 工作台已 `inject: ['subagents']`；动态探测用 `ctx.subagents.getProvider('codex'|'claude-code')` + `subagent/provider-added|removed` 事件（没有 `listProviders`）；调用 `startActivation({provider,parent,prompt,cwd,signal,delivery:'caller',label})` 返回 `{childId,name,result,dispose}`。硬约束：`parent` 必须是仍在线的**同一个** Agent 实例（现 DSH runner 同样依赖发起会话在线），且外部 provider 不接受 `name`、无 `messageId`。当前 desktop/web/headless profile 均未启用这两个包，探测结果应为不可用并给出启用提示。（已证实/推断，见 §2.3–2.5）
5. **Claude Code 建议“官方后端作稳定模式，本地 CLI 流式适配作增强模式”。** Phase 1 用官方 `claude-code` 后端只拿最终答复（标注“仅最终答复、无用量/工具/推理”，不伪装成完整过程）；Phase 2 自接本地 `claude` CLI 流式协议才能看到工具、文本、用量与产出。两条路径必须由用户显式选择，**禁止静默回落**；两者权限面不同（官方 provider 由插件配置 `permissionMode` 控制，不继承工作台权限快照）。（推断+建议，见 §2.6）
6. **第二波契约：state 版本保持 3，纯增量字段。** `normalizeStep` 增加 `backend`、`reasoning[]`、`subagents[]`、`artifacts[]`；引擎新建步骤即写入默认空值，旧状态归一化为 `backend.id:"legacy"`、`capabilities.subagents:"unknown"`，UI 不对旧步骤显示“没有子代理”的误导提示。事件层定义带 `v:1` 的统一信封并兼容旧 `{kind,text}`；子代理状态只在协议给出终态时标 `completed`，否则 `unknown`。预览 API 只认服务端 artifact id，不认客户端路径，owner 鉴权 + realpath 包含校验 + 大小/二进制/内容类型限制。（设计，见 §3）

---

## 1. 内部子代理可见性实测

### 1.1 环境与探针方法

| 项 | 值 | 证据 |
|---|---|---|
| Codex CLI | `codex-cli 0.180.0-alpha.5.1` | `C:\Program Files\WindowsApps\OpenAI.Codex_26.1218.14179.0_x64__2p2nqsd0c76g0\app\resources\codex.exe --version` |
| agy CLI | `1.6.7` | `%LOCALAPPDATA%\agy\bin\agy.exe --version` |
| Codex 特性 | `multi_agent` deprecated **true**；`multi_agent_v2` stable **false** | `codex features list` |
| agy 能力 | 工具列表含 `invoke_subagent`、`manage_subagents`、`define_subagent`、`browser_subagent`、`run_workflow` | 探针 `init.init.tools`；`agy changelog` 多处提到 subagent 详情视图、嵌套深度默认 5、`/swarm` |

探针均在 `%TEMP%\wb-spec-probe\run-*` 的空目录中运行，只读/低风险提示词，短超时，结束后删除（未在仓库留下文件）。[已证实]

### 1.2 Codex：3 次极短探针

命令骨架（答案从 stdin 传入）：

```powershell
$prompt | & $codex exec --json --skip-git-repo-check --sandbox read-only --color never --effort low '<prompt>' `
  1> stdout.ndjson 2> stderr.txt
```

| 编号 | 参数差异 | 耗时/退出 | 结果 |
|---|---|---|---|
| C1 | 加 `--subagents`、`--ephemeral`、`-c model_reasoning_effort="low"` | 47.4s / 0 | 父级产出 12 行 NDJSON；子代理**实际启动失败** |
| C2 | 加 `--subagents`，**去掉 `--ephemeral`**，子任务要求执行 `echo CHILD-STEP-OK` | 45.7s / 0 | 子代理成功；父级 11 行；子线程 rollout 文件存在 |
| C3 | 与工作台现有参数一致（`--json --skip-git-repo-check --sandbox read-only --color never --effort low`，**不传 `--subagents`**） | 45.2s / 0 | 仍可启动子代理；事件形态同 C2 |

**C2 完整事件序列（节选关键字段，已证实）：**

```json
{"type":"thread.started","thread_id":"01a2cb35-9086-7122-90ca-667fc3ed7d77"}
{"type":"item.started","item":{"id":"item_1","type":"collab_tool_call","tool":"spawn_agent","sender_thread_id":"01a2cb35-9086-...","receiver_thread_ids":["01a2cb35-bbbe-7612-9ee4-7eef81f534c2"],"prompt":null,"agents_states":{},"status":"in_progress"}}
{"type":"item.completed","item":{"id":"item_1","type":"collab_tool_call","tool":"spawn_agent","receiver_thread_ids":["01a2cb35-bbbe-..."],"prompt":null,"agents_states":{},"status":"completed"}}
{"type":"item.started","item":{"id":"item_2","type":"collab_tool_call","tool":"wait","receiver_thread_ids":[],"status":"in_progress"}}
{"type":"item.started","item":{"id":"item_3","type":"sub_agent_activity","kind":"completed"}}
{"type":"item.completed","item":{"id":"item_3","type":"sub_agent_activity","kind":"completed"}}
{"type":"item.completed","item":{"id":"item_4","type":"agent_message","text":"DONE CHILD-STEP-OK","phase":"final_answer"}}
{"type":"turn.completed","usage":{"input_tokens":44531,"cached_input_tokens":40987,"cache_write_input_tokens":0,"output_tokens":95,"reasoning_output_tokens":0}}
```

**暴露了什么：**

| 关注点 | 是否暴露 | 字段/说明 |
|---|---|---|
| 子代理 ID | 是 | `receiver_thread_ids[]`（子线程 id）。C1 中因 `--ephemeral` 启动失败仍给出 id |
| 状态 | 部分 | `collab_tool_call.status`（in_progress/completed）是**工具调用状态**；`sub_agent_activity.kind:"completed"` 无子 id，且 C1 启动失败时同样出现 —— 不能据此断言子代理成功 |
| 子代理工具调用 | 否 | C2 子代理执行了 `run_command`（`echo CHILD-STEP-OK`），父级 stdout 无该事件 |
| 子代理文本 | 否 | 子代理的答复只通过父级最终 `agent_message` 被转述（“DONE CHILD-STEP-OK”），无独立子消息事件 |
| 子代理用量 | 否 | `turn.completed.usage` 是父线程回合用量，无子线程分项 |
| 实时进度 | 仅外壳 | `spawn_agent`/`wait` 的 started/completed 会实时到达；子线程内部步骤不进入父级流 |

**重要边界（已证实）：**

- C1 的 stderr：`collab spawn failed: Fatal error: failed to load model context for thread 01a2cb34-...: invalid thread-store request: no rollout found for thread id ...`。但父级仍输出 `sub_agent_activity{kind:"completed"}` 并给出“DONE PONG”。→ **不要把 `sub_agent_activity.completed` 当作子代理完成；也不要给 Codex 传 `--ephemeral` 去跑可能使用子代理的任务。** 当前工作台 `codexTaskArgs` 未使用 `--ephemeral`，无此问题（C3 验证）。
- C3 证明 `--subagents` 不是必需；工作台当前参数下 Codex 仍默认拥有子代理工具。
- C1 出现 `item.type:"tool_call", tool:"collaborationspawn_agent"`，C2/C3 没有；此事件不稳定，不应作为契约依赖。
- **子线程 rollout 确实落盘**：`C:\Users\<user>\.codex\sessions\2026\12\31\rollout-2026-12-31T16-27-06-01a2cb35-bbbe-7612-9ee4-7eef81f534c2.jsonl`（147,843 字节），首行含 `session_meta`（`id`、`forked_from_id`、`parent_thread_id`），内含子线程完整记录。[已证实存在；内容为产品内部格式 → 推断可用于“增强读取”，但不作为本波契约]
- Codex 的 `reasoning` 摘要事件在本轮低 effort 样本中**未出现**（`reasoning_output_tokens:0`）；按 `item.type:"reasoning"` 预留，实际字段形态待实测（`--effort` 更高时再核）。

### 1.3 Antigravity：1 次探针

```powershell
'{"event":"user","message":{"content":"... invoke_subagent ..."}}' |
  & $agy --dangerously-skip-permissions --output-format stream-json --input-format stream-json --effort low
```

耗时 28.2s，退出 0，11 行 NDJSON；空临时目录。关键事件（已证实）：

```json
{"event":"init","conversation_id":"627bc5a2-...","init":{"cwd":"C:\\Users\\<user>\\AppData\\Local\\Temp\\wb-spec-probe\\run-agy","tools":["...","invoke_subagent","manage_subagents","define_subagent","run_workflow","wait","run_command","..."],"permission_mode":"always-proceed"}}
{"event":"step_update","step_update":{"step_index":2,"state":"ACTIVE","step_type":"subagent","tool_name":"invoke_subagent","subagent_info":{"subagents":[{"type_name":"self","role":"Shell Command Runner","initial_prompt":"Run the shell command \"echo CHILD-STEP-OK\" and reply with its exact output."}]}}}
{"event":"step_update","step_update":{"step_index":2,"state":"DONE","step_type":"subagent","tool_name":"invoke_subagent","duration_seconds":2.4706326,"subagent_info":{"subagents":[{"type_name":"self","role":"Shell Command Runner","initial_prompt":"Run the shell command ...","conversation_id":"9c9667a0-743b-45c9-aa1c-ba2eb668d63c","log_uri":"file:///C:/Users/<user>/.gemini/antigravity-cli/brain/9c9667a0-743b-45c9-aa1c-ba2eb668d63c/.system_generated/logs/transcript.jsonl","workspace_uris":["file:///C:/Users/<user>/AppData/Local/Temp/wb-spec-probe/run-agy"]}],"}}}
{"event":"result","result":{"status":"SUCCESS","response":"Waiting for the subagent to complete the command.\nDONE CHILD-STEP-OK\n","duration_seconds":20.4053144,"num_turns":1,"usage":{"input_tokens":17333,"output_tokens":245,"thinking_tokens":174,"cache_read_tokens":21065,"total_tokens":17578}}}
```

另外观察到：`agent_response` 步骤的 `step_update` 带 `state:ACTIVE/DONE`、`text_delta`、`usage`（每个 agent 步骤含 `input_tokens/output_tokens/thinking_tokens/cache_read_tokens/total_tokens`、`duration_seconds`）。[已证实]

**暴露了什么：**

| 关注点 | 是否暴露 | 字段/说明 |
|---|---|---|
| 子代理 ID | 结束后是 | ACTIVE 时无 `conversation_id`；DONE 时给子 `conversation_id`。可用 `step_index` + `subagents[]` 下标/role/initial_prompt 关联两阶段 |
| 状态 | 是 | `state:ACTIVE` → 运行中；`state:DONE` + `duration_seconds` → 完成；无失败态样本（待实测） |
| 角色/名称 | 是 | `role`（如 `Shell Command Runner`）、`type_name`（如 `self`） |
| 任务提示 | 是 | `initial_prompt`（可能含敏感内容，需截断/脱敏） |
| 子代理工具调用/文本 | 否（父流） | 子代理执行了 `run_command`；父流只有 `subagent` 步骤。**但** DONE 的 `log_uri` 指向子会话 transcript 文件，本地可读（见下） |
| 子代理用量 | 否（父流） | 子 transcript 行内有 `input_tokens/cache_read_tokens/output_tokens`；父 `result.usage` 不含子分项 |
| 实时进度 | 外壳实时，细节结束后可得 | ACTIVE 事件在子代理运行期间到达（本次子代理约 2.47s，父级总 20.4s）；子 transcript 仅 DONE 时给出 URI |
| 推理/思维链 | 否 | 只有 `thinking_tokens` 计数（在 `usage` 内），无思考文本；`text_delta` 是助手正文（含 commentary） |

**子 transcript 实测（仅作证据，不作为公开契约）：** `file:///.../brain/9c9667a0-....system_generated/logs/transcript.jsonl` 实际存在，1947 字节 6 行，含 `PLANNER_RESPONSE`（`tool_calls:[{name:"run_command",args:{CommandLine:"\"echo CHILD-STEP-OK\""...}}]`、tokens、model）与命令输出行。→ 若未来做“查看子代理记录”，数据可得，但属于 CLI 私有目录/格式，且位于 workflow cwd 之外，须单独治理。

### 1.4 现状代码对照（工作台目前忽略了什么）

- `runCodexTask` 的 NDJSON 分支只识别 `thread.started`、`turn.started`、`item.started|item.completed`（仅 `agent_message` 与若干 `type`）、`turn.completed`、`turn.failed`、`error`；`collab_tool_call`、`sub_agent_activity` 走不到任何分支（`summarizeCodexItem` 的 default 也不含这两类）。[已证实，见 `lib/providers.js` 函数 `runCodexTask` / `summarizeCodexItem`]
- `runAntigravityTask` 的 `step_update` 分支只识别 `step_type === 'tool'` 与 `step_type === 'agent_response'`（后者只发一次“正在生成回复…”）；`step_type:'subagent'`、`thinking_tokens`、`text_delta` 增量均未使用；`usage` 只在最终 `result` 里取。[已证实，见 `lib/providers.js` 函数 `runAntigravityTask`]
- 引擎事件只有 `{kind:'system'|'tool'|'assistant'|'error', text}`，写入 `step.logs`（最多 180 条 × 800 字符），`step.activity` 只保留最后一句；没有子代理/推理/产出的持久化位置。[已证实，见 `lib/engine.js` `onEvent`/`log()` 与 `MAX_LOG_ENTRIES`]
- 前端以 1.2s–1.5s 轮询运行中工作流（`client.js` `schedule(1200)` / `delay=1500`），不是 SSE；因此“实时”粒度约 1–2 秒，足够展示外壳进度。[已证实]
- 说明：调研期间工作区正被并行修改（`git status` 有大量未提交改动，`lib/providers.js` 在读取时出现重复的 `redactSecrets` 声明，导致 `import('./lib/providers.js')` 动态探针报 `Identifier 'redactSecrets' has already been declared`）。本文对其只做静态引用，行号可能随并行改动漂移，以函数名为准。

### 1.5 UI 建议

**A. 协议支持时：成员详情内的“子代理”区块（step.subagents 非空即出现）**

- 区块标题：`子代理 · N 个 · M 运行中`；无子代理时不显示空区块。
- 卡片字段（按重要性）：状态点/文案 → 角色或名称（`role`/`name`）→ 已耗时（`startedAt` 起本地每秒刷新）→ 来源徽标（`Codex 内部子线程` / `Antigravity 子代理`）→ 原生 ID 短码（前 8 位，可复制）→ 任务提示预览（2 行，点击展开，敏感串脱敏）→ 状态未知时的灰字说明。
- 层级：用 `parentId` 建树，缩进 + 连接线；一级默认展开，二级及以下默认折叠；深度按引擎上限（agy 默认 5）显示，不假设固定 1 层。
- 状态文案必须诚实：
  - Codex：`spawn_agent` 完成 → “已创建（运行中/等待中）”；`sub_agent_activity.completed` 不单独驱动子卡完成；父回合结束时仍无终态 → “状态未知（CLI 未回传终态）”。不显示“已完成”。
  - agy：ACTIVE → “运行中”；DONE → “已完成 · 2.5s”，并出现“查看子会话记录”入口（见下）。
- 交互：
  - 点击卡片展开任务提示、耗时、原生 ID；
  - “查看子会话记录”（仅 agy 且有 `log_uri`）打开只读抽屉，展示子会话的工具调用/文本/token；数据由服务端按本次 run 记录的引用读取，**不接受客户端传路径**；读不到时显示“记录不可用”，不报绝对路径；
  - “复制原生 ID”用于在 Codex/Antigravity 自己的界面里继续排查；
  - 不提供“从工作台向内部子代理发消息/续接”（协议不支持，官方 provider 也不支持）。
- 另加“进度条”式提示：`step.activity` 最新一句 + `usage.reasoningTokens/thinking_tokens` 显示“思考中（约 N tokens）”，但**不伪造思维链文本**；只有 provider 真正给了 reasoning summary/text 才放进 `step.reasoning[]`。

**B. 协议不支持或状态缺失时：降级提示（不阻断使用）**

- 能力位 `backend.capabilities.subagents`：
  - `'none'`：成员详情底部一行灰字：“此 AI 未回传内部子代理信息；如需完整过程，可把任务拆成顶层并行成员。”
  - `'status-only'`（Codex）：区块下加一行：“Codex 仅回传子代理 ID 与活动信号，子代理内部工具步骤/思维链不会进入工作台。”
  - `'unknown'`（旧状态）：不显示任何能力断言，避免误导。
- 出现子代理事件但无终态：统一显示“状态未知（CLI 未回传）”，不猜成功。
- 子代理失败/父级失败：父级徽标显示失败；子卡保留“状态未知/已取消”，不把父级失败归因给每个子代理。

**C. 替代方案：把复杂工作拆成顶层并行成员**

- 需要“过程完全可见、可单独取消/重试、单独用量与产出”时，用工作台 `independent` 模式把子任务拆成多个顶层 step（每个 step 一个成员），证据优先；有前后依赖用 `relay`。
- 文档/skill（`skills/multi-ai`）建议写清：
  - 内部子代理 = 该 AI 的私有执行细节，工作台只能显示外壳（Codex）或角色/提示词 + 结束记录（agy）；
  - 顶层并行成员 = 工作台原生一等公民（独立日志、用量、artifacts、取消、产物落盘在 workflow cwd）；
  - 代价：顶层成员各自独立进程/额度，启动开销更大；不要为了“看进度”把本该一次完成的小任务无限拆碎。
- 不建议让工作台去“抢管”Codex/Antigravity 的内部子代理；定位仍是编排与审计层。

---

## 2. 官方子代理与 ctx.subagents 接口

### 2.1 包与版本（npm 元数据 + tarball 只读核对）

| 包 | 版本 | 关键依赖 | 说明 |
|---|---|---|---|
| `@deepseek-ai/dsh-subagent-codex` | `0.4.0-rc.2` | `@openai/codex@0.153.4`、`dsh-tool-subagent@0.4.0-rc.2` | 通过官方 Codex **app-server** 协议；自带固定版本 CLI，不使用宿主 `codex.exe` |
| `@deepseek-ai/dsh-subagent-claude-code` | `0.4.0-rc.2` | `@anthropic-ai/claude-agent-sdk@0.3.263`、`@anthropic-ai/sdk@0.93.0` | 通过官方 Agent SDK；不检查 `PATH`、不回落宿主 `claude` |
| `@deepseek-ai/dsh-subagent`（服务） | `0.4.0-rc.2`（asar 内） | — | `ctx.subagents` 的契约 |

- 核对来源：`npm view` / `npm pack` 到 `%TEMP%`（未安装到 profile）；DSH 运行时版本 `runtime.json: "desktopVersion": "0.4.0-rc.2"`，`app.asar` 内 `dsh/node_modules/@deepseek-ai/dsh-subagent/package.json` 为 `0.4.0-rc.2`。全局 npm 的 `dsh` 是 `0.3.0-rc.4`，**不是**当前运行版本，不应作为依据。[已证实]
- 当前 profile：`desktop`、`web`、`headless` 的 `package.json -> dsh.profile.bundles` 均无 `subagent-codex` / `subagent-claude-code`；desktop 的 `node_modules` 只有链接的 `@local/dsh-ai-workbench`。→ **未安装/未启用**（官方包 README：条目离线可见，启用时才安装并选中 profile 层）。[已证实]

### 2.2 官方 provider 契约（README 0.4.0-rc.2）

| 项 | `dsh-subagent-codex` | `dsh-subagent-claude-code` |
|---|---|---|
| 默认 `providerName` | `codex` | `claude-code` |
| 工具名（bundle 插入的 Host 行） | `subagent_codex`（行 id `tool-subagent-codex`） | `subagent_claude_code`（行 id `tool-subagent-claude-code`） |
| 工具行配置 | `provider: codex`、`toolName: subagent_codex`、`maxDepth: provider-managed` | `provider: claude-code`、`toolName: subagent_claude_code`、`maxDepth: provider-managed` |
| `model` | 可选；固定每个 thread；缺省用原生选择 | 可选；固定每个 query；缺省不覆盖 |
| `env` | 显式子进程环境，叠加在“凭据清洗后的父环境”上 | 同上（SDK/CLI 环境） |
| `permissionMode` | `never`（默认，approvalPolicy:never，sandbox 省略）/ `approve-for-me`（on-request + auto_review + workspace-write）/ `dangerously-bypass-approvals-and-sandbox`（never + danger-full-access） | `dontAsk`（默认）/ `acceptEdits` / `auto` / `plan` / `bypassPermissions` |
| `disposeGraceMs` | 3000（上限受 timer 限制） | 3000 |
| 运行形态 | 每次 run：新 app-server、新 ephemeral thread、一次 turn；无续接/恢复/池化 | 每次 run：新 SDK query、新 CLI 进程、非持久化 session；无续接/恢复/池化 |
| 结果 | 最新 `final_answer` → 无则 `partial_answer` → 无则 `phase:null`；**commentary 永不入选**；其它 phase 直接失败；成功但无正文 → error | 只接受 `result{subtype:"success",is_error:false,result 非空}` 且迭代正常结束；其他一律映射为固定类别错误 |
| 暴露给父级 | 最终答案，或 `stopReason` + 可选安全诊断；父 Session 另存外部任务身份与终态结果；**推理、工具活动、原始 stderr、工作区 diff 不进入父 Session** | 同上 |
| 失败/取消 | 不发通知由 provider 休眠，首次委派 `initialize` 失败（安全 `unknown` 类别）；取消 → `aborted`；无宿主 CLI 回落 | SDK 启动边界 `query-start`/`unknown`；取消 → `aborted`；原始错误只进内部 cause/宿主日志；无宿主 CLI 回落 |
| 凭据 | 清洗环境中的凭据型变量后再叠加显式 `env`；不发现模型/不选 `modelProvider`/`serviceTier`/无 fallback | 不复制/过滤设置文件、不创建登录态、不检查 PATH；`settingSources` 省略，读取宿主正常 user/project/local 设置 |
| 预设可见性 | 内置 `chat` 预设**排除** `subagent_codex`；其他内置预设（含 minimal）可用 | 内置 `chat` 预设**排除** `subagent_claude_code`；其他内置预设可用 |

[已证实：两包 `README.md` §Use this package / §What you get / §Failure and recovery / §Run flow；`package.json` dependencies。]

**限制清单（给 UI/引擎的硬边界）：**

1. 一次性：不接受后续消息、不支持 resume/冷恢复；不可续接。
2. 只回最终文本或安全诊断（诊断 ≤4096 UTF-8 字节，provider 保证不含工具输入/文件内容/环境变量/凭据/原始协议载荷）；**无用量、无工具活动、无推理、无内部进度、无工作区 diff**。
3. 取消：调用方 `signal` 在发布前取消；发布后由 `dispose()` 精确取消该次 activation。
4. 外部 provider 的 child 不进入本地 catalog（`delivery:'caller'` 时无 `name` 参数、无 `messageId`；激活名是 Session id）。
5. 版本绑定：包版本与 DSH 版本严格对应（`0.4.0-rc.2`）；升级 DSH 时两个包必须匹配升级。

### 2.3 `ctx.subagents` 服务（DSH 0.4.0-rc.2 源码）

**服务与注入**：`ctx.subagents` 是 `SubagentRuntime`（Cordis 服务名 `subagents`）；provider 插件声明 `inject = ['subagents','subprocess']` 并 `ctx.subagents.registerProvider(new XxxProvider(...))`。工作台 `index.js` 已 `inject = ['webServer','tools','skills','subagents']`。[已证实：`index.js:17`；asar `dsh-subagent/src/index.ts`、两官方包 `src/index.ts`]

**公开方法（`SubagentRuntime`，asar `src/index.ts`）：**

| 方法 | 用途 / 语义 |
|---|---|
| `registerProvider(provider)` | 按 `provider.name` 唯一注册；effect 作用域、可 HMR；移除只阻止新 start，不撤销已返回给持有者的 run；同名抛 `DUPLICATE_PROVIDER` |
| `getProvider(name)` | 返回 provider 或 `undefined`；**没有** `listProviders()` |
| `startActivation(spec)` | 发布一次受管子执行；返回 `SubagentActivation`；先校验 provider/能力/父 Agent 精确身份 |
| `rootOf(agent)` / `namesOf(agent)` / `resolveName(caller,name,signal)` | 归属、命名查询（工作台现有 `isSubagentCaller` 使用 `rootOf`） |
| `capacityOf(caller)` / `listDescendants(rootSessionId,signal)` | 配额/子代理目录（非本次核心） |
| `interrupt` / `drainDescendants` / `prompt` / `interruptByUser` / `selectModelByUser` / `waitForTreeWork` | 控制面；本波不需要 |

**调用签名（`startActivation`）：**

```ts
startActivation({
  provider: string,            // 注册名，如 'codex' / 'claude-code' / 'spawn'
  label: string,               // 目录/显示标签
  prompt: ContentBlock[],      // 非空文本块
  parent: Agent,               // 必须满足 ctx.agents.get(parent.id) === parent
  signal: AbortSignal,         // 发布前取消；发布后用 dispose()
  delivery: 'parent' | 'caller',
  name?: string,               // 请求名；外部 provider（delivery:'caller' 且非本地）会拒绝
  childId?: SessionId,         // 仅本地 provider
  cwd?: string,                // 可选；相对父当前目录解析；外部 provider 要求可进入且绝对
  agentPreset?: string,        // 需 provider.capabilities.agentPreset 且不继承父上下文
  agentOptions?: AgentOptions, // 需 provider.capabilities.agentOptions
  maxDepth?: number            // 需 provider.capabilities.depthLimit
}): Promise<SubagentActivation>
```

返回：

```ts
interface SubagentActivation {
  childId: SessionId
  name: string                 // 外部 provider：通常是 Session id
  messageId?: MessageId        // 仅本地子代理有
  result: Promise<{
    output: readonly ContentBlock[]
    diagnostic?: string        // ≤4096 UTF-8 字节，安全文本
    stopReason: 'completed' | 'aborted' | 'error' | 'max-tokens' | 'refusal' | 扩展值
  }>
  dispose(): Promise<void>     // 只取消这一次 activation；teardown 失败时 reject
}
```

**权限/取消/结果语义（源码 + README）：**

- `startActivation` 校验 `ctx.get('agents')?.get(spec.parent.id) === spec.parent`，否则 `UNAUTHORIZED`；provider 缺失 `NO_PROVIDER`；启动期间 provider 被替换 `PROVIDER_CHANGED`；外部 provider 传 `childId` → `UNSUPPORTED_CAPABILITY`。
- 结果在 teardown、容量释放、通知之后结算；携带最终输出（最后一个非空 assistant 消息，否则累计文本）、`stopReason`、可选诊断。取消：`abort` 在发布前由 provider 清理后拒绝；发布后调用方持有 `dispose()`。
- 能力声明：provider 必须声明 `continuable:true` 或实现 `start(request)`；外部 provider 的 `capabilities.agentOptions/agentPreset/depthLimit` 按需校验。官方两个 provider 都是 `start()` 型（`continuable` 未声明）。
- 生命周期事件：`subagent/provider-added(provider)`、`subagent/provider-removed(name)`、`subagent/start(info)`、`subagent/end(info)`。`info = {runId, provider, parentSessionId, id, local}`；`end` 追加 `stopReason` 与可选 `lastAssistantMessage`。这些是**观察用**，不承载逐 tool/逐 token 进度。
- README 明确：插件可在父 step 期间或之外调用 `startActivation()`；但父 Agent 必须存活。**工作台现有 DSH runner 正是从 `ctx.get('agents')?.get(parentSessionId)` 取父 Agent，取不到就失败并提示改派**（`index.js` `installDshRunner`，约 538–600 行）。[已证实]

### 2.4 工作台如何动态探测官方 provider

```text
加载时 / 收到事件时：
  const runtime = ctx.get('subagents')
  availableCodex  = Boolean(runtime?.getProvider(configuredCodexName))
  availableClaude = Boolean(runtime?.getProvider(configuredClaudeName))
订阅（disposer 随插件卸载）：
  ctx.on('subagent/provider-added', refresh)
  ctx.on('subagent/provider-removed', refresh)
```

- 默认探测名 `codex` / `claude-code`；因 `providerName` 可被用户在插件行配置，工作台应允许配置/覆盖两个名字（建议 `officialProviders: { codex: 'codex', claudeCode: 'claude-code' }`，1–64 字符、启动时校验）。**没有** `listProviders`，不要读 provider 内部字段或直接 `new` 官方 Provider 类。
- 曝光位置：并入 `GET /ai-workbench/api/state` 的 `backends`（或新增 `/backends`），形如：

```json
{ "official": {
  "codex":  { "available": false, "providerName": "codex",  "toolName": "subagent_codex",  "reason": "not-enabled" },
  "claudeCode": { "available": false, "providerName": "claude-code", "toolName": "subagent_claude_code", "reason": "not-enabled" }
} }
```

- 判定“未启用”的 UI 文案：`官方 Codex 子代理未启用（@deepseek-ai/dsh-subagent-codex）。请在 DSH 插件页启用后重试；工作台不会回落到本地 codex CLI。` Claude 同理。
- 注意：官方工具是否对**聊天模型**可见还受预设限制（`chat` 预设排除两者）。工作台引擎直接走 `ctx.subagents.startActivation` 不受工具预设限制；若希望聊天模型直接调官方工具，用户需换用包含该工具的预设，这是与工作台成员不同的一条路径。[推断：README 明示预设排除；直接服务调用不经过工具表]

### 2.5 能否通过共享 `subagents` 服务调用？结论与前置条件

**可以**（已具备依赖注入与调用先例：`installDshRunner` 已用 `ctx.subagents.startActivation({provider:'spawn',parent,prompt,cwd,label,signal,delivery:'caller'})`）。建议引擎对官方后端做最小包装：

```text
parent = ctx.get('agents')?.get(workflow.originSessionId)
if (!parent) -> 失败并提示“发起会话不在线，官方后端无法启动；请改用本地 CLI 成员或重新发起”
provider = ctx.get('subagents')?.getProvider(configuredName)
if (!provider) -> 失败并提示启用官方插件（不回落）
activation = await ctx.subagents.startActivation({
  provider: configuredName, parent, prompt: [{type:'text', text: prompt}],
  cwd: workflow.cwd, label: `AI 工作台 · ${workflow.title} · 第 ${n} 步`,
  signal, delivery: 'caller'
})
// 不传 name / childId / agentPreset（外部 provider 不支持）
result = await activation.result
stopReason -> 状态映射；diagnostic -> 失败文案；output 的 text 块拼接 -> step.output
```

- 取消/超时：现有引擎的 `AbortController.signal` 可直接传入；`abort` 后调用 `activation.dispose()`（参照现 DSH runner）。结果返回后释放。
- 元数据：`step.backend = {id:'claude-code-official', provider: configuredName, ...}`；`step.subagents` 为空（子代理在官方 provider 内部，工作台看不到）；`step.usage = null`；`step.reasoning = []`；`step.artifacts` 仅能由工作区扫描补（见 §3.5），provider 不给 diff。
- 权限：**不继承**工作台 `workflow.permission`。官方 provider 的权限由插件行 `permissionMode` 决定：Codex 默认 `never`（不请求批准，沿用原生 sandbox 默认，不等于 danger-full-access）；Claude 默认 `dontAsk`（未预先授权的操作直接拒绝）。UI 必须在后端说明里显示当前模式，不能暗示“选了完全访问就自动放开”；要放开需用户在插件配置中显式选择对应 `permissionMode`（如 `dangerously-bypass-approvals-and-sandbox` / `bypassPermissions`），并由工作台在启动前检查并提示风险（工作台无法从 `getProvider` 必然读到该配置，保守做法是只作提示、不自动改）。
- 并发/额度：官方后端每次 run 新起进程/线程，与工作台本地 Codex/Antigravity 适配是不同路径、各自消耗额度；工作台并发上限照旧（`MAX_CONCURRENT_WORKFLOWS_CAP=8`）。
- 启动失败语义：`NO_PROVIDER`/`PROVIDER_CHANGED`/`UNAUTHORIZED`/`UNSUPPORTED_CAPABILITY` 等 `SubagentError` 直接映射为成员失败原因（安全文案，不拼原始堆栈）；`stopReason` 非 `completed` 但已有 `output` 时按现有约定保留部分文本并标失败。

### 2.6 Claude Code：Phase 1 官方后端 vs Phase 2 本地 CLI 流式增强

| 维度 | Phase 1：官方 `claude-code` provider | Phase 2：自接本地 `claude` CLI 流式 |
|---|---|---|
| 接入方式 | `ctx.subagents` + 官方包（`@anthropic-ai/claude-agent-sdk@0.3.263` 随包固定） | 自建子进程适配（沿用 codex/agy 适配模式） |
| 稳定性/维护 | 官方维护，跟 DSH 版本走；升级成本低 | 跟 Claude CLI 版本与流式 JSON 格式走；需持续维护 |
| 可见性 | 仅最终答复/停止原因/安全诊断；无用例、工具、推理、内部进度、diff | 可保留文本/工具事件/用量/可识别产出（取决于 CLI 协议实测） |
| 登录/环境 | 不复制/过滤设置、不创建登录态、不检查 PATH、不回落宿主 claude；用宿主正常设置 | 依赖本机已安装/已登录的 claude CLI 与其环境；凭据清洗需自定义 |
| 权限 | 插件行 `permissionMode`（默认 dontAsk） | 工作台权限快照映射到 CLI 标志（需逐版本核对） |
| 适用 | 无人值守、只要结论、要求稳 | 需要看过程、用量、产出与中途取消审计 |
| 失败/降级 | provider 未启用 → 明确报错；不回落本地 | CLI 缺失/未登录 → 明确报错；不回落官方 |

**建议**：第二波先交付 Phase 1（可选后端 `claude-code-official`，在成员选择器里标注“官方 · 仅最终答复/无用量”），同时把新的统一事件信封、artifact 提取和 `step.backend` 能力位打牢；Phase 2 作为用户显式选择的增强后端（`claude-code-cli`）另开任务，先实测本机 `claude` CLI 的流式事件（本轮未测，待实测）。两条路径均**不得静默回落**；官方包不可用时错误提示应引导去插件页启用，而不是改用本地 CLI。

### 2.7 两条 Codex 路径的共存与边界

- 工具名不冲突：工作台工具仍是 `ai_workbench_*`；官方是 `subagent_codex`。但若预设同时暴露两者，模型可能优先用官方工具做“顺手一委派”。
- 使用边界（写进 README/skill）：
  - 工作台成员（本地 Codex 适配）：需要工作台过程日志、用量、产出、取消/重试、成员头像与配额统计时用；
  - 官方 `subagent_codex` / `codex` provider：只要最终答案、偏无人值守的临时委派，或用户明确希望用官方稳定后端时用；
  - 两者分别计费/耗额度，同一 profile 可共存，但不要在同一工作流里对同一步同时启用两种执行并期待合并结果。
- 版本差异（Codex 0.153.4 内置 vs 宿主 0.180.0-alpha.5.1）意味着行为/默认模型可能不同；文档不要声称“完全等价”。

---

## 3. 第二波数据契约（兼容 v3 state.json）

### 3.1 版本与兼容策略

- **保持 `CURRENT_STATE_VERSION = 3`**（`lib/persistence.js:12`），只加可选字段。理由：`engine.normalizeState` 对任何 `version !== CURRENT_STATE_VERSION` 的读取都会触发 `preserveLegacy` 备份并提示迁移（`lib/engine.js` `loadState`/`normalizeState` 附近，约 451、479 行）；纯增量字段无需打断用户。
- 旧读者（v1.3.0）会忽略未知字段并在下次保存时丢弃——可接受的回滚代价，文档注明。
- 新引擎写入时**总是**给出 `backend/reasoning/subagents/artifacts` 四个字段（旧步骤归一化为默认值）；读取时对缺失/畸形字段一律容错（丢弃坏条目，不抛错）。
- `getWorkflow(id)` 返回 `structuredClone(workflow)`，新字段会自动进入前端；列表接口只回 `id/index/agent/status`，不需要改。[已证实：`lib/engine.js` `getWorkflow`]

### 3.2 `step.backend`（新增，对象，约 ≤1 KiB）

```ts
interface StepBackend {
  id: 'codex-cli' | 'antigravity-cli' | 'workbuddy-cli' | 'dsh-subagent'
    | 'claude-code-official' | 'claude-code-cli' | 'legacy' | 'unknown'
  agent: string                 // 原 step.agent，冗余便于独立解读
  provider?: string             // 官方 provider 注册名（仅 official）
  tool?: string                 // 官方工具名（仅 official）
  streaming: boolean            // 是否走流式事件
  capabilities: {
    reasoning: 'content' | 'tokens-only' | 'none' | 'unknown'  // 是否能看到推理文本；tokens-only=只有计数
    toolActivity: boolean
    usage: 'full' | 'parent-only' | 'none' | 'unknown'
    subagents: 'detailed' | 'status-only' | 'none' | 'unknown'
    artifacts: 'reported' | 'scan' | 'none' | 'unknown'
  }
  startedAt?: number            // 快照时间（epoch ms）
}
```

- 新步骤默认值：
  - `codex-cli`：`{streaming:true, capabilities:{reasoning:'unknown'（待 Codex reasoning 实测后改 content/none）, toolActivity:true, usage:'full', subagents:'status-only', artifacts:'reported'}}`
  - `antigravity-cli`：`{streaming:true, capabilities:{reasoning:'tokens-only', toolActivity:true, usage:'full', subagents:'detailed', artifacts:'reported'}}`
  - `claude-code-official`：`{streaming:false, capabilities:{reasoning:'none', toolActivity:false, usage:'none', subagents:'none', artifacts:'none'}}`
  - `claude-code-cli`：待实测后填写（建议 `unknown` 起步）
  - 旧步骤：`{id:'legacy', agent: step.agent ?? 'unknown', streaming:false, capabilities:{reasoning:'unknown', toolActivity:true, usage: step.usage ? 'full' : 'unknown', subagents:'unknown', artifacts:'unknown'}}`
- UI 只依据这些能力位决定是否显示“无过程/仅状态”的提示；`unknown` 一律不显示能力断言。

### 3.3 `step.reasoning[]`（新增，数组）

```ts
interface StepReasoningEntry {
  id: string                 // 稳定 id：provider 原生 id，或 `${backend}:${seq}`
  seq: number                // step 内单调递增（引擎分配）
  at: number                 // epoch ms（provider 时间缺失时用接收时间）
  kind: 'summary' | 'text'   // summary=模型/产品给出的推理摘要；text=可见推理文本
  text: string               // 裁剪后文本
  truncated?: boolean        // 是否因上限被截断
  tokens?: number            // 该段结束时已知的 reasoning/thinking token 数（可选）
}
```

- 语义：**只放 provider 真正提供的推理内容**。目前实测 agy 只有 `thinking_tokens` 计数、无思考文本 → `reasoning:[]`，计数记入 `usage.reasoningTokens`（现有 `summarizeUsage` 已统计）；Codex 的 reasoning 摘要事件未实测。不要用助手正文、工具日志冒充思维链。
- 上限：单条 `text` ≤ 2000 字符；每 step ≤ 160 条；序列化总量 ≤ 64 KiB。超限：先截断超长条目（保留头尾各 800 字符，中间标记 `…（已截断）…`，`truncated:true`），再丢最旧且非当前的条目（保留最近 20 条）。
- 去重：同一 `id` 的流式更新替换原条目（若 provider 给 delta，引擎累积后写入，单条仍受 2000 字符限制）；`summary` 与 `text` 同文时保留 `summary`。
- 时间戳：`at` 用接收时间；引擎保证同 step `seq` 严格递增。

### 3.4 `step.subagents[]`（新增，数组，扁平 + parentId）

```ts
interface StepSubagentEntry {
  id: string                 // 稳定本地 id：`${source}:${nativeId ?? firstSeq}`
  parentId: string | null    // null=成员直接子代理；嵌套时指向父条目 id
  source: 'codex' | 'antigravity' | 'workbuddy' | 'claude' | 'dsh' | 'other'
  nativeId: string | null    // Codex receiver thread id / agy conversation_id；ACTIVE 时可能未知
  name: string | null        // 名称（如 role）
  role: string | null        // agy role；Codex 暂缺
  promptPreview: string | null // initial_prompt 前 300 字符（脱敏后）
  status: 'starting' | 'running' | 'waiting' | 'completed' | 'failed' | 'cancelled' | 'unknown'
  startedAt: number | null
  endedAt: number | null
  lastActivityAt: number | null
  durationMs: number | null  // agy duration_seconds*1000；否则 endedAt-startedAt（仅当两者已知）
  tool: string | null        // 'spawn_agent' | 'invoke_subagent' | ...
  detail: { kind: 'antigravity-transcript' | 'codex-rollout' | 'none';
            uri: string | null;     // 仅服务端记录 provider 实际给出的引用；不接收客户端值
            available: boolean } | null
}
```

**状态映射（必须按此实现，避免“假完成”）：**

| 引擎/事件 | 结果条目 |
|---|---|
| Codex `collab_tool_call{tool:'spawn_agent'}` `item.started` | 若带 `receiver_thread_ids`：为每个新 id 建条目 `starting`；未知时不建（等 completed） |
| 同上 `item.completed` 且带 `receiver_thread_ids` | 条目标 `running`（已创建，不等于子任务完成）；`lastActivityAt=now` |
| Codex `sub_agent_activity{kind:'completed'}` | **不改变**任何子条目终态；仅更新 step 级 `activity` 提示“子代理活动信号：completed” |
| Codex `collab_tool_call{tool:'wait'}` started | 已有运行中子条目保持 `running`；可另记 step 级“等待子代理” |
| Codex `turn.completed` 时仍有子条目非终态 | 全部置 `unknown`（不猜成功） |
| Codex `turn.failed`/`error` 时子条目非终态 | 置 `unknown`（父级失败原因归父级） |
| 工作台显式取消（用户 cancel/超时）且子条目非终态 | 置 `cancelled`（仅表示本次执行被中止；内部子代理是否退出不由工作台断言） |
| agy `step_type:'subagent'` `state:'ACTIVE'` | 为 `subagents[]` 每个元素建/更新条目：`status:'running'`、`role`、`name=role`、`promptPreview=initial_prompt`、`tool=tool_name`、`startedAt=now`（无 per-event 时间）；`nativeId=null`（ACTIVE 无） |
| agy `state:'DONE'` | 按 `step_index` + `subagents[]` 下标（并校验 role/initial_prompt）合并到已有条目；填 `nativeId=conversation_id`、`status:'completed'`、`endedAt=now`、`durationMs=round(duration_seconds*1000)`、`detail={kind:'antigravity-transcript', uri:log_uri, available:true}`、`lastActivityAt=now`。找不到匹配时新建 `completed` 条目 |
| agy 父 `result.status !== 'SUCCESS'` 且子条目仍 running | 置 `unknown` |
| 旧状态（无字段） | 归一化为 `[]`；UI 不显示任何“没有子代理”的提示（能力位 `unknown`） |

- 上限：每 step ≤ 64 条；`role/name` ≤ 120 字符，`promptPreview` ≤ 300 字符，`nativeId` ≤ 128，`detail.uri` ≤ 1024（仅 agy log_uri 这类来自事件的值）；超限丢弃最深/最旧的非运行中条目，保留运行中条目。序列化总量 ≤ 32 KiB。
- 去重：`source+nativeId` 唯一；`nativeId=null` 时按 `tool+role+promptPreview` 暂存，DONE 拿到 nativeId 后合并，不得重复建卡。
- 安全：`promptPreview` 存前做现有 `redactSecrets` 同等清洗（可复用 `providers.js` 的脱敏思路）；`detail.uri` 只存 provider 事件实际给出的值，供服务端后续读取，不暴露给客户端当路径参数。
- 子代理不写入 `step.usage`；`usage` 仍只表示成员自身（父）用量。`summarizeUsage` 不受影响。

### 3.5 `step.artifacts[]`（新增，数组）

```ts
interface StepArtifactEntry {
  id: string                 // 稳定 id：`${stepId}:${normalizedPath}`
  path: string               // 相对 workflow.cwd，正斜杠、无前导 './'、≤512 字符
  action: 'created' | 'modified' | 'deleted' | 'referenced'
  source: 'provider' | 'scan'
  firstSeenAt: number
  lastSeenAt: number
  bytes: number | null       // 最后已知大小；删/未知为 null
  mtimeMs: number | null
  exists: boolean            // 结束时/最近一次确认是否存在
  kind: 'file' | 'dir' | 'unknown'
}
```

- 采集优先级：
  1. provider 明确报告的文件路径（Codex `item.type:'file_change'` 的 `changes[].path`——现有 `summarizeCodexItem` 已读该字段；agy 工具步骤（write/edit/delete 类）`tool_info.parameters` 中路径，实际字段名待实测）。记 `source:'provider'`。
  2. 可选的 step 结束后工作区扫描（限制：仅 workflow.cwd，跳过 `.git`、`node_modules`、`.venv`、`dist`、`build` 等；最多 300 条；只取 mtime > step.startedAt 的常规文件；不允许跟随符号链接越界）。默认关闭或由配置开启，记 `source:'scan'`。建议第二波先做 (1)，(2) 作为后续增强。
- 归一化：统一 `/` 分隔；拒绝绝对路径、盘符、UNC、`..`、NUL；`path.resolve(cwd, rel)` 后与 cwd 做相对包含校验；超长截断/丢弃该条。
- 去重：`path` 唯一；重复事件更新 `lastSeenAt/bytes/mtimeMs/exists`，动作合并优先级 `deleted > modified > created > referenced`（最终动作以最新一次为准，首次动作保留在 `firstSeenAt` 对应的时间）。排序：`firstSeenAt` 升序。
- 上限：每 step ≤ 300 条，总量 ≤ 24 KiB。
- 前端：成员卡/详情显示“产出文件（N）”，点击调用预览 API（§3.7）；不直接把路径拼成链接去开外部目录。

### 3.6 事件输入形状（与 T2 provider 改造并行；引擎兼容旧格式）

现有 provider → 引擎只有 `{kind,text}` + 终态 `{status,text,usage,model}`。建议 T2 统一为下面的信封；**引擎先落地适配层**，provider 可逐个迁移：

```ts
type StepEvent =
  | { v: 1; type: 'step/status';    at?: number; text: string }                                  // 旧 kind:'system'
  | { v: 1; type: 'step/text';      at?: number; text: string; delta?: boolean; channel?: 'commentary'|'final'|'assistant' } // 旧 kind:'assistant'
  | { v: 1; type: 'step/reasoning'; at?: number; text: string; kind: 'summary'|'text'; done?: boolean; tokens?: number }
  | { v: 1; type: 'step/tool';      at?: number; id?: string; name: string; status: 'started'|'completed'|'failed'; summary?: string; exitCode?: number } // 旧 kind:'tool'
  | { v: 1; type: 'step/usage';     at?: number; mode: 'snapshot'|'delta'; usage: { inputTokens?: number; outputTokens?: number; cachedInputTokens?: number; reasoningTokens?: number; totalTokens?: number } }
  | { v: 1; type: 'step/subagent';  at?: number; source: string; nativeId?: string|null; parentNativeId?: string|null; role?: string; name?: string; promptPreview?: string; status: 'starting'|'running'|'completed'|'failed'|'cancelled'|'unknown'; tool?: string; durationMs?: number; transcriptUri?: string }
  | { v: 1; type: 'step/artifact';  at?: number; path: string; action: 'created'|'modified'|'deleted'|'referenced'; source: 'provider'|'scan' }
  | { v: 1; type: 'step/error';     at?: number; text: string };                                 // 旧 kind:'error'
```

**适配层 `normalizeProviderEvent(raw)`：**

- 识别新信封：`raw.v === 1 && typeof raw.type === 'string' && raw.type.startsWith('step/')`；否则按旧 `{kind,text}` 映射：`system→step/status`、`tool→step/tool`（无 id/name，`name='tool'`）、`assistant→step/text`、`error→step/error`。旧事件只继续写 `logs`，不产生 reasoning/subagent/artifact/usage。
- 返回统一结构或 `null`（非法/空文本丢弃）；对文本统一 `clipLog + redactSecrets`；`at` 缺省用 `Date.now()`。
- 引擎 `onEvent` 收到后：写 `logs`（同现有，仍 180×800 上限）并分派：
  - `step/reasoning` → 合并进 `step.reasoning[]`（同 id 更新；done 后定稿）；
  - `step/tool` → 只进 `logs`；若 `name` 属文件工具且带 path，转 `step/artifact`；
  - `step/usage` → `mode:'snapshot'` 替换 `step.usage`（字段沿用现有 normalizeUsage 命名）；`delta` 累加；只接受有限正数并做上限裁剪；`reasoningTokens` 进 `summarizeUsage` 现有字段；
  - `step/subagent` → 按 §3.4 映射 upsert；`transcriptUri` 仅在服务端保存；
  - `step/artifact` → 归一化后 upsert；
  - `step/text` → 现有 logs 的 `assistant` 行；流式 `delta` 在引擎内累积，按消息边界或每 800 字符落一条（不无限增长）；最终文本仍以 provider 终态 `text` 为准写 `step.output`。
- 每个事件入队即得 `seq`（`step._eventSeq` 内存计数，不持久化也行；持久化时 `seq` 取 `reasoning.length` 等）。幂等：同一 `(type, id, status)` 重复到达只更新不新增。
- **provider 适配器只负责把原生流翻译成 StepEvent**，不再直接拼接用户可见中文长句以外的状态逻辑；终态仍返回 `{status,text,usage,model}`，向后兼容现有引擎的 `step.status` 结算。
- 具体迁移落点：
  - `runCodexTask`：新增 `collab_tool_call`（spawn/wait）→ `step/subagent` 与状态；`file_change` → `step/artifact`；`agent_message.phase` → `step/text(channel:'commentary'|'final')`；`turn.completed.usage` → `step/usage(snapshot)`；`reasoning` 项先按 `step/reasoning` 预留、实测后启用；
  - `runAntigravityTask`：`subagent` 步骤 → `step/subagent`（ACTIVE/DONE 合并）；`agent_response.text_delta` → `step/text`；其 `usage` → `step/usage(snapshot)`；`tool_info.parameters` 路径 → `step/artifact`（字段待实测）；`result.usage` 映射 `thinking_tokens→reasoningTokens`（现有 `normalizeUsage` 已支持）。

### 3.7 只读文件产出预览 API 的安全边界

**路由（沿用现有前缀 `/ai-workbench/api`）：**

```text
GET /ai-workbench/api/workflows/:workflowId/steps/:stepId/artifacts/:artifactId/meta
GET /ai-workbench/api/workflows/:workflowId/steps/:stepId/artifacts/:artifactId/preview?offset=0&limit=65536
GET /ai-workbench/api/workflows/:workflowId/steps/:stepId/artifacts/:artifactId/diff
GET /ai-workbench/api/workflows/:workflowId/steps/:stepId/artifacts/:artifactId/download   // 可选，默认不启用
```

**鉴权与来源**

- 先执行现有 `peer?.principal?.kind !== 'owner'` 检查（`lib/api.js:51`），非 owner 一律 403；新增路由必须走同一 guard，不新增绕过。只接受同源请求；不接受查询参数/请求头里的任意路径或 token。
- artifact 必须通过 `(workflowId, stepId, artifactId)` 在服务端 state 中查到，且其 `path` 属于该 workflow 的 step；**客户端不能提交绝对路径、相对路径或 `file://` URI**。跨工作流/跨 step 访问 → 404（不泄露是否存在）。
- 响应设 `Cache-Control: no-store`；不返回绝对主机路径、用户名或栈信息。

**路径解析与越界防护（逐条实现）**

1. 取 `root = await fs.promises.realpath(workflow.cwd)`；用 `path.resolve(root, artifact.path)` 得候选路径。
2. 拒绝：绝对路径、盘符/UNC、`..` 段、NUL、空路径、长度 > 系统上限；校验 `path.relative(root, candidate)` 不以 `..` 开头且不为绝对路径（Windows 下大小写不敏感比较，必要时 `toLowerCase()`）。
3. 对候选路径的每一级做 `lstat`：拒绝符号链接/目录联接（symlink/junction）——或至少在 `realpath(candidate)` 后再次做步骤 2 的包含校验；默认采用“任一层为链接即拒绝”，最稳妥。
4. 确认最终目标 `lstat.isFile()`（不是目录、设备、FIFO）；`stat.size` 已知；打开文件读取时使用 `O_RDONLY`（必要时 `O_NOFOLLOW` 等价能力；Windows 上用 `lstat`+句柄读取降低 TOCTOU），读取最多 `limit` 字节，不整文件读入。
5. 校验 `realpath` 结果仍位于 `root` 下（二次校验）；若 workflow.cwd 自身是符号链接，以 realpath 后的 root 为准。任何失败统一 403/404，不回显候选路径。

**内容类型、大小与响应头**

- 大小：`preview` 单次最多返回 64 KiB（`limit` 上限 128 KiB，默认 64 KiB），总文件 > 256 KiB 时只读前 64 KiB 并返回 `truncated:true, totalBytes`；`download`（若启用）上限 5 MiB、流式、不整读入内存。
- 二进制识别：读取前 8 KiB 含 `\x00`，或解码失败/控制字符比例过高 → `kind:'binary'`，只返回元数据（大小、mtime、mime 粗判），不返回内容（415 或 200+`binary:true`，建议 415 让 UI 明确）。
- 文本输出：`Content-Type: text/plain; charset=utf-8`；`X-Content-Type-Options: nosniff`；`Content-Security-Policy: default-src 'none'; sandbox`；禁止内联 SVG/HTML/JS 执行；下载用 `Content-Disposition: attachment`。不得把用户文件以 `text/html` 或同源可执行类型返回。
- 图片：本波不做内联图片预览（可后续加白名单 mime + 独立路由）；二进制一律只给元数据。
- 错误码：400 参数/路径非法；403 非 owner 或越界/链接；404 未索引或不存在；409 需要 diff 但不可用/后端不提供；413 超限（预览用 200+truncated 亦可，需统一）；415 二进制；500 未知错误（日志留内部细节，响应脱敏）。

**diff**

- 仅对已索引的常规文件；在 `workflow.cwd` 内以参数数组执行 `git diff --no-ext-diff --no-textconv --no-color -- <path>`（不经过 shell；禁止 `--cached/--no-index` 等额外参数由客户端注入；`--` 隔离路径）。
- 5s 超时、输出最多 256 KiB（截断标记）；非 git 仓库 → 409 `DIFF_UNAVAILABLE`；未跟踪文件的行级 diff 不可用 → 返回 409 并附 `untracked:true`（或仅返回“新文件”元信息）；不得执行仓库内钩子/外部 diff 程序（`--no-ext-diff` 阻断）。
- 不提供“任意文件读”接口；只有被 step.artifacts 收录的文件才可预览。

**子代理记录预览（可选，不属本波必做）**

- 仅 agy 且在 `step.subagents[].detail.available` 时：服务端用本 step 记录中的 `uri` 读取 `transcript.jsonl`，限制在 CLI 的 brain 目录内（realpath 包含校验）、只读、≤64 KiB、文本+JSONL 解析为只读行；不接受客户端路径。Codex rollout 默认不暴露（内部格式 + `~/.codex` 外部目录），留待后续评估。

**官方后端不可用时的错误提示**

- 错误码建议：`OFFICIAL_BACKEND_UNAVAILABLE`（HTTP 409 或工作流 409 语义），体：

```json
{ "ok": false, "code": "OFFICIAL_BACKEND_UNAVAILABLE", "backend": "claude-code",
  "error": "Claude Code 官方子代理未启用：请在 DSH 插件页启用「Claude Code subagent」（@deepseek-ai/dsh-subagent-claude-code）后重试。",
  "hint": "enable-plugin" }
```

- 启动前在 UI 直接禁用/警示不可用后端（读 §2.4 的 availability），避免走到启动才失败；若启动时 `getProvider` 返回空或 `NO_PROVIDER`/`PROVIDER_CHANGED`，用上述安全文案失败该 step，**不回落本地 CLI、不改写用户选择**；若 `parent` 不在线，提示“发起会话已离线，官方后端无法启动”，与现有 DSH runner 的提示一致。
- 运行中 provider 被移除：已发布 run 继续（服务不撤销 run）；新 step 启动失败并提示。原始错误/堆栈只进宿主日志。

### 3.8 旧状态归一化清单（`normalizeStep` 变更）

```text
backend   = normalizeBackend(raw.backend, raw.agent, raw.usage)
reasoning = Array.isArray(raw.reasoning) ? clip entries : []
subagents = Array.isArray(raw.subagents) ? normalize entries : []
artifacts = Array.isArray(raw.artifacts) ? normalize entries : []
```

- `normalizeBackend`：缺省 → legacy 按 §3.2；非法 `id` → `'unknown'`；`capabilities` 各字段非法值回退 `'unknown'`。
- `normalizeSubagentEntry`：缺 `id`/非法 `status` 的条目丢弃；`source` 非法 → `'other'`；时间非有限数 → `null`；`parentId` 指向不存在条目时置 `null`。
- `normalizeArtifactEntry`：`path` 经 §3.5 归一化失败丢弃；`action` 非法 → `'referenced'`；`exists` 非布尔按 `action!=='deleted'` 推断并标记为推断值。
- `normalizeReasoningEntry`：`text` 非字符串/空丢弃；`kind` 非法 → `'text'`。
- `createWorkflow` 新建 step 时同步写入 `backend`（按 agent + 配置的后端）与三个空数组，避免旧 reader 之外的分支缺字段。
- 崩溃恢复（`recoverInterrupted`）：running 步骤 → failed 时，把未终态子代理保持原状或置 `unknown`（不置 completed）；`artifacts` 保留已记录项并把 `exists` 重新 stat 一次（可选）。
- 迁移测试建议（第二波写实现时）：旧 v3 文件加载后新字段默认值正确且 `version` 仍 3；含畸形新字段的文件加载不抛错；读写往返（load→save→load）幂等；状态大小超预算时裁剪后仍能保存。

---

## 4. 失败尝试、边界与未验证清单

| 项 | 结果 | 性质 |
|---|---|---|
| Codex `--ephemeral` + 子代理 | 子线程创建失败（stderr `no rollout found for thread id`），父级仍报 `sub_agent_activity.completed` 并输出“DONE PONG” | **失败尝试**；结论：不要用 `--ephemeral`，不要把该信号当成功；工作台现参数不含它 |
| Codex `--subagents` 缺省 | 不传也能启动子代理（C3） | 已证实；工作台无需改参数即可让 Codex 自己开子代理 |
| Codex reasoning 摘要 | 低 effort 样本 `reasoning_output_tokens:0`，未出现 `reasoning` item | **待实测**；`step.reasoning` 先预留 |
| Codex 子代理 prompt/文本/工具/用量 | 父流均无；子 rollout 文件存在（147,843 字节） | 已证实父流不暴露；rollout 仅作增强线索，未验证实时性与格式稳定性 |
| agy 子代理失败态 | 本次仅成功样本；`state` 除 ACTIVE/DONE 外的失败/取消值未观察到 | **待实测** |
| agy 思维链文本 | 只有 `thinking_tokens` 计数与助手 `text_delta`，无思考文本 | 已证实本轮；不声称以后不会增加 |
| agy 文件工具 payload | 本次子代理只跑 `run_command`；write/edit 的 `tool_info.parameters` 字段未实测 | **待实测**；artifacts 提取按现有解析器假设 |
| 本地 `claude` CLI | 本轮未检查安装/登录，未实测流式事件 | **未覆盖**（Phase 2 另做） |
| 官方两个包在运行中 profile 的联调 | 未安装/未启用；仅只读核对 npm 包与 DSH 源码；未改 profile、未安装 | **未动态验证**；`getProvider` 实测为 undefined 属推断（profile bundles 无条目） |
| 动态 import 工作台 providers.js | 读取期间仓库并行改动导致 `Identifier 'redactSecrets' has already been declared`，动态探针失败；改用静态阅读 | **未验证项**；不是产品缺陷结论，需并行改动收敛后复跑 |
| 临时文件 | `%TEMP%\wb-spec-probe` 下探针输出/解包/下载 | 结束已清理 |

## 5. 建议下一步（交项目总监）

1. **先落数据契约与事件适配层**（不改 provider 协议也能上线）：`normalizeStep` 增量字段、`normalizeProviderEvent` 兼容层、`runCodexTask`/`runAntigravityTask` 补齐 `collab_tool_call`、`sub_agent_activity`、`step_type:'subagent'`、`text_delta`、step 级 usage，前端加子代理卡与降级提示（§1.5、§3）。
2. **再落只读产物预览 API**：按 §3.7 的 id 索引 + realpath 包含 + 大小/二进制/响应头/owner 鉴权实现；先文本预览，后 diff；产出采集先 provider 报告、扫描后置。
3. **官方后端作为可选“稳定模式”**：在设置/成员选择器里按 §2.4 动态探测并显式标注能力；Phase 1 接 `claude-code`（及可选 `codex` 官方后端），绝不静默回落；权限模式与“仅最终答复”限制在 UI 明示。
4. **增强模式另开任务**：Phase 2 本地 Claude CLI 流式适配、Codex reasoning 实测、agy 文件 payload 实测；是否展示 Codex rollout/agy transcript 等私有记录需单独评审安全与稳定性，不放进本波。
