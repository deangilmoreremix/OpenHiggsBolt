#!/usr/bin/env bash
# Build the studio into a scratch dir for the browser checks (stand-in Supabase url so the rpc calls can be answered in the browser).
cd "$(dirname "$0")/../.." || exit 1
OUT="${OV_BUILD:-/tmp/claude-0/s/071577131382/scratchpad/ovbuild}"
VITE_SUPABASE_URL=https://sb.standin.test VITE_SUPABASE_ANON_KEY=standin npx vite build -c apps/video-outreach/vite.config.mjs --outDir "$OUT" --emptyOutDir > "$OUT.log" 2>&1
tail -1 "$OUT.log" | cut -c1-120
