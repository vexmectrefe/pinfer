@echo off
cd /d "%~dp0"

netstat -ano | findstr ":5173" | findstr "LISTENING" >nul
if errorlevel 1 (
  start "" powershell.exe -WindowStyle Hidden -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 5173
  timeout /t 1 /nobreak >nul
)

start "" "http://127.0.0.1:5173/index.html"
