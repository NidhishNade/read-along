# Start the Read Along voice companion (Windows). Creates a venv on first run.
Set-Location $PSScriptRoot
if (-not (Test-Path .venv)) { python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt }
.\.venv\Scripts\python server.py @args
