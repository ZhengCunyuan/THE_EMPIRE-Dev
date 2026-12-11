@echo off
cd /d "%~dp0"
call build.bat
if errorlevel 1 (
    pause
    exit /b 1
)
echo Starting game server at http://127.0.0.1:8765 ...
python server\game_server.py
pause
