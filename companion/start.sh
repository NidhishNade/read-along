#!/usr/bin/env sh
# Start the Read Along voice companion (macOS/Linux). Creates a venv on first run.
cd "$(dirname "$0")"
[ -d .venv ] || { python3 -m venv .venv && .venv/bin/pip install -r requirements.txt; }
exec .venv/bin/python server.py "$@"
