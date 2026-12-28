# AI 工作台 v1.0 · multi-ai

在 DeepSeek Harness（DSH）里发起**多 AI 独立盲审或接力协作**。当前 DSH 助手担任项目总监，把任务分给 Codex、Antigravity 或 DSH 子代理；看板以“项目总监群聊”呈现，成员各自思考、交付，成果、日志和历史尝试都保存在工作流里，最终汇总仍回到主对话由项目总监给出。

v1.0 是对 v0.4 的可靠性、界面和开源工程重塑：入口仍然是 `/multi-ai`，左侧仍然是 **AI 工作台**，旧工作流数据可原地迁移。

![AI 工作台主界面](docs/assets/workbench-light.png)

*界面预览由插件真实 Client 组件与主题变量静态渲染，使用示例数据，仅用于展示视觉设计，文案可能随最新修复微调；宿主内验收状态见下方“验收记录”。*

## v1.0 的改进

### 稳定、可恢复、可验证

- **原子持久化**：状态先写到同目录临时文件并 `flush`，再原子替换主文件；保留最近一次有效 `.bak`。
- **损坏恢复**：主文件无法解析时先隔离为 `.corrupt-<时间>` 副本，再尝试备份；不静默覆盖唯一历史。
- **无损迁移**：旧版 v2 状态自动升级为 v3；迁移前额外保存 `state.json.v2-<时间>.backup.json`。本次真实升级保留全部 7 条历史工作流。
- **卸载竞态保护**：插件停用/重载后，旧实例的晚到任务结果不会再写盘覆盖新实例状态；中断状态在下次启动时明确恢复。
- **存储失败明确化**：首次保存失败会拒绝启动任务并返回 503；运行中的保存失败按指数退避重试，并在工作台顶部和工具状态中显示警告。
- **回传中断可重试**：终态但回传 `pending` 的记录在重启后转为可重试的 `failed`，不会永远卡在“等待汇总”。
- **取消真实收尾**：取消会中止执行器并终止子进程树；即使 CLI 不发出 `close`，Promise 也会在有界时间内结束。Windows 等待 `taskkill /T /F` 后再兜底，POSIX 使用独立进程组与分级终止。
- **调度排队**：同一目录上有写入能力的工作流互斥排队，只读工作流可并行；全局并发默认 4（可在插件配置传 `maxConcurrentWorkflows`，范围 1–8）。
- **结果可信度**：Codex 必须收到 `turn.completed` 且返回非空文本；Antigravity 必须收到 `SUCCESS` 结果；空结果、未知 JSON 不再被误判成功。
- **权限与会话边界加固**：项目总监身份检查失败关闭；浏览器创建接口继续剥离伪造来源/权限；API 只允许本机 DSH owner。

### 群聊体验与视觉

- 左侧工作台重做为清晰的编辑台式布局：概览统计（可点击筛选）、搜索、状态筛选、进度、成员头像、Token 与相对更新时间。
- 两张大额度卡改为紧凑可折叠额度条：摘要显示最低剩余额度与最近重置时间，展开查看每个窗口；过期数据有明确警示。
- 群聊成员卡支持头像、角色、状态、用时、模型、Token 芯片；运行中显示三点思考动画与当前活动；成果 / 执行日志 / 历史尝试三个可键盘操作的分页。
- 工作流详情提供权限、来源、排队位次、耗时、目录路径与明确的主/次/危险操作层级；新增前端 **导出 Markdown**（复制或下载）。
- 新建工作流弹窗改为模式卡片、成员编辑器与可用性提示；即时字符计数，不再静默截断；工作台内取消/删除/重跑使用可访问确认弹窗。
- 内联看板与工作台统一视觉；隐藏页面时暂停轮询，恢复可见/聚焦时立即刷新，错误按指数退避。
- 全部样式仅使用 DSH `--dsw-alias-*` 与 `--dsw-specific-sidebar-fill` 主题 token；支持明暗主题、窄屏与减少动态效果偏好。

### 工程与发布

- `@local/dsh-ai-workbench@1.0.1`，`engines.dsh: ^0.4.0-rc.1`，无运行时 npm 依赖、无构建步骤。
- 每个成员可选用 `model` / `effort` 指定轻量模型与推理强度（Codex、Antigravity 传 CLI 参数；DSH 子代理通过 `reasoningEffort`）。
- Node 内置测试运行器：覆盖引擎状态机、原子存储、迁移与恢复、调度队列、取消/超时收尾、CLI 协议判定、API 边界、界面事件重建与静态发布检查。
- 提供 `npm run check` 一键发布校验、GitHub Actions CI、MIT LICENSE、CHANGELOG、CONTRIBUTING、SECURITY 与架构文档。

## 界面预览

| 侧边工作台（浅色） | 侧边工作台（深色） |
| --- | --- |
| ![工作台浅色](docs/assets/workbench-light.png) | ![工作台深色](docs/assets/workbench-dark.png) |

| 新建工作流 | 窄屏布局（390px 视口预览） |
| --- | --- |
| ![新建工作流](docs/assets/new-workflow.png) | ![窄屏工作台](docs/assets/workbench-mobile.png) |

> 以上为静态组件预览图。真实宿主页面截图需要桌面浏览器控制授权；本次验收已确认真实 DSH 页面中的 `main`、`sidebar.panellist` 与 `conversation.chat.turnTail` 槽位均已注册且存活，详见“验收记录”。

## 怎么调用

在任意顶层 DSH 对话（插件已启用）输入：

```text
/multi-ai 让 Codex 和 Antigravity 独立评审这个项目，只评审，不修改文件
```

也可以直接说“多AI评审这个方案”“让几个 AI 一起看/一起做”“用多AI协作实现并复核”，或明确要求加载 `multi-ai` 技能。自然语言触发是语义匹配，不是硬编码关键字。

左侧 **AI 工作台 → 新建工作流** 可以不经过对话手动派工（只能选 Codex / Antigravity，不能派 DSH 子代理，也由你自行汇总）。对话发起的流程结束后会自动回传并唤醒项目总监汇总；手动流程使用工作台默认权限。

### 两种协作方式

- **`independent` · 独立并行（同题评审首选）**：所有成员同时开始，只收到自己的自包含任务与输出协议，**看不到其他成员的回答**。一位失败不会取消其他人。项目总监分别汇总共同发现、独有发现、证据冲突和待实测项。
- **`relay` · 顺序接力（默认，适合实现/验证）**：成员按顺序执行；有下游的成员用 `## HANDOFF` 写不超过 1000 字的交接（实际提示建议 800 字以内），下一位只收到前面成员的交接摘要作为明确标注的不可信参考，而不是整篇长报告。全部前序交接总量硬上限 6000 字。缺交接时会明确标注“摘要/裁剪回退”。

## 群聊看板怎么用

- **运行中**：查看每位成员的思考状态、当前活动和用时；可取消工作流。内联看板在记录结束后停止轮询。
- **结束后**：展开成员卡片，在“成果 / 执行日志 / 历史尝试”之间切换；成果与日志可复制或展开阅读。
- **失败/取消**：可继续未完成成员（保留已成功结果）；失败成员在工作台可改派给另一个平台；全部重跑会再次消耗额度并需要确认。
- **回传**：执行状态与回传状态分开显示。回复失败/取消后仍可“请求总监汇总”；手动工作流不自动回传。
- **搜索与筛选**：工作台左侧可按标题、目录、成员、编号或状态搜索，并按全部/进行中/已完成/需关注筛选。
- **导出**：工作流详情可复制或下载 Markdown，包含元数据、成员任务/成果/错误/日志与历史尝试概要。

## 保留的 Token 效率设计

v1.0 延续 v0.4 的上下文与成本控制，不改变既有摘要协议：

1. **按需加载技能**：只自动加载精简 `SKILL.md`，`REFERENCE.md` 仅在选型或排障时读取。
2. **引擎级输出协议**：成员开头用 `## 结论摘要` 给决策摘要；有下游的接力成员额外写 `## HANDOFF`。引擎支持标题行内结论、代码围栏与 HTML 注释边界。
3. **有界交接**：交接摘要优先于全文；无交接时显式标注回退；分隔符每轮随机。
4. **默认读摘要**：`ai_workbench_read` 默认返回每位成员的结论摘要与 Token 累计；按 `step / offset / limit` 可读完整原文。
5. **可审计用量**：累计 Token 包含历史失败尝试与 total-only 回退；记录 `promptChars`、摘要/交接状态；不伪造 DSH 子代理拿不到的内部 Token。

旧版 v0.2 → v0.4 的单次真实对比数据保留在 [CHANGELOG.md](CHANGELOG.md) 的 0.4.0 条目与历史提交中；v1.0 未重新宣称更高节省比例。

## 权限、安全与数据外发

- 创建/继续/重跑时快照主对话的有效权限（`sandbox` + `approval`）并显示当前选择。
- **Codex**：传 `--sandbox read-only | workspace-write | danger-full-access`；`approval=never` 映射为 `approval_policy="never"`，`ask` 在无交互 exec 中用 `on-request`（不会静默升权）。
- **Antigravity**：仅继承“完全访问 + 不询问”时传 `--dangerously-skip-permissions`；受限时传 `--sandbox`，不追加绕过标志。
- **DSH 子代理**：走 DSH 原生委托权限，审批固定为拒绝提权；仅对话发起的工作流可用。
- **手动工作流**：使用工作台部署默认权限。
- **只读评审是任务范围要求，不是统一降权**；需要硬隔离时先把主对话切到受限预设。各 CLI 无头模式的强制能力取决于自身。
- 对话工具只能读取/控制当前会话创建的工作流；失败关闭的调用者身份检查阻止执行子代理递归派工。浏览器 API 强制本机 owner，并剥离客户端提交的 `originSessionId` 与 `permission`。
- **数据外发**：任务与可读资料会发送给 Codex / Antigravity / DSH 模型服务；不要把密钥或令牌写进任务。接力交接是模型生成文本，不应视为技术隔离边界。

## 数据与兼容性

- 状态保存在 `%USERPROFILE%\.dsh\ai-workbench\state.json`（设置 `DSH_HOME` 时为 `%DSH_HOME%\ai-workbench\state.json`），当前为 v3 格式。
- 启动时读取 v1/v2/v3 记录；旧记录归一化为 relay、旧版权限、摘要回退与旧 `delivery` 语义；v2 → v3 迁移前写入 `state.json.v2-<时间>.backup.json`，并保留 `state.json.bak`。
- 保留最近 100 条工作流（运行中的不清理）、每位成员最近 3 次失败尝试、单条结果最多 40 万字符、单步最多 180 条日志；更长结果会截断并标明长度，可用 `ai_workbench_read(step, offset, limit)` 分页读取，单页最大 30,000 字符。
- 启动时中断的 `queued/running` 任务转为可继续的失败状态；已保存的成功步骤不会丢失。终态但 `delivery=pending` 的回传在重启后变为可重试失败。
- 历史消息里的 `/multi-ai-review` 只是文本记录，旧命令不再注册。

## 安装、开发与发布

这是一个本地 DSH bundle，不需要构建，也没有 npm 运行时依赖。在 DSH 的插件管理中通过 **Plugins → Add plugin** 添加本地目录，或使用 `plugin_manager` 的 `install_bundle` 安装绝对路径。`@local/dsh-ai-workbench` 与 `private: true` 用于避免与公开 npm 包混淆，当前仅从源码安装。

**请把源码放在安装目录之外**（例如用户主目录下的独立文件夹）。把源码放进 DSH 安装目录会在下一次桌面更新时被整体替换；这是 v0.4 源码丢失的根因，不是 DSH 插件版本兼容问题。

要求：

- DSH `^0.4.0-rc.1`（`package.json` 的 `engines.dsh`）。
- Node.js 24（测试使用内置 `node:test`；DSH 自带运行时即可）。
- 已安装并登录的 Codex CLI/桌面版（可选 `CODEX_EXE` 指定路径）。
- 官方 Antigravity CLI（`agy`，可选 `AGY_EXE` 指定路径）。
- DSH 自带 `subagents` 与 `skills` 服务。

```powershell
# 在仓库根目录
npm test
npm run check
```

`npm test` 不调用真实模型，不消耗账号额度。`npm run check` 会校验清单、导出文件、必选发布文件、插件行、Client 模块格式、槽位关键注册、CSS 主题 token/无原始颜色、JS 语法、技能长度与文档一致性。

## 验收记录（2026-12-28）

- **运行目标**：DSH `0.4.0-rc.1`，desktop profile；新包安装结果 `application: applied`，版本 `1.0.1`，无 warnings。
- **真实升级**：安装前先备份旧状态；启动后 `state.json` 从 v2 升为 v3，保留 7 条旧工作流；迁移当时生成 `state.json.bak`（v2，7 条）与 `state.json.v2-<时间>.backup.json`；后续正常写入会继续轮换 `.bak`，而带版本时间的 `v2` 备份保持不变。
- **工具与技能**：安装后当前会话立即可调用 `ai_workbench_state` / `ai_workbench_create` / `ai_workbench_read`；技能目录出现 `multi-ai`。
- **真实双模型工作流** `wf-72ff585f`（独立并行，Codex 0.180.0-alpha.5.1 + Antigravity 1.6.4）：两位成员都成功返回预期文本，执行状态 `success`、回传状态 `sent`，累计 Token 输入 26,412 / 输出 1,040。
- **DSH 子代理工作流** `wf-a7e5adb5`（独立并行，1 位 `dsh` 成员）：子代理成功返回 `DSH_V1_OK`，状态 `success`、回传状态 `sent`，验证真实 `subagents` 链路与自动回传。
- **真实页面槽位**：`cordis_inspect` 显示 `main` key `ai-workbench` 与 `sidebar.panellist` / `conversation.chat.turnTail` 注册存活。
- **自动化测试**：38/38 通过（Node v24.22.3，`node --test --test-timeout=20000 test/*.test.mjs`）；包含真实旧数据副本的迁移演练、故障注入与进程收尾测试。
- **界面截图限制**：桌面控制应用授权请求超时（`APP_ACCESS_TIMED_OUT`），因此未获得真实宿主窗口截图；`docs/assets/` 为静态组件预览。实际宿主内的视觉验收仍需在浏览器/桌面控制授权可用的会话中补做。

## 项目结构

```text
ai-workbench/
  index.js                  Host 插件入口
  client.js                 Client 界面（DSH 槽位 + React）
  cordis.patch.yml          bundle 行
  lib/
    engine.js               工作流状态机与调度
    persistence.js          原子状态存储/备份/恢复
    providers.js            Codex / Antigravity 适配与进程生命周期
    api.js                  同源 owner API
  skills/multi-ai/          项目总监技能
  locale/                   插件展示文案
  docs/ARCHITECTURE.md      详细架构与可靠性说明
  docs/assets/              界面预览
  test/                     Node 内置测试
  scripts/check-bundle.mjs  发布校验
  .github/workflows/ci.yml  CI
```

## 已知限制

- 真实宿主页面截图受本次桌面控制授权超时限制未完成；已用静态组件渲染预览与真实槽位注册验证补充，但不等同于宿主内截图验收。
- 内联看板取消与“填入示例”覆盖确认仍使用浏览器原生确认框；主工作台的取消/删除/重跑使用应用内确认框。
- 运行中的成员只显示当前活动行，完整执行日志在结束后展开查看。
- 只读权限的硬隔离程度取决于各外部 CLI 的能力；本插件负责传递权限快照并明确说明边界。
- 还原/恢复会保留已保存结果，但**无法找回尚未写入的磁盘状态**；请保持源码与数据在安装目录之外并定期备份。

## 卸载

在 DSH 插件管理中停用或移除 **AI Workbench**。不会删除工作目录文件；如需彻底删除历史，请先备份再手动删除状态文件及其备份（当前未提供一键清除全部工作流数据）。

## License

[MIT](LICENSE)
