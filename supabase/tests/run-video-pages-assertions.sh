#!/usr/bin/env bash
# Builds a throwaway local Postgres database from the Video Pages migrations (no Supabase CLI / Docker), applies each of them TWICE
# (they must be idempotent) and runs 58_video_pages_owner_data_assertions.sql against it. Never touches a real project.
# Usage: PGHOST=<socket dir or host> PGPORT=<port> PGUSER=postgres supabase/tests/run-video-pages-assertions.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="svvp_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB" >/dev/null 2>&1' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/00_shim_local_postgres.sql >/dev/null
for m in 20261112000000_landing_pages 20261113120000_create_landing_pages 20261210000000_landing_page_publish 20261210100000_landing_page_drafts \
         20261210130000_landing_page_slug_reserved_studios 20261226000000_landing_page_library 20261210000100_personalization_business_profiles; do
  for pass in 1 2; do PGOPTIONS="-c client_min_messages=warning" psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "supabase/migrations/$m.sql" >/dev/null; done
done
echo "migrations applied twice without error"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/58_video_pages_owner_data_assertions.sql 2>&1 | sed -n 's/^psql:.*NOTICE:  //p;/ALL VIDEO PAGES/p;/ERROR/p'
