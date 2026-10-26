param(
  [string]$ApiBase = 'http://localhost:4000/api/v1',
  [string]$Organization = 'northstar-labs',
  [string]$Password = $env:CITISPHERE_UAT_PASSWORD,
  [switch]$Detailed
)

$ErrorActionPreference = 'Stop'
if (-not $Password) { throw 'Set CITISPHERE_UAT_PASSWORD to the password for the dedicated UAT accounts.' }

$accounts = @(
  @{ Role = 'Employee'; Email = 'olivia@northstar.local'; Routes = @(
    '/auth/me', '/auth/sessions', '/auth/mfa', '/dashboard', '/dashboard/work-items', '/people', '/profile/me',
    '/attendance', '/attendance/today', '/leave/balances', '/leave/policies', '/leave/holidays', '/leave/requests',
    '/notifications', '/documents', '/payroll/me', '/talent/goals', '/talent/reviews', '/talent/courses',
    '/service-requests', '/policies', '/benefits', '/hr-operations/assets', '/hr-operations/expenses', '/subscriptions/current', '/organization/branding'
  ); DeniedRoutes = @('/audit', '/email-delivery/summary', '/payroll/runs', '/invitations', '/invitations/users/access') },
  @{ Role = 'HR'; Email = 'maya@northstar.local'; Routes = @(
    '/auth/me', '/auth/sessions', '/auth/mfa', '/dashboard', '/dashboard/work-items', '/people', '/invitations', '/invitations/users/access',
    '/profile/me', '/attendance', '/attendance/today', '/attendance/team',
    '/leave/balances', '/leave/policies', '/leave/holidays', '/leave/requests', '/notifications', '/documents',
    '/organization/settings', '/organization/branding', '/organization/departments', '/organization/locations', '/organization/teams',
    '/recruitment/jobs', '/recruitment/applications', '/lifecycle/plans', '/lifecycle/templates',
    '/payroll/runs', '/talent/goals', '/talent/reviews', '/talent/courses', '/service-requests', '/policies',
    '/engagement/pulses', '/benefits', '/hr-operations/assets', '/hr-operations/expenses', '/insights/summary', '/email-delivery/summary', '/audit', '/subscriptions/current'
  ); DeniedRoutes = @() },
  @{ Role = 'Executive'; Email = 'aaron@northstar.local'; Routes = @(
    '/auth/me', '/auth/sessions', '/auth/mfa', '/dashboard', '/dashboard/work-items', '/people', '/profile/me',
    '/attendance', '/attendance/today', '/attendance/team',
    '/leave/balances', '/leave/policies', '/leave/holidays', '/leave/requests', '/notifications', '/documents',
    '/organization/settings', '/organization/branding', '/organization/departments', '/organization/locations', '/organization/teams',
    '/talent/goals', '/talent/reviews', '/talent/courses', '/service-requests',
    '/engagement/pulses', '/benefits', '/hr-operations/assets', '/hr-operations/expenses', '/insights/summary', '/subscriptions/current'
  ); DeniedRoutes = @('/invitations', '/invitations/users/access', '/email-delivery/summary') }
)

$results = [System.Collections.Generic.List[object]]::new()
foreach ($account in $accounts) {
  $loginBody = @{ organizationSlug = $Organization; email = $account.Email; password = $Password } | ConvertTo-Json
  $login = Invoke-RestMethod "$ApiBase/auth/login" -Method Post -ContentType 'application/json' -Body $loginBody -SessionVariable session
  if ($login.mfaRequired) { throw "$($account.Role) UAT account requires MFA. Use dedicated UAT accounts without MFA for this automated smoke run." }
  foreach ($route in $account.Routes) {
    $started = Get-Date
    try {
      Invoke-RestMethod "$ApiBase$route" -Method Get -WebSession $session | Out-Null
      $results.Add([pscustomobject]@{ Role = $account.Role; Route = $route; Result = 'PASS'; Milliseconds = [math]::Round(((Get-Date) - $started).TotalMilliseconds) })
    } catch {
      $results.Add([pscustomobject]@{ Role = $account.Role; Route = $route; Result = 'FAIL'; Milliseconds = [math]::Round(((Get-Date) - $started).TotalMilliseconds) })
      throw "$($account.Role) acceptance check failed for $route`: $($_.Exception.Message)"
    }
  }
  foreach ($route in $account.DeniedRoutes) {
    $started = Get-Date
    $statusCode = 200
    try {
      Invoke-WebRequest "$ApiBase$route" -Method Get -WebSession $session -ErrorAction Stop | Out-Null
    } catch {
      if ($null -ne $_.Exception.Response) {
        $statusCode = [int]$_.Exception.Response.StatusCode
      } else {
        throw
      }
    }
    if ($statusCode -ne 403) {
      $results.Add([pscustomobject]@{ Role = $account.Role; Route = "$route (deny)"; Result = 'FAIL'; Milliseconds = [math]::Round(((Get-Date) - $started).TotalMilliseconds) })
      throw "$($account.Role) deny check for $route returned $statusCode instead of 403"
    }
    $results.Add([pscustomobject]@{ Role = $account.Role; Route = "$route (deny)"; Result = 'PASS'; Milliseconds = [math]::Round(((Get-Date) - $started).TotalMilliseconds) })
  }
}

if ($Detailed) { $results | Format-Table -AutoSize }
Write-Host "Role acceptance smoke test passed: $($results.Count) guarded routes verified across Employee, HR and Executive scopes."
