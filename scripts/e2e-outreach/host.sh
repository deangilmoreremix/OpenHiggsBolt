#!/usr/bin/env bash
# Video Outreach against the REAL host: the built studio bundle in the real VideoOutreachFrame, with the real Video Pages window (Puck) and the real
# Personalization window. STAND-INS: Supabase (fake REST server), the signed-in user and the purchase (see host-harness.tsx), the media.
#   OV_BUILD=<dir with the built bundle>  bash scripts/e2e-outreach/host.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
OV_BUILD=${OV_BUILD:?set OV_BUILD to the built studio bundle (scripts/e2e-outreach/build.sh)}
PORT=${PORT:-3112}; VP=scripts/e2e-video-pages
node "$VP/seed.mjs"
SEED="$PWD/$VP/seed.json" node "$VP/fake-supabase.cjs" & FAKE=$!
mkdir -p app/harness-e2e-outreach public/video-outreach-app
cp scripts/e2e-outreach/host-harness.tsx app/harness-e2e-outreach/page.tsx
cp -r "$OV_BUILD"/. public/video-outreach-app/
cleanup() { kill "$FAKE" "${NEXT:-0}" 2>/dev/null || true; rm -rf app/harness-e2e-outreach public/video-outreach-app; }
trap cleanup EXIT
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_$(printf 'example.clerk.accounts.dev$' | base64)" CLERK_SECRET_KEY=sk_test_dummy \
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 SUPABASE_URL=http://127.0.0.1:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=fake SUPABASE_SERVICE_ROLE_KEY=fake \
  npx next dev --port "$PORT" --turbopack > scripts/e2e-outreach/next-host.log 2>&1 & NEXT=$!
for i in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 2; done
curl -s -o /dev/null --max-time 170 "http://127.0.0.1:$PORT/harness-e2e-outreach" || true   # warm the first compile
BASE="http://127.0.0.1:$PORT" node scripts/e2e-outreach/host.cjs
