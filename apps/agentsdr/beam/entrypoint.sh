#!/usr/bin/env bash
# Boots PostgreSQL 16 and AgentSDR inside one Beam Pod. Data lives on the durable disk (DATA, default /data).
# Required secrets (Beam secrets, see docs/AGENTSDR_DEPLOYMENT.md): BETTER_AUTH_SECRET INTEGRATION_CREDENTIALS_KEY UNSUBSCRIBE_SECRET APP_URL
# SMARTAGENTSDR_SSO_SECRET (>= 32 chars, same value as the SmartVideo servers) SMARTAGENTSDR_OPERATOR_EMAILS (comma separated)
# BACKUP_ENCRYPTION_KEY (>= 32 chars, encrypts PostgreSQL dumps before off-disk upload)
# SUPABASE_BACKUP_UPLOAD_TOKEN (narrow-scoped token for the Supabase Edge Function that receives backups)
# Run exactly ONE instance: the scheduled jobs run inside the app process.
set -euo pipefail
DATA="${DATA:-/data}"; PGBIN=/usr/lib/postgresql/16/bin; PGPORT=15432; export DATA
for v in BETTER_AUTH_SECRET INTEGRATION_CREDENTIALS_KEY UNSUBSCRIBE_SECRET APP_URL SMARTAGENTSDR_SSO_SECRET SMARTAGENTSDR_OPERATOR_EMAILS BACKUP_ENCRYPTION_KEY SUPABASE_BACKUP_UPLOAD_TOKEN; do
  [ -n "${!v:-}" ] || { echo "agentsdr: missing required secret $v" >&2; exit 1; }
done
[ "${#SMARTAGENTSDR_SSO_SECRET}" -ge 32 ] || { echo "agentsdr: SMARTAGENTSDR_SSO_SECRET must be at least 32 characters" >&2; exit 1; }
case "${BETTER_AUTH_SECRET}${INTEGRATION_CREDENTIALS_KEY}${UNSUBSCRIBE_SECRET}" in *changeme*|*CHANGEME*) echo "agentsdr: a secret still holds a placeholder" >&2; exit 1;; esac

# SUPABASE_BACKUP_UPLOAD_URL is a pod env var (not a Beam secret): it is the Edge Function endpoint,
# shared by the whole workspace but not a credential. Override at deploy time if the Edge Function URL changes.
SUPABASE_BACKUP_UPLOAD_URL="${SUPABASE_BACKUP_UPLOAD_URL:-https://bzxohkrxcwodllketcpz.functions.supabase.co/smartagentsdr-backup-upload}"

mkdir -p "$DATA/pg"; chown -R postgres:postgres "$DATA/pg"; chmod 700 "$DATA/pg"
as_pg() { runuser -u postgres -- "$@"; }
# Backups: a compressed plain-SQL dump on the durable disk, newest 36 kept, plus an encrypted copy uploaded
# off-disk to Supabase Storage (private bucket smartagentsdr-go-db-backups). The pod scales to zero after idle
# time, and Beam stops it WITHOUT a clean shutdown (no signal reaches this script: measured on a real deployment),
# so there is no "back up when stopping". Instead: a dump at start, then every 2 hours while awake, each only if
# the newest is older than 2 hours. Postgres recovers by itself from the unclean stop (under a second), so the data
# is safe; the dumps are for disasters. The durable disk is Beam's only copy of the live database — encrypted
# copies are uploaded off-disk so a disk loss does not mean data loss.
#
# Encryption: AES-256-CBC with PBKDF2, key from BACKUP_ENCRYPTION_KEY (a Beam secret, never logged).
# Integrity: SHA-256 of the encrypted file recorded alongside it.
# Upload: curl POST to the Supabase Edge Function smartagentsdr-backup-upload with Bearer token auth.
# Retry: up to 3 attempts with bounded backoff (5s, 10s). Local encrypted copy is never deleted on upload failure.
backup() {
  mkdir -p "$DATA/backups"
  local ts; ts=$(date -u +%Y%m%d-%H%M%S)
  local plain="$DATA/backups/agentsdr-${ts}.sql.gz"
  local enc="$DATA/backups/agentsdr-${ts}.sql.gz.enc"
  local chk="$DATA/backups/agentsdr-${ts}.sha256"
  local keyfile; keyfile=$(mktemp); chmod 600 "$keyfile"
  printf '%s' "$BACKUP_ENCRYPTION_KEY" > "$keyfile"

  # 1. Consistent compressed plain-SQL dump (pg_dump output format is plain SQL by default).
  pg_dump "$DATABASE_URL" | gzip > "$plain" || { rm -f "$plain" "$keyfile"; return 1; }

  # 2. Encrypt with OpenSSL AES-256-CBC + PBKDF2. Salted, so the same key produces different ciphertext each time.
  openssl enc -aes-256-cbc -salt -pbkdf2 -in "$plain" -out "$enc" -pass file:"$keyfile" || { rm -f "$plain" "$enc" "$keyfile"; return 1; }

  # 3. SHA-256 checksum of the encrypted file (integrity verification).
  sha256sum "$enc" | awk '{print $1}' > "$chk"

  # 4. Record backup metadata: timestamp, size, checksum.
  local size; size=$(stat -c%s "$enc" 2>/dev/null || echo 0)
  echo "${ts} ${size} $(cat "$chk") agentsdr-${ts}.sql.gz.enc" >> "$DATA/backups/backup.log"

  # 5. Upload encrypted backup to Supabase Storage via Edge Function (bounded retry, no recurring timer).
  local attempt=0; local max_attempts=3; local http_code; local upload_ok=false
  while [ $attempt -lt $max_attempts ]; do
    attempt=$((attempt + 1))
    http_code=$(curl -s -o /dev/null -w "%{http_code}" \
      --max-time 120 \
      -X POST "$SUPABASE_BACKUP_UPLOAD_URL" \
      -H "Authorization: Bearer $SUPABASE_BACKUP_UPLOAD_TOKEN" \
      -F "backup=@$enc" \
      -F "filename=agentsdr-${ts}.sql.gz.enc" 2>/dev/null) || http_code="000"
    if [ "$http_code" = "200" ]; then
      upload_ok=true
      break
    fi
    if [ $attempt -lt $max_attempts ]; then
      sleep $((attempt * 5))  # bounded backoff: 5s, then 10s
    fi
  done
  echo "${ts} upload=$([ "$upload_ok" = true ] && echo ok || echo failed) code=$http_code" >> "$DATA/backups/backup.log"

  # 6. Cleanup: remove plaintext dump immediately. Keep encrypted local copy even if upload failed (see constraint).
  rm -f "$plain" "$keyfile"

  # 7. Local retention: newest 36 encrypted dumps + checksums (matches existing on-disk policy).
  ls -1t "$DATA"/backups/agentsdr-*.sql.gz.enc 2>/dev/null | tail -n +37 | xargs -r rm -f || true
  ls -1t "$DATA"/backups/agentsdr-*.sha256 2>/dev/null | tail -n +37 | xargs -r rm -f || true
}
recent_backup() { [ -n "$(find "$DATA/backups" -name 'agentsdr-*.sql.gz' -mmin -120 2>/dev/null | head -n 1)" ]; }
stop() { ( recent_backup || timeout 60 bash -c "set -o pipefail; $(declare -f backup); backup" ) 2>/dev/null || true; as_pg "$PGBIN/pg_ctl" -D "$DATA/pg" -m fast stop 2>/dev/null || true; [ -z "${app:-}" ] || kill "$app" 2>/dev/null || true; }
trap 'stop; exit 0' TERM INT

if [ ! -f "$DATA/pg/PG_VERSION" ]; then
  # initdb runs as postgres and cannot open a pipe made by root (process substitution fails with "Permission denied"), so the password
  # goes through a short-lived file that only postgres can read.
  pwfile=$(mktemp); chown postgres:postgres "$pwfile"; chmod 600 "$pwfile"
  printf '%s' "${POSTGRES_PASSWORD:-$BETTER_AUTH_SECRET}" > "$pwfile"
  as_pg "$PGBIN/initdb" -D "$DATA/pg" -A scram-sha-256 --pwfile="$pwfile" >/dev/null
  rm -f "$pwfile"
fi
rm -f "$DATA/pg/postmaster.pid"
as_pg "$PGBIN/pg_ctl" -D "$DATA/pg" -o "-p $PGPORT -c listen_addresses=127.0.0.1 -k /tmp" -l "$DATA/pg/log" -w start >/dev/null
export PGPASSWORD="${POSTGRES_PASSWORD:-$BETTER_AUTH_SECRET}"
psql -h 127.0.0.1 -p $PGPORT -U postgres -tAc "select 1 from pg_database where datname='agentsdr'" | grep -q 1 \
  || psql -h 127.0.0.1 -p $PGPORT -U postgres -qc "CREATE DATABASE agentsdr"

export DATABASE_URL="postgres://postgres:${PGPASSWORD}@127.0.0.1:${PGPORT}/agentsdr" DATABASE_SSL=disable
APP_URL="${APP_URL%/}"
export BETTER_AUTH_URL="${BETTER_AUTH_URL:-$APP_URL}" NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-$APP_URL}" OPENROUTER_SITE_URL="${OPENROUTER_SITE_URL:-$APP_URL}"
cd /app
bun scripts/db/setup.ts --if-empty
# db:setup only fills an EMPTY database, and its snapshot can lag the code, so upstream's migrations run here (beam/migrations.txt). Each runs
# ONCE per database (some rewrite stage settings that customers can change afterwards). Dump first; a failed dump or migration stops the pod.
psql -v ON_ERROR_STOP=1 -qc "CREATE TABLE IF NOT EXISTS smartvideo_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())" "$DATABASE_URL"
applied=$(psql -v ON_ERROR_STOP=1 -tAc "SELECT name FROM smartvideo_migrations" "$DATABASE_URL")
pending=$(grep -v '^#' /app/beam-migrations.txt | grep . | grep -vxF "${applied:-none}" || true)
if [ -n "$pending" ]; then
  mkdir -p "$DATA/backups"
  dump="$DATA/backups/pre-migrate-$(date -u +%Y%m%d-%H%M%S).sql.gz"
  pg_dump "$DATABASE_URL" | gzip > "$dump.tmp"; mv "$dump.tmp" "$dump"
  for f in $pending; do
    bun "/app/migrations/$(basename "$f" .ts).js" || { echo "agentsdr: migration $f failed" >&2; exit 1; }
    echo "INSERT INTO smartvideo_migrations (name) VALUES (:'name')" | psql -v ON_ERROR_STOP=1 -v name="$f" -q "$DATABASE_URL"
  done
fi
# upstream's schema snapshot lags its code: apply the idempotent fixes in beam/post-setup.sql (stops the pod if one fails)
psql -v ON_ERROR_STOP=1 -q "$DATABASE_URL" -f /app/beam-post-setup.sql

# Restore: gunzip -c /data/backups/<file>.sql.gz | psql "$DATABASE_URL"
( recent_backup || backup; while true; do sleep 7200; recent_backup || backup; done ) &

bun server.js &
app=$!
wait "$app"; stop
