@echo off
setlocal
cd /d "%~dp0"
rem Run beside the service already using HTTP 8765. Run an independent local WS bridge.
set "PYTHON=python.exe"
for %%G in (gcc.exe) do set "CCDIR=%%~dp$PATH:G"
if defined CCDIR if exist "%CCDIR%python.exe" set "PYTHON=%CCDIR%python.exe"
"%PYTHON%" -c "import sys;print('Python:',sys.executable)"
if errorlevel 1 goto :failed
call build.bat
if errorlevel 1 goto :failed
echo Starting THE EMPIRE v37 at http://127.0.0.1:19765/
echo Close this console to stop the preview.
"%PYTHON%" -B -u -X utf8 -c "import socketserver;from server import game_server as game;game.HTTP_PORT=19765;game.WS_PORT=19766;socketserver.TCPServer.request_queue_size=64;game.main()" %*
if not errorlevel 1 exit /b 0
:failed
echo Check Python 3, GCC, and whether another game is using ports 19765 or 19766.
if /i not "%~1"=="--no-browser" pause
exit /b 1
