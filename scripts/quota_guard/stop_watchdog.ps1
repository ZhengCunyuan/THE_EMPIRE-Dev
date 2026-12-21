# Stop the polling daemon. An in-flight handoff worker is intentionally left running.
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$state = Join-Path $root "production\quota_guard\state"
$pidFile = Join-Path $state "watchdog.pid"
if (Test-Path $pidFile) {
    $id = [int](Get-Content $pidFile -Raw).Trim()
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -like "python*") {
        Stop-Process -Id $id -Force
        Write-Host "stopped watchdog pid=$id"
    }
}
$task = Get-ScheduledTask -TaskName "THE_EMPIRE_DSH_QuotaRelay" -ErrorAction SilentlyContinue
if ($task -and $task.State -eq "Running") { Stop-ScheduledTask -TaskName "THE_EMPIRE_DSH_QuotaRelay" -ErrorAction SilentlyContinue }
Remove-Item $pidFile -ErrorAction SilentlyContinue
