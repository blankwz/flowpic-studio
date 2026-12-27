@echo off
setlocal
title FlowPic Studio
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js / npm not found in PATH.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [FlowPic] Installing dependencies...
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

echo [FlowPic] Starting dev server at http://127.0.0.1:5178 ...
call npm run dev -- --open --host 127.0.0.1

echo.
echo [FlowPic] Server stopped.
pause
endlocal
