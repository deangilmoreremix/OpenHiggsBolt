#!/bin/sh
# [smartvideo] Beam production entrypoint: runs as root only long enough to hand the data
# directory to the unprivileged `node` user, then starts Vite preview server as `node`.
#
# Why: a Beam durable disk is mounted owned by root, so the editor (uid 1000)
# could not create its SQLite database and failed at boot with
# "SQLITE_ERROR: unable to open database file".
set -eu

DATA_DIR="${OPENCHATCUT_DATA_DIR:-/home/node/.openchatcut}"
mkdir -p "$DATA_DIR"
# Top level first (cheap), then only entries that are not already node's, so a
# large project store is not walked and rewritten on every boot.
chown node:node "$DATA_DIR"
find "$DATA_DIR" ! -user node -exec chown node:node {} + 2>/dev/null || true

exec setpriv --reuid=node --regid=node --init-groups \
  env HOME=/home/node \
  npx vite preview --config config/vite.config.ts --port 5198 --host 0.0.0.0
