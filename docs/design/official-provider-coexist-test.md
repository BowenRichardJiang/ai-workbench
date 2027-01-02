# 官方子代理包 × AI 工作台：隔离 profile 共存验证报告

> 日期：2027-01-01（CST）｜执行：官方子代理包共存测试子代理｜范围：`@deepseek-ai/dsh-subagent-codex`、`@deepseek-ai/dsh-subagent-claude-code` 与 `@local/dsh-ai-workbench` 在独立 profile 中的加载、发现、工具命名与一次真实官方 provider 调用。
> 写入范围：本轮仓库内只写本文件；隔离 profile、probe 插件、日志均位于仓库外 `C:\Users\<user>\.dsh\aiwb-coexist-home`。未推送、未改 README/CHANGELOG/源码/测试。

## 结论摘要

1. **已证实：三个插件可在同一隔离 profile 同时加载，无加载冲突。** 组合配置含 6 个 bundle 层，`@deepseek-ai/dsh-subagent-claude-code`、`@deepseek-ai/dsh-subagent-codex`、`@local/dsh-ai-workbench` 均出现；隔离实例正常启动并对外提供 Web/API。证据：§4、§5。
2. **已证实：工具与 provider 命名不冲突。** 官方工具名 `subagent_codex` / `subagent_claude_code`，工作台工具名 `ai_workbench_state/create/read/control`；provider 名 `codex` / `claude-code`（另有内置 `spawn`、`fork`）。证据：§4（配置层 + 源码）、§5（`subagent/provider-added` 事件）。
3. **已证实：工作台运行时能发现两个官方 provider。** 隔离实例 `GET /ai-workbench/api/state` 返回 `backends.official.codex.available=true`、`claudeCode.available=true`，`providerName`/`toolName` 正确；仅装工作台的对照 profile 返回 `available=false`、`reason="not-enabled"` 并带启用提示。证据：§5.2。
4. **已证实：真实调用尚未跑通，卡点在官方 provider 的原生运行阶段，而非发现/注册阶段。** Codex：activation 成功发布后 `stopReason=error`，安全诊断 `stage: turn; category: product-error`；Claude：`stopReason=error`，`stage: query-run; category: invalid-result; exit code: 1`。两者的 `getProvider` 与工作台 `available` 都为真，说明 **`available=true` 只代表 provider 已注册，不代表原生认证/实际执行可用**。证据：§5.3。
5. **已证实：桌面 profile 与全局 npm 未被改动。** desktop 的 `package.json` 哈希、`dsh.profile.bundles`（11 项，无官方包）、`node_modules` 均无官方两包；桌面仍在 `127.0.0.1:59026` 运行；全局 npm 的 `@deepseek-ai` 下只有 `dsh`（0.3.0-rc.4）。证据：§6。
6. **建议：** 上线前把"官方后端可用"拆成"provider 已加载"与"冒烟调用通过"两级；官方后端失败按 `stopReason` + 安全诊断展示，不回落。下一步先定位 Codex bundled 0.153.4 的 turn `product-error`，并完成 Claude 原生登录后再复跑本 probe。详见 §7。

---

## 1. 版本与入口 [已证实]

| 项 | 值 | 证据 |
|---|---|---|
| 当前 DSH 运行时 | `0.4.0-rc.2` | `C:\Users\<user>\.dsh\dsh-runtimes\dsh-primary-runtime\runtime.json` 的 `desktopVersion` |
| 本轮使用的 CLI | `0.4.0-rc.2` | `C:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd --version` → `0.4.0-rc.2`（Electron `ELECTRON_RUN_AS_NODE=1` 运行 asar 内 `dsh-desktop-host/lib/cli.js`） |
| 全局 npm `dsh` | `0.3.0-rc.4`（**未使用**） | `C:\Users\<user>\AppData\Roaming\npm\dsh.cmd --version`；与当前运行版本不符，不可作为 0.4.0-rc.2 的判据 |
| 官方包 | `@deepseek-ai/dsh-subagent-codex@0.4.0-rc.2`、`@deepseek-ai/dsh-subagent-claude-code@0.4.0-rc.2` | 隔离 profile `node_modules` 内包 `package.json` |
| Codex 随包载荷 | `@openai/codex@0.153.4` + `@openai/codex-win32-x64@0.153.4-win32-x64`；`codex-cli 0.153.4` | profile `node_modules/@openai/codex/package.json`；`node …\@openai\codex\bin\codex.js --version` |
| Claude Code 随包载荷 | `@anthropic-ai/claude-agent-sdk@0.3.263`（`@anthropic-ai/sdk@0.93.0` 为其依赖） | profile `node_modules/@anthropic-ai/claude-agent-sdk/package.json` |
| 快照插件 | `@local/dsh-ai-workbench@1.3.0`，`link:C:/Users/<user>/.dsh/aiwb-coexist-snapshot` | 快照 `package.json`；未修改快照源文件 |
| 宿主 Codex CLI | 0.180.0-alpha.5.1 属背景信息，本轮未复测；官方包不使用它 | 官方 `@openai/codex@0.153.4` 随包自带，见上 |

> 说明：PowerShell 执行策略拦截了 `.ps1` shim，故所有 CLI 调用经 `cmd /c "…dsh.cmd …"`；`node` 为 v24.19.0（shell），隔离运行使用桌面自带 Node/pnpm。

## 2. 隔离方式、命令与清理

### 2.1 路径 [已证实]

- 隔离 `DSH_HOME`：`C:\Users\<user>\.dsh\aiwb-coexist-home`
- 测试 profile：`…\aiwb-coexist-home\profiles\aiwb-coexist-test`（对照：`…\profiles\aiwb-coexist-control`）
- probe 插件：`…\aiwb-coexist-home\probe-plugin`（仓库外，保留）
- 日志：`…\aiwb-coexist-home\probe.log`、`boot.out.log`、`boot.err.log`、`control.out.log`、`control.err.log`
- 仓库快照：`C:\Users\<user>\.dsh\aiwb-coexist-snapshot`（只作为 `link:` 源读取）

使用独立 `DSH_HOME` 而不是改桌面 `~/.dsh` 下的 `profiles/desktop`，同时避免向共享的 `~/.dsh/sessions`、`storages` 写入。隔离 home 会自动生成自己的 `.anonymous-user-id`、`.credentials.yaml` 等运行时文件；本轮**未读取、未复制**这些文件，也未读取桌面凭据。

### 2.2 创建（基于含 `webServer`/`tools`/`subagents`/`agents` 的 web 模板）[已证实]

```powershell
$dsh = 'C:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd'
$env:DSH_HOME = 'C:\Users\<user>\.dsh\aiwb-coexist-home'
cmd /c "`"$dsh`" --profile aiwb-coexist-test --from-default-profile web --dump-config"
```

生成 `package.json`：`dsh.profile.bundles = ["@deepseek-ai/dsh-base","@deepseek-ai/dsh-web-app"]`。`--dump-config` 中可见 `web-app` 层提供 `webserver`（`@deepseek-ai/dsh-host-webserver`），base 层提供 `subagent`、`subagent-spawn-in-process`、`subagent-fork-in-process`、`tool-subagent`、`agents` 等；web 模板满足工作台 `inject = ['webServer','tools','skills','subagents']`（快照 `index.js:17`）。

### 2.3 安装 [已证实]

```powershell
cmd /c "`"$dsh`" plugin --profile aiwb-coexist-test add @deepseek-ai/dsh-subagent-codex@0.4.0-rc.2 @deepseek-ai/dsh-subagent-claude-code@0.4.0-rc.2 link:C:/Users/<user>/.dsh/aiwb-coexist-snapshot"
# → exit 0；pnpm Done in 17.8s，总耗时 20.8s；Packages: +111；下载 111；无失败；WARN 仅 peer dependencies 提示
```

- `dsh plugin add` 把包写入 profile `dependencies`，并**自动**把两个官方包与工作台追加到 `dsh.profile.bundles`（无需手工编辑）。
- 安装落在隔离 profile 的 `node_modules`（pnpm 11 采用 hoisted 布局：`@openai`、`@anthropic-ai`、`@deepseek-ai`、`@local` 等直接位于 profile `node_modules`；`.pnpm` 仅 `lock.yaml`）。未用全局 npm 安装官方包。
- probe 以 `add link:C:/Users/<user>/.dsh/aiwb-coexist-home/probe-plugin` 加入，耗时 1.4s，自动追加到 bundles（仅用于本次测试）。

### 2.4 启动与访问 [已证实]

```powershell
$env:DSH_HOME = 'C:\Users\<user>\.dsh\aiwb-coexist-home'
$env:AIWB_COEXIST_PROBE_LOG = "$env:DSH_HOME\probe.log"
$env:AIWB_COEXIST_PROBE_CWD = "$env:DSH_HOME\probe-cwd"
$env:AIWB_COEXIST_PROBE_TARGETS = 'codex,claude-code'
$env:AIWB_COEXIST_PROBE_TIMEOUT_MS = '90000'
cmd /c "`"$dsh`" --profile aiwb-coexist-test --host 127.0.0.1 --port 0 --no-open"
# stdout: dsh web: http://127.0.0.1:<ephemeral>/?token=<redacted>
```

- `--port 0` 由系统分配空闲端口（首次 `58209`，第二次 `58615`，对照 `49772`），**未占用/未冲突桌面 `59026`**；`--no-open` 不弹浏览器。
- 启动后 `boot.err.log` 为空，实例稳定存活并响应 API。
- 桌面应用与隔离实例并存：桌面 `127.0.0.1:59026` 始终由 PID 24268 监听。

### 2.5 停止与清理 [已证实]

- 停止隔离实例：只结束监听启动日志所打印端口的进程（或按父 PID 精确定位），不要用命令行文本宽泛匹配 `--profile aiwb-coexist-test` 去杀进程——DSH 工具 runner 自身的命令行也含脚本文本，会被误伤（本轮踩到过，随后恢复）。停止后 `49772`/`58615`/`58209` 均无监听，`59026` 仍在；桌面 PID 24268 未变。
- 清理测试痕迹：`Remove-Item -Recurse -Force C:\Users\<user>\.dsh\aiwb-coexist-home`（含两个测试 profile、probe 插件、日志、隔离 sessions/storages）。pnpm 内容寻址 store（`%LOCALAPPDATA%\pnpm\store\v11`）是共享缓存，可保留。快照与仓库不受影响。
- 本轮为便于复现**未删除**隔离 home；probe 保留在仓库外。

## 3. 组合配置证据 [已证实]

隔离 profile 最终 `package.json`：

```json
{
  "dependencies": {
    "@deepseek-ai/dsh-subagent-claude-code": "0.4.0-rc.2",
    "@deepseek-ai/dsh-subagent-codex": "0.4.0-rc.2",
    "@local/aiwb-coexist-probe": "link:C:/Users/<user>/.dsh/aiwb-coexist-home/probe-plugin",
    "@local/dsh-ai-workbench": "link:C:/Users/<user>/.dsh/aiwb-coexist-snapshot"
  },
  "dsh": { "profile": { "bundles": [
    "@deepseek-ai/dsh-base",
    "@deepseek-ai/dsh-web-app",
    "@deepseek-ai/dsh-subagent-claude-code",
    "@deepseek-ai/dsh-subagent-codex",
    "@local/dsh-ai-workbench",
    "@local/aiwb-coexist-probe"
  ] } }
}
```

`dsh --profile aiwb-coexist-test --dump-config` 输出中出现的 bundle 层标记（去重）：

```
# == @deepseek-ai/dsh-base
# == @deepseek-ai/dsh-web-app
# == @deepseek-ai/dsh-subagent-claude-code
# == @deepseek-ai/dsh-subagent-codex
# == @local/dsh-ai-workbench
```

展开后的关键行（摘录）：

| id / 配置 | 关键值 | 来源 |
|---|---|---|
| `subagent-claude-code` | `name: '@deepseek-ai/dsh-subagent-claude-code'` | 官方 Claude 包 `cordis.patch.yml` |
| `tool-subagent-claude-code` | `name: '@deepseek-ai/dsh-tool-subagent'`，`provider: claude-code`，`toolName: subagent_claude_code`，`maxDepth: provider-managed` | 同上 |
| `subagent-codex` | `name: '@deepseek-ai/dsh-subagent-codex'` | 官方 Codex 包 `cordis.patch.yml` |
| `tool-subagent-codex` | `name: '@deepseek-ai/dsh-tool-subagent'`，`provider: codex`，`toolName: subagent_codex`，`maxDepth: provider-managed` | 同上 |
| `ai-workbench` | `name: '@local/dsh-ai-workbench'`，`config: {}` | 快照 `cordis.patch.yml` |

### 3.1 工具名与 provider 名不冲突 [已证实/部分运行时]

| 组件 | provider 名 | 工具名 |
|---|---|---|
| 官方 Codex 包 | `codex` | `subagent_codex` |
| 官方 Claude 包 | `claude-code` | `subagent_claude_code` |
| AI 工作台 | —（使用 `ctx.subagents`，不注册 provider） | `ai_workbench_state`（`index.js:355`）、`ai_workbench_create`（`:370`）、`ai_workbench_read`（`:455`）、`ai_workbench_control`（`:497`） |
| DSH 内置 | `spawn`、`fork` | `subagent`、`subagent_fork` 等（base 层） |

- 配置层工具名两两不同；运行时注册未报重名/覆盖错误（若同层同名会在 `tools.register` 插入时冲突）。
- **未验证（直接枚举）**：`ToolsService` 没有公开 list/get 工具表，本次 probe 未直接列出运行时工具命名空间；工具名结论来自组合配置 + 快照源码 + 插件均成功 `apply`/加载的间接证据。聊天模型是否能看到官方工具仍受预设限制（`chat` 预设排除两者，见规格 §2.4；本轮未测）。

## 4. 运行时探针与真实调用

Probe 为仓库外临时 bundle（`…\aiwb-coexist-home\probe-plugin`）：`inject = ['subagents','tools']`，记录 `provider-added/removed` 事件，并在服务就绪后用 `ctx.agents.create({})` 创建父 Agent、对 `codex` 与 `claude-code` 各发起一次 `ctx.subagents.startActivation`（`delivery:'caller'`，只读 cwd `…\probe-cwd`，提示词仅要求回复 `COEXIST_OK`、不调用工具，超时 90s）。日志时间戳为 UTC。

### 4.1 Provider 发现 [已证实]

第二次启动的 `probe.log` 关键行：

```text
04:40:05.906Z apply name=aiwb-coexist-probe cwd=...\aiwb-coexist-home\probe-cwd
04:40:05.907Z services subagents=true tools=true agents=true
04:40:05.908Z provider codex present=false
04:40:05.908Z provider claude-code present=false
04:40:05.908Z provider spawn present=false
04:40:05.910Z event provider-added spawn
04:40:05.910Z event provider-added fork
04:40:05.911Z event provider-added claude-code
04:40:05.914Z event provider-added codex
```

- probe 的 `apply` 早于 provider 注册：初始 `getProvider` 均为 `false`；随后事件依次报告 `spawn`、`fork`、`claude-code`、`codex` 注册，与快照工作台订阅 `subagent/provider-added|removed` 做动态探测的设计一致（规格 §2.4）。
- 第一次启动的日志同样显示：`parent created id=undefined` 后以 `{agent,dispose}` 句柄直接作为 `parent` 调用，两个 provider 均以 `UNAUTHORIZED: subagent creation requires the exact live parent agent` 拒绝；改用 `handle.agent`（`agents.get(agent.id) === agent` 为真）后进入真实调用。这印证了规格"父 Agent 必须是同一在线实例"的硬约束；快照工作台用 `ctx.agents.get(originSessionId)` 直接取 Agent，路径正确。

### 4.2 工作台自身可用性探测 [已证实]

- 隔离实例启动后：`GET /ai-workbench/api/state`（先以启动打印的本地 token 完成会话引导，token 不写入本报告）→ HTTP 200，响应含 `backends.official`：

| 字段 | codex | claudeCode |
|---|---|---|
| `available` | `true` | `true` |
| `providerName` | `codex` | `claude-code` |
| `toolName` | `subagent_codex` | `subagent_claude_code` |
| `requiresParent` | `true` | `true` |
| `inheritsPermission` | `false` | `false` |
| `reason` / `hint` | `null` / `null` | `null` / `null` |

- **未启用对照**：另建 `aiwb-coexist-control`（bundles = `dsh-base`、`dsh-web-app`、`@local/dsh-ai-workbench`，不含官方包），启动后同一 API 返回两后端 `available=false`、`reason="not-enabled"`，`hint` 分别为"Codex 官方子代理未启用，请在 DSH 插件页启用 `@deepseek-ai/dsh-subagent-codex` 后重试。工作台不会回落到本地 CLI。"与 Claude 对应提示。→ "未启用"分支正确且不回落。[已证实]

### 4.3 真实官方 provider 调用结果 [已证实：失败；根因部分未定位]

| provider | 发布 activation | 结果 | 耗时 | 安全诊断（原样） |
|---|---|---|---|---|
| `codex` | 成功，`childId=7e38fdf6…`，`afterMs=3138` | `stopReason=error`，无文本 | 5790 ms | `Product subagent failure (product: Codex; stage: turn; category: product-error)` |
| `claude-code` | 成功，`childId=5d0e134d…`，`afterMs=24` | `stopReason=error`，无文本 | 2873 ms | `Product subagent failure (product: Claude Code; stage: query-run; category: invalid-result; exit code: 1)` |

- 隔离实例未崩溃：两个调用失败后 `RESULT done`，Web/API 继续响应。
- 权限模式为包默认：Codex `never`、Claude `dontAsk`；调用为只读提示，未做任何文件写入。

**Codex 补充证据 [已证实/推断]**

- 随包 CLI 自检：`node …\@openai\codex\bin\codex.js --version` → `codex-cli 0.153.4`；`… login status` → `Logged in using ChatGPT`。因此失败**不是**"该随包 CLI 未登录"。失败在 `turn` 阶段被归类为 `product-error`；具体原因（模型/账号对 0.153.4 的可用性、网络、服务端拒绝等）provider 未暴露，**根因未定位**。宿主 Codex 0.180.0-alpha.5.1 是另一条路径，官方包自带固定 0.153.4，二者登录/配置状态不能互相替代。
- 未读/未输出任何 key 或凭据内容；仅检查了 `~/.codex/auth.json`、`~/.codex/config.toml` 是否存在（均存在）以及 CLI 的安全状态输出。

**Claude 补充证据 [推断]**

- 仅检查存在性（未读内容）：`~/.claude/.credentials.json` **不存在**；`~/.claude.json` 存在；`~/.claude/settings.json`、`~/.claude/settings.local.json` 不存在。官方包依赖宿主正常的 Claude 原生设置/登录，未创建登录态、不检查 PATH。`stage: query-run; category: invalid-result; exit code: 1` 与"本机 Claude 原生登录/设置未就绪"一致，但 provider 只给固定类别，**未证实具体原因**；本轮未触发任何交互式登录/授权。

### 4.4 本轮未做的真实调用

- **未验证**：通过工作台聊天工具 `ai_workbench_create`（`agent:"codex"/"claude", backend:"official"`）走完整"工作流 → 官方后端 → 结果回填"链路。隔离 `DSH_HOME` 没有 DeepSeek LLM 凭据，未复制/读取桌面凭据；因此直接调用 `ctx.subagents.startActivation` 已是本环境可做的最接近等价验证。
- **未验证**：官方 provider 在 UI 中的权限模式配置矩阵、取消/超时路径、长任务、并发、HMR 重载后的 provider 变化。

## 5. 桌面 profile 未改动证据 [已证实]

| 检查 | 结果 |
|---|---|
| desktop `package.json` SHA-256 | `74D63A148716A37C6F6891F14D7639119D5D31D2F768E293C6FEE3CC6ABB6B93` |
| desktop `dsh.profile.bundles` | 11 项：`dsh-base`、`dsh-web-app`、`dsh-desktop-host`、`dsh-experimental-voice-input-bundle`、`dsh-experimental-plugin-market-bundle`、`dsh-client-ui-connectors`、`dsh-experimental-forge-bundle`、`dsh-timeline`、`dsh-experimental-cot-translation-bundle`、`dsh-experimental-session-titles-bundle`、`@local/dsh-ai-workbench` —— **无**两个官方包 |
| desktop `node_modules` 顶层 | 仅 `.pnpm`、`@local`、`.modules.yaml`、`.pnpm-workspace-state-v1.json` |
| desktop 官方包路径 | `@deepseek-ai/dsh-subagent-codex`、`@deepseek-ai/dsh-subagent-claude-code` 均不存在（`Test-Path`=False） |
| 桌面服务 | `127.0.0.1:59026` 监听中，PID 24268；测试期间始终存活 |
| 全局 npm | `…\npm\node_modules\@deepseek-ai` 下只有 `dsh`（0.3.0-rc.4）；无官方子代理包 |
| 安装目标 | 全部 `dsh plugin … --profile aiwb-coexist-test`（或 control），`DSH_HOME` 指向隔离目录；未执行任何对 desktop 的安装/启用/删除 |
| 仓库快照 | 仅作为 `link:` 源读取；未改快照文件（快照目录本身不是 git 仓库，无法用 git 证明，但本轮无写操作指向它） |
| 仓库写入 | 仅新增本文件；`docs/design/` 原有未跟踪状态由并行任务造成，本代理未动其他文件 |

> 结论口径：桌面 profile **当前未安装、未启用**官方两包；上述结论均由只读检查得出，未据"隔离实例里可用"推断桌面已启用。

## 6. 复现要点

1. 用 **0.4.0-rc.2 自带 CLI**（`C:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd`），不要用全局 npm `dsh`（0.3.0-rc.4）。
2. 独立 `DSH_HOME` + `--from-default-profile web` 建 profile；`dsh plugin add` 安装两官方包与快照插件；启动用 `--host 127.0.0.1 --port 0 --no-open`。
3. 在仓库外放置 probe bundle 并 `add link:`；日志写入隔离 home。
4. 用启动 URL 的 token 引导后 `GET /ai-workbench/api/state`；对照 profile 只装工作台即可验证 `not-enabled`。
5. 停止时按端口所属 PID 或父 PID 精确结束；清理删除隔离 home。

## 7. 结论边界与下一步建议

**可以确定的事实**

- 三插件在同一 DSH 0.4.0-rc.2 profile 同时加载、组合配置正确、工具/provider 名不冲突；工作台运行时发现两个官方 provider 为 `available=true`；未启用对照正确为 `false / not-enabled`。
- 两个官方 provider 都能完成 `startActivation` 发布，但真实一次调用均以安全诊断失败；工作台与 DSH 主进程无崩溃。
- 桌面 profile 与全局 npm 未被改动。

**推断（未最终证实）**

- Claude 失败很可能源于本机缺少原生 Claude 登录/设置（`~/.claude/.credentials.json` 缺失，SDK 进程退出码 1）；需完成原生登录后复测。
- Codex 失败与"未登录"无关（随包 0.153.4 自检为 ChatGPT 已登录）；更可能是随包固定版本 0.153.4 的 turn 被产品/服务端拒绝，或与宿主 0.180.0-alpha.5.1 的状态差异有关，根因待查。

**建议下一步**

1. **先别把"官方后端可用"当成"能跑通"**：工作台状态/UI 可把 `available` 标注为"provider 已加载"，另加一次性的本地冒烟调用结果（成功/失败阶段/诊断）作为"已验证可用"。失败时保留 `stopReason` + 安全诊断，不回落本地 CLI。
2. **定位 Codex `product-error`**：用随包 0.153.4 直接在临时目录跑最小 `codex exec`（只读、短提示），对比宿主 0.180.0-alpha.5.1；或临时调高 provider 宿主日志级别抓取内部 cause（原始 stderr 不进父会话）。若为版本/模型兼容问题，评估升级官方包（需与 DSH 版本匹配）。
3. **Claude**：在用户显式授权下完成原生 Claude Code 登录（或提供宿主原生设置），再复跑本 probe 的 `claude-code` 调用；不要把登录态复制进 profile。
4. 真实调用通过后，再做一次经由工作台 `ai_workbench_create`（`backend=official`）的端到端验证，以及取消/超时、权限模式、HMR 重载测试。
