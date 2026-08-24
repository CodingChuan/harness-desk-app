# Plugins directory

该目录保存 HarnessDeskApp 开发和测试所需的插件源码。它不是运行时 profile 的 `node_modules`，也不会因为位于这里就自动进入正式安装包。

## 目录说明

| 目录 | 定位 | 上游 |
|---|---|---|
| `article-tools/` | 第一方科研工具插件源码，包含全文润色、模拟评审和文献检索 | [Gitee](https://gitee.com/mengchuanc/article-tools) |
| `dsh-market/` | 插件市场的上游参考副本，便于兼容性排查和测试 | [GitHub](https://github.com/dsh-market/dsh-market) |
| `desktop-updater/` | HarnessDeskApp 内置版本更新设置适配包，不属于社区 Market | 本仓库维护 |

`article-tools` 是本桌面项目直接维护的插件副本。修改后应同步回它的独立项目，并在测试 profile 中重新构建、注册和验证。

`dsh-market` 保留为参考源码；测试 profile 实际使用包管理器安装的 `dshmarket` 版本。除非明确要维护 fork，不应在这里直接形成与上游不一致的长期修改。

`desktop-updater` 由桌面壳首次启动时幂等复制到当前 Profile 的共享 `node_modules`，并通过固定
`cordis.patch.yml` 注册。它只提供“设置 → 版本更新”页面，网络请求和安装由 Electron 主进程执行；
不会出现在 `dsh-market` 目录中，也不能被用户从 Market 卸载或更新。

根目录的 `pnpm test` 不收集 `dsh-market` 的上游测试，因为它们依赖该插件自己的开发依赖、网络夹具和多版本 pnpm 环境。需要修改或验证市场源码时，应在独立插件仓库中安装依赖并使用其 `vitest.config.ts`、`vitest.compat.config.ts` 或 `vitest.web.config.ts`。

## Profile 与源码的关系

测试 profile 位于：

```text
%APPDATA%\HarnessDeskApp-Dev\dsh-home\profiles\web
```

目录中的源码、测试 profile 已安装的包、正式安装版首次启动生成的 profile 是三个独立层次：

1. `plugins/` 提供可审查和可修改的源码。
2. 测试 profile 用于快速复测插件，不影响正式用户数据。
3. `pnpm profile:seed` 从测试 profile 生成受版本控制流程约束的本地 seed，正式安装版新用户首次启动导入它；历史上只有 base/web、无依赖和 `node_modules` 的纯净 `profiles/web` 会被安全补齐一次；已有定制/Market Profile 始终跳过并原样保护。不能直接打包开发机的 `%APPDATA%`。

seed 只包含 `package.json`、`cordis.patch.yml`、`node_modules` 和白名单布局快照，以及实体化的 `dsh-repolish-article`。会话、凭据、存储、个人设置、宠物状态和 agent preset 等运行数据始终排除。正式版后续通过 Market 更新的插件属于用户 Profile，新的 seed 不会覆盖已有 Profile。

## 仓库边界

HarnessDeskApp 使用单一根 Git 仓库管理这些源码。插件原有的嵌套 Git 元数据在本地改名为 `.git.embedded-backup` 并由根 `.gitignore` 排除，避免提交时产生意外 gitlink。需要恢复独立仓库时，可把对应备份目录改回 `.git`。
