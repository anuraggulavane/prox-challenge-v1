#!/usr/bin/env bash
# Starts both the backend (FastAPI) and frontend (Vite) in one terminal.
# Usage: ./start.sh

set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo ""
echo "  Vulcan OmniPro 220 — AI Assistant"
echo "  ─────────────────────────────────"
echo ""

# Check .env
if [ ! -f "$ROOT/.env" ]; then
  echo "  ERROR: .env not found. Run: cp .env.example .env  and add your ANTHROPIC_API_KEY."
  exit 1
fi

# Check ANTHROPIC_API_KEY is set (non-empty)
source "$ROOT/.env"
if [ -z "$ANTHROPIC_API_KEY" ] || [ "$ANTHROPIC_API_KEY" = "your_anthropic_api_key_here" ]; then
  echo "  ERROR: ANTHROPIC_API_KEY is not set in .env"
  exit 1
fi

# Install Python deps if venv doesn't exist
if [ ! -d "$ROOT/backend/.venv" ]; then
  echo "  Setting up Python environment..."
  python3 -m venv "$ROOT/backend/.venv"
  "$ROOT/backend/.venv/bin/pip" install -r "$ROOT/backend/requirements.txt" -q
  echo "  Python deps installed."
fi

# Install Node deps if needed
if [ ! -d "$ROOT/frontend/node_modules" ]; then
  echo "  Installing frontend dependencies..."
  cd "$ROOT/frontend" && npm install --silent
  echo "  Node deps installed."
fi

echo "  Starting backend on http://localhost:8000"
echo "  Starting frontend on http://localhost:5173"
echo ""
echo "  Open: http://localhost:5173"
echo ""

# Start backend in background
cd "$ROOT/backend"
"$ROOT/backend/.venv/bin/uvicorn" main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

# Start frontend in foreground
cd "$ROOT/frontend"
npm run dev

# On Ctrl+C, kill the backend too
kill $BACKEND_PID 2>/dev/null
