@echo off
cd /d "%~dp0"
if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
)
if not exist "dist\index.html" (
  echo Building TaskChat...
  call npm run build
)
echo Starting TaskChat at http://localhost:4050 ...
start "" http://localhost:4050
call npm run preview
