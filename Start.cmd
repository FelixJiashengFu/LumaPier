@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 20 or newer from https://nodejs.org/
  pause
  exit /b 1
)
title LumaPier
node src\server.mjs --open
if errorlevel 1 pause
