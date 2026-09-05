param(
  [string]$ApiBase = 'http://localhost:4000/api/v1',
  [string]$Organization = 'northstar-labs',
  [string]$Password = $env:CITISPHERE_UAT_PASSWORD
)

$ErrorActionPreference = 'Stop'
if (-not $Password) { throw 'Set CITISPHERE_UAT_PASSWORD to the password for the dedicated UAT accounts.' }

$accounts = @(
  @{ Role = 'Employee'; Email = 'olivia@northstar.local'; Routes = @('/auth/me', '/dashboard', '/profile/me', '/attendance/today', '/leave/balances', '/notifications') },
  @{ Role = 'HR'; Email = 'maya@northstar.local'; Routes = @('/auth/me', '/dashboard', '/people', '/invitations', '/leave/requests', '/email-delivery/summary', '/insights/summary', '/audit') },
  @{ Role = 'Executive'; Email = 'aaron@northstar.local'; Routes = @('/auth/me', '/dashboard', '/people', '/people/departments', '/insights/summary') }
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
}

$results | Format-Table -AutoSize
Write-Host "Role acceptance smoke test passed: $($results.Count) guarded routes verified across Employee, HR and Executive scopes."
