@echo off
rem ============================================================================
rem 科研工具插件安装 (Windows)
rem 用法: install.bat
rem 环境变量: DSH_CHECKOUT / DSH_HOME / DSH_PROFILE / NO_PATCH=1 / NO_RESTART=1
rem 说明: 需要系统已安装 Node.js(或设置 NODE_BIN 指向 node.exe)
rem ============================================================================
setlocal

set "HERE=%~dp0"
if defined NODE_BIN goto :have_node
where node >nul 2>nul
if %errorlevel%==0 (
  set "NODE_BIN=node"
  goto :have_node
)
echo [install][error] 找不到 node,请安装 Node.js 或设置 NODE_BIN 环境变量
exit /b 1

:have_node
if not defined PLUGIN_DIR set "PLUGIN_DIR=%HERE%"
"%NODE_BIN%" "%HERE%install.mjs" %*
exit /b %errorlevel%
