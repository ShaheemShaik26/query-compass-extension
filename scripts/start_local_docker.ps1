param(
  [string]$composeFile = './docker-compose.yml'
)

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Error 'Docker is not installed or not in PATH. Please install Docker Desktop.'
  exit 1
}

Write-Host 'Starting local text-generation-webui via Docker Compose...'
docker compose -f $composeFile up -d

Write-Host 'Waiting for service to start (attempts to contact http://127.0.0.1:5000).'
for ($i=0; $i -lt 20; $i++) {
  try {
    $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5000' -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 400) {
      Write-Host 'Local server appears to be running at http://127.0.0.1:5000'
      exit 0
    }
  } catch {
    Start-Sleep -Seconds 2
  }
}

Write-Warning 'Service did not respond within the expected time. Check container logs: docker compose logs -f'
exit 1
