# Release checklist

该清单用于 HarnessDeskApp 提交、推送和生成 Windows 安装包前的本地检查。命令默认从项目根目录执行。

## 1. Git 内容检查

- [ ] `git status --short` 只包含本次计划提交的文件。
- [ ] `.runtime/`、`.cache/profile-seed/`、`node_modules/`、`out/`、`dist/`、`tempplan/` 和嵌套 Git 备份没有进入暂存区。
- [ ] 没有提交 `.env`、API Key、访问令牌、用户会话、日志或 `%APPDATA%` profile。
- [ ] `AGENTS.md`、`AGENT.md`、`agent.md` 和 `agents.md` 被 `.gitignore` 忽略。
- [ ] `git diff --check` 无空白错误。
- [ ] README 中的 Node、Electron、Harness 和插件版本与代码、lockfile 及 `config/test-profile.plugins.json` 一致。

可使用以下命令检查忽略规则：

```powershell
git check-ignore -v .runtime dist out node_modules tempplan
git status --ignored --short
```

## 2. 代码验证

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm profile:seed
```

预期所有命令退出码为 `0`。不要把 `out/` 作为源码提交。

## 3. Runtime 验证

```powershell
pnpm runtime:prepare
pnpm runtime:verify
```

- [ ] Node 版本与 `scripts/prepare-runtime.mjs` 一致。
- [ ] Harness 版本与根 `package.json`、验证脚本和 README 一致。
- [ ] staging 中没有 junction 或 symlink。
- [ ] Harness 只监听 loopback 地址。
- [ ] `pnpm profile:seed` 生成的 manifest、`profiles/web/package.json`、`cordis.patch.yml` 和实体化 `dsh-repolish-article` 存在；不含开发机 Junction/reparse point。

## 4. 插件冒烟测试

双击 `启动测试版.cmd`，使用独立测试 profile 验证：

- [ ] `article-tools` 可以上传论文并启动全文润色。
- [ ] 模拟评审只生成 Reviewer 1–3 和 P0/P1/P2 修改等级清单。
- [ ] 文献检索可以生成并下载 Markdown。
- [ ] 产物路径不会因 `/` 与 `\` 的差异重复显示。
- [ ] 科研工具入口位于 Skill Explorer（技能中心）之后；技能中心延迟出现或侧栏重建后仍会自动纠正位置。
- [ ] 科研工具最小化后位于计费插件上方，且不与费用插件占用同一 footer action 行。
- [ ] `dshmarket` 可以打开目录并读取插件信息。
- [ ] 用纯净正式 Profile 首次启动后，插件入口、`article-tools`、`dshmarket` 和费用插件均可见；第二次启动不重复迁移或追加 patch。
- [ ] `dsh-cost-meter`、`dsh-files`、`dsh-scratchpad`、侧边栏、归档、任务板、Git 图谱、恢复和 Skill 中心没有重复入口或 locale 冲突。
- [ ] 任务看板首次启动直接出现；收起侧栏再展开后入口和任务看板不重复、不丢失。

## 5. 安装包验证

```powershell
pnpm package:unpacked
pnpm package:nsis
```

- [ ] `dist\win-unpacked\HarnessDeskApp.exe` 可以启动和退出。
- [ ] NSIS 安装、覆盖安装和卸载均正常。
- [ ] 卸载默认保留 `%APPDATA%\HarnessDeskApp`。
- [ ] 新用户首次启动不会依赖开发机的 pnpm store、`.runtime` 或测试 profile。
- [ ] 安装包 `resources\profile-seed` 存在；新用户首次启动导入一次，历史纯净 `%APPDATA%\HarnessDeskApp\dsh-home\profiles\web` 只补齐一次并写 marker，已有定制/Market Profile 不被覆盖。
- [ ] `resources\profile-seed` 不含 sessions、storages、凭据、匿名 ID、个人设置或开发机路径。
- [ ] 未签名构建的 SmartScreen 提示已在发布说明中披露；正式发布前完成 Authenticode 签名。

## 6. 版本更新发布

- [ ] `config/update-source.json` 精确为 GitHub `provider=github`、`owner=CodingChuan`、`repo=harness-desk-app`，未包含 token 或私钥。
- [ ] `package.json` 版本号、Git tag 和 Release 版本一致，tag 使用 `vX.Y.Z` 的 SemVer 格式。
- [ ] 已执行 `pnpm package:nsis`，产物名称严格为 `HarnessDeskApp-<version>-x64.exe`。
- [ ] Release 可选上传同名 `.sha256` 文件，内容包含安装包的 64 位 SHA-256。
- [ ] GitHub 公开稳定通道 Release 不是 draft/prerelease；beta 通道的 prerelease 已明确标记。若切换 Gitee provider，保留同样的 Release 规则。
- [ ] 发布前已从当前测试 Profile 执行 `pnpm profile:seed`，并复核 seed 中的插件版本、bundles、Cordis patch 和布局；另用纯净 Profile 验证一次 `migrated-pure`、二次 `skipped-existing`。
- [ ] 旧版本客户端可在“设置 → 版本更新”从 GitHub 检查、下载、校验并启动安装器；Gitee provider 兼容测试也通过。
- [ ] 安装前 Harness 能正常停止，安装后 `%APPDATA%\HarnessDeskApp` 的 Profile、会话、配置和插件仍在。
- [ ] 网络超时、Release 缺少 x64 资产、SHA-256 不匹配和开发模式安装请求均显示可理解错误，且不会覆盖旧版本。
- [ ] 若未签名，发布说明已披露 SmartScreen 风险；正式发布前完成 Authenticode 签名和回滚演练。

## 7. 提交与推送

在确认差异后再自行执行提交和推送：

```powershell
git add -A
git diff --cached --stat
git diff --cached --check
git commit -m "chore: prepare HarnessDeskApp release"
git push
```

本项目脚本不会自动提交、创建远程仓库或推送代码。
