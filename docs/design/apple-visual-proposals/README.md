# AI 工作台 · Apple 风格整体视觉探索（3 套方案）

> 本目录仅包含可视化视觉探索原型、对比规格与渲染截图，**未修改任何生产源码**。原型全部使用内联 CSS/JS（零 CDN 依赖）与明确的**示例数据**，供选型后再进入生产 UI 改造。

---

## 一、三套方案核心对比

| 维度 | 方案一：云母浮岛 · Floating Mica | 方案二：精工墨石 · Studio Graphite | 方案三：温玉纸砚 · Ceramic Atelier |
| --- | --- | --- | --- |
| **一句话定位** | macOS 原生双层浮岛壳层，以大尺度同心圆角与悬浮白卡建立呼吸感与清晰边界 | Pro 级精密工具台（Xcode / Final Cut 气质），紧凑同心圆角配高信息密度与冷峻层次 | Apple Notes / Journal 式的温润纸感工作台，弱化框线、以大留白突出研报阅读 |
| **空间架构** | 分组浅底 + 悬浮双岛（292px 左岛任务列表 + 右岛主舞台），顶栏聚合额度摘要（可原地展开明细） | 边缘贴合三栏壳层（256px 左栏+底置额度坞 / 中央拓扑与执行舞台 / 316px 右侧检查器+文件快览） | 可收起静谧暖灰目录（266px）+ 居中 820px 研报画布，额度收进顶栏药丸弹层 |
| **同心圆角阶梯**（`R外 = R内 + pad`） | 弹窗/抽屉 `20px` → 浮岛 `18px` → 成员卡 `14px` → 内嵌追踪盒 `10px` → 按钮/输入 `8px` → 标签 `6px` | 弹窗/抽屉 `14px` → 模块卡/节点 `10px` → 内嵌追踪/按钮/输入 `6px` → 微标签 `5px` | 弹窗/抽屉 `22px` → 白纸卡 `16px` → 思考槽/文件卡/控件 `10px` → 轻标签 `7px` |
| **描边 / 阴影 / 材质** | 浅色：极柔双层中性投影 + 7.5% 发丝边；深色：纯黑底 + `#1C1C1E` 浮岛 + 顶部 1px 低透明内高光 | 全域近零投影，靠 8.5–9% 极细发丝线与石墨色阶区隔，呈现阳极氧化银/深空石墨质感 | 弱化外框，靠暖色明度差（宣纸 `#FAF8F4` vs 纯白 `#FFFFFF`）与极轻扩散阴影分层 |
| **间距密度** | 舒展平衡（卡距 `14px`，内距 `14–16px`），兼顾多任务扫视与阅读 | 紧凑高效（顶栏 `46px`，卡距 `12px`，内距 `12–14px`），单屏信息承载量最高 | 宽松舒朗（卡距 `18px`，内距 `16–18px`），阅读压迫感最低 |
| **字体层级** | 系统无衬线 + `tabular-nums`；详情标题 `20px`、正文 `13.5–14px / 1.68`、辅信息 `11.5–12.5px` | 等宽数据与中文混排清晰；面包屑 `13px`、模块标题 `13.5px`、正文 `13px / 1.65`、刻度 `11–11.5px` | 偏出版物节奏；文档标题 `22px`、正文 `14px / 1.74`（限宽 `65ch`）、辅信息 `11.5–12.5px` |
| **强调色与浅深色** | Apple 系统蓝（浅 `#0071E3` / 深 `#0A84FF`）；浅 `#F2F2F7/#FFFFFF`，深 `#000000/#1C1C1E` | 高反差墨色主按钮（浅 `#181A1F` / 深 `#F2F4F8`）+ 钴蓝焦点（`#1D4ED8`/`#5E9EFF`）；深色石墨阶梯 `#16181B→#22252A` | 陶金/暖琥珀（浅 `#B45309` / 深 `#E5A04B`）；浅宣纸 `#FAF8F4`，深暖炭 `#161513/#22201C` |
| **动效与可访问性** | 柔和减速 `cubic-bezier(0.22,1,0.36,1)`、按压 `scale(0.97)`、平滑高度展开；正文 AAA 对比度、尊重 `prefers-reduced-motion` | 干脆紧致 `cubic-bezier(0.2,0.9,0.25,1)`（130–200ms）；无纯黑眩光、支持 ESC 关抽屉/弹窗 | 温润缓动（200–260ms）、柔和扫光进度条；暖色全系过 WCAG AA/AAA，支持键盘退出与降低动效 |
| **适用偏好** | 想要“一眼苹果原生 macOS App”、柔和清晰且老少咸宜的通用首选 | 偏爱高信息密度、工程师/重度多代理并行监控与快速检查文件 | 偏爱长文研报阅读、产品/策划审阅、温和无压迫感的记事本气质 |
| **核心取舍** | 浮岛外留白略占少量像素；三栏信息不如方案二紧凑 | 窄屏需自动折叠右侧检查器；冷静工具感强于亲和力 | 账户额度默认收进顶栏胶囊，需点一次才看全量明细 |

---

## 二、方案细则与预览图

### 方案一：云母浮岛 · Floating Mica

- **独立原型**：[proposal-1-floating-mica.html](proposal-1-floating-mica.html)
- **定位**：参考 macOS Sequoia 系统设置 / Apple Mail 的悬浮岛屿结构，用纯色分组底与同心大圆角替代旧版多框线堆叠。
- **同心圆角关系**：弹窗/抽屉 `20px`（内距 8px → 内卡片 `12px`）；主浮岛 `18px`（内距 6–8px → 列表项 `11px` / 成员卡 `14px`）；成员卡 `14px` → 内嵌思维链与文件卡 `10px` → 按钮与分段滑块 `8px`。
- **预览截图**：
  - 浅色主视图：[proposal-1-light.png](screenshots/proposal-1-light.png)
  - 深色主视图：[proposal-1-dark.png](screenshots/proposal-1-dark.png)
  - 外观设置弹窗：[proposal-1-appearance.png](screenshots/proposal-1-appearance.png)
  - 只读文件预览抽屉：[proposal-1-drawer.png](screenshots/proposal-1-drawer.png)

### 方案二：精工墨石 · Studio Graphite

- **独立原型**：[proposal-2-studio-graphite.html](proposal-2-studio-graphite.html)
- **定位**：参考 Xcode / Final Cut Pro 的精密三栏工作台，以紧凑同心圆角、左底额度坞和右侧常驻检查器最大化单屏效率。
- **同心圆角关系**：弹窗/抽屉 `14px`（内距 6px → 内区域 `8px`）；拓扑节点与成员模块卡 `10px`（内距 4px → 内部追踪盒/文件行/按钮 `6px`）；紧凑状态标签 `5px`。
- **预览截图**：
  - 浅色主视图：[proposal-2-light.png](screenshots/proposal-2-light.png)
  - 深色主视图：[proposal-2-dark.png](screenshots/proposal-2-dark.png)
  - 外观设置弹窗：[proposal-2-appearance.png](screenshots/proposal-2-appearance.png)
  - 只读文件预览抽屉：[proposal-2-drawer.png](screenshots/proposal-2-drawer.png)

### 方案三：温玉纸砚 · Ceramic Atelier

- **独立原型**：[proposal-3-ceramic-atelier.html](proposal-3-ceramic-atelier.html)
- **定位**：参考 Apple Notes / Apple Journal 的温润宣纸与暖炭双色体系，通过可收合侧栏与居中阅读画布突出 AI 产出质量。
- **同心圆角关系**：弹窗/抽屉 `22px`（内距 8px → 内卡片 `14px`）；白纸内容卡 `16px`（内距 6px → 思考槽/文件托盘/按钮 `10px`）；轻标签 `7px`。
- **预览截图**：
  - 浅色主视图：[proposal-3-light.png](screenshots/proposal-3-light.png)
  - 深色主视图：[proposal-3-dark.png](screenshots/proposal-3-dark.png)
  - 外观设置弹窗：[proposal-3-appearance.png](screenshots/proposal-3-appearance.png)
  - 只读文件预览抽屉：[proposal-3-drawer.png](screenshots/proposal-3-drawer.png)

---

## 三、如何打开与交互体验

1. **直接看图对比**：打开 `screenshots/` 目录下的 `proposal-{1,2,3}-{light,dark}.png` 横向对比三套方案的浅深色观感，再看 `*-appearance.png` 与 `*-drawer.png` 核验弹窗和只读预览抽屉。
2. **浏览器打开高保真原型**：双击或用任意现代浏览器直接打开任意 `proposal-*.html`（无需启动本地服务、无外部网络依赖）。
3. **支持交互验证的功能**：
   - 点击顶栏 **月亮图标** 或弹窗内配色开关：实时切换浅色 / 深色模式。
   - 点击 **运行中成员卡** 的「实时进度 · 思维链与工具事件」折叠栏：平滑展开/收起实时步骤、思维链与工具事件流。
   - 点击 **成果卡** 底部任意产出文件：右侧滑出只读文件预览抽屉（支持复制与 `ESC` 关闭）。
   - 点击顶栏 **外观设置**：查看三套面板的真实感缩略预览，并可拨动「虚拟形象模式」开关预览本地头像资源切换。
   - 点击额度区（方案一顶栏药丸、方案二左底「重置明细」、方案三顶栏额度胶囊）：查看各方案对应的额度明细交互。
   - 支持 URL 参数快速定位状态：`?theme=dark`、`?modal=appearance`、`?drawer=open`。
