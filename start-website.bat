@echo off
cd /d "%~dp0"
title I Love Chaap website
where node >nul 2>nul
if %errorlevel%==0 (
  node serve.mjs
) else (
  start "" http://localhost:8180/
  python -m http.server 8180
)
pause
