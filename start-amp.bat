@echo off
setlocal
cd /d "%~dp0"
title AMP - Local Multiplayer Server

echo.
echo  ==========================================
echo            AMP LOCAL MULTIPLAYER
echo  ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed.
  echo Install Node.js 18.17 or newer, then run this file again.
  echo https://nodejs.org/
  pause
  exit /b 1
)

if exist "node_modules\socket.io\package.json" if exist "node_modules\qrcode\package.json" goto deps_ready
  echo [SETUP] Installing AMP dependencies.
  echo This first installation may need internet access.
  call npm install
  if errorlevel 1 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
  )
)

:deps_ready
echo.
echo [READY] Starting AMP.
echo Connect all devices to the same Wi-Fi or hotspot.
echo Keep this window open while playing.
echo.
node server.js
echo.
echo AMP server stopped.
pause
endlocal