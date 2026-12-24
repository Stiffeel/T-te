@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  powershell.exe -NoLogo -Command "node .\check-speech.mjs"
) else (
  node check-speech.mjs
)
echo.
pause
