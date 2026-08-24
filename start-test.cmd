@echo off
setlocal
cd /d "%~dp0"

set "RUNTIME_NODE=%CD%\.runtime\node\node.exe"
set "ELECTRON_BIN=%CD%\.runtime\electron\electron.exe"
set "DSH_ENTRY=%CD%\.runtime\harness\node_modules\@deepseek-ai\dsh\lib\bin.js"
set "ELECTRON_VITE_CLI=%CD%\node_modules\electron-vite\bin\electron-vite.js"

if not exist "%ELECTRON_VITE_CLI%" (
  echo [SETUP] Installing development dependencies...
  where pnpm >nul 2>nul
  if errorlevel 1 (
    echo [ERROR] Development dependencies are missing.
    echo Install Node.js and pnpm once, then run: pnpm install
    pause
    exit /b 1
  )
  call pnpm install
  if errorlevel 1 goto :failed
)

if not exist "%RUNTIME_NODE%" goto :prepare_runtime
if not exist "%ELECTRON_BIN%" goto :prepare_runtime
if not exist "%DSH_ENTRY%" goto :prepare_runtime
goto :start

:prepare_runtime
echo [SETUP] Preparing the local test runtime...
where pnpm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] The local Runtime is incomplete.
  echo Install Node.js and pnpm once, then run: pnpm runtime:prepare
  pause
  exit /b 1
)
call pnpm runtime:prepare
if errorlevel 1 goto :failed

:start
set "DSH_DESKTOP_TEST_MODE=1"
set "DSH_DESKTOP_DATA_DIR=%APPDATA%\HarnessDeskApp-Dev"
set "ELECTRON_EXEC_PATH=%ELECTRON_BIN%"
set "ELECTRON_MAJOR_VER=43"
set "ELECTRON_RUN_AS_NODE="
echo [TEST MODE] Data: %DSH_DESKTOP_DATA_DIR%
echo [TEST MODE] F12 DevTools, F5 Reload, Ctrl+Shift+H Restart Harness, Ctrl+Shift+L Logs
"%RUNTIME_NODE%" "%ELECTRON_VITE_CLI%" dev
if errorlevel 1 goto :failed
exit /b 0

:failed
echo.
echo [ERROR] Test mode failed. Keep this window open and copy the error output.
pause
exit /b 1
