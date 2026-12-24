@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  powershell.exe -NoLogo -Command "node .\deploy.mjs"
) else (
  node deploy.mjs
)
echo.
pause
