# 科研工具插件安装 (Windows PowerShell)
# 用法: .\install.ps1
# 环境变量: DSH_CHECKOUT / DSH_HOME / DSH_PROFILE / NO_PATCH=1 / NO_RESTART=1
param()

$ErrorActionPreference = 'Stop'
$HERE = $PSScriptRoot

if (-not $env:NODE_BIN) {
    $node = Get-Command node -ErrorAction SilentlyContinue
    if (-not $node) {
        Write-Error '[install][error] 找不到 node,请安装 Node.js 或设置 NODE_BIN 环境变量'
        exit 1
    }
    $env:NODE_BIN = $node.Source
}
if (-not $env:PLUGIN_DIR) { $env:PLUGIN_DIR = $HERE }

& $env:NODE_BIN (Join-Path $HERE 'install.mjs') @args
exit $LASTEXITCODE
