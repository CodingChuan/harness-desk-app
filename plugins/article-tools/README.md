# dsh-repolish-article — 科研工具插件(v0.1 测试版)

DeepSeek Harness Web GUI 插件:在左侧边栏增加"科研工具"入口,提供三个功能:

| 功能 | 内置 Skill | 说明 |
|---|---|---|
| 📝 全文润色 | `repolish-article` | 上传论文(.docx/.tex),逐段润色,产出纯净稿、原文对照稿、术语表、作者检查清单等 |
| 🧑⚖️ 模拟评审 | `nature-reviewer` | 上传论文,生成 3 位互盲审稿人报告 + 交叉综合意见,保存为 md 文件 |
| 🔍 文献检索 | `nature-academic-search` | 输入研究摘要,自动检索 30-40 篇相关文献,每篇附一两句与本文的关联性说明,生成 md 文件 |

三个 skill 均**内置在插件包中**,开箱即用,无需手动安装 skill。

## 环境依赖(安装前请确认)

| 依赖 | 必需? | 说明 |
|---|---|---|
| **DeepSeek Harness** | ✅ 必需 | 版本与插件 `peerDependencies` 匹配(**0.1.1-rc.1** 系列)。其他版本 API 可能不同,建议先小范围验证。 |
| **Node.js**(仅构建时需要) | ✅ 构建必需 | 运行 `install.sh` / `install.bat` 或 `node build.mjs` 时使用;已有 DSH 自带 node 时自动选用。 |
| **Python 3**(仅"全文润色"需要) | ⚠️ 润色必需 | 润色的 delivery_guard 脚本用 Python 运行;建议安装 `python-docx`(pip install python-docx)以生成/校验 docx。评审只写 md 不依赖 Python;检索在无 MCP 时依赖 Python 3(见下行)。 |
| **WPS 或 Microsoft Word** | ⚠️ 建议 | 用于查看对照稿的修订痕迹(真实 tracked changes)。没有时 docx 仍有效,但修订不可见。 |
| **Python 3 + 网络**(文献检索,无 MCP 时) | ⚠️ 检索需要 | 文献检索优先 MCP 工具;若未配置 MCP,自动降级到 skill 自带的 `scripts/academic_search.py`(**Python 3**)调用 OpenAlex 公开 API(免费、无需 key),此时需要 Python 3 与网络。 |
| **DSH 源码 checkout**(可选) | ❌ 可选 | 仅用于安装脚本尝试可选的 `ui-sidebar` 兼容增强。科研工具入口本身通过 DOM 自愈挂载,不依赖该补丁。 |
| **macOS launchd 服务** `ai.deepseek.harness.web` | ❌ 可选 | 安装脚本自动重启 dsh web 用;检测不到会提示手动重启,安全降级。 |

> 其余功能(后台子代理、上传下载、面板 UI、状态持久化)只依赖 DSH 平台自带能力,无额外依赖。

## 功能特性

- **后台子代理执行**:任务在独立子代理中运行,**不占用当前聊天**;期间可继续使用聊天、切换会话、最小化面板;
- **最小化悬浮窗**:面板可最小化(右上角无 ×,最小化走底部按钮或 Esc)为右下角小条,实时显示"当前模式 · 处理中/已完成",点击恢复;
- **关闭 = 放弃任务**:点底部"关闭"按钮会**取消正在运行的后台子代理**并清空任务状态;最小化则任务继续;
- **状态持久化**:面板开关、最小化状态、已选文件、摘要、进度、产物在切换会话、刷新页面后均保留(sessionStorage);
- **任务完成自动释放**:后台子代理运行完毕自动 dispose,不泄漏资源;
- **产物按任务显示**:面板只展示**当次任务**生成的产物(docx 优先),不混入历史文件;
- **运行中功能锁定**:任务运行期间三个功能卡片置灰不可切换,状态提示显示**实际执行的任务**(如「模拟评审 · 处理中…」);
- **输出权限自动降级**:若用户的 DSH 权限配置不允许子代理写入输出目录(默认 `workspace-write` 环境),子代理自动回退到工作区生成,任务完成后由宿主复制到输出目录——两种权限环境下均可正常使用。

## 产物位置(统一规则)

**产物直接生成到"输出目录"**,输出目录规则:

| 面板"输出目录" | 行为 |
|---|---|
| **留空(默认)** | 自动使用**平台默认桌面**(macOS `~/Desktop`、Windows 通过 PowerShell 查询真实桌面、含 OneDrive 重定向、Linux 走 XDG) |
| 填写路径(如 `~/Desktop/论文`) | 直接生成到该目录(`~` 自动展开) |

```
<输出目录>(默认桌面)/
├── <论文名>.docx                          ← 上传的原稿副本(工作区另有备份)
├── <论文名>-repolish-article-vNN/         ← 全文润色产物(每次一个版本目录,vNN 递增)
│     ├── …-polished-clean.docx            ← 纯净稿
│     ├── …-polished-comparison.docx       ← 对照稿(真实修订)
│     └── terminology-ledger.md 等
├── <论文名>-nature-review[-vN].md         ← 模拟评审产物(每次一个,按 v 序号累积)
└── <论文名>-literature-search[-vN].md     ← 文献检索产物
```

- 三个功能都**直接生成到输出目录**(不再"先生成再复制");在默认 `workspace-write` 权限环境下,子代理无法写工作区外目录时自动回退工作区生成 + 宿主复制,效果一致;
- 每次运行只产生**当次一个**交付物(润色一个 vNN 文件夹、评审/检索一个 md),按 v1/v2/v3 累积;
- 上传稿副本同时保留在 `<会话工作目录>/.dsh/repolish-article/uploads/<会话id>/`(供子代理读取),源文件永不被修改;
- 面板产物列表**按当次任务过滤**,可下载/复制路径/宿主机打开。

## 架构

- **host 半区**(`src/index.ts`):内置 skill 注册(`dsh-skill-filesystem` 的 `customSkillDirs`)、
  `/repolish/upload` 上传、`/repolish/run` 后台子代理启动(自动注入输出目录指令、任务结束自动 dispose)、
  `/repolish/output-dir` 产物目录、`/repolish/download` 下载(允许工作区/上传树/输出目录内路径)、
  `/repolish/open` 宿主机打开、`/repolish/last-outputs` 当次产物列表、`/repolish/export` 导出、
  `/repolish/cancel` 取消子代理,以及 `repolish_report` 模型工具和 `tool/call` 自动产物收集。
- **client 半区**(`src/client/`):技能中心下方的"科研工具"入口、三功能面板(headless,无关闭 ×)、
  最小化悬浮窗、插件级状态 store(sessionStorage 持久化)、原生目录选择器(输出目录)。

## 侧边栏兼容性(重要)

"科研工具"入口使用 `data-dsh-repolish-entry` 标记，通过 DOM 自愈挂载到最后一个
`data-dsh-skill-explorer-entry` **之后**。因此它不会再和 `dsh-spend` 计费入口争用
`sidebar.footer.action` 共享行，也不依赖 `sidebar.footer.primary` slot。

- 技能中心已经出现时，入口紧跟在技能中心下方;
- 技能中心尚未出现时，入口先放在 New Session 后方，技能中心稍后出现会自动纠正顺序;
- 侧栏宽度或收起状态变化时，入口会同步宽版/窄版布局;
- React 重建侧栏根节点后会重新挂载，重复加载不会产生多个入口;
- body 尚未建立或旧宿主没有预期根节点时只等待 DOM，不会阻断插件或 Harness 启动。

安装脚本仍会尝试给 `ui-sidebar` 应用可选补丁(仅 DSH 源码 checkout 且
`git apply` 检查通过时);该补丁只影响宿主其他入口的座位布局，不是科研工具定位到技能
中心下方的必要条件。无需尝试时设 `NO_PATCH=1`。

## 构建

```bash
node build.mjs   # 产出 lib/index.js(host)+ lib/client.js(browser)
```

构建使用 DSH checkout pnpm store 中的 esbuild(自动按平台探测);
可用 `ESBUILD_BIN` / `DSH_CHECKOUT` 环境变量覆盖。

## 安装(推荐:一键脚本)

插件仓库内提供 4 个安装脚本文件,核心逻辑只有一份(`install.mjs`),
其余是各平台的启动壳:

| 文件 | 平台 | 用法 |
|---|---|---|
| `install.mjs` | 全平台(核心) | `node install.mjs`(一般不需要直接运行) |
| `install.sh` | macOS / Linux | `./install.sh` |
| `install.bat` | Windows(cmd) | `install.bat` |
| `install.ps1` | Windows(PowerShell) | `.\install.ps1` |

```bash
# macOS / Linux
./install.sh

# Windows
install.bat        # 或 PowerShell: .\install.ps1
```

### 脚本自动完成的 6 步(全部幂等,重复运行安全)

1. **构建插件** —— 运行 `node build.mjs`,产出 `lib/index.js`(host)+ `lib/client.js`(浏览器);
2. **尝试应用 ui-sidebar 补丁**(可选宿主增强)—— 仅当检测到 DSH 源码 checkout 且
   `git apply` 检查通过时执行;已打过或失败**自动跳过**,不影响安装
   (不打补丁 = 按钮显示在共享行,功能不变;`NO_PATCH=1` 可显式禁用);
3. **重建 ui-sidebar client bundle** —— 打补丁后自动用 tsdown 重建
   (找不到 tsdown 时提示稍后手动 `pnpm run build` / `dev:web`);
4. **链接插件到 profile** —— 在 `~/.dsh/profiles/node_modules/` 下创建
   `dsh-repolish-article` 链接(macOS/Linux 符号链接,Windows junction,均无需管理员);
   同时为插件目录建立 `node_modules` 依赖解析链接;
5. **注册 `cordis.patch.yml`** —— 在 `~/.dsh/profiles/<profile>/cordis.patch.yml`
   自动追加插件行(已存在则跳过);
6. **重启 dsh web** —— macOS:检测 launchd 服务 `ai.deepseek.harness.web`,
   **延迟 5 秒重启**(避免杀掉正在运行的命令);Windows:结束占用 3080 端口的进程后
   提示手动重启;检测不到服务时统一提示手动重启(`NO_RESTART=1` 可跳过)。

### 环境变量(全部可选)

| 变量 | 默认 | 说明 |
|---|---|---|
| `DSH_CHECKOUT` | 自动探测 | DSH 源码目录。探测路径:macOS 默认位置、`~/deepseek-harness`、`~/Documents/deepseek-harness`。探测失败时必设。 |
| `DSH_HOME` | `~/.dsh` | DSH 配置根目录 |
| `DSH_PROFILE` | `web` | 目标 profile 名 |
| `PLUGIN_DIR` | 脚本所在目录 | 插件源码目录 |
| `NODE_BIN` | 自动查找 | node 可执行文件(优先 DSH 自带 node,其次 PATH) |
| `ESBUILD_BIN` | 自动探测 | esbuild 二进制(默认从 DSH checkout pnpm store 按平台查找) |
| `NO_PATCH=1` | 关 | 跳过 ui-sidebar 补丁 |
| `NO_RESTART=1` | 关 | 不重启服务,改由手动重启 |

### 安装后确认

- 浏览器刷新 `http://127.0.0.1:3080`(或你的 dsh web 地址),技能中心下方出现"科研工具";
- 点击打开面板 → 选择功能 → 走一遍流程,产物直接出现在输出目录(默认桌面)。

### 常见问题

| 现象 | 原因与处理 |
|---|---|
| 脚本报"找不到 DSH checkout" | 设置 `DSH_CHECKOUT=/path/to/deepseek-harness` 重跑 |
| 科研工具不在技能中心下方 | 等待技能中心完成加载并刷新页面;入口会在技能中心出现后自动纠正。若仍未出现,确认 client bundle 已重新构建并检查浏览器控制台 |
| 其他入口未独占一行 | 未打可选 ui-sidebar 补丁(非 checkout 或补丁失败)。这不影响科研工具入口的位置和功能 |
| 重启后插件没出现 | 确认 `cordis.patch.yml` 已含插件行、链接存在;手动重启 dsh web 后强刷浏览器 |
| Windows 上脚本提示手动重启 | 正常:Windows 启动 dsh 的方式因人而异,结束 3080 进程后自行重新打开即可 |
| 润色报 Python 错误 | 安装 Python 3 并 `pip install python-docx`(仅全文润色需要) |
| 产物不在桌面 | 确认面板"输出目录"留空;查看面板 `✅ 已导出/已生成` 提示;Windows 桌面被 OneDrive 重定向时插件会自动识别 |

### 手动安装(备选)

1. 构建插件(`node build.mjs`);
2. 链接到 profile:
   ```bash
   ln -s /path/to/harness-plugin ~/.dsh/profiles/node_modules/dsh-repolish-article
   ```
   (Windows: `mklink /J` 或管理员 PowerShell);
3. 在 `~/.dsh/profiles/web/cordis.patch.yml` 注册:
   ```yaml
   - insert:
       - id: repolish-article
         name: 'dsh-repolish-article'
         inject: [webServer, skills, sessions, tools, agents, subagents]
   ```
4. 重启 `dsh web`,浏览器刷新,技能中心下方出现"科研工具"。

## 使用

1. 点击侧边栏"科研工具";
2. 选择功能:
   - **全文润色 / 模拟评审**:选择论文文件,点"开始处理";
   - **文献检索**:粘贴研究摘要,点"开始检索";
3. 任务在**后台子代理**中执行(不占用聊天);可最小化面板或切换会话,
   完成后面板自动显示**当次**产物文件(复制路径 / 宿主机打开 / 下载),
   产物同时直接生成在输出目录(默认桌面);
4. 面板操作:
   - **最小化**(底部按钮或 Esc):任务继续后台运行,右下角悬浮条显示状态;
   - **关闭**(底部按钮):取消任务并清空面板;
   - **输出目录**:留空 = 平台桌面;可手填或用"选择目录"弹原生对话框。

## 附:修复工具

- `scripts/fix-session-cwd.mjs`:修复历史遗留的"工作区路径尾随空格"导致子代理
  会话显示在"未分组"的问题(备份 → 修正会话 header.cwd → 重启)。仅在遇到
  该问题时使用。

## 许可

- 插件本体:MIT。
- 内置 `nature-reviewer` / `nature-academic-search` 来自
  [Yuan1z0825/nature-skills](https://github.com/Yuan1z0825/nature-skills)(Apache-2.0,
  见 `THIRD_PARTY_NOTICES.nature-skills.txt`)。
- 内置 `repolish-article` 来自 https://gitee.com/mengchuanc/repolish-article 。
