window.__ModuleLoader__.load({ id: "@harnessdesk/desktop-updater", factory: (require) => {
  const module = { exports: {} };
  const React = require("react");
  const h = React.createElement;
  const { useEffect, useState } = React;

  const LABELS = {
    unconfigured: "未配置更新源",
    checking: "正在检查更新…",
    "up-to-date": "已是最新版本",
    available: "发现新版本",
    downloading: "正在下载更新…",
    downloaded: "更新已下载",
    installing: "正在启动安装程序…",
    error: "更新检查失败"
  };

  function bridgeOf() {
    return window.desktop && window.desktop.appUpdate ? window.desktop.appUpdate : null;
  }

  function UpdateSection() {
    const [status, setStatus] = useState(null);
    const [actionError, setActionError] = useState("");

    useEffect(() => {
      const bridge = bridgeOf();
      if (!bridge) {
        setStatus({ state: "error", message: "仅桌面端可用", currentVersion: "", channel: "stable" });
        return undefined;
      }
      let active = true;
      bridge.getState().then((next) => { if (active) setStatus(next); }).catch(() => {
        if (active) setStatus({ state: "error", message: "无法读取更新状态。", currentVersion: "", channel: "stable" });
      });
      const off = bridge.onState((next) => { if (active) setStatus(next); });
      return () => { active = false; off(); };
    }, []);

    const run = (operation) => {
      setActionError("");
      const bridge = bridgeOf();
      if (!bridge) {
        setActionError("仅桌面端可用");
        return;
      }
      Promise.resolve().then(operation).catch((error) => {
        setActionError(error instanceof Error ? error.message : String(error));
      });
    };

    const current = status || { state: "checking", message: "正在读取更新状态…", currentVersion: "", channel: "stable" };
    const busy = current.state === "checking" || current.state === "downloading" || current.state === "installing";
    const button = current.state === "available"
      ? h("button", { type: "button", disabled: busy, onClick: () => run(() => bridgeOf().download()) }, "下载更新")
      : current.state === "downloaded"
        ? h("button", { type: "button", disabled: busy, onClick: () => run(() => bridgeOf().install()) }, "安装并重启")
        : h("button", { type: "button", disabled: busy || current.state === "unconfigured", onClick: () => run(() => bridgeOf().check()) }, "检查更新");

    return h("section", {
      style: {
        padding: "16px 18px", border: "1px solid var(--dsh-color-border, #2b303b)",
        borderRadius: "10px", marginTop: "8px", color: "var(--dsh-color-text, #e6e8ee)"
      }
    },
      h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" } },
        h("div", null,
          h("div", { style: { fontWeight: 600, marginBottom: "4px" } }, "版本更新"),
          h("div", { style: { opacity: 0.6, fontSize: "11px", marginBottom: "4px" } }, "更新源：GitHub Releases（公开仓库）"),
          h("div", { style: { opacity: 0.72, fontSize: "12px" } },
            current.message || LABELS[current.state] || "更新状态未知",
            current.currentVersion ? ` · 当前版本 ${current.currentVersion}` : "",
            current.latestVersion ? ` · 目标版本 ${current.latestVersion}` : ""
          )
        ),
        button
      ),
      current.progress !== undefined && current.state === "downloading"
        ? h("div", { style: { marginTop: "10px", opacity: 0.72, fontSize: "12px" } }, `下载进度 ${current.progress}%`)
        : null,
      actionError || current.errorCode
        ? h("div", { style: { marginTop: "8px", color: "#e57373", fontSize: "12px" } }, actionError || current.message)
        : null,
      current.state === "error" && current.message === "开发模式不可安装更新。"
        ? h("div", { style: { marginTop: "8px", opacity: 0.72, fontSize: "12px" } }, "开发模式只用于测试页面，不会下载或退出当前进程。")
        : null
    );
  }

  const inject = ["slots"];
  function apply(ctx) {
    ctx.slots.inject("settings.section", () => ctx.slots.register({
      name: "settings.section",
      id: "desktop-updater",
      order: 1010,
      label: () => "版本更新"
    }, UpdateSection));
  }

  module.exports = { inject, apply };
  return module.exports;
} });
