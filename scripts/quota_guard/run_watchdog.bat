@echo off
rem DSH quota watchdog launcher (used by Scheduled Task and start_watchdog.ps1)
cd /d "%~dp0..\.."
set "PYTHONUNBUFFERED=1"
set "PYTHONIOENCODING=utf-8"
"C:\Python315\python.exe" -u -m scripts.quota_guard.relay --config "scripts\quota_guard\config.json" watch >> "production\quota_guard\state\watchdog.stdout.log" 2>> "production\quota_guard\state\watchdog.stderr.log"
