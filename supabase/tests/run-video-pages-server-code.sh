#!/usr/bin/env bash
# Builds the same throwaway database as run-video-pages-assertions.sh and runs the REAL server functions against it
# (scripts/e2e-video-pages/pg-server-code.cjs). Never touches a real project. Needs a local Postgres 16 and psql on PATH.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="svvpc_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB" >/dev/null 2>&1' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/00_shim_local_postgres.sql >/dev/null
for m in 20261112000000_landing_pages 20261113120000_create_landing_pages 20261210000000_landing_page_publish 20261210100000_landing_page_drafts \
         20261210130000_landing_page_slug_reserved_studios 20261226000000_landing_page_library 20261210000100_personalization_business_profiles; do
  PGOPTIONS="-c client_min_messages=warning" psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "supabase/migrations/$m.sql" >/dev/null
done
PGDATABASE="$DB" node scripts/e2e-video-pages/pg-server-code.cjs
