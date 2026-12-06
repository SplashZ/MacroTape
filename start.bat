@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [MacroTape] 正在启动全球宏观与跨资产一屏终端...
if not exist "dist\index.html" (
  echo [MacroTape] 首次启动，正在构建前端界面...
  call npm run build
)
start "" "http://127.0.0.1:3088"
npx tsx server/index.ts
pause
