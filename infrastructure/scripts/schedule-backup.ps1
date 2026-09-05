param(
  [ValidatePattern('^([01]\d|2[0-3]):[0-5]\d$')]
  [string]$DailyAt = '02:00',
  [ValidateRange(1, 3650)]
  [int]$RetentionDays = 14
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backupScript = Join-Path $repositoryRoot 'infrastructure\scripts\backup.ps1'
$taskName = 'CitiSphere Alpha Backup'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$backupScript`" -RetentionDays $RetentionDays" -WorkingDirectory $repositoryRoot
$trigger = New-ScheduledTaskTrigger -Daily -At $DailyAt
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2) -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Description 'Creates a paired CitiSphere PostgreSQL and document snapshot.' -Force | Out-Null
Write-Host "Scheduled task '$taskName' will run daily at $DailyAt with $RetentionDays-day local retention."
