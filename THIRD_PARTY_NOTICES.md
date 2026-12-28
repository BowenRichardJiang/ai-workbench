# Third-party notices · 第三方标识与二创灵感说明

AI 工作台（`@local/dsh-ai-workbench`）的**代码、界面与头像矢量绘制**以 [MIT](LICENSE) 许可发布。下列名称、标识和社区设定不属于本项目原创，权利归各自权利人所有；本项目与它们不存在隶属、赞助或官方认可关系。

## 1. 平台官方标识（默认「官方模式」）

工作台在「官方模式」下以内联 SVG 路径显示对应平台的标识，仅用于说明任务的执行平台。这些标识不是本项目原创，也不受 MIT 许可覆盖。

| 平台 | 使用位置 | 图形来源 | 说明 |
| --- | --- | --- | --- |
| DeepSeek / DeepSeek Harness | 项目总监、DSH 子代理 | [Simple Icons · DeepSeek](https://simpleicons.org/?q=deepseek)（`https://cdn.simpleicons.org/deepseek`） | 图形库以 CC0 1.0 发布；DeepSeek 名称与鲸鱼标识是 DeepSeek 的商标/品牌资产。颜色在深色模式使用更亮的官方蓝调以保持可见性。 |
| Codex / OpenAI | Codex 成员 | [LobeHub Icons](https://github.com/lobehub/lobe-icons) 的 `codex` 图标路径 | LobeHub Icons 以 MIT 发布（许可证见下）；Codex / OpenAI 名称与标识是 OpenAI 的商标。本项目只取图标路径，未引入该包的运行时代码。 |
| Antigravity / Google | Antigravity 成员 | [LobeHub Icons](https://github.com/lobehub/lobe-icons) 的 `antigravity` 图标路径；官方图形参见 [antigravity.google](https://antigravity.google/) 与 [Wikimedia Commons: Google Antigravity Logo](https://commons.wikimedia.org/wiki/File:Google_Antigravity_Logo.svg) | 采用单色矢量路径以适配小尺寸头像；Antigravity、Google、Gemini 是 Google 的商标。 |

> 以上标识仅用于识别平台，不代表平台对本项目或虚拟形象的认可。若权利人要求调整使用方式，请在仓库 Issues 中提出。

### LobeHub Icons MIT 许可证

```text
MIT License

Copyright (c) 2023 LobeHub

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 2. 虚拟形象模式（原创矢量重绘）

「虚拟形象模式」下的四个角色是**本项目使用内联 SVG 原创绘制的 Q 版/头像插画**，保存在 `client.js` 的 `WhaleMaidArt`、`ChibiWhaleArt`、`CodexDragonArt`、`AntigravityFoxArt` 中。它们受社区二创文化的启发，但没有复制、描摹或打包任何第三方同人图片、模型、字体或图标素材。角色设定与配色来自公开社区讨论中的典型特征：

| 角色 | 社区灵感 / 参考 | 本项目原创设计 |
| --- | --- | --- |
| 项目总监 · 鲸鱼女仆 | 鲸鱼娘「大肥鱼」等 DeepSeek 拟人二创；如 [百度百科：大肥鱼](https://baike.baidu.com/item/%E5%A4%A7%E8%82%A5%E9%B1%BC/69656957) 与 [DeepSeek 鲸鱼娘图集](https://github.com/Iphsiibl/deepseek-whale-girl-gallery) 所记录的社区形象 | 蓝白女仆装、鲸鱼耳鳍、鲸鱼尾与白色荷叶边头饰；蓝发蓝瞳；独立构图与配色。 |
| DSH 子代理 · Q 版鲸鱼娘 | 上述鲸鱼娘设定的 Q 版 / 表情包变体 | 大头小身、白色鲸鱼尾发饰、蓝白女仆围裙；专为 18–34px 小尺寸头像设计。 |
| Codex · 白龙娘 | 社区常见的 Codex「白龙娘 / Pearlwing」桌宠与拟人设定；如 [Pearlwing · 白龙娘](https://github.com/LINZ-L/Pearlwing-petscodex_gpt-) | 银白长发、紫瞳竖瞳、淡紫龙角、白蓝珠翼；完整侧翼与龙角为原创矢量形状。 |
| Antigravity · 星芒 Gemini 娘 | 社区常见的「星芒异瞳狐耳 Gemini 娘」设定；如 [Starlight Gemini Pet](https://github.com/dzhuo801-spec/starlight-gemini-pet) | 紫蓝长发、狐耳、金蓝异瞳、星芒发饰与陶橙尾；独立构图与配色。 |

- 这些形象**不是各平台的官方拟人设定，也不是对任何具体同人画作的复制**；如与第三方角色设定相似，仅为同一网络二创主题下的独立演绎。
- 相关社区角色设定与同人作品的权利归各自创作者所有；本项目不包含其图片、Live2D 模型、提示词或代码。若社区作者认为某项设定参考需要进一步署名或调整，请通过仓库 Issues 联系。
- 虚拟形象可以在「外观设置」中一键关闭，关闭后恢复平台官方标识；不启用时不加载任何远程资源。

## 3. 其他

- 本插件不包含第三方字体、CDN 脚本、远程图片或追踪像素。
- 运行本插件所调用的 Codex、Antigravity、DeepSeek Harness 及其模型服务受各自条款约束，详见仓库 [README](README.md) 的权限与数据说明。

_最后更新：2026-12-28。_
