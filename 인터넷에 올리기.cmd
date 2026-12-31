@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set "NODE="
for /f "delims=" %%i in ('where node 2^>nul') do if not defined NODE set "NODE=%%i"
if not defined NODE for /d %%d in ("%APPDATA%\ai.opencode.desktop\offline-tools\node-*") do if exist "%%d\node.exe" set "NODE=%%d\node.exe"
if not defined NODE (
  echo.
  echo   Node.js가 없어요. https://nodejs.org 에서 LTS를 설치한 뒤 다시 눌러 주세요.
  echo.
  pause
  exit /b 1
)
"%NODE%" scripts\deploy.mjs
if not "%NO_OPEN%"=="1" pause
