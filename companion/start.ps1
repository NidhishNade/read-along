# Start the Read Along voice companion (Windows). Creates a venv on first run.
# Kokoro needs Python 3.10-3.12, so prefer the "py" launcher's 3.12/3.11/3.10 over plain "python".
Set-Location $PSScriptRoot
if (-not (Test-Path .venv)) {
  $made = $false
  foreach ($v in "3.12", "3.11", "3.10") {
    if (Get-Command py -ErrorAction SilentlyContinue) {
      py "-$v" -m venv .venv 2>$null
      if (Test-Path .venv\Scripts\python.exe) { $made = $true; break }
    }
  }
  if (-not $made) {
    Write-Host "Python 3.10-3.12 not found via 'py'. Trying 'python' (must be 3.10-3.12)..."
    python -m venv .venv
  }
  .\.venv\Scripts\pip install -r requirements.txt
}
.\.venv\Scripts\python server.py @args
