@echo off
title APEXNOVA AI - Local Launcher
color 0B
echo ============================================================
echo   APEXNOVA AI - Intelligence Beyond Limits
echo   Starting your local full-stack AI server...
echo ============================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js is not installed yet!
  echo Please install Node.js 20+ from https://nodejs.org and double-click this file again.
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy ".env.example" ".env" >nul
    echo [NOTE] Created .env from .env.example.
    echo You can add GEMINI_API_KEY in .env OR paste your own free key inside Settings ^> API Keys.
    echo.
  )
)

if not exist "node_modules" (
  echo Installing dependencies for the first time...
  call npm install --no-audit --no-fund
  if %errorlevel% neq 0 (
    echo [ERROR] npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo Launching APEXNOVA AI at http://localhost:3000 ...
start "" http://localhost:3000
call npm run dev
pause
