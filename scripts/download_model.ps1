param(
  [Parameter(Mandatory=$false)] [string]$ModelUrl,
  [Parameter(Mandatory=$false)] [string]$OutName
)

if (-not (Test-Path './models')) { New-Item -ItemType Directory -Path './models' | Out-Null }

if (-not $ModelUrl) {
  Write-Host "No model URL provided. You MUST provide a direct URL to a GGML/quantized model binary or a container-friendly model archive."
  Write-Host "Usage: .\download_model.ps1 -ModelUrl <url> [-OutName <filename>]"
  exit 1
}

if (-not $OutName) {
  $uri = [System.Uri]$ModelUrl
  $OutName = [System.IO.Path]::GetFileName($uri.LocalPath)
}

$outPath = Join-Path -Path (Resolve-Path './models').Path -ChildPath $OutName

Write-Host "Downloading model from: $ModelUrl"
Write-Host "Saving to: $outPath"

try {
  Invoke-WebRequest -Uri $ModelUrl -OutFile $outPath -UseBasicParsing -TimeoutSec 0
  Write-Host "Download complete."
} catch {
  Write-Error "Failed to download model: $_"
  exit 2
}

Write-Host "Model saved. Ensure the Docker Compose 'COMMANDLINE_ARGS' or local server points to the model name/directory as required."
