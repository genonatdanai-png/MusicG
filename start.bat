@echo off
cd /d "%~dp0"
echo Starting YT-MP3 Player at http://localhost:3456 ...
start "" http://localhost:3456
node server.js
pause
