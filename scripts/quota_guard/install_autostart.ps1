# Register (or refresh) a per-user logon Scheduled Task that keeps the quota watchdog alive.
# The task runs as the current user, no elevation required. Safe to run repeatedly.
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$bat = Join-Path $root "scripts\quota_guard\run_watchdog.bat"
$taskName = "THE_EMPIRE_DSH_QuotaRelay"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"$bat`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Days 0) -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "DSH quota watchdog -> package and hand off THE EMPIRE video task to Antigravity when DSH balance runs low" -Force | Out-Null
Write-Host "registered Scheduled Task $taskName (AtLogOn, current user)"
