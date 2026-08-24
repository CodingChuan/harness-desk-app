#!/bin/bash
# 科研工具插件安装(macOS / Linux)
# 用法: ./install.sh
# 环境变量: DSH_CHECKOUT / DSH_HOME / DSH_PROFILE / NO_PATCH=1 / NO_RESTART=1
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"

# 优先使用 DSH 自带的 node,其次 PATH 中的 node
NODE_BIN="${NODE_BIN:-}"
if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  if [ -x "/Users/mengchuancao/Library/Application Support/DeepSeek Harness/node/bin/node" ]; then
    NODE_BIN="/Users/mengchuancao/Library/Application Support/DeepSeek Harness/node/bin/node"
  elif command -v node >/dev/null 2>&1; then
    NODE_BIN="$(command -v node)"
  else
    echo "[install][error] 找不到 node,请设置 NODE_BIN" >&2
    exit 1
  fi
fi

export PLUGIN_DIR="${PLUGIN_DIR:-$HERE}"
exec "$NODE_BIN" "$HERE/install.mjs" "$@"
