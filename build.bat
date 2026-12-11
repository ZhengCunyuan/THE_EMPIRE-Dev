@echo off
setlocal
cd /d "%~dp0"

if not exist build mkdir build

set "EXTRA_FLAGS="
set "MODE_NAME=Standard Teammate Mode (combat.c / vision.c / skill.c / alliance.c)"
if /I "%~1"=="demo" (
    set "EXTRA_FLAGS=-DAI_SANDBOX_PREVIEW"
    set "MODE_NAME=Sandbox Preview Mode (AI_SANDBOX_PREVIEW)"
)

echo ============================================================
echo   The Empire: Ember Protocol - C Core Build
echo   Mode: %MODE_NAME%
echo ============================================================

set "CFLAGS=-Wall -Wextra -O2 -std=c11 -Iinclude %EXTRA_FLAGS%"
set "COMMON_SRCS=src\core.c src\bot.c src\combat.c src\vision.c src\skill.c src\alliance.c src\skills\sk_passive_stats.c src\skills\sk_offense.c src\skills\sk_defense_mobility.c src\skills\sk_summons.c src\skills\sk_recon.c src\skills\sk_control.c src\skills\skill_registry.c"

echo [1/2] Building build\empire_cli.exe ...
gcc -Wall -Wextra -O2 -std=c11 -Iinclude %COMMON_SRCS% src\main.c -o build\empire_cli.exe -lm
if errorlevel 1 (
    echo [ERROR] Failed to build empire_cli.exe
    exit /b 1
)

echo [2/2] Building build\empire_core.dll ...
gcc %CFLAGS% -shared %COMMON_SRCS% src\bridge_api.c -o build\empire_core.dll -static-libgcc -lm
if errorlevel 1 (
    echo [ERROR] Failed to build empire_core.dll
    exit /b 1
)

echo [OK] Build succeeded!
endlocal
