# HarnessDeskApp

HarnessDeskApp 是 DeepSeek Harness 的 Windows 桌面封装。双击安装版 EXE 完成安装后，应用会在后台启动固定版本的官方 Harness Web runtime，并在受限的 Electron 窗口中显示它的 Web UI。用户不需要预先安装 Node.js、npm 或 pnpm，也不需要手动打开命令行。

当前版本定位为 Windows x64 MVP，首要目标是提供一个可安装、可诊断、可退出的桌面入口，同时让 Harness runtime 与桌面壳保持独立，便于后续升级和回滚。

> 项目状态：开发预览版。正式安装包携带经验证的 Profile seed，首次启动时会把当前测试 Profile 的插件布局导入新用户，或安全补齐历史纯净默认 Profile；已有定制/Market Profile 不会被覆盖。后续插件更新仍由 Harness 内置的 Market 管理。

## 功能

- 单实例 Windows 桌面应用，启动后自动准备 Harness。
- 内置 Node.js v24.19.0 x64 和 `@deepseek-ai/dsh@0.1.1-rc.2`。
- 固定 Electron 43.4.1 Windows x64 分发文件，打包不依赖 electron-builder 临时下载。
- Harness 只绑定 `127.0.0.1`，端口由系统动态分配。
- 启动页、失败提示、重试按钮、诊断信息和日志目录入口。
- Electron 安全边界：关闭 Node integration，启用 context isolation 和 sandbox。
- 应用退出时优雅停止 Harness，超时后终止 Windows 子进程树。
- 支持 NSIS 安装 EXE 和本地 unpacked 调试目录；不再提供每次启动都需要解压的便携版。
- 桌面配置、Harness 数据、runtime 文件分离保存，便于独立升级。
- 设置页默认从 Gitee Releases 获取版本更新：检查、下载、校验并启动新版 NSIS 安装程序，同时兼容 GitHub provider。

## 架构

```text
HarnessDeskApp.exe
├─ Electron main process
│  ├─ 单实例与窗口生命周期
│  ├─ RuntimeController（启动、健康检查、日志、停止）
│  ├─ AppUpdater（Gitee/GitHub Releases 检查、下载、校验和安装）
│  └─ IPC（仅暴露状态、重试、诊断、日志目录和更新方法）
├─ Electron renderer
│  └─ 启动/失败/诊断界面
└─ 独立 Harness runtime
   ├─ node.exe
   └─ @deepseek-ai/dsh/lib/bin.js
```

桌面进程不会把 Harness 代码合并进 Electron 的 Node 环境。开发模式从项目根目录的 `.runtime` 读取 runtime；打包后从应用资源目录读取 `runtime`。启动命令等价于：

```text
node.exe <dsh-entry> web --host 127.0.0.1 --port 0 --no-open
```

桌面壳只接受 loopback URL，并且会独立轮询 HTTP readiness，不仅依赖 Harness 的 stdout 文本。

## 项目结构

```text
HarnessDeskApp/
├─ src/
│  ├─ main/                 Electron 主进程、窗口和 Harness 生命周期
│  ├─ preload/              最小权限 IPC 桥
│  ├─ renderer/             启动、错误和诊断页面
│  └─ shared/               主进程与渲染进程共享类型
├─ scripts/
│  ├─ prepare-runtime.mjs   准备固定 Node、Electron 和 Harness runtime
│  ├─ prepare-profile-seed.mjs 从测试 Profile 生成正式版首次启动资源
│  └─ verify-runtime.mjs    校验版本、入口和实体依赖布局
├─ config/
│  ├─ test-profile.plugins.json  测试 Profile 插件版本基线
│  └─ update-source.json         Gitee/GitHub Releases 更新源配置
├─ plugins/
│  ├─ article-tools/        第一方科研工具插件源码
│  ├─ dsh-market/           dsh-market 上游参考副本
│  ├─ desktop-updater/      内置版本更新设置适配包
│  └─ README.md             插件源码、Profile 和仓库边界说明
├─ docs/
│  └─ RELEASE_CHECKLIST.md  提交、测试和安装包发布检查清单
├─ start-test.cmd           纯 ASCII 的一键测试入口
├─ 启动测试版.cmd          中文双击入口
├─ electron-builder.yml     NSIS 安装包配置
├─ vitest.config.ts         根测试边界，仅收集桌面端测试
└─ package.json             开发、测试、runtime 和打包命令
```

以下目录只在本地生成，不进入 Git：`.runtime/`、`.cache/`、`node_modules/`、`out/`、`dist/`、`coverage/` 和 `tempplan/`。

## 环境要求

开发和打包需要：

- Windows 10/11 x64。
- Node.js 22 或更高版本（用于开发脚本；最终 EXE 使用内置 Node v24.19.0）。
- pnpm 9 或更高版本。
- 可访问 npm registry 和 `nodejs.org` 的网络，用于首次安装依赖和准备 runtime。
- Windows 自带的 `tar.exe`，用于解压官方 Node 压缩包。

## 开发

在项目根目录执行：

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` 会先运行桌面端测试，再运行 `article-tools` 的路径去重回归测试。`plugins/dsh-market` 是上游参考仓库，拥有独立依赖和 Vitest 配置，不由根测试隐式收集；需要验证它时应在该插件自己的依赖环境中执行其测试命令。

### 一键测试模式

日常复测页面或插件问题时，不需要重新安装客户端。双击项目根目录的：

```text
启动测试版.cmd
```

中文入口会调用纯 ASCII 的 `start-test.cmd`，避免 Windows 代码页导致批处理乱码。已准备好 `node_modules` 和 `.runtime` 时，脚本直接使用内置 `.runtime\node\node.exe`、本地 `electron-vite` 和已校验的 `.runtime\electron\electron.exe`，不要求系统安装 Node.js 或全局 pnpm。只有开发依赖或 Runtime 被删除、需要首次恢复时，才需要系统 Node.js、pnpm 和网络。测试模式标题固定显示为 `HarnessDeskApp [测试模式]`，并使用独立数据目录：

```text
%APPDATA%\HarnessDeskApp-Dev\
```

正式安装版继续使用 `%APPDATA%\HarnessDeskApp\`，两者的模型配置、插件、会话和日志不会混用。

测试窗口快捷键：

| 快捷键 | 功能 |
|---|---|
| `F12` | 打开或关闭开发者工具 |
| `F5` | 忽略缓存刷新当前页面 |
| `Ctrl+Shift+H` | 停止并重新启动 Harness |
| `Ctrl+Shift+L` | 打开测试版日志目录 |

桌面启动/错误页面的源码修改由 Vite 热更新；Electron 主进程修改会触发开发进程重载。官方 Harness Web UI 不在本桌面仓库的 Vite 源码中，修改官方前端或第三方 Client 插件时仍需运行对应项目自己的 watch/build，然后刷新页面或使用 `Ctrl+Shift+H` 重启 Harness。

## 内置源码与测试 Profile 插件

项目把“仓库内置源码”和“测试 Profile 预装包”分开管理。`plugins/` 保存需要审查或联调的源码；[`config/test-profile.plugins.json`](config/test-profile.plugins.json) 记录已验证的插件版本和加载顺序；实际加载状态由 `%APPDATA%\HarnessDeskApp-Dev\dsh-home\profiles\web` 管理。发布前运行 `pnpm profile:seed`，脚本会将该测试 Profile 的白名单内容写入 `.cache/profile-seed`，再由 electron-builder 携带到 `resources/profile-seed`。

该清单同时是可审查的发布基线和 seed 的版本说明。正式版首次启动会在 `dsh-home/profiles/web` 不存在时导入一次；如果历史目录仍是只有 base/web 两个 bundle、没有依赖和 `node_modules` 的纯净默认 Profile，则只补齐 seed 缺少的插件、补丁和实体包并写入迁移 marker。已有定制/Market Profile、会话、凭据和个人设置都保持原样；二次启动不会重复迁移。不要把开发机 `%APPDATA%` 直接提交或打进安装包，seed 由脚本从指定来源重新生成。

当前测试 Profile 已验证以下插件：

| 插件 | 版本 | 主要功能 | 管理方式 |
|---|---:|---|---|
| `dsh-repolish-article` | 0.1.0 | 全文润色、三位 Reviewer 模拟评审、文献检索和产物管理 | 第一方源码位于 `plugins/article-tools` |
| `dshmarket` | 1.20.2 | 在 Harness 内浏览、搜索、安装和更新社区插件 | Profile 依赖；参考源码位于 `plugins/dsh-market` |
| `dsh-cost-meter` | 1.5.38 | Token 用量、计费计划、模型价格和费用统计 | Profile 依赖 |
| `dsh-files` | 0.3.0 | 文件上传和文档读取工具 | Profile 依赖 |
| `dsh-scratchpad` | 0.1.3 | 临时会话和工作区管理 | Profile 依赖 |
| `@liustack/modlens` | 3.24.0 | 为文本模型提供图像理解辅助能力 | Profile 依赖 |
| `dsh-better-sidebar` | 0.15.2 | 文件、编辑器、终端、Git 和浏览器右侧面板 | Profile 依赖 |
| `@mlgbnb/dsh-archive-manager` | 1.0.7 | 预览、恢复和删除归档会话 | Profile 依赖 |
| `@linxin666/dsh-client-ui-task-board` | 0.3.0 | 任务看板、真实会话执行和计划任务 | Profile 依赖 |
| `@linxin666/dsh-client-ui-git-graph` | 0.3.0 | Git 分支选择和提交图谱 | Profile 依赖 |
| `@linxin666/dsh-chat-recovery` | 0.3.0 | 会话编辑、分叉恢复和失败轮次重试 | Profile 依赖 |
| `@linxin666/dsh-client-ui-skill-explorer` | 0.3.0 | 浏览、启停、创建和删除 Skill | Profile 依赖 |
| `@linxin666/dsh-client-ui-community-plugins` | 0.3.0 | 社区插件目录数据源 | Profile 依赖 |

HarnessDeskApp 在 Harness runtime 启动前会对 `@linxin666/dsh-client-ui-task-board` 做一次
窄范围的首屏兼容检查：仅当目标包存在且 `mountBoard`、`mountSidebarEntry` 中的已知观察器锚点
仍然匹配时，才把 `document.body` 的观察延迟到 DOM 就绪；写入使用临时文件加原子替换，并记录
包版本和 `applied`/`already-applied`/`skipped`/`error` 状态。锚点变化、包缺失或上游已经包含兼容
逻辑时会安全跳过，不会阻止桌面启动，也不会修改其他插件或 Profile 数据。

### 科研工具（article-tools）

测试模式和正式版 seed 都包含自研插件 [`article-tools`](https://gitee.com/mengchuanc/article-tools)，源码保存在：

```text
plugins\article-tools\
```

测试模式直接使用测试 Profile；正式版首次启动从内置 seed 实体复制插件和布局，历史纯净默认 Profile 也会安全补齐。双击 `启动测试版.cmd` 后，入口会出现在 Skill Explorer（技能中心）之后；技能中心或侧栏根节点延迟出现、被 React 重建时，入口会自动重新定位。入口使用 DOM 自愈挂载，不依赖 DSH 源码的 `ui-sidebar` 补丁，也不会与 `dsh-cost-meter` 费用插件争用 footer action 行。

科研工具包含三个工作流：

- **全文润色**：上传 DOCX 后在后台执行逐段润色，目标交付包括纯净稿、对照稿、术语表、作者检查清单和状态说明。
- **模拟评审**：生成 Reviewer 1、Reviewer 2、Reviewer 3 三份精简且相互独立的意见，不输出 `Review setup` 或长篇交叉综述；末尾按 P0 必须修改、P1 重要修改、P2 次要修改生成最多 12 项行动清单。
- **文献检索**：根据摘要检索相关文献，生成带标题、作者、年份、出处、DOI 和关联性说明的 Markdown。

面板支持后台执行、最小化状态提示、打开、复制路径、下载和导出。Windows 路径在展示前统一处理分隔符和大小写，避免同一产物因 `/` 与 `\` 被重复列出；最小化提示条位于 `dsh-cost-meter` 计费胶囊上方。

插件声明的 peerDependencies 为 DSH `0.1.1-rc.1`，当前桌面 Runtime 为 `0.1.1-rc.2`。目前已验证 host 插件启动、浏览器 boot entry 注入以及 client bundle 请求均正常；更新 Harness 或插件后仍应先在测试模式复测三个实际工作流，再发布新的安装包。

更新插件源码后，需要重新执行插件的 `install.mjs` 完成构建和 profile 注册，再按 `Ctrl+Shift+H` 重启 Harness。测试安装使用以下关键环境：`DSH_HOME=%APPDATA%\HarnessDeskApp-Dev\dsh-home`、`DSH_PROFILE=web`、`NO_PATCH=1`；不要把测试 profile 指向 `%APPDATA%\HarnessDeskApp`。

### 插件市场（dsh-market）

测试 profile 已通过 DSH 官方插件命令安装 [`dshmarket@1.20.2`](https://github.com/dsh-market/dsh-market)，源码参考副本位于 `plugins\dsh-market`。重启测试版后，从“设置 → 插件市场”进入。

市场安装、更新、禁用或卸载的其他插件只会写入 `%APPDATA%\HarnessDeskApp-Dev\dsh-home\profiles\web`，不会自动同步到正式安装版。当前已验证市场 Host API、浏览器 Client bundle、现有 `article-tools` 共存以及在线插件目录加载；在线目录数量会随上游更新而变化。

`dshmarket` 声明 `@deepseek-ai/cordis ^4.0.1` peer。测试 Runtime 的共享 profile 已提供 `4.0.1`，但 profile 包管理器仍会给出“missing peer”静态警告，因为它不把父级共享依赖计入当前 package manifest；真实启动和 API 验证正常。

通过 Market 更新任务看板后，桌面兼容层会在下一次 Harness 启动时重新检查新版本：如果已知锚点仍匹配则重新应用并记录版本；如果上游已修复或代码结构变化则跳过并记录可读 warning。Market 更新不会被回滚，也不会因为兼容层跳过而阻断其他插件加载。

### 精简 Web UI 组件集（dsh-web-ui）

测试 profile 最初安装了 [`@linxin666/dsh-web-ui-all@0.3.0`](https://github.com/zhu1090093659/dsh-web-ui)，随后为避免重复入口和高权限冗余，已卸载聚合包并将需要的组件改为独立依赖。当前保留：

- `dsh-better-sidebar`：文件、编辑器、终端、Git 和浏览器右侧面板；
- `@mlgbnb/dsh-archive-manager`：归档会话管理；
- `@linxin666/dsh-client-ui-task-board`：任务看板和计划任务；
- `@linxin666/dsh-client-ui-git-graph`：Git 分支和提交图谱；
- `@linxin666/dsh-chat-recovery`：会话编辑与失败轮次恢复；
- `@linxin666/dsh-client-ui-skill-explorer`：Skill 中心；
- `@linxin666/dsh-client-ui-community-plugins`：社区插件目录数据源。

此外保留 `dsh-cost-meter` 用于用量与费用统计、`dsh-files` 用于文档读取、`dsh-scratchpad` 用于临时会话，保留 `@liustack/modlens` 作为图像理解辅助。它们与上述 `dsh-web-ui` 组件相互独立。

已从依赖和磁盘删除聚合包，以及市场子卡、插件管理器、旧 AionUI 面板、宠物、SSH、图像理解、梁神预设、桌面启动器、Doctor、远程 Web UI、Web UI 聚合设置和皮肤中心。独立 `dshmarket 1.20.2` 继续保留；原先为解决市场 locale 冲突添加的禁用 patch 已随重复市场删除。构建许可仅保留 `dsh-better-sidebar` 终端所需的 `node-pty`。

准备官方 runtime（首次构建或更换 runtime 时执行）：

```powershell
pnpm runtime:prepare
pnpm runtime:verify
```

发布 staging 使用 npm 的 physical dependency layout；验证会拒绝 Harness 目录中的 Junction 或 symlink，确保 EXE 不依赖开发机的 pnpm store。

随安装包分发的 Node Runtime 只保留运行 Harness 必需的 `node.exe` 和校验元数据；完整 Electron 分发只作为打包输入，不会再次复制到应用的 `resources/runtime`，以减少安装体积和文件数量。

启动开发窗口：

```powershell
pnpm dev
```

开发模式默认使用：

```text
.runtime/node/node.exe
.runtime/harness/node_modules/@deepseek-ai/dsh/lib/bin.js
```

如果需要临时测试另一套本地 runtime，必须同时指定两个覆盖变量：

```powershell
$env:DSH_DESKTOP_NODE = 'D:\runtimes\node\node.exe'
$env:DSH_DESKTOP_DSH_ENTRY = 'D:\runtimes\harness\node_modules\@deepseek-ai\dsh\lib\bin.js'
pnpm dev
```

只设置其中一个变量会被拒绝。打包后的应用默认只读取自身资源中的 runtime，不会自动使用系统 Node 或全局 `dsh`。

## Git 提交与发布检查

根仓库只跟踪源码、配置、文档和 lockfile。Runtime staging、`.cache/profile-seed`、依赖、编译产物、安装包、测试计划以及插件嵌套 Git 备份均由 `.gitignore` 排除。

推送前至少执行：

```powershell
git status --short
git diff --check
pnpm typecheck
pnpm test
pnpm build
pnpm profile:seed
```

完整的 runtime、插件和 NSIS 验证步骤见 [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md)。项目不会自动执行 `git commit`、创建远程仓库或推送代码，提交边界应由维护者最终确认。

## 构建 EXE

先完成依赖安装、runtime 准备和验证。两个打包命令会在 build 前自动刷新 Profile seed；若要单独检查 seed，可先运行：

```powershell
pnpm install
pnpm runtime:prepare
pnpm runtime:verify
pnpm profile:seed
```

生成可直接检查的 unpacked Windows 应用：

```powershell
pnpm package:unpacked
```

输出目录：

```text
dist\win-unpacked\HarnessDeskApp.exe
```

生成正式安装版 EXE：

```powershell
pnpm package:nsis
```

通常输出：

```text
dist\HarnessDeskApp-1.0.0-x64.exe
```

安装版默认按当前用户安装，不要求管理员权限，创建开始菜单快捷方式和桌面快捷方式。卸载时默认保留用户数据。

本地构建未配置代码签名，Windows SmartScreen 可能显示未知发布者。生产发布应使用组织的 Authenticode 证书签名安装包。

## 版本更新

版本更新与 Harness 内的插件更新是两条独立链路。插件仍由 `dsh-market` 管理；桌面端只更新
`HarnessDeskApp.exe` 和随安装包发布的资源，不会替换用户的 Profile、会话、模型配置或插件版本。

更新入口位于 Harness Web 的“设置 → 版本更新”，排序紧跟“归档管理”。安装前桌面壳会先停止
Harness，再启动下载的 NSIS 安装器并退出当前版本。用户数据目录 `%APPDATA%\HarnessDeskApp\`
不会被更新器改写；安装失败会保留当前版本。

### 发布者配置

当前默认发布源为 Gitee 用户 `mengchuanc` 的公开仓库 [`mengchuanc/harness-desk-app`](https://gitee.com/mengchuanc/harness-desk-app)，配置位于 [`config/update-source.json`](config/update-source.json)。更新器也兼容 GitHub provider；若迁移仓库或切换 provider，发布前再修改 `provider`、`owner` 和 `repo`。稳定通道只接受非 draft、非 prerelease Release；需要测试 Release 时把 `channel`
改为 `beta`。更新器只接受 HTTPS，并要求 Release 资产精确命名为：

```text
HarnessDeskApp-<version>-x64.exe
HarnessDeskApp-<version>-x64.exe.sha256   # 可选，内容包含 64 位 SHA-256
```

版本号使用 SemVer，tag 推荐使用 `v1.0.1`。配置文件不保存 token、私钥或用户数据；正式配置使用公开
Gitee Releases，GitHub provider 保留兼容。API 和附件下载只允许 HTTPS 官方 host：Gitee 为 `gitee.com`
及其官方子域名，GitHub 为现有 GitHub 官方 API/附件域名。

### 发布流程

1. 修改 `package.json` 的桌面端版本号，例如 `1.0.1`。
2. 确认测试 Profile 的插件、布局和 Cordis patch 已验证，执行 `pnpm profile:seed` 刷新正式版 seed。
3. 执行 `pnpm typecheck && pnpm test && pnpm build && pnpm runtime:verify`。
4. 执行 `pnpm package:nsis`，确认 `dist\HarnessDeskApp-1.0.1-x64.exe` 和 SHA-256。
5. 推送 tag `v1.0.1`，在 Gitee 创建公开 Release 并上传上述资产；若配置切换为 GitHub provider，则在 GitHub 创建 Release。
6. 在一台已安装旧版本的机器上从“设置 → 版本更新”检查、下载和安装；确认现有 Profile 和插件仍在，seed 不会覆盖它们。

开发模式会明确显示“开发模式不可安装更新”，不会下载安装器或退出测试进程。客户端更新检查失败只
影响更新卡片，不会阻断 Harness 启动。

## 文件和数据位置

开发阶段：

```text
.runtime\node\                         内置 Node staging
.runtime\electron\                     Electron Windows x64 staging
.runtime\harness\                      Harness staging
out\                                    Electron 编译产物
dist\                                   electron-builder 产物
```

安装后：

```text
%LOCALAPPDATA%\Programs\HarnessDeskApp\  桌面应用文件（默认安装目录）
%APPDATA%\HarnessDeskApp\                用户数据根目录
```

用户数据根目录下主要包括：

```text
config\       桌面设置（后续版本使用）
dsh-home\     Harness profile、设置和会话数据
logs\desktop\桌面日志
logs\harness\Harness stdout/stderr 会话日志
backups\      后续 runtime 升级的备份位置
```

应用卸载默认不会删除 `%APPDATA%\HarnessDeskApp`。如需彻底移除数据，请先从应用内或资源管理器中备份，再手动删除该目录。

## 独立更新 Harness

桌面壳和 Harness runtime 的版本应分开管理。更新时不要在正在运行的目录中执行 `npm update`，也不要覆盖当前 runtime。推荐流程是：

1. 将新的 Node/DSH 成套 runtime 放入新的版本目录。
2. 校验官方 Node checksum，并确认 DSH entry 存在。
3. 使用临时 `DSH_HOME` 启动新版本，执行首页、API/WebSocket、停止和 PowerShell 冒烟测试。
4. 测试通过后切换 active runtime 指针；失败时保留旧目录并回滚。
5. 升级前备份旧的 `dsh-home`，不要让新版本不可逆地改写旧版本数据。

本项目已把 runtime 路径、启动参数、就绪 URL 解析、HTTP 健康检查和进程退出集中在 `RuntimeController`，并把桌面壳升级集中在 `AppUpdater`。当前仓库的 `runtime:prepare` 固定准备 Electron 43.4.1、Node 24.19.0 和 Harness `0.1.1-rc.2`；Harness runtime 仍需按下节的独立流程升级，桌面端 EXE 默认通过 Gitee Releases 更新，也兼容 GitHub Releases。

## 安全边界

- Harness 只监听 `127.0.0.1`，不会开放局域网访问。
- BrowserWindow 使用 `nodeIntegration: false`、`contextIsolation: true`、`sandbox: true`。
- preload 只暴露 `getInfo`、`retry`、`openLogs`、运行状态订阅和显式的 `appUpdate.getState/check/download/install/onState`，不暴露通用 IPC、shell API 或文件系统写入。
- 非当前 Harness origin 的导航和 popup 会被阻止；安全的 HTTPS 外部链接交给系统浏览器。
- stdout/stderr 日志会脱敏常见 API key、token、password、Bearer 和 `sk-` 格式。
- 不把完整环境变量、API Key 或用户文件内容写入诊断日志。
- runtime 包必须来自明确版本；正式分发还应加入签名校验和代码签名。

## 故障排查

### 启动提示找不到 Node 或 Harness entry

在开发模式执行：

```powershell
pnpm runtime:prepare
pnpm runtime:verify
```

确认以下文件存在：

```text
.runtime\node\node.exe
.runtime\harness\node_modules\@deepseek-ai\dsh\lib\bin.js
```

打包后请重新构建，不能只复制旧的 `dist`。

### 启动超时或页面无法打开

打开启动页中的“打开日志目录”，检查：

```text
%APPDATA%\HarnessDeskApp\logs\desktop\
%APPDATA%\HarnessDeskApp\logs\harness\
```

确认没有安全软件阻止内置 `node.exe`，以及 Harness 没有被其他进程提前结束。应用只接受 loopback endpoint；如果 Harness 输出了外部地址，桌面壳会主动拒绝。

### SmartScreen 提示未知发布者

这是本地构建未签名的预期现象。正式发布前使用受信任的 Windows 代码签名证书，并在发布流水线中验证签名。

### 黑色命令行窗口短暂出现

桌面启动 Node 子进程时设置了 `windowsHide: true`，但 Harness 或其插件如果自行启动 shell，仍可能受上游行为影响。该问题需要在具体 Harness runtime 和 Windows 版本上单独验证。

## 当前限制

- 仅支持 Windows x64；没有 macOS/Linux 构建目标。
- Harness 仍是 developer preview，上游 CLI、Web UI、profile 和插件布局可能发生破坏性变化。
- 尚未实现 runtime 在线下载界面和代码签名自动化；桌面端 EXE 更新依赖公开 Gitee Releases（兼容 GitHub provider）。纯净历史 Profile 的 seed 补齐只执行一次，已有定制/Market Profile 不会被迁移覆盖。
- 不支持远程/LAN 访问、多用户服务模式或自定义 Agent UI。
- 首次准备 runtime 需要网络，完整 runtime 较大；正式安装包应在发布时预置已验证的 runtime。
- 本地安装包未签名，SmartScreen 行为取决于系统信誉和企业策略。

## 许可与上游

本项目是桌面封装层，不修改或 fork DeepSeek Harness 源码。使用和再分发 DeepSeek Harness、Electron、Node.js 以及各依赖时，请分别遵守其上游许可证和发布条款。

仓库内的 `article-tools` 和 `dsh-market` 各自保留上游许可证与第三方声明。当前根目录尚未声明桌面封装层的独立开源许可证；在公开发布仓库前，应由项目所有者选择并添加合适的根 `LICENSE`。未添加许可证不代表自动允许复制、修改或再分发。
