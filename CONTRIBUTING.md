# Contributing

感谢愿意改进 AI 工作台。这个项目保持零运行时依赖，并优先保证本地状态可靠、权限边界清楚、界面与 DSH 原生体验一致。

## 开发环境

- Node.js 24（DSH 0.4.0-rc.1 自带运行时也可）。
- DeepSeek Harness `0.4.0-rc.1` 或兼容版本。
- 可选：本机已安装并登录的 Codex、Antigravity CLI 与 WorkBuddy 桌面版，用于真实工作流验收；WorkBuddy 云端模型另需独立 CodeBuddy CLI 登录。

把本仓库链接/作为本地 bundle 安装到 DSH profile 后即可调试；无需构建步骤。

## 修改前

```powershell
npm test
npm run check
```

## 约定

- 不新增 npm 依赖或浏览器端第三方包；Client 只能从 DSH 模块表加载 `react`。
- 界面颜色只使用 `client.js` 内 `aiwb-palette` 的 28 个 `--aiwb-*` token（A/B/C 各有浅、深色，共六套）；不要在调色板外写死颜色，不读取或改写其他插件的 DOM。平台标识与头像以 SVG/小尺寸 data URI 内联，不引入远程图片、字体或 CDN。
- 新增第三方图标、头像或素材时，请同步更新 `THIRD_PARTY_NOTICES.md` 与 `assets/avatars/README.md`，确认许可允许再分发并保留署名；当前虚拟形象为 CC BY-NC-SA 4.0 / 非商业授权的社区二创头像，不适用 MIT，请勿用于商业发行。
- 状态变化先写内存模型，再通过 `WorkbenchEngine` 的持久化入口落盘；不要绕过 `saveNow()`/`markDirty()` 直接写状态文件。
- 新增破坏性操作应同时更新 API、工具、UI、技能说明和测试。
- 真实模型测试只使用最小必要任务，避免无谓消耗账号额度；不要提交真实会话日志、密钥或用户数据。
- 不要在未获用户明确发版要求时 `git push` 或发布 GitHub Release；日常修改先在本地测试。WorkBuddy 凭据只能由 WorkBuddy 自身读取/持有，插件不得解密或记录其登录令牌、API Key。
- 提交前确保 `npm test` 与 `npm run check` 通过；涉及界面的改动请附上明暗主题与窄屏截图（可用测试工作流，不要使用敏感数据）。

## 报告问题

请提供 DSH 版本、OS、复现步骤、期望行为与实际行为；涉及真实 CLI 时请先移除令牌、账号标识和私有提示词。
