# HarnessDeskApp desktop updater

这是 HarnessDeskApp 内置的设置适配包，不是社区插件，也不会出现在
`dsh-market` 的安装、更新或卸载列表中。

它只注册 `settings.section`，排序为 `1010`，因此位于归档管理（`1000`）之后。
网络请求、Release 选择、安装包校验和 NSIS 启动均由 Electron 主进程处理；浏览器半区
只通过 preload 暴露的 `appUpdate.getState/check/download/install/onState` 调用明确的 IPC。

正式配置默认从 GitHub Releases 读取公开版本，仓库为 `CodingChuan/harness-desk-app`，不需要输入
token。桌面端同时兼容 Gitee provider；状态和错误文案由主进程按实际更新源生成，不把 GitHub
请求误报为 Gitee。

开发模式会显示“开发模式不可安装更新”，不会下载或退出当前 Electron 进程。
