# Frees ports left busy by an earlier CitiSphere run. It only ever stops Node and Java. Anything else
# (Docker publishing another project's container, for example) is reported and left running.
param([Parameter(Mandatory)][int[]]$Ports)

$owners = foreach ($port in $Ports) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
    $process = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue
    if ($process) { [pscustomobject]@{ Port = $port; Id = $process.Id; Name = $process.ProcessName } }
  }
}

$others = @($owners | Where-Object Name -notin 'node', 'java')
if ($others.Count) {
  foreach ($other in $others) {
    Write-Host "Port $($other.Port) is used by $($other.Name) (process $($other.Id)). Not stopping it." -ForegroundColor Red
  }
  if ($others.Name -like '*docker*') { Write-Host "Find the container with 'docker ps', then 'docker stop <name>'." -ForegroundColor Yellow }
  exit 1
}
$owners | Select-Object -ExpandProperty Id -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
exit 0
