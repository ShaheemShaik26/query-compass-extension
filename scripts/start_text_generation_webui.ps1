# Example helper script to clone and start text-generation-webui on Windows.
# This script is a convenience guide — follow the upstream project's README for model downloads and exact commands.

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Write-Host 'Git not found in PATH. Install Git first.'; exit 1 }
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { Write-Host 'Python not found in PATH. Install Python 3.10+ first.'; exit 1 }

$repo = 'https://github.com/oobabooga/text-generation-webui.git'
if (-not (Test-Path '.\text-generation-webui')) {
  git clone $repo text-generation-webui
}
cd .\text-generation-webui

if (-not (Test-Path '.\venv')) {
  python -m venv venv
}
. .\venv\Scripts\Activate.ps1

Write-Host 'Installing Python requirements (may take a while)...'
pip install -r requirements.txt

Write-Host "Follow the project's README to download GGML model files into the 'models' folder."
Write-Host "Start the server per upstream docs, e.g.: python server.py --model models/<your-model>"

Write-Host "Once running, set SELFHOST_API_URL in config.js to the server endpoint (e.g. http://127.0.0.1:5000/generate)"
