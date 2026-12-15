@echo off
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm are required. Install the current Node.js LTS, then run this file again.
  pause
  exit /b 1
)
if not exist node_modules\ (
  echo Installing KinoKeeps dependencies for the first run...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto failed
)
call npm run build:web
if errorlevel 1 goto failed
start "KinoKeeps" http://localhost:8000
py -m http.server 8000
pause
:failed
echo KinoKeeps could not be prepared. Check the message above and try again.
pause
exit /b 1
