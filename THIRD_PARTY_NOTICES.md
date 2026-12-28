# Third-party notices · 第三方标识与二创灵感说明

AI 工作台（`@local/dsh-ai-workbench`）的**代码与界面样式**以 [MIT](LICENSE) 许可发布。下列平台名称/标识及「虚拟形象模式」使用的社区二创头像不属于本项目原创，也不受 MIT 许可覆盖；权利归各自权利人所有，本项目与它们不存在隶属、赞助或官方认可关系。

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

## 2. 虚拟形象模式（社区画师二创头像）

「虚拟形象模式」使用四张**社区画师二创头像**，来自用户提供的本地 AI 头像库（`manifest.json` 生成于 2026-12-28；上游整理自 [shuaizenge/ai-girls](https://github.com/shuaizenge/ai-girls) 与 [lmy414/ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets)）。本仓库仅保存 192×192 WebP 压缩副本（`assets/avatars/`），并以 Base64 data URI 内联进 `client.js`，不在运行时加载远程图片。完整的映射、作者、原出处与许可见 [assets/avatars/README.md](assets/avatars/README.md)。

| 工作台角色 | 引入的形象 | 作者 / 原设 | 原出处 | 许可 |
| --- | --- | --- | --- | --- |
| 项目总监 · DeepSeek Harness | DeepSeek 娘（鲸鱼娘） | 上善无形（原设）/ ZipZipPipe（二次设计） | <https://www.pixiv.net/artworks/148186519> | CC BY-NC-SA 4.0 |
| DSH 子代理 | DeepSeek 娘（Q 版） | 上善无形（原设）/ ZipZipPipe | <https://www.bilibili.com/video/BV1tE9XBbErS/> | CC BY-NC-SA 4.0 |
| Codex | ChatGPT 娘（白龙娘） | ZipZipPipe | <https://www.pixiv.net/artworks/148186519> | 作者开放分享 / 允许非商业再创作（保留署名） |
| Antigravity | Gemini 娘（四角星猫娘） | ZipZipPipe | <https://www.pixiv.net/artworks/148186519> | 作者开放分享 / 允许非商业再创作（保留署名） |

- **非官方、非本项目原创**：这些头像不是各平台官方拟人素材，也不是本项目绘制的原创角色；角色设定与画作权利属于各自创作者。
- **许可边界**：CC BY-NC-SA 4.0 要求署名、注明修改、非商业使用并以相同方式共享；另两张按作者开放分享/允许非商业再创作的条件使用。本仓库对原图做了缩放与有损 WebP 压缩，属于修改。上述头像**不适用 MIT 许可**；若将本项目整体用于商业场景，请先移除这些头像并替换为自有或已获授权的素材，或联系原作者取得许可。
- **署名与撤回**：作者署名与出处已在上表、[assets/avatars/README.md](assets/avatars/README.md) 与界面说明中保留。若原作者希望调整署名或撤回使用，请通过仓库 Issues 联系，我们会移除对应文件并切回官方标识。
- 虚拟形象可以在「外观设置」中一键关闭，关闭后恢复平台官方标识；不启用时不使用这些头像。

## 3. 其他

- 本插件不包含第三方字体、CDN 脚本、远程图片或追踪像素；虚拟形象头像已内联为 data URI。
- 运行本插件所调用的 Codex、Antigravity、DeepSeek Harness 及其模型服务受各自条款约束，详见仓库 [README](README.md) 的权限与数据说明。

_最后更新：2026-12-28。_
