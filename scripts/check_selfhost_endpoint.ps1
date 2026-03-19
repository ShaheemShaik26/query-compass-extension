$url = $args[0]
if (-not $url) {
  Write-Host "Usage: .\check_selfhost_endpoint.ps1 <SELFHOST_API_URL>"
  exit 1
}

$prompt = "You are a test assistant. Return a short JSON object: { \"test\": [\"ok\"] }"
try {
  $body = @{ prompt = $prompt } | ConvertTo-Json
  $resp = Invoke-RestMethod -Uri $url -Method Post -Body $body -ContentType 'application/json' -TimeoutSec 30
  Write-Host "Response:`n" ($resp | ConvertTo-Json -Depth 5)
} catch {
  Write-Host "Request failed:`n" $_.Exception.Message
}
