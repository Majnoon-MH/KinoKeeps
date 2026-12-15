#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
command -v npm >/dev/null 2>&1 || { echo "Node.js and npm are required."; exit 1; }
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund
fi
npm run build:web
python3 -m http.server 8000
