#!/bin/sh
# Restores the database from the backup replica if the volume is empty, then runs the
# app under Litestream so every write is replicated. Without backup config, runs the app directly.
set -eu
DB="${DATABASE_FILE:-${DATA_DIR:-/data}/app.db}"
export DATABASE_FILE="$DB"

if [ -n "${LITESTREAM_BUCKET:-}" ]; then
  litestream restore -config /etc/litestream.yml -if-db-not-exists -if-replica-exists "$DB"
  exec litestream replicate -config /etc/litestream.yml -exec "node dist/main.js"
fi
echo "LITESTREAM_BUCKET not set: running without backups" >&2
exec node dist/main.js
