@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [MacroTape] Starting Global Macro Terminal...
if not exist "dist\index.html" (
  echo [MacroTape] First launch: building frontend assets...
  call npm run build
)
:: Server opens the browser only after binding (and auto-slides port if 3088 is occupied by another service)
set OPEN_BROWSER=1
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if %errorlevel%==0 (
  node server/index.ts
) else (
  "%~dp0node_modules\.bin\tsx.cmd" server/index.ts
)
if errorlevel 1 pause
