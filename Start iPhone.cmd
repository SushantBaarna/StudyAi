@echo off
setlocal
title SnapSolve for iPhone
cd /d "%~dp0mobile" || goto :missing
if not exist "..\src\vision.js" goto :missing
if not exist "..\public\queue.js" goto :missing
where node.exe >nul 2>nul || goto :node
where npm.cmd >nul 2>nul || goto :node
node -e "const v=process.versions.node.split('.').map(Number);process.exit((v[0]===22 && v[1]>=13)||(v[0]===24 && v[1]>=3)||v[0]>=26 ? 0 : 1)" || goto :node
if not exist "node_modules\.bin\expo.cmd" (
  echo Setting up SnapSolve. This may take a few minutes on the first run.
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto :failed
)
echo.
echo Connect the iPhone and this PC to the same private Wi-Fi network.
echo Install Expo Go on iPhone, then scan the QR code with the Camera app.
echo Keep this window open during testing. Press Ctrl+C to stop.
echo.
set EXPO_NO_TELEMETRY=1
call npm.cmd run start -- --lan --no-dev --minify --clear
if errorlevel 1 goto :failed
exit /b 0

:node
echo Install Node.js 24 LTS from https://nodejs.org/en/download then reopen this file.
goto :end
:missing
echo Extract the whole StudyAi ZIP before starting. Keep the project folders together.
goto :end
:failed
echo Could not start. Check your internet connection and the message above.
:end
pause
exit /b 1
