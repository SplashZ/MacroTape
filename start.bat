@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [MacroTape] Starting Global Macro Terminal...
if not exist "dist\index.html" (
  echo [MacroTape] First launch: building frontend assets...
  call npm run build
)
start "" "http://127.0.0.1:3088"
:: Direct single-hop launch: Node 22+ runs TS natively; Node 20 falls back to local tsx (no npx wrapper)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if %errorlevel%==0 (
  node server/index.ts
) else (
  "%~dp0node_modules\.bin\tsx.cmd" server/index.ts
)
