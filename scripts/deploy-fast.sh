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
#   1. On the VPS: git pull (keeps the source tree in sync for reference,
#      and lands any newly-tracked files under public/ *before* the rsync
#      below touches that directory — see note at that step), npm install
#      only if package.json/lock changed.
#   2. Pulls the VPS's real .env.local / .env.production down so the local
#      build bakes in the correct NEXT_PUBLIC_* values (not your own dev
#      env) — then restores your local env files afterward.
#   3. Builds locally.
#   4. rsyncs .next/ (full mirror, stale chunks removed) and public/
#      (excluding public/uploads — live user data that only exists on the
#      VPS) to the server. This must run AFTER the git pull above: a
#      commit that adds a new file under public/ (e.g. public/sw.js)
#      would otherwise land on the VPS as an untracked file via rsync
#      first, then make the next deploy's git pull fail with "untracked
#      working tree files would be overwritten by merge" (reproduced
#      2027-01-02) — pulling first means git creates the file as tracked,
#      so rsync is just updating bytes in an already-tracked path.
#   5. On the VPS: a zero-downtime pm2 reload. No build runs there.
#   6. Health-checks the reload: polls `pm2` status + a local curl on the
#      VPS until earthystays is "online" and actually answering HTTP
#      requests. `pm2 reload` can fail quietly (reproduced 2027-01-02: a
#      stale-pid conflict left the process dead while the command still
#      printed success) — this step makes that loud and fails the deploy
#      instead of reporting "complete" for a site that's actually down.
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

echo "→ Syncing the VPS's source tree + dependencies (no build runs there)..."
ssh "$REMOTE_HOST" "cd '$REMOTE_DIR' && \
  echo '  pulling source...' && git pull --ff-only && \
  if git diff --quiet HEAD@{1} HEAD -- package.json package-lock.json; then \
    echo '  dependencies unchanged, skipping npm install'; \
  else \
    echo '  package.json changed — installing dependencies...'; \
    npm install --omit=dev; \
  fi"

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

echo "→ Reloading the VPS process..."
ssh "$REMOTE_HOST" "cd '$REMOTE_DIR' && \
  echo '  reloading PM2 (zero downtime)...' && \
  pm2 reload earthystays --update-env && \
  echo '  waiting for earthystays to come back healthy...' && \
  ok=0 && \
  for i in \$(seq 1 20); do \
    status=\$(pm2 jlist | jq -r '.[] | select(.name==\"earthystays\") | .pm2_env.status'); \
    if [ \"\$status\" = 'online' ] && curl -sf -o /dev/null http://localhost:3000/; then \
      ok=1; break; \
    fi; \
    sleep 1; \
  done && \
  if [ \"\$ok\" != 1 ]; then \
    echo '✗ Health check failed — earthystays is not responding after reload.' >&2; \
    echo '  pm2 status:' >&2; pm2 jlist | jq -r '.[] | select(.name==\"earthystays\") | \"  status=\" + .pm2_env.status + \" restarts=\" + (.pm2_env.restart_time | tostring)' >&2; \
    echo '  recent error log:' >&2; pm2 logs earthystays --err --lines 20 --nostream >&2; \
    exit 1; \
  fi && \
  echo '  ✓ earthystays is online and answering http://localhost:3000/'"

echo "✓ Deploy complete — built locally, VPS reloaded and health-checked."
