# HarnessDeskApp

HarnessDeskApp 是 DeepSeek Harness 的 Windows 桌面版。安装后可以像普通 Windows 软件一样双击启动，不需要单独安装 Node.js、npm 或 pnpm。

## 主要功能

- Windows x64 安装版，支持开始菜单和桌面快捷方式。
- 内置 Harness 运行环境，启动、停止和故障提示统一由桌面端管理。
- 首次启动自动导入当前定制版的插件和布局。
- 支持测试模式，页面或插件调整后无需反复安装客户端。
- 支持从“设置 → 版本更新”检查桌面端新版本。
- 用户数据、会话、模型配置和插件数据独立保存，卸载时默认保留。

## 内置插件

安装包默认包含以下插件和功能：

| 插件或组件 | 功能 |
|---|---|
| `article-tools` | 学术论文润色、三位 Reviewer 模拟评审、文献检索和产物管理 |
| `dshmarket` | 浏览、安装、更新和管理社区插件 |
| `dsh-cost-meter` | Token 用量、模型价格和费用统计 |
| `dsh-files` | 文件上传和文档读取 |
| `dsh-scratchpad` | 临时会话和工作区 |
| `dsh-better-sidebar` | 文件、编辑器、终端、Git 和浏览器面板 |
| `dsh-archive-manager` | 会话归档、预览、恢复和删除 |
| `dsh-task-board` | 任务看板和计划任务 |
| `dsh-git-graph` | Git 分支和提交图谱 |
| `dsh-chat-recovery` | 会话编辑、分叉恢复和失败轮次重试 |
| `dsh-skill-explorer` | 浏览、启停、创建和删除 Skill |
| `dsh-community-plugins` | 社区插件目录 |
| `modlens` | 图像理解辅助能力 |

### Article Tools

Article Tools 是内置的科研工具，包含三个工作流：

- **全文润色**：上传 DOCX，生成纯净稿、对照稿、术语表和检查清单。
- **模拟评审**：生成 Reviewer 1、2、3 三份意见，并按 P0、P1、P2 输出修改清单。
- **文献检索**：根据摘要检索文献，生成包含 DOI 和关联性说明的 Markdown。

## 安装和首次使用

1. 从 GitHub Release 下载 Windows x64 安装包。
2. 双击安装包完成安装。
3. 启动 HarnessDeskApp，按 Harness 页面提示配置模型和 API Key。
4. 在设置中确认插件、市场和版本更新入口均可使用。

安装版默认使用以下数据目录：

```text
%APPDATA%\HarnessDeskApp\
```

卸载软件不会自动删除该目录。如需彻底清理，请先备份后手动删除。

## 一键测试模式

开发或排查页面问题时，不需要重新安装客户端。双击项目根目录的：

```text
启动测试版.cmd
```

测试模式使用独立数据目录：

```text
%APPDATA%\HarnessDeskApp-Dev\
```

因此测试插件、布局和配置不会影响正式版。修改插件后重启 Harness 或刷新页面即可验证；只有修改桌面主进程或重新生成安装包时，才需要重新构建。

测试窗口快捷键：

| 快捷键 | 功能 |
|---|---|
| `F12` | 打开或关闭开发者工具 |
| `F5` | 忽略缓存刷新页面 |
| `Ctrl+Shift+H` | 重启 Harness |
| `Ctrl+Shift+L` | 打开测试日志目录 |

## 插件更新和桌面端更新

- 社区插件：在 Harness 的“设置 → 插件市场”中更新。
- 桌面端：在“设置 → 版本更新”中检查新版 HarnessDeskApp。
- 桌面端更新不会覆盖用户的 Profile、会话、模型配置或已安装插件。

当前版本更新源为 GitHub：

[CodingChuan/harness-desk-app](https://github.com/CodingChuan/harness-desk-app)

版本号使用三段式 SemVer，例如 `1.0.0`；用户看到的产品版本可称为 1.0。

## 常见问题

### 启动后没有页面

打开启动页中的“打开日志目录”，检查：

```text
%APPDATA%\HarnessDeskApp\logs\desktop\
%APPDATA%\HarnessDeskApp\logs\harness\
```

如果安全软件拦截了内置 Node 或 Harness，请放行后重新启动。

### 测试插件后是否需要重新安装

不需要。使用“启动测试版.cmd”即可反复测试页面和插件；正式安装版只在准备发布新版本时重新打包。

### SmartScreen 显示未知发布者

公开构建默认未配置 Windows 代码签名，首次运行可能出现 SmartScreen 提示。确认来源可信后选择继续运行即可。

## 从源码开发

开发环境需要 Windows 10/11 x64、Node.js 22+ 和 pnpm 9+：

```powershell
pnpm install
pnpm dev
```

常用检查命令：

```powershell
pnpm typecheck
pnpm test
```

生成 Windows 安装版：

```powershell
pnpm package:nsis
```

安装包输出在 `dist\HarnessDeskApp-<version>-x64.exe`。

## 当前限制

- 目前只提供 Windows x64 版本。
- Harness、Web UI 和社区插件升级后可能需要重新验证布局兼容性。
- 本地构建安装包未签名，SmartScreen 行为取决于系统和安全策略。
- 首次准备运行环境需要网络；正式安装包已预置经过验证的运行环境。

## 许可与上游

本项目是桌面封装层，不修改 DeepSeek Harness 源码。DeepSeek Harness、Electron、Node.js 及各插件分别遵循其上游许可证；`article-tools` 和 `dsh-market` 的第三方声明保留在各自插件目录中。
