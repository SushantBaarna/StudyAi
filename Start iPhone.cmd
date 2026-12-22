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
set EXPO_NO_TELEMETRY=1
echo.
echo Checking the Expo account on this PC...
call "node_modules\.bin\expo.cmd" whoami
if not errorlevel 1 goto :ready
echo.
echo Sign in to Expo in your browser with the same account you use in Expo Go.
echo Need a free Expo account? Visit https://expo.dev/signup
call "node_modules\.bin\expo.cmd" login --browser
if errorlevel 1 goto :loginFailed
echo Checking your Expo username...
call "node_modules\.bin\expo.cmd" whoami
if errorlevel 1 goto :loginFailed

:ready
echo.
echo On your iPhone, sign in to Expo Go with the Expo account shown above.
echo Connect the iPhone and this PC to the same private Wi-Fi network.
echo Scan the new QR code with the iPhone Camera app.
echo Keep this window open during testing. Press Ctrl+C to stop.
echo.
call npm.cmd run start -- --lan --no-dev --minify --clear
if errorlevel 1 goto :failed
exit /b 0

:loginFailed
echo Could not verify your Expo sign-in. Check your internet connection.
echo Open Command Prompt in the mobile folder and run npx expo login
echo Then reopen Start iPhone.cmd.
goto :end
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
