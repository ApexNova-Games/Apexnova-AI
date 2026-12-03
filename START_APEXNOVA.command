#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "============================================================"
echo "  APEXNOVA AI — Intelligence Beyond Limits"
echo "  Starting your local full-stack AI server..."
echo "============================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed yet."
  echo "Please install Node.js 20+ from https://nodejs.org and re-run this file."
  read -r -p "Press Enter to exit..."
  exit 1
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp ".env.example" ".env"
  echo "[NOTE] Created .env from .env.example."
  echo "You can add GEMINI_API_KEY in .env OR paste your own free key inside Settings -> API Keys."
  echo ""
fi

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies for the first time..."
  npm install --no-audit --no-fund
fi

echo ""
echo "Opening http://localhost:3000 in your browser..."
(sleep 2 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null || true)) &
npm run dev
