#!/usr/bin/env sh
# Start the Read Along voice companion (macOS/Linux). Creates a venv on first run.
# Kokoro needs Python 3.10-3.12, so pick the newest of those that is installed.
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  PY=""
  for v in python3.12 python3.11 python3.10; do command -v "$v" >/dev/null 2>&1 && { PY="$v"; break; }; done
  [ -n "$PY" ] || { echo "Please install Python 3.10, 3.11 or 3.12 (Kokoro does not support 3.13+ yet)."; exit 1; }
  "$PY" -m venv .venv || exit 1
  # Linux: CPU-only torch avoids a multi-GB CUDA download (macOS wheels are already small).
  [ "$(uname)" = "Linux" ] && .venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cpu
  .venv/bin/pip install -r requirements.txt || exit 1
fi
exec .venv/bin/python server.py "$@"
