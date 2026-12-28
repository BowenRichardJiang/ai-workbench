# Changelog

## 1.2.0 — 2026-12-28

### Added

- **头像库虚拟形象**：虚拟形象模式改用指定 AI 头像库的四张社区二创头像——项目总监 = DeepSeek 娘（鲸鱼娘，蓝白女仆装）、DSH 子代理 = DeepSeek 娘 Q 版、Codex = ChatGPT 娘（白龙娘）、Antigravity = Gemini 娘（四角星猫娘）。图片压缩为 192×192 WebP 并以 data URI 内联，离线可用；同时保留 `assets/avatars/` 原图副本与逐项署名。
- **额度条折叠态展示双窗口**：无需展开明细，Codex 直接显示「5 小时 / 每周」百分比；Antigravity 按 `Gemini Models`、`Claude and GPT models` 两组各显示 5 小时与每周百分比。组名、窗口标签、剩余值与最近重置时间同时写入 `aria-label`，低额度用警示色，展开明细仍保留完整进度条与重置日期。
- 新增社区头像来源/许可文档 `assets/avatars/README.md`；`THIRD_PARTY_NOTICES.md` 改为按作者、原出处、许可逐项列明。
- 回归测试扩展到 49 项：新增当前创建报告格式（`已开始「…」（wf-…）`）的内联看板重建、四头像唯一映射、折叠额度条六窗口展示等用例。

### Fixed

- **对话内联看板不显示**：`ai_workbench_create` 实际返回 `已开始「标题」（wf-…）`，而旧解析器只识别 `工作流编号：wf-…`，导致 `ChatTurnTail` 的 Turn 数据为空。现在从成功创建结果中提取任意 `wf-…` 标识，结果窗口回溯也识别 `已开始「` 前缀；已用真实会话日志验证 turn 2（`wf-72ff585f`、`wf-a7e5adb5`）与 turn 5（`wf-f0dbeff1`）可重建看板。
- 移除 v1.1 的原创 SVG 虚拟角色（用户反馈不像对应角色）；`AgentMark` 改为图库头像 `<img>`，加载失败时回退官方标识。`avatar` 的「总」徽标、圆形裁剪与 390px 布局保持修复后的行为。

### Changed

- 版本升至 `1.2.0`；README、架构文档、locale 文案、界面预览与 `npm run check` 同步更新。发布校验新增四个 WebP 文件、头像来源说明与 `AVATAR_IMAGES`/`aiwb-avatar-img` 断言。
- **许可提示**：四张虚拟形象是社区画师同人二创，分别适用 CC BY-NC-SA 4.0 或作者开放分享/非商业再创作条件，**不适用 MIT**；代码与界面样式仍为 MIT。商业使用前请移除或替换头像，或联系原作者。

## 1.1.0 — 2026-12-28

### Added

- **04「青靛协同控制台」主题**：新增 24 个 `--aiwb-*` 浅/深色调色板 token，并逐项校验；深色跟随 DSH `body[data-ds-dark-theme]`。
- **官方头像**：项目总监与 DSH 子代理使用 DeepSeek 官方鲸鱼标识（总监带「总」徽标），Codex 与 Antigravity 使用各自官方图标；与初始缩写币完全替换。
- **虚拟形象模式**：Hero「外观设置」弹窗内新增可持久化开关；开启后显示原创矢量重绘的蓝白女仆鲸鱼娘（总监）、Q 版鲸鱼娘（DSH 子代理）、白龙娘（Codex）、星芒 Gemini 娘（Antigravity）；官方模式下恢复平台标识。
- **角色风格与标签**：虚拟模式使用圆形头像、Hero 鲸鱼女仆标识、总监/成员/额度卡/新建弹窗中的角色名标签，以及「虚拟形象」提示；并同步到对话内群聊看板。
- **可访问设置弹窗**：`role="dialog"` / `aria-modal` / `role="switch"` / `aria-checked` / `aria-live`、四角色实时预览、Esc/背景关闭、焦点陷阱与焦点回流；存储不可用时给出降级提示。
- **分段进度**：每位成员一段，完成/失败/进行中/未开始分别着色；修复一位失败时整条进度条变红的问题。
- **身份色解耦**：Codex 青蓝、Antigravity 陶橙、DSH 靛紫仅用于身份线索，不再复用成功/业务状态色。
- **开源与署名**：新增 `THIRD_PARTY_NOTICES.md`，说明官方标识来源许可、商标归属与社区二创灵感；四套虚拟角色均为原创内联 SVG，不打包第三方同人素材。

### Changed

- Hero 以 2px 强调线替代径向光晕和大渐变；主按钮统一深青；圆角、阴影、字号与间距按 04 收敛；额度条/列表/总监气泡/成员卡/弹窗统一新视觉。
- 深色模式移除卡片与弹窗的大阴影，改用边框与背景层级；窄屏 390px 与 `prefers-reduced-motion` 同步适配。
- 工作流列表按钮的无障碍名称补上成员名；头像仍为装饰性隐藏，信息不依赖图像传达。
- 版本升至 `1.1.0`；新增 `test/theme-avatar.test.mjs` 8 项测试（含关键文本/主按钮 WCAG AA 对比度），测试总数 46；`npm run check` 新增调色板逐项校验、头像设置关键实现与文档/预览文件检查。
- README、架构文档、locale 文案、界面预览图与 GitHub 仓库信息更新；公开仓库为 <https://github.com/BowenRichardJiang/ai-workbench>。

### Fixed

- 修复 ≤760px 时虚拟形象 Hero 外框被媒体查询覆盖成 9px 圆角方框的问题；390px 下恢复完整圆形外框。
- 修复「总」徽标被头像 `overflow:hidden` 与圆角裁切的问题：艺术主体由内层 `.aiwb-art-wrap` 裁剪，徽标独立叠加在头像边缘；官方/虚拟模式、总监气泡、Hero 与外观预览均可见。
- 发布校验加固：调色板区块只允许两条各 24 个声明；调色板外拒绝大小写 hex/rgb/hsl、命名色、hwb/lab/lch/oklab/oklch/color/device-cmyk/light-dark 等颜色函数以及 `url()`/`@import`。用临时副本注入 `color:red`、`RGB(...)`、`oklch(...)`、调色板内额外 raw color 验证均被拒绝。

### Notes

- 虚拟形象模式是纯 UI 偏好，只写入当前浏览器 `localStorage['aiwb.avatarMode']`；不进入工作流状态、不回传、不影响执行与权限。
- v1.1 未重跑真实模型调用；既有 v1.0.1 真实 Codex + Antigravity 与 DSH 子代理验收记录保留在 README。真实宿主窗口截图仍受桌面控制授权限制，使用真实组件静态预览补证。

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
