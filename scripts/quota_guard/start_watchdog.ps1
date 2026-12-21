# Start the DSH quota watchdog as a detached, hidden process (idempotent).
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$state = Join-Path $root "production\quota_guard\state"
New-Item -ItemType Directory -Force -Path $state | Out-Null
$existing = Get-Content (Join-Path $state "status.json") -Raw -Encoding UTF8 -ErrorAction SilentlyContinue | ConvertFrom-Json -ErrorAction SilentlyContinue
if ($existing -and $existing.monitor_pid) {
    $p = Get-Process -Id ([int]$existing.monitor_pid) -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -like "python*") { Write-Host "quota watchdog already running pid=$($p.Id)"; exit 0 }
}
$bat = Join-Path $root "scripts\quota_guard\run_watchdog.bat"
$taskName = "THE_EMPIRE_DSH_QuotaRelay"
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
    Start-ScheduledTask -TaskName $taskName
    Write-Host "started via Scheduled Task $taskName"
} else {
    Start-Process -FilePath "cmd.exe" -ArgumentList @("/c", "`"$bat`"") -WorkingDirectory $root -WindowStyle Hidden | Out-Null
    Write-Host "started via cmd.exe (install_autostart.ps1 registers the logon task)"
}
Start-Sleep -Seconds 2
& python (Join-Path $root "scripts\quota_guard\relay.py") status
