# AI 工作台面板重构设计规格（v1.4）

> 目标对象：`@local/dsh-ai-workbench`（DSH 本地插件，单文件 `client.js`、零构建、零外部资源、全量 CSS Token 校验）
> 设计定位：从“多层卡片堆叠的传统后台页”系统性升级为“前沿 AI 工作室级别的原生桌面协作工作台”
> 适用范围：左侧主面板（`main: ai-workbench`）、对话内联群聊看板（`conversation.chat.turnTail`）、新建工作流弹窗、外观设置弹窗与确认弹窗。不修改 Host、API 契约与 `state.json` v3 数据格式。

---

> **2026-12-31 实现说明**  三套风格已接入外观设置，A 为默认。B 的三栏、检查器抽屉和底部导航按实际容器宽度切换，分界为 1280px 和 901px。B 浅色强调色采用 `#036894`，以满足浅底小字的对比度要求。面板与内联看板共用头像规则，只有 DSH 子代理带左下「子」徽标。实际组件截图见 [A](../assets/workbench-light.png)、[B](../assets/mission-deck-desktop.png)、[C](../assets/editorial-light.png) 和 [角色对照](../assets/avatars-light.png)。下文保留原始设计推演和候选尺寸。

## 1. 现有面板问题诊断（基于源码与真实渲染图）

基于 `client.js`（CSS 第 206–1060 行及组件渲染结构）与 `docs/assets/` 实拍预览图（`workbench-light.png`、`workbench-dark.png`、`workbench-mobile.png`、`quota-v1.3-light.png`、`quota-v1.3-dark.png`、`new-workflow.png`、`inline-virtual.png`、`appearance-official.png`），当前面板显得“丑、乱、旧”的核心根因如下：

1. **首屏被三层重型 Chrome 压垮，核心工作区退居半屏之下**
   - 桌面端（`workbench-light.png` / `workbench-dark.png`）顶部依次堆叠三块满宽大卡片：`.aiwb-hero`（约 106px）、`.aiwb-overview`（5 格 KPI 横幅，约 84px）、`.aiwb-quota`（v1.3 折叠态仍高达约 165–200px）。三层合计占据 **420–480px 垂直空间**，实际承载任务与 AI 成果的 `.aiwb-workspace` 被挤到视口下半区；整体观感更像“传统运营管理后台”，而不是高频使用的 AI 工作台。
2. **过度“盒中盒”嵌套与多色竖条造成的视觉噪音**
   - 现有层级频繁出现 4–5 层有框矩形套叠：`页面底色 → 外层 1px 圆角白卡 → 内部 1px 灰卡 + 3px 彩色左竖条 → 内部灰底任务框 / 红底错误框 / 灰底预览框 / 滚动成果框`（见 `client.js` `.aiwb-member`、`.aiwb-quota-chip`、`.aiwb-detail-progress`）。同时存在 4 种高饱和身份色竖条 + 4 种状态色 + 多种圆角，所有元素都在同一视觉音量上抢注意力，缺乏留白与主次节奏。
3. **v1.3 额度区极度拥挤且折叠/展开信息重复**
   - 见 `quota-v1.3-light.png` / `quota-v1.3-dark.png`：折叠态下 4 张等宽卡片同时混用三种毫无统一感的视觉隐喻——Codex/Antigravity 用 56px 粗描边圆环配 `9.5px` 折行重置时间，WorkBuddy 用进度条 + 大数字 + 灰字，DeepSeek 用两条独立带框行——视觉重心高低错落；点击“查看明细”后，上方 4 张折叠卡仍原地保留，下方再渲染 4 张包含相同标题、Logo、百分比和重置时间的明细卡，整体高度暴增至 ~580px，信息高度重复。
4. **指标重复与“AI 解释腔”冗余文案拉低质感**
   - `.aiwb-overview` 的 4 个筛选统计卡（进行中 / 已完成 / 需要关注 / 工作流总数）与下方 150px 处 `.aiwb-filter-bar`（全部 / 进行中 / 已完成 / 需关注）功能完全重叠，重复展示同一组数字。
   - 多处存在冗长说明书式副标题：Hero 下方 74 字说明（`把任务交给一场由项目总监主持的 AI 群聊…`）、额度区 46 字副标题、空记录 KPI 的 `还没有完成记录` / `本地记录累计`、以及右对齐紫底 `GroupDirectorBubble` 用整块聊天气泡复述固定系统模板，挤压了成员真实成果的可见面积。
5. **网页式整页滚动 + 两代堆叠 CSS 导致空间与样式割裂**
   - 页面采用 `.aiwb-scroll` 整页滚动，而左侧 `.aiwb-list-pane` 依靠 `position: sticky; top: 12px` 勉强跟随，导致顶部 Chrome 滚走前列表高度受挤压、滚动体验不像原生桌面应用。
   - `client.js` 样式区存在明显的两代补丁叠加：第 206–715 行为 v1.0 大圆角/重阴影基线，第 717–1060 行为 v1.1–v1.3 覆盖层，圆角值在 `5/6/7/8/9/10/11/12/14px` 间碎片化漂移，维护和视觉一致性都受损。
6. **长内容阅读与多成员审阅效率偏低**
   - 详情头部 `.aiwb-detail-meta` 堆砌 5–6 个独立圆角边框徽章（pill cloud），成员卡头部再堆 3–4 个指标胶囊，扫视成本高。
   - 成员成果（`.aiwb-result`）采用 `12.5px`、`max-height: 440px` 的无行宽限制纯文本盒，在 1440px 屏幕上单行拉宽至 ~880px（超过 110 字符，远超 65–75ch 的舒适阅读行宽），长篇评审报告读起来非常吃力。
7. **配色体系偏“冷灰医疗/运维模板”，暗色层次偏硬**
   - 浅色底 `#F4F6F9` + 偏蓝灰边框 `#DCE2EA` + 深青主按钮 `#0F766E` 具有明显的旧式企业控制台/Tailwind Slate 模板感；暗色 `#0B0E14` + 高亮荧光青主按钮 `#2DD4BF`（配深黑字）对比刺眼、偏“极客仪表盘”，缺少 Linear / Vercel / Claude 那种低眩光、中性克制的高级工作室质感。
8. **运行态、失败态、空态与微交互缺乏“手感”与收敛**
   - 失败工作流同时堆叠顶部 `Notice`（回传未送达）、成员内红框 `.aiwb-fail`、灰底 `.aiwb-preview` 和底部 `Notice`（工作流未能完成），在 `workbench-light.png` 中一屏可见多达 3–4 处独立警示框。
   - 空态（`.aiwb-empty-workbench`）使用虚线框 + 居中径向浅底，呈现“未完工占位框”气质；全站交互过渡仅停留在平淡的 `background .15s ease`，按钮无按压反馈、展开收起为 0ms 硬切。
9. **390px 窄屏与小容器退化严重，微小字号损害可读性**
   - 见 `workbench-mobile.png`：390px 下顶部 Hero + 2×2+1 概览 + 纵向额度区合计占用 **约 900px（超过一整个首屏）**；工作流列表被 `@container (max-width:900px)` 强行变成横向滚动卡片条（`264px` 宽），右侧卡片标题被腰斩，操作路径极差。
   - 多处信息字号跌破 11px（`.aiwb-filter-num: 9px`、`.aiwb-quota-ring-reset: 9.5px`、`.aiwb-wf-count: 9.5px`、`.aiwb-persona-tag: 9.5px`），在 Windows 常见缩放下清晰度不足；内联看板取消操作仍调用原生阻塞弹窗 `window.confirm()`，与整体交互断层。

---

## 2. 三个差异化重构方案

### 方案总览对比

| 维度 | 方案 A：静默精工台 · Precision Rail（推荐） | 方案 B：智核指挥舱 · Mission Deck | 方案 C：编辑部画布 · Editorial Atelier |
| --- | --- | --- | --- |
| 定位气质 | 克制的高级生产力工具风（App Shell） | 强 AI 原生辨识度（多代理编排驾驶舱） | 温暖文档/研报式画布工作区 |
| 参考标杆 | Linear · Vercel/Geist · Raycast · Claude | Cursor Agents · Perplexity · Arc · Raycast | Claude · Notion AI · ChatGPT Canvas · Figma |
| 核心布局 | 视口锁定双栏壳层（52px 顶栏 + 44px 额度遥测条 + 独立滚动主从双栏） | 宽屏三栏驾驶舱（左任务栏+底置额度坞 / 中拓扑舞台+对比视图 / 右检查器抽屉） | 轻顶栏 + 可折叠目录侧栏 + 居中 860px 无框文档流 |
| 首屏工作区占比（1440×900） | **~83%**（现状 ~48%） | **~88%**（额度移入侧栏底部与抽屉） | **~90%**（额度收进顶栏弹层） |
| 色彩基调 | 中性陶瓷灰/深曜石黑 + 实心墨色主 CTA + 精工钴蓝强调 | 深碳黑优先 + 冰蓝/琥珀遥测刻度（严禁红紫渐变） | 温润宣纸米白/暖焦炭黑 + 陶褐暖强调 |
| 额度区策略 | 单行紧凑遥测条（28px 迷你环）+ 零重复下推展开面板 | 侧栏底部 4 行微型状态坞 + 右侧检查器详单 | 顶栏单胶囊汇总 + 点击弹出轻量 Popover |
| 390px 适配 | 列表/详情单视图切换 + 折叠额度条 | 底部导航切“任务 / 拓扑 / 额度”三视图 | 顶栏抽屉切列表 + 全宽文档阅读 |
| 相对工作量 | **中（推荐，约 1.0x）** | 高（约 1.7x，需新增拓扑图与并排对比态） | 中偏低（约 1.15x，需重排全文档流与弹层） |

---

### 方案 A：静默精工台 · Precision Rail（克制的高级生产力工具风 · 推荐）

- **参考产品与借鉴原则**
  - **Linear**：用“视口锁定 App Shell + 1px 明度分隔线”替代网页式卡片堆叠；高密度单行命令顶栏替代营销式 Hero；主色只留给焦点、选中与运行态，静息界面保持高冷静度。
  - **Vercel / Geist**：彻底告别蓝灰 Slate，改用纯中性陶瓷白（light）与深曜石石墨（dark）；主操作按钮采用高反差实心墨色（浅色用近黑、深色用近白），避免“绿色/青色后台按钮感”。
  - **Raycast**：单行可交互遥测条（Telemetry Strip）呈现高频状态，点击才平滑展开零重复明细抽屉；克制而有物理手感的微按压动效。
  - **Claude / Anthropic**：在 AI 成果区引入舒适阅读行宽（`max-width: 72ch`）与宽松行高（`1.72`），让长篇评审与代码建议像文档一样好读。
- **核心视觉概念**：**“桌面级原生应用壳，而非网页后台”**。把顶部三座大山压平为一条 52px 顶栏 + 一条 44px 紧凑额度遥测条；左侧 292px 独立滚动的工作流轨道吸收掉冗余的 KPI 概览卡；右侧主舞台专注展示“粘性任务头 + 成员跳转进度带 + 清晰无冗余边框的成员成果流”。
- **线框与区块布局（Desktop ≥ 1024px）**
```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [图标] AI 工作台   ● 实时同步中                        [外观] [+ 新建工作流] │  52px 统一顶栏
├────────────────────────────────────────────────────────────────────────────┤
│ 额度  (72%/58%) Codex · (98%/84%) Gemini · [===] WB 23% · DS ¥128.5  [▾][↻] │  44px 单行遥测条 (展开时原地平滑切换为 2×2 明细面板，不重复显示)
├──────────────────────────┬─────────────────────────────────────────────────┤
│ 工作流 (3)               │ 主对话发起 · wf-preview311 · 独立并行    [导出][删]│  粘性详情头
│ [🔍 搜索…             /] │ 发布前体验评审 · 三助手独立并行      [继续][重跑] │
│ [全部3][进行2][完0][注1]  │ 权限: 工作目录可写 · 更新 16:46 · Token 221k     │
│ ──────────────────────── │ ─────────────────────────────────────────────── │
│ │ ● 发布前体验评审  失败  │ 进度 3/3 [■■■]  [Codex ✓] [AG ✗] [DSH ✓]  C:\.. │  进度+成员速跳带
│ │   ━━━  [C][A][D]  221k │ ▸ 项目总监派工说明（3位独立并行，点击展开全文）   │  可折叠总监简报
│   ● 接力补全…     进行中  │ ─────────────────────────────────────────────── │
│     ━━─  [C][A]      32k │ [C] Codex  并行 1/3 · 已完成 · 1m36s · gpt-5.2  │  无重边框成员区块
│   ● 夜间回归…     排队中  │     任务：请独立评审工作台的视觉效果…            │  (左侧 2px 身份细线
│     ───  [C][A][D]  第2位│     ┌─ 结论摘要（72ch 舒适阅读区）───────────┐   │   + 底部 1px 分隔)
│                          │     │ 1. 主按钮改用高反差墨色...               │   │
│ ──────────────────────── │     └─────────────────────────────────────────┘   │
│ 累计 253k Token · 已保存  │     [成果] [执行日志 12] [历史尝试]   [复制]     │
└──────────────────────────┴─────────────────────────────────────────────────┘
        292px 独立滚动轨道                        1fr 独立滚动主画布
```
- **关键模块处理**
  - **Hero**：收敛为 52px `.aiwb-topbar`，保留官方/虚拟模式切换徽标、主标题、连接状态点、外观设置与主按钮；删除 74 字说明文案与独立 5 格 KPI 横幅。
  - **额度区**：折叠态为单行 4 格紧凑遥测条——Codex 与 Antigravity 用 `28px` 精致迷你圆环并排显示 5h/7d 百分比与紧凑重置提示（hover/tooltip 含完整时间，窄屏保底显示最近重置）；WorkBuddy 显示迷你进度条 + 剩余/总量；DeepSeek 显示充值/赠金两数。**展开时原地切换（或无重复下推）为 2×2 明细卡**，彻底消除折叠/展开双份重复。
  - **工作流列表**：`292px` 固定轨道，搜索框支持 `/` 快捷键，单行紧凑状态筛选器承接原 KPI 筛选职责；每条项精简为两行高扫描密度结构，底部固定单行显示累计 Token 与本地保存状态。
  - **工作流详情**：粘性精简头 + 轻量 middot 元信息行（取消 6 个独立边框胶囊）；新增“分段进度 + 成员锚点速跳条”（点击任意成员名平滑定位到对应回复）；项目总监派工默认折叠为单行摘要栏（可展开），把首屏留给成员真实输出；成员区块取消嵌套大白盒，以 `1px` 分隔线 + `2px` 柔和左侧身份色标 + `72ch` 舒展正文呈现。
  - **新建弹窗 / 外观设置 / 内联看板**：统一收紧圆角到 `8px/12px`，去掉重复副标题，增强表单分组节奏；内联看板复用同一无冗余边框的极简成员流，并将取消确认改为内联二次确认（告别 `window.confirm`）。
- **视觉体系**：浅色中性陶瓷 `#F6F6F7` / 纯白 `#FFFFFF` / 墨色主按钮 `#16181D`；深色深曜石 `#0B0C0E` / 石墨面 `#121317` / 近白主按钮 `#F1F2F5`；强调色为精工钴蓝 `#1F56D8`（暗 `#6E9EFF`）；系统无衬线 + 等宽 `tabular-nums`；字号下限 11px；圆角 3 档 `6/8/12px`；间距 4px 栅格；静态无阴影、仅浅色弹层轻投影；动效为 110ms 按压微缩 + 200ms `cubic-bezier(0.16, 1, 0.3, 1)` 平滑展开。
- **桌面与 390px 适配**：`≥1024px` 视口锁定双栏独立滚动；`761–1023px`（窄容器）切单栏切换态；`≤760px` / `390px` 下顶栏折行紧凑（48px+操作行）、额度条默认单行摘要（点击展开竖排 4 卡）、彻底取消横向截断轮播，改为 **列表视图 ↔ 详情视图（带粘性“← 返回列表”栏）**，首屏 180px 内直达工作流列表。
- **优点 / 代价 / 风险 / 工作量**
  - 优点：信息密度与冷静感双优；首屏可用区大幅提升；单文件改造干净可控；高频长时间使用不视觉疲劳；天然兼容官方与虚拟双头像模式。
  - 代价：放弃了独立大号 KPI 数字卡片的“一眼仪表盘感”（数字收敛到筛选标签与底部统计）。
  - 风险：旧测试 `theme-avatar.test.mjs` 与 `check-bundle.mjs` 需同步更新新调色板与 DOM 断言。
  - 相对工作量：**1.0x（中）**。

---

### 方案 B：智核指挥舱 · Mission Deck（强 AI 原生辨识度 · 多代理协同驾驶舱）

![方案 B「智核指挥舱 · Mission Deck」概念示意](assets/concept-mission-deck.png)

*概念示意图：深色三栏驾驶舱、执行拓扑、并排对比视图与额度坞；仅用于说明设计方向，实际实现见上方组件截图。*

- **参考产品与借鉴原则**
  - **Cursor（Background Agents / Composer）**：将多 AI 执行显式建模为“后台编排任务 + 活跃代理切换”，而不是静态聊天记录，强调用时、当前动作、工具调用流与失败快速接管。
  - **Perplexity（Research Trace）**：用清晰的步骤节点轨展示并行/接力拓扑结构，一眼看出哪个代理在跑、哪个已完成、哪个卡住。
  - **Arc Browser**：侧栏底部收纳常驻工具坞（Utility Dock），把主画面彻底让渡给工作内容。
  - **Raycast**：高度规整的等宽遥测刻度与命令式快捷键操作感。
- **核心视觉概念**：**“多代理任务编排驾驶舱”**。把“群聊”升级为可视化的 **Mission Stage（任务执行舞台）**——顶部根据 `independent`（独立并行）或 `relay`（顺序接力）动态渲染成员拓扑节点条；支持点击单成员专注查看完整报告，或在独立盲审时一键开启 **双栏并排对比（Compare Mode）**，直接横向比对 Codex 与 Antigravity 的评审结论。
- **线框与区块布局（Desktop ≥ 1280px）**
```text
┌───────────────────┬─────────────────────────────────────────┬──────────────────┐
│ AI 工作台  [+新建] │ 发布前体验评审 · 独立并行    [流式|对比] │ 任务检查器       │
│ [🔍 搜索任务...]  │ ┌─ 执行拓扑（点击聚焦成员）───────────┐ │ 状态：失败 (2/3) │
│ [全][跑][完][错]  │ │ [● Codex ✓ 1m36s]                  │ │ 权限：工作区可写 │
│ ───────────────── │ │ [● AG    ✗ 超时 ]  ──▶ 聚焦当前成员 │ │ 目录：C:\work..  │
│ ▸ 发布前体验评审  │ │ [● DSH   ✓ 2m19s]                  │ │ Token：221k      │
│   2/3 · 失败      │ └────────────────────────────────────┘ │ [继续][汇总][删] │
│   接力补全…       │ ┌─ Codex · gpt-5.2 ─┬─ DSH · v4 ─────┐ │ ──────────────── │
│   1/3 · 进行中    │ │ 结论摘要：         │ 结论摘要：     │ │ 总监派工说明     │
│   夜间回归…       │ │ 1. 主按钮改墨色... │ 1. 偏好仅存... │ │ 已发起 3 位并行… │
│                   │ │ 2. 身份色解耦...   │ 2. 支持随时... │ │ ──────────────── │
│ ───────────────── │ │                    │                │ │ 账户额度明细 [↻] │
│ 舰队额度坞   [详情]│ │ [成果][日志][尝试] │ [成果][日志]   │ │ Codex   72% / 58%│
│ C  ████░ 72% 58%  │ │                    │                │ │ Gemini  98% / 84%│
│ A  █████ 98% 84%  │ │                    │                │ │ WB      23% 3.4k │
│ W  ██░░░ 23%      │ │                    │                │ │ DS      ¥128.5   │
│ D  ¥128.5 + ¥9.9  │ └────────────────────┴────────────────┘ │ [外观设置]       │
└───────────────────┴─────────────────────────────────────────┴──────────────────┘
   252px 任务+额度坞               1fr 拓扑舞台与对比画布          300px 可折叠检查器
```
- **关键模块处理**
  - **Hero**：完全取消独立 Hero，品牌与 `+ 新建` 融入左栏顶部 48px 标题栏。
  - **额度区**：左栏底部常驻 4 行紧凑“舰队额度坞”（单行条形刻度 + 数值），点击展开右侧检查器中的完整 4 卡明细（含重置时间、credits 构成与钱包说明）。
  - **工作流列表**：左栏上半区极简任务列表（状态色点 + 标题 + 进度比 + 相对时间）。
  - **工作流详情**：中栏顶部为 **Mission Topology Bar**（`independent` 显示并排可点击节点卡，`relay` 显示带 `HANDOFF →` 箭头的顺序流水线节点）；下方提供“纵向时间流 / 双栏对比”切换，对比模式下可并排审阅两位成员的结论与日志；元信息、目录、权限、总监说明与操作按钮收纳于右侧可折叠 Inspector。
  - **新建弹窗 / 外观设置 / 内联看板**：新建弹窗的成员编辑器直接采用可视化节点预览（与拓扑条同源）；内联看板保留紧凑拓扑头 + 折叠成员成果，点击成员节点展开对应回复。
- **视觉体系**：偏向极客工作室质感——浅色冷白 `#F5F6F8` + 纯白面板，暗色深碳 `#090A0D` + 炭黑 `#111318`（强调色采用高清晰冰青蓝 `#0284C7` / `#38BDF8`，严禁红紫渐变和霓虹发光）；大量使用 `tabular-nums` 等宽刻度与细微点阵底纹（仅限拓扑画布区）；圆角利落偏硬（`4/6/10px`）；运行态采用细线流光进度脉冲（非弥散光晕）。
- **桌面与 390px 适配**：`≥1280px` 三栏展开；`960–1279px` 右侧检查器收起为抽屉；`≤760px` / `390px` 退化为底部 3 切换栏（`任务 / 执行 / 额度`），拓扑节点改为横向可滑动药丸切换成员。
- **优点 / 代价 / 风险 / 工作量**
  - 优点：AI 原生辨识度最强；`independent` 盲审横向对比与 `relay` 接力链路一目了然；信息分区极其清晰。
  - 代价：三栏在 DSH 中等宽度窗口（如 1100px 伴随侧边栏）容易拥挤而频繁折叠；单文件 `client.js` 需新增对比态、节点聚焦与抽屉状态管理，代码复杂度和测试改动面最大。
  - 风险：对只需要快速扫一眼结果的用户而言，操作概念略重；`QuotaSection` 拆散到侧栏和检查器会较大改变现有测试结构。
  - 相对工作量：**1.7x（高）**。

---

### 方案 C：编辑部画布 · Editorial Atelier（温暖克制的文档/研报式工作区）

![方案 C「编辑部画布 · Editorial Atelier」概念示意](assets/concept-editorial-atelier.png)

*概念示意图：暖纸感研报画布、静默目录侧栏与顶栏额度胶囊；仅用于说明设计方向，实际实现见上方组件截图。*

- **参考产品与借鉴原则**
  - **Claude / Anthropic**：温暖纸感中性色（温润石白 / 暖炭黑），告别冷冰冰的工程灰，通过字重、留白和优雅行距建立高级感。
  - **Notion AI**：可一键收合的静默目录侧栏 + 顶部轻面包屑栏，让主体画布拥有接近全屏的呼吸感。
  - **ChatGPT Canvas & Figma**：把“多 AI 产出的协作报告”本身作为画布中心（Dossier），弱化外围操作框，将辅助工具（额度、外观、导出）收进轻盈的顶栏浮层。
- **核心视觉概念**：**“静雅的多 AI 协作研报画布”**。彻底去除外层卡片边界——整个工作流详情像一篇由多位特约研究员共同撰写的正式报告：顶部是干净的大号文档标题和无框元信息行，接着是一段左侧细线引用的“总监任务简报”，下方每位 AI 成员的交付以宽留白与 1px 发丝线自然区隔，像读一本排版精良的杂志或研报。
- **线框与区块布局（Desktop ≥ 1024px）**
```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [☰] AI 工作台 / 发布前体验评审       [额度 · 最低58% · ¥128.5 ▾] [外观] [+新建]│  48px 极轻浮顶栏
├──────────────────────┬─────────────────────────────────────────────────────┤
│ [🔍 筛选工作流...]   │                                                     │
│ 全部 · 进行 · 关注   │          主对话发起 · 独立并行 · 失败                │
│ ──────────────────── │          发布前体验评审 · 三助手独立并行             │  居中 860px
│ ▎发布前体验评审      │          工作目录可写 · 16:46 · 221k Token · [导出]  │  无框研报画布
│  失败 · 刚刚         │          [继续未完成成员]  [重新请求汇总]  [全部重跑] │
│                      │                                                     │
│  接力补全：外观设置  │          │ 总监派工：安排 3 位成员同时独立评审…       │  引用式简报
│  进行中 · 1/3        │          │ 进度 3/3  ━━━  C:\workspace\demo         │
│                      │                                                     │
│  夜间回归：三端视觉  │          ─────────────────────────────────────────  │  发丝线分节
│  排队中 · 第 2 位    │          [C] Codex · gpt-5.2-codex        1m36s ✓  │  (无外框白卡!)
│                      │          任务：请独立评审工作台的视觉效果…           │
│                      │                                                     │
│                      │          1. 主按钮与选中态缺少统一强调色…           │  14px / 1.75
│                      │          2. 成员身份色与状态色混用，建议解耦…       │  舒适长文排版
│                      │          查看全文 · 日志 (12) · 历史尝试 · 复制     │
│                      │          ─────────────────────────────────────────  │
│                      │          [A] Antigravity · gemini-3-pro   2m21s ✗  │
│                      │          ⚠ 执行超时（120秒）……          [改派 Codex]│
└──────────────────────┴─────────────────────────────────────────────────────┘
   264px 可收合静默目录                     居中 860px 编辑部阅读画布
```
- **关键模块处理**
  - **Hero**：极简 48px 顶栏（左侧侧栏折叠键 + 面包屑；右侧“额度胶囊”触发浮层 + 外观 + 新建）。
  - **额度区**：默认折叠为顶栏单个高信息量胶囊（如 `额度 · 58% · WB 23% · ¥128.5`），点击展开宽幅 2×2 浮层（含迷你环、进度条、预计重置、credits 构成与刷新按钮），保持画布 100% 纯净。
  - **工作流列表**：类似 Notion/Claude 的无外框轻灰侧栏（可折叠），选中项用浅暖灰背景 + 左侧 2px 细线表达，无厚重进度条堆砌。
  - **工作流详情**：无外层卡片容器，直接铺在温润主画布上，内容居中限宽 `860px`；成员回复取消框中框，用 `28px` 垂直呼吸间距 + `1px` 细线分割；正文升级到 `14px / 1.75`，代码块/日志使用柔暖浅底。
  - **新建弹窗 / 外观设置 / 内联看板**：采用大留白、浅暖边框的表单风格；内联看板在对话流中呈现为紧凑的“浅暖纸面摘要卡”，风格极易融入 DSH 对话流。
- **视觉体系**：温润宣纸浅色（`#FAF9F6` 画布 / `#FFFFFF` 侧栏与浮层 / `#1C1917` 暖墨字 / `#B45309` 暖琥珀-陶土强调）；暗色暖焦炭（`#141311` 画布 / `#1C1A17` 面板 / `#ECE8E1` 暖羊皮纸字 / `#E59A46` 暖金强调）；圆角偏柔和（`8/10/14px`）；几乎零阴影，完全靠留白、字阶和微弱纸感色差区分层次。
- **桌面与 390px 适配**：`≥1024px` 侧栏展开 + 居中画布；`<1024px` 与 `390px` 侧栏自动转为滑出抽屉，正文自动全宽（左右 16px 边距），额度浮层转为底部/顶部全宽面板。
- **优点 / 代价 / 风险 / 工作量**
  - 优点：长篇多 AI 评审报告阅读体验顶级；视觉情绪最松弛、最不像传统后台；与 DSH 聊天对话调性高度融合。
  - 代价：将 4 个供应商的额度隐藏在顶栏弹层内，对经常在派工前扫一眼 Codex/Gemini/WorkBuddy/DeepSeek 额度的重度用户不够直观；无框设计在高频并行运行、多条告警并存时，信息边界不如方案 A 利落。
  - 风险：暖色纸感在 DSH 宿主偏冷灰侧边栏旁并排显示时，可能存在轻微色温反差。
  - 相对工作量：**1.15x（中偏低）**。

---

## 3. 推荐方案与决策理由

### 最终推荐：**方案 A「静默精工台 · Precision Rail」**（并轻量吸纳方案 B 的“成员锚点速跳胶囊”）

1. **精准击中“目前好丑”的所有核心痛点，而非换皮**
   - 从根本上重写信息架构：砍掉占地 200px 的宣传式 Hero 与重复的 5 格 KPI 横幅，把整个页面从“滚动的传统后台网页”重构为“视口锁定、双栏独立滚动的原生桌面应用壳”，桌面首屏有效工作区从 ~48% 跃升至 **~83%**，390px 移动端从需滚动 900px 才能看到工作流缩短到 **< 180px**。
   - 彻底治理视觉噪音：拆除 4–5 层盒中盒嵌套与满屏圆角胶囊云；把 v1.3 额度区从“三种风格混搭 + 展开重复”重塑为“统一 44px 单行遥测条 + 零重复展开明细面板”；配色从冷蓝灰企业模板升级为 Linear/Vercel 级中性陶瓷/深曜石 + 高反差墨色主 CTA。
   - 吸纳方案 B 的 1 个低成本高收益细节：在详情进度带右侧内嵌可点击的成员状态锚点（如 `[Codex ✓] [AG ✗] [DSH ✓]`），在无需引入三栏复杂度的前提下，实现多成员长报告的一键定位。
2. **与本插件工程约束 100% 契合**
   - 零构建、单文件 `client.js`：不依赖任何外部 CSS 框架、字体、CDN 或运行时包；顺手将 `client.js` 中两代堆叠的 850 行 CSS 合并重构为一份单一、无覆盖债的干净样式表。
   - 严守 Token 校验体系：全部颜色仍严格收口在 `/* aiwb-palette:start */ ... /* aiwb-palette:end */` 中，通过 `var(--aiwb-*)` 与 `color-mix()` 组合，完全兼容 DSH `body[data-ds-dark-theme]` 自动切换与 `scripts/check-bundle.mjs` 静态校验。
   - 兼顾官方标识与虚拟形象双模式：中性陶瓷/深曜石底色既能衬托深蓝/翠绿/陶橙官方平台图标，也能让社区二创头像（白龙娘、星芒 Gemini 娘、Q 版鲸鱼娘）更干净突出，不再和背景色条打架。

---

## 4. 给 Codex 的 v1.4 实现规格（可直接写代码）

### 4.1 边界红线：必须保留的功能与绝对不能改动的契约

- **绝对不要改动的文件与契约**
  - Host 与服务端模块：`index.js`、`lib/engine.js`、`lib/providers.js`、`lib/workbuddy-ipc.js`、`lib/persistence.js`、`lib/api.js`、`cordis.patch.yml`、`skills/multi-ai/*`。
  - 所有 HTTP API 路由与载荷格式、v3 `state.json` 数据格式、DSH 槽位注册名（`sidebar.panellist`、`main: ai-workbench`、`conversation.chat.turnTail: ai-workbench-created`）与 `aiWorkbenchTurnDefinition` 重建逻辑。
  - `assets/avatars/*.webp`、`assets/workbuddy-logo.png` 及内联 data URI 资产（不新增任何远程 URL、`@import` 或外部字体）。
- **必须 100% 保留的现有交互与业务行为**
  - 账户额度与余额：Codex 5h/7d 百分比圆环与预计重置时间；Antigravity **仅显示 Gemini Models**（保留 4 层防御性过滤 `isRetiredAntigravityGroup`，严禁出现 Claude/GPT）；WorkBuddy credits 剩余/总量、进度条、套餐、积分构成与“默认本地模型不扣 credits”说明；DeepSeek 充值钱包与赠金钱包分开显示且不伪造百分比/重置时间；刷新失败保留上次可用数据提示。
  - 工作流全生命周期：手动新建（Codex / Antigravity / WorkBuddy，禁止手动选 DSH 子代理）、继续未完成成员、全部重跑、取消（含 `cancelRequestedAt` 正在取消态）、请求/重新请求总监汇总、删除记录、失败单步改派、导出 Markdown（复制 + 下载 `.md`）、权限快照展示、排队位次显示、本地存储异常处理提示。
  - 运行态可观察性：轮询退避与窗口可见性恢复、DSH 子代理 15 秒心跳活动显示、Token 用量（含输入/输出/缓存详情 title；DSH 子代理不伪造 Token）。
  - 外观与头像：官方标识（默认）与虚拟形象模式切换、`localStorage['aiwb.avatarMode']` 持久化与降级内存警告、WorkBuddy 无虚拟形象的明确说明、社区二创非商业许可与商标声明。
  - 导出给 `test/theme-avatar.test.mjs` 的组件函数名保持不变：`AgentMark`、`AppearanceDialog`、`GroupWorkflowDetail`、`PageHero`、`QuotaSection`、`setAvatarMode`、`getAvatarMode`，且保留插桩锚点 `return {\n      inject: ['slots', 'layout', 'uiConversation'],`。

---

### 4.2 新设计 Token 系统（28 个 `--aiwb-*` 调色板与实算 WCAG 对比度）

> 较 v1.3 的 25 个 token 新增 3 个语义 token：`--aiwb-surface-subtle`（柔和凹槽/次级面板底）、`--aiwb-primary`（高反差墨色主 CTA 底）、`--aiwb-on-primary`（主 CTA 文字色）。所有非调色板区 CSS **严禁**出现任何 raw hex / rgb / hsl / 命名色，仅允许 `var(--aiwb-*)`、`color-mix()`、`transparent`、`currentColor`。

```css
/* aiwb-palette:start */
:root{--aiwb-bg:#F6F6F7;--aiwb-surface:#FFFFFF;--aiwb-surface-subtle:#FAFAFB;--aiwb-elevated:#EFEFF1;--aiwb-border:#E5E6EA;--aiwb-border-strong:#D2D4DC;--aiwb-border-stronger:#B4B8C4;--aiwb-text:#111216;--aiwb-text-2:#555863;--aiwb-text-3:#7A7F8E;--aiwb-primary:#16181D;--aiwb-on-primary:#FFFFFF;--aiwb-accent:#1F56D8;--aiwb-accent-2:#5B4CE6;--aiwb-info:#1D4ED8;--aiwb-success:#157F3D;--aiwb-warning:#A84B07;--aiwb-warning-fill:#D97706;--aiwb-danger:#C62828;--aiwb-codex:#0B7285;--aiwb-antigravity:#C2410C;--aiwb-workbuddy:#0F7B5A;--aiwb-dsh:#4F46E5;--aiwb-on-accent:#FFFFFF;--aiwb-mask:#0B0C0E;--aiwb-official-deepseek:#4D6BFE;--aiwb-official-codex:#3941FF;--aiwb-official-antigravity:#4285F4;}
body[data-ds-dark-theme]{--aiwb-bg:#0B0C0E;--aiwb-surface:#121317;--aiwb-surface-subtle:#16181D;--aiwb-elevated:#1D2028;--aiwb-border:#23262F;--aiwb-border-strong:#303441;--aiwb-border-stronger:#424758;--aiwb-text:#F1F2F5;--aiwb-text-2:#969BA8;--aiwb-text-3:#696F7E;--aiwb-primary:#F1F2F5;--aiwb-on-primary:#0B0C0E;--aiwb-accent:#6E9EFF;--aiwb-accent-2:#A39BFF;--aiwb-info:#60A5FA;--aiwb-success:#3ECF7A;--aiwb-warning:#F5B742;--aiwb-warning-fill:#F5B742;--aiwb-danger:#F87171;--aiwb-codex:#22D3EE;--aiwb-antigravity:#FB923C;--aiwb-workbuddy:#34D399;--aiwb-dsh:#939BFF;--aiwb-on-accent:#0B0C0E;--aiwb-mask:#000000;--aiwb-official-deepseek:#8AB4FF;--aiwb-official-codex:#B1A7FF;--aiwb-official-antigravity:#60A5FA;}
/* aiwb-palette:end */
```

#### 实算对比度核验表（全部通过 WCAG AA，正文达 AAA）

| 组合 | 浅色实算对比度 | 深色实算对比度 | 用途约束 |
| --- | --- | --- | --- |
| `--aiwb-text` / `--aiwb-surface` | **18.72:1**（AAA） | **16.58:1**（AAA） | 标题、正文、成员成果 |
| `--aiwb-text` / `--aiwb-bg` | **17.33:1**（AAA） | **17.48:1**（AAA） | 画布/凹槽内主文 |
| `--aiwb-text-2` / `--aiwb-surface` | **7.09:1**（AAA） | **6.67:1**（AA+） | 次要元信息、时间戳、标签 |
| `--aiwb-text-2` / `--aiwb-elevated` | **6.17:1**（AA+） | **5.86:1**（AA+） | Hover/胶囊内次要文字 |
| `--aiwb-on-primary` / `--aiwb-primary` | **17.76:1**（AAA） | **17.48:1**（AAA） | 主 CTA 按钮（新建/开始运行/继续） |
| `--aiwb-accent` / `--aiwb-surface` | **6.21:1**（AA+） | **7.07:1**（AAA） | 链接、选中态文字、焦点环 |
| `--aiwb-on-accent` / `--aiwb-accent` | **6.21:1**（AA+） | **7.45:1**（AAA） | 强调态填充徽标/开关滑块 |
| `success / warning / danger` on `surface` | **5.08 / 5.72 / 5.62** | **9.20 / 10.37 / 6.71** | 状态文案与语义图标 |
| `codex / ag / wb / dsh` on `surface` | **5.59 / 5.18 / 5.25 / 6.29** | **10.27 / 8.20 / 9.66 / 7.40** | 成员身份标记与细线（禁作状态色） |
| `--aiwb-text-3` | 仅装饰点与分隔符 | 仅装饰点与分隔符 | **禁止用于任何可读文字** |

---

### 4.3 排版、间距、圆角、边框与阴影硬数值体系

- **字体栈**：沿用宿主系统字体栈（不加载任何外链字体），等宽元素使用 `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`，所有数字/百分比/耗时/Token 统一加 `font-variant-numeric: tabular-nums`。
- **字号尺度（全局可读字号底线 `11px`，全面消灭旧版 `9px / 9.5px / 10px` 不可读微字）**：
  - 顶栏应用名 `.aiwb-title`：`15px / 650 / lh 1.3 / ls -0.015em`
  - 详情页工作流标题 `.aiwb-detail-title`：`18px / 650 / lh 1.35 / ls -0.015em`（390px：`16.5px`）
  - 弹窗标题 `.aiwb-modal-header h2`：`16px / 650 / lh 1.35`
  - 内联看板标题 `.aiwb-board-title`：`15px / 650 / lh 1.4`
  - 成员成果正文 `.aiwb-result` / `.aiwb-preview-text`：**`13.5px / 400 / lh 1.72`**（最大阅读行宽 `max-width: 72ch`）
  - 标准界面正文（列表标题、按钮、输入）：`13px / 500–600 / lh 1.45`
  - 次要标签、Tab、小按钮：`12px / 500–600 / lh 1.4`
  - 最细元数据、时间戳、计数角标、重置时间：**`11px / 500 / lh 1.45`**（不再低于 `11px`）
- **4px 间距体系**：`4 / 8 / 12 / 16 / 20 / 24px`（列表项内距 `10px 12px`，主画布左右内距 `24px`，成员区块垂直间隔 `16px`）。
- **统一 3 档圆角体系**（消除旧版 10 种碎片圆角，严守反 AI-slop 原则，禁超 24px）：
  - `6px`：小按钮、徽章、筛选芯片、输入内嵌标签、小头像官方方标
  - `8px`：标准按钮、输入框、列表选中项、明细子卡、日志/代码凹槽、成员头像（官方模式）
  - `12px`：弹窗 `.aiwb-modal`、导出菜单 `.aiwb-export-menu`、内联看板 `.aiwb-board`、空态面板
  - `50%`：仅用于虚拟形象头像（`[data-avatar-mode="virtual"]`）、状态圆点与圆环 SVG。
- **边框与阴影规则**
  - 默认全部层级靠 `1px solid var(--aiwb-border)` 与背景色阶（`--aiwb-bg` → `--aiwb-surface` → `--aiwb-surface-subtle`）区分，**工作区内部零 `box-shadow`**。
  - 仅浮动层（`.aiwb-modal`、`.aiwb-export-menu`）在浅色模式下保留中性轻投影：`0 12px 32px -12px color-mix(in srgb, var(--aiwb-mask) 22%, transparent), 0 1px 3px color-mix(in srgb, var(--aiwb-mask) 10%, transparent)`；深色模式下 `box-shadow: none`（改用 `1px solid var(--aiwb-border-strong)`）。
  - **严禁**：彩色发光阴影、卡片毛玻璃（仅 `.aiwb-modal-backdrop` 允许 `backdrop-filter: blur(2px)`）。

---

### 4.4 CSS 结构清理蓝图（替换 `client.js` 第 206–1060 行）

将 `const CSS = \`...\`;` 中的两代叠加规则（v1.0 基线 + v1.1 覆盖层）彻底合并为**单一扁平结构**，按以下 10 个区块顺序组织，总行数控制在 ~460–540 行内（去重率 ~35%）：
1. `/* aiwb-palette:start */ ... /* aiwb-palette:end */`（28 个浅/深色 token）
2. `/* 1. App Shell & Typography */`（`.aiwb-page`、`.aiwb-topbar`、`.aiwb-shell`、`.aiwb-mono/.aiwb-code/.aiwb-sr-only`）
3. `/* 2. Primitives (Buttons, Badges, Pills, Progress, Notices, Tabs) */`
4. `/* 3. Quota Telemetry Strip & Drawer */`
5. `/* 4. Left Workflow Rail */`
6. `/* 5. Main Detail Canvas, Run Strip & Editorial Member Stream */`
7. `/* 6. Inline Chat Board (.aiwb-board) */`
8. `/* 7. Avatars (Official & Virtual Persona Modes) */`
9. `/* 8. Modals (NewWorkflow, Appearance, Confirm) & Export Menu */`
10. `/* 9. Motion, Responsive (@container & @media) & Reduced Motion */`

---

### 4.5 逐组件改造规格（类名、DOM 结构与关键尺寸）

#### (1) `WorkbenchPage`：视口锁定双栏 App Shell
- **DOM 骨架**：
  ```text
  div.aiwb-page[data-avatar-mode][data-mobile-view="list|detail"]
    ├── PageHero (渲染为 header.aiwb-topbar，固定 52px，不随内容滚动)
    ├── 系统级告警条（仅 error 或 storageWarning 时渲染，紧贴顶栏下方，无多余外边距）
    ├── QuotaSection (渲染为 section.aiwb-quota，折叠 48px，展开平滑推开)
    └── div.aiwb-workspace-wrap (flex: 1; min-height: 0; overflow: hidden; container-type: inline-size)
         └── div.aiwb-workspace (height: 100%; display: grid; grid-template-columns: minmax(268px, 296px) minmax(0, 1fr))
              ├── aside.aiwb-list-pane (height: 100%; border-right: 1px solid var(--aiwb-border); background: var(--aiwb-surface-subtle))
              └── main.aiwb-main (height: 100%; overflow-y: auto; background: var(--aiwb-surface))
  ```
- **核心变化**：移除整页外层 `.aiwb-scroll` + `.aiwb-content` 的网页流容器和底部 60 字免责声明 `.aiwb-footer`；左侧轨道与右侧主画布各自拥有独立 `overflow-y: auto; scrollbar-gutter: stable` 滚动上下文，彻底消除 `sticky` 抖动和首屏浪费。
- **彻底移除独立 `OverviewStats` 横幅**：不再在顶部渲染 5 个 KPI 卡片。各状态计数由左侧列表筛选栏直接承担；`累计 Token` 与 `记录已保存 HH:mm` 收纳进 `.aiwb-list-foot`（单行 34px 轨底栏，带完整 tooltip 显示 `输入 / 输出` 明细）。

#### (2) `PageHero` → 52px 统一命令顶栏（`.aiwb-topbar`）
- 保留组件名 `PageHero` 与全部 props，内部根元素改为 `header.aiwb-topbar`（可同时保留 `.aiwb-hero` 类名以便样式/测试兼容，但在新样式中它是 `height: 52px; padding: 0 16px; border-bottom: 1px solid var(--aiwb-border); background: var(--aiwb-surface); border-radius: 0` 的平直顶栏）。
- **左侧**：`28px` 应用徽标（两种模式下均显示 DeepSeek 官方标识，无角标） + `h1.aiwb-title`（`AI 工作台`，`15px`） + 虚拟模式小标 `.aiwb-virtual-pill` + 简洁连接状态点 `.aiwb-connection`（仅显示 `实时更新中` / `已连接` / `同步中断`）。**删除 `.aiwb-subtitle` 的 74 字大段说明**。
- **右侧**：`外观设置`（`variant="ghost"` 带图标，点击打开 `AppearanceDialog`） + `+ 新建工作流`（`variant="primary"`，使用 `--aiwb-primary` / `--aiwb-on-primary`，高度 `32px`）。

#### (3) `QuotaSection`：紧凑单行遥测条 + 零重复展开明细
- **删除冗长副标题**（`圆环/进度条显示剩余额度…`），用清晰的数据排布自解释。
- **折叠态（默认，高度 ~52–60px）**：
  - 改为单行横向布局 `display: flex; align-items: center; gap: 8px; padding: 8px 16px; border-bottom: 1px solid var(--aiwb-border); background: var(--aiwb-surface-subtle)`。
  - 内部 `.aiwb-quota-chips` 为 `display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; flex: 1`，四家等分排布，取消 `3px` 左侧粗彩条，改为 `6px` 身份色圆点或 `18px` 精致图标 + 单行数据：
    - **Codex / Antigravity（仅 Gemini Models）**：保留 `QuotaRing`（缩小至 **`26px × 26px`**，`stroke-width: 3`，中心或紧邻右侧显示 `72%` / `58%` 清晰 `12px` 粗体数字），下方单行紧凑显示 `5h 18:28 · 7d 1/2`（完整“预计 … 重置”文案放在 `aria-label` 与短行中，确保不出现 9.5px 折行拥挤；注意保留 `role="img"` 与无障碍标签）。
    - **WorkBuddy**：品牌标 + `3,465.1 / 14,917 credits`（`12px` 粗体） + `4px` 高度细进度条 + 单行 `23.2% · 本地模型不扣 credits`。
    - **DeepSeek**：品牌标 + 单行两项对齐：`充值 ¥128.50` · `赠金 ¥9.90`（保留 `.aiwb-quota-wallet-row` 语义结构但改为无外框紧凑行内排版）。
  - 右侧固定操作组：折叠/展开按钮（`明细 ▾` / `收起 ▴`）+ 图标刷新按钮（带旋转态）。
- **展开态（零重复原则！）**：
  - 当 `expanded === true` 时，**隐藏折叠态 `.aiwb-quota-chips`**（仅保留顶部一行 36px 标题/操作条 `账户额度与余额  [收起明细 ▴] [刷新额度]`），下方通过 `grid-template-rows` 平滑展开 `.aiwb-quota-detail`（`grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 12px 16px`），展示 4 张完整明细卡（`.aiwb-quota-card`：带进度条、完整预计重置时间与倒计时、WorkBuddy credits 构成明细与本地模型说明、DeepSeek 钱包明细与无固定窗口说明）。彻底杜绝上下两份信息重复！

#### (4) `WorkflowPane` & `WorkflowItem`：左侧工作流轨道
- **轨道容器**：`width: 100%; height: 100%; display: flex; flex-direction: column; background: var(--aiwb-surface-subtle); border-right: 1px solid var(--aiwb-border); border-radius: 0; padding: 0`。
- **轨道顶部控制区（padding: `12px 12px 8px`）**：
  - 标题行：`工作流` + 计数（如 `3 条`）。
  - 搜索框：高度 `32px`，圆角 `8px`，底色 `--aiwb-surface`，右侧带柔和 `/` 键盘提示徽标（输入有值时切换为清除按钮）。
  - 状态筛选条 `.aiwb-filter-bar`：4 等分紧凑分段条（`全部 3` / `进行 2` / `完成 0` / `关注 1`），`height: 28px`，`font-size: 11.5px`，选中态为白底 `--aiwb-surface` + `1px solid var(--aiwb-border)` 轻滑块，替代原 5 格 KPI 筛选。
- **列表项 `.aiwb-wf-item`（高扫描效率 2 行半结构）**：
  - `padding: 10px 12px; border-radius: 8px; margin: 0 8px 2px; border: 1px solid transparent`。
  - 选中态 `[aria-current="true"]`：`background: var(--aiwb-surface); border-color: var(--aiwb-border); box-shadow: inset 2px 0 0 var(--aiwb-accent)`。
  - **第 1 行**：左侧 `7px` 状态圆点（运行中微呼吸 / 成功绿 / 失败红 / 排队琥珀 / 取消灰） + 单行截断标题（`13px / 600`） + 右侧相对时间（`11px`, `tabular-nums`）。
  - **第 2 行**：`3px` 细分段进度条（`.aiwb-progress-segmented`） + 进度比 `2/3`（`11px`）。
  - **第 3 行（极轻）**：重叠/紧排 `16px` 成员小标 + 模式短标签（`并行` / `接力`） + 排队位或 Token（`221k`）。
- **轨道底栏 `.aiwb-list-foot`（固定 34px）**：`border-top: 1px solid var(--aiwb-border); padding: 0 12px; font-size: 11px; color: var(--aiwb-text-2)`，左侧 `累计 253k Token`（hover 显出入明细），右侧保存状态点 + `已保存 16:46`（存储异常时切警示色）。

#### (5) `GroupWorkflowDetail` + `GroupThread`：专注编辑部式主画布
- **粘性详情头 `.aiwb-detail-head`**：
  - `position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--aiwb-surface) 94%, transparent); backdrop-filter: blur(6px)`（注：如规避非 overlay 模糊检查，直接用纯实色 `background: var(--aiwb-surface)`，100% 符合 `design-slop-skill` SLOP-002 规则！**强制使用纯实色 `var(--aiwb-surface)`，不做毛玻璃**）。
  - 两行紧凑结构（`padding: 14px 24px 12px; border-bottom: 1px solid var(--aiwb-border)`）：
    - **上行**：左侧 `kicker`（来源 `主对话` / `手动` · `wf-xxx`）+ 标题 `h2.aiwb-detail-title`（`18px`）；右侧聚合主/次操作按钮（`继续未完成成员` 主墨色按钮、`请求汇总`、`全部重跑`、`导出 ▾`、`删除` 危险幽灵图标/文字按钮），取消独立占一行的 `.aiwb-detail-actions` 横条！省下 ~48px 高度。
    - **下行（告别胶囊云）**：用 middot `·` 分隔的纯文本元信息行（`12px`, `--aiwb-text-2`）：`[状态胶囊] · 独立并行 · 工作目录可写 · 16:46 更新 · Token 221k`。仅状态保持轻底色胶囊，其余 4 项均改为清爽文字+13px 图标。
- **紧凑进度与成员速跳带 `.aiwb-run-strip`（原 `.aiwb-detail-progress`）**：
  - 不再套大白盒，改为通栏淡底细带（`padding: 10px 24px; background: var(--aiwb-surface-subtle); border-bottom: 1px solid var(--aiwb-border)`）。
  - 左侧：分段进度条（高度 `5px`）+ `3/3` + 耗时；中间：**可点击成员速跳胶囊**（如 `Codex ✓`、`Antigravity ✗`、`DSH ✓`，点击调用 `scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' })` 定位到对应成员区块）；右侧单行截断 `cwd` 路径（点击可复制路径，hover 显全路径）。
- **告警收敛区**：将回传未送达、操作失败、工作流错误收敛在进度带下方单一紧凑区，避免顶部和底部重复出现多条红黄大框。
- **可折叠总监简报（原 `GroupDirectorBubble`）**：
  - 放弃右对齐紫底大聊天气泡，改用左对齐编辑部引用条（`.aiwb-director-brief`：`margin: 16px 24px 0; padding: 10px 14px; border-left: 2px solid var(--aiwb-accent-2); background: var(--aiwb-surface-subtle); border-radius: 0 8px 8px 0`）。
  - 默认单行展示：`[总监头像 22px] 项目总监 · 已安排 3 位成员独立并行，完成后将回传主对话汇总 [展开说明 ▾]`；展开后显示完整派工说明与回传承诺，省出 ~95px 宝贵首屏空间。
- **无重框成员成果流（`.aiwb-member`）**：
  - 取消卡片套卡片，改用发丝线分节（`padding: 20px 24px; border-bottom: 1px solid var(--aiwb-border); background: var(--aiwb-surface)`），仅在区块内左侧设置一条 `2px`、高 `28px` 的短身份色标贴齐成员头部（或用头像柔和外环表达身份），彻底消除整卡 3px 彩色竖杠的压迫感。
  - **成员头**：`32px` 头像（官方方标或虚拟圆头像） + 成员名（`14px / 650`） + 角色/序号（`并行 1/3`） + 状态胶囊 + 右侧静默等宽元信息（`gpt-5.2-codex · 1m 36s · 102k Token`）。
  - **任务指令行**：默认单行截断静默灰字（`指令：请独立评审工作台的视觉效果… [展开]`），不再包裹灰底带框盒子。
  - **正文阅读区**：内容区限制 `max-width: 72ch`，预览态直接展示前 6 行清晰排版正文（`13.5px / 1.72`），不再套双层边框盒；展开后呈现下划线式分页栏（`成果` / `执行日志 N` / `历史尝试 N`）+ 舒适滚动区（`max-height: 520px`）+ 右上角一键复制成果按钮（带 220ms 微弹完成反馈）+ 失败态一键 `改派给 …` 按钮。

#### (6) `GroupChatWorkflowBoard`（对话内联看板 `conversation.chat.turnTail`）
- 复用方案 A 的中性色、发丝线分节、`12px` 圆角、可折叠总监简报与无胶囊云元信息行，确保从对话看板点「在工作台打开」后视觉体验完全连贯。
- 将内联看板取消操作从 `window.confirm(...)` 替换为**内联二次确认条**（点击「取消任务」后按钮平滑切换为 `确认取消` + `保留`，5 秒或失焦自动复位），既符合无障碍标准又消除原生浏览器弹窗割裂感。

#### (7) `NewWorkflowModal` / `AppearanceDialog` / `ConfirmDialog`
- 统一采用 `12px` 圆角、`1px solid var(--aiwb-border-strong)`、浅色轻投影 / 深色无投影。
- `NewWorkflowModal`：精简弹窗副标题与字段冗余解释（保留必须的权限说明与字符计数 `0/80`、`0/12,000`）；协作方式 2 选 1 卡片与执行者 3 选 1（Codex / Antigravity / WorkBuddy）采用干净边框选中态 + `1px` 强调色描边，去除过度厚重底色。
- `AppearanceDialog`：保留无障碍 `role="switch"`、五角色实时预览网格、官方商标/社区二创非商业许可说明、WorkBuddy 无虚拟形象说明及存储降级提示；优化预览卡布局，取消 `3px` 粗左竖条，改用轻外环头像 + 清晰角色排版。

---

### 4.6 桌面端与 390px 响应式布局硬规则

| 视口/容器断点 | 布局行为 |
| --- | --- |
| `≥ 1100px`（宽桌面） | 52px 顶栏 + 单行 4 列额度条 + 视口锁定双栏（左 `296px` / 右 `1fr`），独立滚动；详情正文限宽 `72ch`。 |
| `901px – 1099px`（中屏/窄窗口） | 左栏收窄至 `260px`；单行额度条自动 2×2 网格（每格紧凑单行，不撑高）。 |
| `@container (max-width: 900px)` 与 `@media (max-width: 760px)` | **彻底废弃横向 264px 截断卡片轮播！** 改为单栏主从视图切换（`.aiwb-page[data-mobile-view="list"]` 显示全宽垂直工作流列表；点击任意项切为 `data-mobile-view="detail"` 显示全宽详情，详情粘性顶栏左侧展示 `← 工作流列表` 按钮，Esc 或点击返回列表并恢复焦点）。 |
| `≤ 480px`（含 **390px 目标屏宽**） | 顶栏精简：左 `AI 工作台` + 连接点，右 `外观` 仅图标（保留 `aria-label`）+ `+ 新建`（合计单行 `48px`）；额度区默认收成单行 36px 摘要条（`额度：Codex 58% · Gemini 84% · WB 23% · DS ¥128.5  [▾]`），点击展开竖排 4 卡，确保 **390px 首屏 140px 内直达工作流列表**；详情头与成员头自动纵排，按钮组自动换行且触控热区 `≥ 36px`，弹出层全宽边距 `10px`。 |

---

### 4.7 完整状态体验矩阵

| 状态 | 视觉与交互规格 |
| --- | --- |
| **首次加载 / 切换加载** | 废弃裸居中转圈文字，改用 Neutral 骨架屏（`.aiwb-skeleton`：顶栏占位 + 3 条列表骨架 + 详情标题/正文骨架），配 `1.6s` 柔和亮度扫光（`color-mix` 纯 token 实现，reduced-motion 下静态展示）。 |
| **空工作台（0 条工作流）** | 废弃虚线边框占位盒；在主画布居中展示结构化冷启动面板（最大宽 `520px`）：简洁图标 + `把复杂任务交给多 AI 协同` + 可一键复制的 `/multi-ai` 示例命令条 + 主墨色 `+ 新建工作流` 按钮 + 2 行精炼提示（独立盲审 vs 顺序接力）。 |
| **运行中（Running）** | 顶栏状态点、列表项圆点与详情状态胶囊显示柔和脉冲（`opacity 1 → 0.4`）；成员区块顶部显示 `2px` 柔和扫描进度条 + 单行实时活动（含 DSH 子代理 15 秒心跳文案 `DSH 子代理仍在运行，已用 X 秒`）+ 右上角实时计时器。 |
| **正在取消（Cancelling）** | 状态胶囊切琥珀色 `正在取消…`，取消按钮禁用防重复提交，活动条切柔和琥珀边框提示正在终止子进程树。 |
| **失败 / 部分失败** | 成员卡内呈现精炼红色错误块（保留中断前已有输出），直接并排提供 `改派给 …` 与 `继续未完成成员` 主操作；详情顶/底告警去重，只在一处明确呈现。 |
| **低额度 / 刷新失败** | 剩余 `≤ 20%` 圆环与进度条切 `--aiwb-warning-fill`；`≤ 10%` 切 `--aiwb-danger` 并加文字提示；刷新失败时保留上次数据并标注 `上次数据 · 可能已过期` + 单击重试。 |
| **存储写入异常** | 顶栏下方单行警示条提示磁盘写入失败，同时轨道底栏保存态切为 `本地保存异常`。 |

---

### 4.8 动效规范与 `prefers-reduced-motion`

- **物理手感曲线**（写入 `:root` 或组件 CSS，严禁线性硬切与霓虹光晕）：
  - 按钮按压压缩：`.aiwb-btn:active:not(:disabled){ transform: scale(0.97); transition: transform 110ms cubic-bezier(0.2, 0.9, 0.3, 1); }`
  - 折叠/展开平滑插值（额度明细、总监简报、成员详情）：使用 `display: grid; grid-template-rows: 0fr` → `1fr`（`200ms cubic-bezier(0.16, 1, 0.3, 1)`）。
  - 弹层/菜单锚点浮现（`.aiwb-export-menu`、`.aiwb-modal`）：`scale(0.97) translateY(4px) → scale(1) translateY(0)`，`160ms cubic-bezier(0.16, 1, 0.3, 1)`。
  - 复制成功微弹确认：图标切换为勾选并触发 `220ms cubic-bezier(0.34, 1.56, 0.64, 1)` 微弹动画。
  - 开关拨动：`.aiwb-switch-thumb` 使用 `200ms cubic-bezier(0.18, 0.9, 0.28, 1)`，按压时微伸宽 `2px`。
- **`@media (prefers-reduced-motion: reduce)`**：强制将所有动画、过渡、骨架扫光、呼吸圆点、进度微脉动和 `scroll-behavior` 设为 `none / 0.01ms / auto`，静态保持清晰状态表达。

---

### 4.9 键盘导航与屏幕阅读器语义

- 语义地标：`<header>`（顶栏）、`<section aria-labelledby="aiwb-quota-title">`（额度区）、`<aside aria-label="工作流列表">`（左轨道）、`<main>`（详情主画布）。
- 全局快捷键（仅在非 `input/textarea` 聚焦且无弹窗打开时生效）：按 `/` 聚焦列表搜索框；在列表内支持 `ArrowDown` / `ArrowUp` 切换工作流，`Escape` 清空搜索或在窄屏返回列表。
- 焦点管理：所有可交互控件统一 `:focus-visible{ outline: 2px solid var(--aiwb-accent); outline-offset: 2px; }`；弹窗复用 `useModalBehavior` 焦点陷阱与关闭回流；动态状态反馈严格使用 `role="status"` / `aria-live="polite"`，错误使用 `role="alert"`。

---

### 4.10 必须同步更新的校验、测试、文档与预览清单

Codex 完成 `client.js` 改造后，必须同步核对并更新以下文件（均在本地验证，未经明确发版指令不 `git push`）：

1. **`scripts/check-bundle.mjs`**
   - 更新 `expectedPalettes`（A/B/C 每种风格浅/深色各 **28 个** `--aiwb-*` token，新增 `surface-subtle`、`primary`、`on-primary`，更新为 v1.4 中性陶瓷/深曜石色值）。
   - 更新提示语（从 `25-token 04 palette` 改为 `6×28-token A/B/C palettes`）；保持对调色板外 raw color / rgb / hsl / named color / `url()` / `@import` 的严格拦截不变。
   - 若用户明确升级版本号到 `1.4.0`，再同步 `package.json`、`CHANGELOG.md` 与 `check-bundle.mjs` 中的版本断言（未要求升版则保持 `1.3.0`）。
2. **`test/theme-avatar.test.mjs`**
   - 更新调色板断言与 WCAG AA/AAA 对比度测试（覆盖新 28-token 及 `onPrimary/primary`、`text2/elevated`）。
   - 更新 `QuotaSection` 展开态测试（验证展开时不重复渲染 `.aiwb-quota-chips`，而完整展示 4 张 `.aiwb-quota-card`）。
   - 更新 `PageHero` 测试（验证紧凑顶栏仍暴露 `外观设置`、`aria-haspopup="dialog"`、虚拟模式 `.aiwb-hero-mark-virtual` 与 `.aiwb-virtual-pill`）。
   - 新增 2–3 项回归用例：移动端 `data-mobile-view` 列表/详情切换、成员速跳锚点存在性、内联看板无 `window.confirm` 的内联二次取消确认。
3. **`docs/ARCHITECTURE.md` & `README.md`**
   - 更新架构文档中关于“v1.4 静默精工台（28-token 调色板、视口锁定 App Shell、单行遥测条与零重复展开）”的说明。
4. **`docs/assets/` 预览图（用无头 Chrome + 真实 Client 组件重新生成）**
   - 重新渲染 `workbench-light.png`、`workbench-dark.png`、`workbench-virtual-light.png`、`workbench-virtual-dark.png`、`workbench-mobile.png`（390px）、`quota-v1.3-light.png` / `quota-v1.3-dark.png`（或新增 v1.4 图并保持 `check-bundle.mjs` 校验一致）、`inline-virtual.png`、`new-workflow.png`、`appearance-official.png`、`appearance-virtual.png`。
5. **本地验证命令**
   - `npm test`（全量测试通过）与 `npm run check`（Bundle/Token/语法校验全绿）。

---

## HANDOFF

- **推荐方案**：**方案 A「静默精工台 · Precision Rail」**（融合 Linear / Vercel / Raycast / Claude 原则，吸纳方案 B 成员速跳锚点）。
- **设计文档**：`docs/design/panel-redesign-v1.4.md`
- **最高优先级指令（5 条）**：
  1. **视口锁定 App Shell**：顶栏收敛为 `52px` `.aiwb-topbar` + 单行 `.aiwb-quota` + 独立滚动双栏（左 `296px` 承接筛选与底栏 Token/保存态，右 `1fr` 主画布），移除 `OverviewStats`。
  2. **合并 CSS + 28-Token**：合并 `client.js` 两代样式；落地 4.2 节 28 个中性陶瓷/深曜石 token（主 CTA `--aiwb-primary`，强调 `--aiwb-accent`）；字号 `≥11px`、圆角 `6/8/12px`、调色板外零硬编码色与非浮层毛玻璃。
  3. **额度与阅读流重塑**：折叠态单行 4 格遥测条；**展开态隐藏折叠条并原地呈现 2×2 明细**；详情改粘性精简头 + 进度/成员速跳带 + 折叠总监简报 + 发丝线成员流（`72ch`，`13.5px/1.72`）。
  4. **390px 与内联看板**：废弃横向截断轮播，改列表↔详情单视图切换（`data-mobile-view`），390px 额度默认单行收起；内联看板改内联二次确认，移除 `window.confirm`。
  5. **红线与同步**：不改 Host/API/v3 数据；保留导出组件名、DSH 槽位、Claude/GPT 过滤、WorkBuddy/DeepSeek 提示、双头像与无障碍；同步 `scripts/check-bundle.mjs`、`test/theme-avatar.test.mjs`、`docs/ARCHITECTURE.md` 及预览图。
- **验收要点**：`npm test` 与 `npm run check` 全绿；28-token WCAG AA 全过；1440px 首屏工作区 `≥80%`，390px `140px` 内直达列表；仅本地验证，不 `git commit/push`。
