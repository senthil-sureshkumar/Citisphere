# Write-flow smoke test against the Java API on port 4001 (start it first: scripts\dev-java.ps1 from the repo root).
# Creates test data (prefixed "SMOKE"), so it must NOT run against the demo database: use `pnpm smoke:java`, which starts a
# disposable database and API for it. -Base <url> targets an API that is already running on a disposable database.
# -AllowDemo is the explicit opt-in to write into the demo database on port 4001 (it pollutes the demo data).
param([string]$Base = "", [switch]$AllowDemo)
if (-not $Base -and -not $AllowDemo) {
  Write-Host "Refusing to write SMOKE data into the demo database. Run 'pnpm smoke:java' (disposable database) or pass -AllowDemo." -ForegroundColor Red
  exit 1
}
$base = if ($Base) { $Base } else { "http://localhost:4001/api/v1" }
$script:fail = 0

function Login($email) {
  $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $b = @{ organizationSlug = "harborline-logistics"; email = $email; password = "CitiSphere2026!" } | ConvertTo-Json
  Invoke-RestMethod "$base/auth/login" -Method Post -ContentType "application/json" -Body $b -WebSession $s | Out-Null
  return $s
}

function Call($session, $method, $path, $body, $expect = 200, $label = $null) {
  $name = if ($label) { $label } else { "$method $path" }
  try {
    $args = @{ Uri = "$base$path"; Method = $method; WebSession = $session; UseBasicParsing = $true; ContentType = "application/json" }
    if ($null -ne $body) { $args.Body = ($body | ConvertTo-Json -Depth 8) }
    $r = Invoke-WebRequest @args
    $code = [int]$r.StatusCode; $text = $r.Content
  } catch {
    $code = [int]$_.Exception.Response.StatusCode.value__
    $text = ""
    try { $text = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch {}
  }
  $codes = @($expect)
  if ($script:quiet) { try { return ($text | ConvertFrom-Json) } catch { return $null } }
  if ($codes -contains $code) { Write-Host ("PASS {0,-3} {1}" -f $code, $name) -ForegroundColor Green }
  else { $script:fail++; Write-Host ("FAIL {0,-3} {1}`n     {2}" -f $code, $name, $text) -ForegroundColor Red }
  try { return ($text | ConvertFrom-Json) } catch { return $null }
}

try { $hr = Login "priya.nair@harborline.local"; $exec = Login "nadia.rahman@harborline.local" }
catch { Write-Host "Login failed - is the API running on 4001? $($_.Exception.Message)" -ForegroundColor Red; exit 1 }

Write-Host "`n-- Leave: request, then independent approval --" -ForegroundColor Cyan
$policies = Call $hr GET "/leave/policies" $null
$policyId = @($policies)[0].id
# Leave balances exist for the current year only, so pick a random Mon-Thu inside it, after today.
$candidates = 1..120 | ForEach-Object { (Get-Date).Date.AddDays($_) } | Where-Object { $_.Year -eq (Get-Date).Year -and $_.AddDays(1).Year -eq $_.Year -and $_.DayOfWeek -in 'Monday','Tuesday','Wednesday','Thursday' }
if (-not $candidates) { $candidates = 1..120 | ForEach-Object { (Get-Date).Date.AddDays($_) } | Where-Object { $_.DayOfWeek -in 'Monday','Tuesday','Wednesday','Thursday' } }
# Earlier runs leave approved leave behind, so try the candidate days in random order until one is free (409 = overlap).
$req = $null
$script:quiet = $true
foreach ($pick in ($candidates | Get-Random -Count @($candidates).Count)) {
  $startDay = $pick.ToString("yyyy-MM-dd"); $endDay = $pick.AddDays(1).ToString("yyyy-MM-dd")
  $req = Call $exec POST "/leave/requests" @{ policyId = $policyId; startDate = $startDay; endDate = $endDay; reason = "SMOKE leave request" } 201,200
  if ($req.id) { break }
}
$script:quiet = $false
if ($req.id) { Write-Host ("PASS 200 POST /leave/requests ({0})" -f $startDay) -ForegroundColor Green }
else { $script:fail++; Write-Host "FAIL POST /leave/requests: no free day found in the rest of the year" -ForegroundColor Red }
if ($req.id) {
  Call $exec PATCH "/leave/requests/$($req.id)/decision" @{ decision = "APPROVED"; note = "self" } 403,409 "Requester cannot decide their own request" | Out-Null
  Call $hr PATCH "/leave/requests/$($req.id)/decision" @{ decision = "APPROVED"; note = "SMOKE ok" } 200 "HR approves the request" | Out-Null
}

Write-Host "`n-- Service desk, goals, jobs, webhooks --" -ForegroundColor Cyan
Call $hr POST "/service-requests" @{ category = "IT"; subject = "SMOKE request"; description = "Created by the smoke test" } 201,200 | Out-Null
Call $hr POST "/talent/goals/mine" @{ title = "SMOKE goal"; description = "Smoke test goal"; successCriteria = "Test passes"; targetDate = "2027-06-30" } 201,200 | Out-Null
$job = Call $hr POST "/recruitment/jobs" @{ title = "SMOKE Engineer"; description = "Smoke test opening"; location = "Chennai"; employmentType = "Full-time"; headcount = 1; status = "DRAFT" } 201,200
if ($job.id) { Call $hr PATCH "/recruitment/jobs/$($job.id)" @{ status = "OPEN" } 200 "Open the job" | Out-Null }
$hook = Call $hr POST "/webhooks" @{ url = "https://example.com/smoke-hook"; events = @("leave.approved") } 201,200
if ($hook.id) { Call $hr DELETE "/webhooks/$($hook.id)" $null 200,204 "Delete the webhook" | Out-Null }
Call $hr POST "/webhooks" @{ url = "http://127.0.0.1/hook"; events = @("leave.approved") } 400 "Private webhook URL is refused" | Out-Null

Write-Host "`n-- Workforce plan: create, submit, separation of duties, approve --" -ForegroundColor Cyan
$yesterday = (Get-Date).AddDays(-1).ToString("yyyy-MM-dd")
$plan = Call $hr POST "/workforce-plans" @{ name = "SMOKE plan"; planningPeriodStart = "2027-01-01"; planningPeriodEnd = "2027-12-31"; baselineDate = $yesterday; targetHeadcount = 25 } 201,200
if ($plan.id) {
  Call $hr PATCH "/workforce-plans/$($plan.id)" @{ targetHeadcount = 26 } 200 "Edit the draft plan" | Out-Null
  Call $hr POST "/workforce-plans/$($plan.id)/submit" $null 200,201 | Out-Null
  Call $hr POST "/workforce-plans/$($plan.id)/approve" @{ reason = "self approve" } 403 "HR cannot approve (executive-only)" | Out-Null
  Call $exec POST "/workforce-plans/$($plan.id)/approve" @{ reason = "SMOKE approved" } 200,201 "Independent executive approves" | Out-Null
  Call $exec GET "/workforce-plans/$($plan.id)/trace" $null 200 | Out-Null
  Call $hr POST "/workforce-plans/$($plan.id)/archive" @{ reason = "SMOKE cleanup" } 200,201 | Out-Null
}

Write-Host "`n-- Attendance and shifts --" -ForegroundColor Cyan
Call $hr POST "/attendance/shifts" @{ name = "SMOKE shift $(Get-Date -Format HHmmss)"; start = "09:30"; end = "18:00"; graceMinutes = 10 } 201,200 | Out-Null
Call $hr GET "/attendance/today" $null 200 | Out-Null

Write-Host "`n-- Session --" -ForegroundColor Cyan
Call $hr POST "/auth/logout" $null 200,201,204 | Out-Null
Call $hr GET "/auth/me" $null 401 "Session is gone after logout" | Out-Null

Write-Host ("`nDone. {0} check(s) failed." -f $script:fail) -ForegroundColor $(if ($script:fail) { "Red" } else { "Green" })
if ($script:fail) { exit 1 }
