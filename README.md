# AI 工作台 v1.2 · multi-ai

在 DeepSeek Harness（DSH）里发起**多 AI 独立盲审或接力协作**。当前 DSH 助手担任项目总监，把任务分给 Codex、Antigravity 或 DSH 子代理；看板以“项目总监群聊”呈现，成员各自思考、交付，成果、日志和历史尝试都保存在工作流里，最终汇总仍回到主对话由项目总监给出。

v1.2 在 v1.1 的 **04「青靛协同控制台」** 基础上，把虚拟形象改为指定 AI 头像库中的社区画师二创头像，额度条在折叠状态直接展示各家的 5 小时与每周额度，并修复了对话内联工作流看板不显示的问题。入口仍然是 `/multi-ai`，左侧仍然是 **AI 工作台**，v3 工作流数据格式不变，旧数据可原地沿用。

![AI 工作台 v1.2 官方头像模式（浅色）](docs/assets/workbench-light.png)

*界面预览由插件真实 Client 组件与主题样式静态渲染，使用示例数据，仅用于展示视觉设计；宿主内验收状态见下方“验收记录”。*

## v1.2 更新

- **头像改用指定头像库**：虚拟形象模式不再使用手绘 SVG，改用 `assets/avatars/` 中来自 AI 头像库的社区二创头像：项目总监 = DeepSeek 娘（鲸鱼娘）、DSH 子代理 = DeepSeek 娘 Q 版、Codex = ChatGPT 娘（白龙娘）、Antigravity = Gemini 娘（四角星猫娘）；作者、出处与许可逐项保留。
- **折叠额度条直接看双窗口**：无需展开明细，Codex 直接显示「5 小时」「每周」百分比；Antigravity 按 `Gemini Models` 与 `Claude and GPT models` 两组分别显示 5 小时与每周百分比；最近重置、过期状态和完整读屏标签同步保留。
- **修复内联看板**：`ai_workbench_create` 实际返回 `已开始「标题」（wf-…）`，旧解析器只认“工作流编号：”，导致 `ChatTurnTail` 拿不到工作流列表。现在可从成功创建结果中提取任意 `wf-…` 标识，并用真实会话历史验证重建。
- **许可提示**：四张虚拟形象是社区同人二创，适用 CC BY-NC-SA 4.0 或作者开放分享/非商业再创作条件，**不适用 MIT**；商业使用前请移除或替换，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [assets/avatars/README.md](assets/avatars/README.md)。

### 04 青靛协同控制台（v1.1 起）

- **深青主控 + 靛青辅色**：主按钮、选中态、焦点环与进行中进度统一使用 `--aiwb-accent`；浅色 `#0F766E` / 深色 `#2DD4BF`。总监气泡、虚拟形象标签与部分辅助焦点使用 `--aiwb-accent-2`（`#4F46E5` / `#818CF8`）。
- **成员身份色与状态色解耦**：Codex 青蓝（`#0E7490` / `#22D3EE`）、Antigravity 陶橙（`#C2410C` / `#FB923C`）、DSH 靛紫（`#4338CA` / `#818CF8`）只用于头像、成员卡左侧细条、额度条指示与代理选中态；成功、警告、危险、信息仍各自独立。
- **视觉降噪**：Hero 以 2px 青色顶线替代径向光晕；去掉大弥散阴影与多余渐变，以 1px 边框和明度层级区隔卡片；外层卡片 14px、内层 10px、输入/按钮 8px、徽章 6px。
- **更清楚的层级**：Hero 标题 24px、详情标题 19px、正文约 13px；辅助信息提升可读性；数字与计时保持 `tabular-nums`。额度、路径、日志仍使用等宽字体。
- **分段进度**：成员进度条改为“每位成员一段”：完成绿色、失败红色、进行中青色、未开始/未执行灰色；不再因为一位失败把整条进度条染红。
- **设置与弹窗一致化**：Hero 增加「外观设置」入口；工作台内的取消、删除、重跑、新建与外观弹窗使用同一套 04 视觉与可访问焦点管理。
- **自动跟随 DSH 深浅主题**：`--aiwb-*` 调色板同时提供浅色与深色值；深色分支跟随 DSH 写入的 `body[data-ds-dark-theme]`，无需手动切换。样式不依赖外部字体、图片或 CDN。

完整的 24 个调色板 token（含官方标识专用色）见 `client.js` 的 `aiwb-palette:start` 区块，并由 `npm run check` 逐项校验。

### 平台官方标识与虚拟形象模式

默认使用**各平台官方标识**：项目总监与 DSH 子代理使用 DeepSeek 官方鲸鱼标识（项目总监带「总」徽标），Codex 使用官方 Codex 图标，Antigravity 使用官方 Antigravity 图标。官方模式保持方形小徽章，不干扰高密度的任务信息。

在 Hero 点击 **「外观设置」** 打开设置弹窗，开启 **「虚拟形象模式」** 后，头像与成员卡会切换为指定 AI 头像库中的社区二创头像：

| 实体 | 官方模式（默认） | 虚拟形象模式 |
| --- | --- | --- |
| 项目总监 · DeepSeek Harness | DeepSeek 官方鲸鱼标识 + 「总」徽标 | **鲸鱼女仆（DeepSeek 娘）**：蓝发蓝瞳、白色女仆头饰、鲸鱼鳍耳与鲸尾、蓝白女仆装 |
| Codex | Codex 官方图标 | **白龙娘（ChatGPT 娘）**：银白长发、紫瞳、龙角、白紫龙翼 |
| Antigravity | Antigravity 官方图标 | **星芒 Gemini 娘（四角星猫娘）**：蓝紫长发、猫耳、四角星发饰、金粉异色瞳 |
| DSH 子代理 | DeepSeek 官方鲸鱼标识 | **Q 版鲸鱼娘（DeepSeek 娘 Q 版）**：大头 Q 版、蓝白女仆装 |

- **同步范围**：设置会立即同步到侧栏主工作台、详情、工作流列表小头像、额度芯片、新建弹窗，以及对话内的群聊看板；成员卡还会显示角色名小标签（如「白龙娘」「星芒 Gemini 娘」），总监气泡显示「鲸鱼女仆」。
- **模式风格**：官方模式是方形平台标识；虚拟模式变为圆形角色头像，Hero 标识也会换成鲸鱼女仆。产品名与平台名仍保留（Codex / Antigravity / DSH 子代理），不会把身份信息藏进插画里。
- **持久化与隐私**：仅写入当前浏览器 `localStorage` 的 `aiwb.avatarMode` 键（`official` / `virtual`）；不写入工作流状态，不回传，不发往任何模型服务。若 localStorage 不可用，会退回内存模式并在弹窗中提示“只在当前窗口内生效”。
- **来源与许可**：四张头像来自社区画师二创（DeepSeek 娘原设：上善无形；二次设计/Q 版/白龙娘/Gemini 娘：ZipZipPipe 等），素材由 AI 头像库整理；本仓库将其缩放为 192×192 WebP 并以 data URI 内联，同时在 `assets/avatars/` 保留压缩副本和来源表。它们**不是平台官方素材，也不是本项目原创，且不适用 MIT**；仅限个人/非商业使用并保留署名。完整出处、许可链接与撤回方式见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [assets/avatars/README.md](assets/avatars/README.md)。随时关闭开关即可恢复官方标识。

![官方标识与虚拟形象对照](docs/assets/avatars-light.png)

*深色版本：[avatars-dark.png](docs/assets/avatars-dark.png)。*

![外观设置弹窗（虚拟形象模式）](docs/assets/appearance-virtual.png)

![对话内群聊看板同步虚拟形象模式](docs/assets/inline-virtual.png)

*对话内群聊看板与主工作台共用设置：开启虚拟形象模式后，总监与成员头像、角色标签、身份色条和分段进度会同步切换；无需刷新对话。*

## 既有能力（v1.0 / v1.0.1）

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
- **可选模型与推理强度**（v1.0.1）：每位成员可传 `model` / `effort`；Codex、Antigravity 映射为对应 CLI 参数，DSH 子代理通过 `reasoningEffort` 生效。UI 与实际模型未上报时回退显示请求值。

### 群聊与工作流体验

- 左侧工作台：Hero、可点击概览统计、搜索、状态筛选、分段进度、成员头像、Token 与相对更新时间。
- 紧凑可折叠额度条：摘要显示最低剩余额度与最近重置时间，展开查看每个窗口；过期数据有明确警示。
- 成员卡支持头像、身份色条、角色、状态、用时、模型、Token 芯片；运行中显示三点思考动画与当前活动；成果 / 执行日志 / 历史尝试三个可键盘操作的分页。
- 工作流详情提供权限、来源、排队位次、耗时、目录路径与明确的主/次/危险操作层级；支持复制或下载 Markdown 导出。
- 新建工作流弹窗使用模式卡片、成员编辑器与可用性提示；即时字符计数，不再静默截断；工作台内取消/删除/重跑使用可访问确认弹窗。
- 内联看板与工作台统一视觉；隐藏页面时暂停轮询，恢复可见/聚焦时立即刷新，错误按指数退避。
- 明暗主题、390px 窄屏与 `prefers-reduced-motion` 均有专门样式。

### 工程与发布

- `@local/dsh-ai-workbench@1.2.0`，`engines.dsh: ^0.4.0-rc.1`，无运行时 npm 依赖、无构建步骤。
- Node 内置测试运行器：覆盖引擎状态机、原子存储、迁移与恢复、调度队列、取消/超时收尾、CLI 协议判定、API 边界、界面事件重建（含当前创建报告格式）、04 调色板、头像模式持久化与图库映射、设置弹窗语义、折叠额度双窗口、分段进度与静态发布检查。
- 提供 `npm run check` 一键发布校验、GitHub Actions CI、MIT LICENSE、CHANGELOG、THIRD_PARTY_NOTICES、CONTRIBUTING、SECURITY 与架构文档。
- 公开仓库：<https://github.com/BowenRichardJiang/ai-workbench>。

## 界面预览

| 官方头像模式 · 浅色 | 官方头像模式 · 深色 |
| --- | --- |
| ![工作台浅色](docs/assets/workbench-light.png) | ![工作台深色](docs/assets/workbench-dark.png) |

| 虚拟形象模式 · 浅色 | 虚拟形象模式 · 深色 |
| --- | --- |
| ![虚拟形象浅色](docs/assets/workbench-virtual-light.png) | ![虚拟形象深色](docs/assets/workbench-virtual-dark.png) |

| 外观设置（虚拟形象） | 外观设置（官方标识） |
| --- | --- |
| ![虚拟形象设置](docs/assets/appearance-virtual.png) | ![官方标识设置](docs/assets/appearance-official.png) |

| 新建工作流 | 窄屏布局（390px 视口预览） |
| --- | --- |
| ![新建工作流](docs/assets/new-workflow.png) | ![窄屏工作台](docs/assets/workbench-mobile.png) |

> 以上为静态组件预览图：直接使用真实 Client 组件、官方标识 SVG、社区二创头像 data URI 与最终 CSS，在无头 Chrome 中渲染并截图；桌面控制应用授权请求在本次会话中仍超时，因此未获得真实宿主窗口截图。实时槽位注册与真实插件重载另行验证，见“验收记录”。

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

- **运行中**：查看每位成员的思考状态、当前活动和用时；可取消工作流。内联看板在记录结束后停止轮询。内联看板由 DSH 的 Turn 结束位置（`conversation.chat.turnTail`）挂载，因此发起工作流后请先结束本轮，看板会在对话中出现并继续实时更新。
- **结束后**：展开成员卡片，在“成果 / 执行日志 / 历史尝试”之间切换；成果与日志可复制或展开阅读。
- **失败/取消**：可继续未完成成员（保留已成功结果）；失败成员在工作台可改派给另一个平台；全部重跑会再次消耗额度并需要确认。
- **回传**：执行状态与回传状态分开显示。回复失败/取消后仍可“请求总监汇总”；手动工作流不自动回传。
- **搜索与筛选**：工作台左侧可按标题、目录、成员、编号或状态搜索，并按全部/进行中/已完成/需关注筛选。
- **导出**：工作流详情可复制或下载 Markdown，包含元数据、成员任务/成果/错误/日志与历史尝试概要。
- **外观**：Hero「外观设置」→「虚拟形象模式」可随时切换官方标识与社区二创头像；设置是纯 UI 偏好，不影响任务执行或回传。

## 保留的 Token 效率设计

v1.2 延续 v0.4/v1.0/v1.1 的上下文与成本控制，不改变既有摘要协议：

1. **按需加载技能**：只自动加载精简 `SKILL.md`，`REFERENCE.md` 仅在选型或排障时读取。
2. **引擎级输出协议**：成员开头用 `## 结论摘要` 给决策摘要；有下游的接力成员额外写 `## HANDOFF`。引擎支持标题行内结论、代码围栏与 HTML 注释边界。
3. **有界交接**：交接摘要优先于全文；无交接时显式标注回退；分隔符每轮随机。
4. **默认读摘要**：`ai_workbench_read` 默认返回每位成员的结论摘要与 Token 累计；按 `step / offset / limit` 可读完整原文。
5. **可审计用量**：累计 Token 包含历史失败尝试与 total-only 回退；记录 `promptChars`、摘要/交接状态；不伪造 DSH 子代理拿不到的内部 Token。

旧版 v0.2 → v0.4 的单次真实对比数据保留在 [CHANGELOG.md](CHANGELOG.md) 的 0.4.0 条目与历史提交中；v1.0 / v1.1 / v1.2 未重新宣称更高节省比例。

## 权限、安全与数据外发

- 创建/继续/重跑时快照主对话的有效权限（`sandbox` + `approval`）并显示当前选择。
- **Codex**：传 `--sandbox read-only | workspace-write | danger-full-access`；`approval=never` 映射为 `approval_policy="never"`，`ask` 在无交互 exec 中用 `on-request`（不会静默升权）。
- **Antigravity**：仅继承“完全访问 + 不询问”时传 `--dangerously-skip-permissions`；受限时传 `--sandbox`，不追加绕过标志。
- **DSH 子代理**：走 DSH 原生委托权限，审批固定为拒绝提权；仅对话发起的工作流可用。
- **手动工作流**：使用工作台部署默认权限。
- **只读评审是任务范围要求，不是统一降权**；需要硬隔离时先把主对话切到受限预设。各 CLI 无头模式的强制能力取决于自身。
- 对话工具只能读取/控制当前会话创建的工作流；失败关闭的调用者身份检查阻止执行子代理递归派工。浏览器 API 强制本机 owner，并剥离客户端提交的 `originSessionId` 与 `permission`。
- **外观偏好**：`aiwb.avatarMode` 仅保存在当前浏览器 `localStorage`，不写入 `state.json`、不回传、不发送给模型；默认 `official`。切换虚拟形象不会改变权限、执行器或数据外发范围。
- **数据外发**：任务与可读资料会发送给 Codex / Antigravity / DSH 模型服务；不要把密钥或令牌写进任务。接力交接是模型生成文本，不应视为技术隔离边界。
- **头像素材**：不加载远程图片、字体或 CDN；官方标识与虚拟形象均为内联资源。官方标识仅用于平台识别；虚拟形象是社区二创头像，适用非商业许可、不适用 MIT，来源与商标见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 数据与兼容性

- 状态保存在 `%USERPROFILE%\.dsh\ai-workbench\state.json`（设置 `DSH_HOME` 时为 `%DSH_HOME%\ai-workbench\state.json`），当前为 v3 格式；v1.2 不改变工作流状态结构。
- 启动时读取 v1/v2/v3 记录；旧记录归一化为 relay、旧版权限、摘要回退与旧 `delivery` 语义；v2 → v3 迁移前写入 `state.json.v2-<时间>.backup.json`，并保留 `state.json.bak`。
- 保留最近 100 条工作流（运行中的不清理）、每位成员最近 3 次失败尝试、单条结果最多 40 万字符、单步最多 180 条日志；更长结果会截断并标明长度，可用 `ai_workbench_read(step, offset, limit)` 分页读取，单页最大 30,000 字符。
- 启动时中断的 `queued/running` 任务转为可继续的失败状态；已保存的成功步骤不会丢失。终态但 `delivery=pending` 的回传在重启后变为可重试失败。
- 历史消息里的 `/multi-ai-review` 只是文本记录，旧命令不再注册。
- UI 外观偏好仅存于当前浏览器 `localStorage['aiwb.avatarMode']`（`official` / `virtual`）；清除站点数据或换浏览器会回到默认官方标识，不影响任何工作流。

## 安装、开发与发布

这是一个本地 DSH bundle，不需要构建，也没有 npm 运行时依赖。在 DSH 的插件管理中通过 **Plugins → Add plugin** 添加本地目录，或使用 `plugin_manager` 的 `install_bundle` 安装绝对路径。`@local/dsh-ai-workbench` 与 `private: true` 用于避免与公开 npm 包混淆，当前仅从源码安装。

```powershell
git clone https://github.com/BowenRichardJiang/ai-workbench.git
```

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

`npm test` 不调用真实模型，不消耗账号额度。`npm run check` 会校验清单、导出文件、必选发布文件、插件行、Client 模块格式、槽位关键注册、04 调色板逐项值、调色板区块只含声明的 24 个 token、调色板外禁止 hex / rgb / hsl / 命名色 / 其它颜色函数与 `url()`/`@import`、四个社区头像 WebP 与来源说明、JS 语法、技能长度与文档一致性。

## 验收记录（2026-12-28）

### v1.2.0 头像、额度与内联看板

- **运行目标**：DSH `0.4.0-rc.1`，desktop profile；本地源码 `@local/dsh-ai-workbench@1.2.0`。禁用再启用插件返回 `changed: true`、`application: applied`、无 warnings；宿主 `ai_workbench_state` 立即显示 `AI 工作台 v1.2.0`。
- **实时槽位**：`main` 的 `key: ai-workbench` 存活；`conversation.chat.turnTail` 的 `ai-workbench-created` 存活（`order: 30`）；`sidebar.panellist` 的 `ai-workbench` 存活。均为 DSH 原生槽位，插件重载后重新注册成功。
- **自动化测试**：49/49 通过（Node v24.22.3，`node --test --test-timeout=20000 test/*.test.mjs`）。新增覆盖当前 `已开始「…」（wf-…）` 创建报告的看板重建（完整/结果窗口/PTC）、四张社区头像唯一映射、折叠额度条同时显示 6 个 5 小时/每周窗口与读屏标签，并保留 04 调色板、对比度、头像持久化与设置弹窗等回归。
- **发布校验**：`npm run check` 通过，校验 24 个 04 调色板 token、调色板外无原始颜色/外部资源、四个头像 WebP 与来源说明、`AVATAR_IMAGES`/`aiwb-avatar-img` 实现、版本/必需文件/文档/脚本等。另用临时副本验证 `color:red`、`RGB(...)`、`oklch(...)` 与调色板内注入均被拒绝。
- **内联看板真实数据验证**：用真实会话日志回放 `aiWorkbenchTurnDefinition`——turn 2 重建出 `wf-72ff585f`、`wf-a7e5adb5`，turn 5 重建出 `wf-f0dbeff1`；完整历史、从 tool/result 开始的窗口与从 tool/call 开始的窗口结果一致。此前解析器只识别“工作流编号：”导致看板为空，现已修复。
- **额度条**：真实额度缓存含 Codex 5 小时/每周窗口与 Antigravity 两个额度组（各含 5 小时/每周）；折叠态渲染断言覆盖 72%/58%/89%/81.1%/100%/71.7% 六个值、组名与最近重置说明，且明细面板保持收起。真实工作台重载后 `ai_workbench_state` 也能读到全部四个 Antigravity 窗口。
- **静态预览**：从真实 Client 组件、内联 SVG、社区头像 data URI 与最终 CSS 生成；覆盖官方/虚拟 × 浅/深工作台、头像对照表、外观设置弹窗（官方/虚拟，浅/深）、新建弹窗、内联群聊看板与 390px iframe 视口。`docs/assets/` 发布主视觉与内联看板；深色设置弹窗与完整移动长图作为额外 QA 产物保留，不随发布包分发。
- **头像许可**：`assets/avatars/README.md` 与 `THIRD_PARTY_NOTICES.md` 记录作者、原出处与许可；四张头像为非商业二创素材，不适用 MIT，已在 README、设置弹窗与许可文档中提示。
- **真实宿主截图限制**：桌面控制应用授权请求在本次会话仍为 `APP_ACCESS_TIMED_OUT`，未获得真实宿主窗口截图；实际宿主内的最终视觉确认仍需在授权可用的会话中补做。

### v1.0.1 既有真实执行验收（保留）

- **真实双模型工作流** `wf-72ff585f`（独立并行，Codex 0.180.0-alpha.5.1 + Antigravity 1.6.4）：两位成员都成功返回预期文本（`CODEX_V1_OK` / `ANTIGRAVITY_V1_OK`），执行状态 `success`、回传状态 `sent`，累计 Token 输入 26,412 / 输出 1,040。
- **DSH 子代理工作流** `wf-a7e5adb5`（独立并行，1 位 `dsh` 成员）：子代理成功返回 `DSH_V1_OK`，状态 `success`、回传状态 `sent`，验证真实 `subagents` 链路与自动回传。
- **真实升级**：安装前备份旧状态；启动后 `state.json` 从 v2 升为 v3，保留 7 条旧工作流；迁移时生成 `state.json.v2-<时间>.backup.json`，后续正常写入继续轮换 `.bak`。
- **轻量模型验证**：`gpt-6-luna`、`gemini-helium-low` 在真实并行方案征集工作流中生效；该轮 DSH 子代理在读取大量源码后无响应，已取消且由主助手补齐方案，详见 `CHANGELOG.md` 的 1.0.1 记录。

## 项目结构

```text
ai-workbench/
  index.js                  Host 插件入口
  client.js                 Client 界面（DSH 槽位 + React + 04 调色板 + 官方标识 SVG + 虚拟头像 data URI）
  cordis.patch.yml          bundle 行
  lib/
    engine.js               工作流状态机与调度
    persistence.js          原子状态存储/备份/恢复
    providers.js            Codex / Antigravity 适配与进程生命周期
    api.js                  同源 owner API
  skills/multi-ai/          项目总监技能
  locale/                   插件展示文案
  docs/ARCHITECTURE.md      详细架构与可靠性说明
  docs/assets/              v1.2 官方/虚拟、深浅、设置、新建、移动端预览
  assets/avatars/           社区二创头像 WebP、映射与许可说明
  test/                     Node 内置测试（49 项）
  scripts/check-bundle.mjs  发布校验
  THIRD_PARTY_NOTICES.md    官方标识来源与社区头像许可/署名
  .github/workflows/ci.yml  CI
```

## 已知限制

- 真实宿主页面截图受本次桌面控制授权超时限制未完成；已用真实组件静态渲染、真实槽位注册与真实插件重载补充验证，但不等同于宿主内截图验收。
- 虚拟形象是社区画师二创头像，不是平台官方设定，也不属于本项目原创；适用 CC BY-NC-SA 4.0 或作者开放分享/非商业再创作条件，**不适用 MIT**。商业使用前请移除或替换，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [assets/avatars/README.md](assets/avatars/README.md)。
- 虚拟形象模式仅保存在当前浏览器；不会跨设备、跨 profile 同步。若 localStorage 被禁用，切换只在当前窗口内生效。
- 内联看板由 DSH 的 Turn 结束位置挂载：在本轮生成过程中不会提前出现，需先结束或停止本轮；随后看板会出现在对话尾部并继续实时刷新。
- 内联看板取消与“填入示例”覆盖确认仍使用浏览器原生确认框；主工作台的取消/删除/重跑与外观设置使用应用内可访问弹窗。
- 运行中的成员只显示当前活动行，完整执行日志在结束后展开查看。
- 只读权限的硬隔离程度取决于各外部 CLI 的能力；本插件负责传递权限快照并明确说明边界。
- 还原/恢复会保留已保存结果，但**无法找回尚未写入的磁盘状态**；请保持源码与数据在安装目录之外并定期备份。

## 卸载

在 DSH 插件管理中停用或移除 **AI Workbench**。不会删除工作目录文件，也不会主动清理浏览器中的外观偏好；如需彻底删除历史，请先备份再手动删除状态文件及其备份（当前未提供一键清除全部工作流数据）。

## License

插件代码与界面样式以 [MIT](LICENSE) 发布。平台官方标识是各自权利人的商标；虚拟形象模式使用的四张头像是社区画师二创作品，适用 CC BY-NC-SA 4.0 或作者开放分享/非商业再创作条件，**不适用 MIT**；商业使用前请移除或替换，或联系原作者。完整署名、出处与许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [assets/avatars/README.md](assets/avatars/README.md)。
