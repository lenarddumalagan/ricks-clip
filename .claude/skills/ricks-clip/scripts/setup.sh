#!/usr/bin/env bash
# One-time setup: installs three.js + caption font into engine/, checks ffmpeg and Playwright.
set -e
DIR="$(cd "$(dirname "$0")/../engine" && pwd)"
command -v ffmpeg >/dev/null || { echo "ffmpeg missing: install it (apt-get install -y ffmpeg / brew install ffmpeg)"; exit 1; }
command -v node >/dev/null || { echo "node missing: install Node 18+"; exit 1; }
cd "$DIR"
[ -d node_modules/three ] || npm install --no-audit --no-fund
if ! node -e "require('playwright')" 2>/dev/null; then
  echo "Playwright not found: installing locally"
  npm install --no-audit --no-fund playwright && npx playwright install chromium
fi
python3 -c "import PIL" 2>/dev/null || pip install pillow
echo "ricks-clip engine ready: $DIR"
