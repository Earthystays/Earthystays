#!/usr/bin/env bash
# Earthy Stays — low-memory-safe deploy. Run from your LOCAL machine
# (not on the VPS):
#
#   ./scripts/deploy-fast.sh
#
# Why this exists: the VPS has ~1GB RAM. Running `next build` there while
# the live site is also serving traffic (scripts/deploy.sh's approach)
# pushes it into heavy swapping and the live process stalls/504s or gets
# OOM-killed mid-build (reproduced repeatedly 2026-12-08). This script
# builds on YOUR machine instead — which has RAM to spare — and ships only
# the finished .next/ output + public/ assets to the VPS. The VPS never
# runs a build; it only reloads PM2 against pre-built files.
#
# What it does:
#   1. Pulls the VPS's real .env.local / .env.production down so the local
#      build bakes in the correct NEXT_PUBLIC_* values (not your own dev
#      env) — then restores your local env files afterward.
#   2. Builds locally.
#   3. rsyncs .next/ (full mirror, stale chunks removed) and public/
#      (excluding public/uploads — live user data that only exists on the
#      VPS) to the server.
#   4. On the VPS: git pull (keeps the source tree in sync for reference),
#      npm install only if package.json/lock changed, then a zero-downtime
#      pm2 reload. No build runs there.
#
# Data (data/*.json) and uploads (public/uploads/*) are never touched.

set -euo pipefail

REMOTE_HOST="earthystays-vps"
REMOTE_DIR="/var/www/earthystays"
LOCAL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$LOCAL_DIR"

echo "→ Checking for local uncommitted changes..."
if [[ -n "$(git status --porcelain)" ]]; then
  echo "✗ You have uncommitted changes. Commit or stash them first — this" >&2
  echo "  script builds whatever is in your working tree, and the VPS git" >&2
  echo "  pull step expects a clean, pushed history to match it." >&2
  exit 1
fi

echo "→ Pushing local commits (if any)..."
git push origin main

ENV_BACKUP_DIR="$(mktemp -d)"
cleanup() {
  echo "→ Restoring your local .env files..."
  if [[ -f "$ENV_BACKUP_DIR/.env.local" ]]; then
    cp "$ENV_BACKUP_DIR/.env.local" .env.local
  fi
  if [[ -f "$ENV_BACKUP_DIR/.env.production" ]]; then
    cp "$ENV_BACKUP_DIR/.env.production" .env.production
  elif [[ -f .env.production ]]; then
    rm -f .env.production
  fi
  rm -rf "$ENV_BACKUP_DIR"
}
trap cleanup EXIT

[[ -f .env.local ]] && cp .env.local "$ENV_BACKUP_DIR/.env.local"
[[ -f .env.production ]] && cp .env.production "$ENV_BACKUP_DIR/.env.production"

echo "→ Pulling production env files from the VPS (for correct build-time NEXT_PUBLIC_* values)..."
scp "${REMOTE_HOST}:${REMOTE_DIR}/.env.local" .env.local
scp "${REMOTE_HOST}:${REMOTE_DIR}/.env.production" .env.production 2>/dev/null || true

echo "→ Building locally..."
npm run build

echo "→ Syncing .next/ to the VPS..."
rsync -az --delete .next/ "${REMOTE_HOST}:${REMOTE_DIR}/.next/"

echo "→ Syncing public/ to the VPS (excluding uploads — live data stays put)..."
rsync -az --exclude "uploads/" public/ "${REMOTE_HOST}:${REMOTE_DIR}/public/"

echo "→ Syncing the VPS's source tree + dependencies (no build runs there)..."
ssh "$REMOTE_HOST" "cd '$REMOTE_DIR' && \
  echo '  pulling source...' && git pull --ff-only && \
  if git diff --quiet HEAD@{1} HEAD -- package.json package-lock.json; then \
    echo '  dependencies unchanged, skipping npm install'; \
  else \
    echo '  package.json changed — installing dependencies...'; \
    npm install --omit=dev; \
  fi && \
  echo '  reloading PM2 (zero downtime)...' && \
  pm2 reload earthystays --update-env"

echo "✓ Deploy complete — built locally, VPS only reloaded."
