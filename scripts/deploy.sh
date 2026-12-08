#!/usr/bin/env bash
# Earthy Stays — one-command deploy.
#
# PREFER scripts/deploy-fast.sh INSTEAD, run from your local machine.
# This script builds ON THE VPS, which only has ~1GB RAM — running a
# build there while the live site serves traffic causes heavy swapping
# and the live process stalling/504ing or getting OOM-killed (reproduced
# repeatedly 2026-12-08). deploy-fast.sh builds locally and ships only
# the finished output, so the VPS never has to build anything. Keep this
# script only as a fallback for when no machine with a local clone + a
# working build is available.
#
# Run on the VPS from /var/www/earthystays:
#   ./scripts/deploy.sh
#
# What it does:
#   1. Pulls the latest code
#   2. Installs only NEW dependencies (skips if package.json unchanged)
#   3. Builds the production bundle
#   4. Restarts the PM2 process (zero-downtime reload)
#
# Data (data/*.json) and uploads (public/uploads/*) are NEVER touched —
# they're gitignored and live only on the VPS.

set -euo pipefail

echo "→ Pulling latest code..."
git pull --ff-only

# Only run npm install if package.json or package-lock.json changed.
if git diff --quiet HEAD@{1} HEAD -- package.json package-lock.json; then
  echo "→ Dependencies unchanged, skipping npm install"
else
  echo "→ package.json changed — installing dependencies..."
  npm install --omit=dev
fi

echo "→ Building production bundle..."
# This VPS has ~1GB RAM. Node's default heap sizing is based on physical
# memory and undersizes itself on a box this small, so `next build` can hit
# "JavaScript heap out of memory" mid-build even though several GB of swap
# are free. Force a larger heap so it builds against swap instead of
# crashing (reproduced + fixed 2026-12-08).
NODE_OPTIONS="--max-old-space-size=2048" npm run build

echo "→ Reloading PM2 (zero downtime)..."
pm2 reload earthystays --update-env

echo "✓ Deploy complete."
