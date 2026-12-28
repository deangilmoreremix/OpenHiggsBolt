#!/usr/bin/env bash
# End-to-end checks for Video Pages against the REAL Next.js routes with a stand-in Supabase REST server.
#   - public.cjs: /p/<slug> render (desktop + phone), 404s, personal link, lead form, events
#   - studio.cjs: the studio (create, edit, save, publish, CSV contacts, AI rewrite + undo, MailerLite, analytics)
# Clerk is NOT contacted (dummy keys, signed-out cookies); OpenAI/MailerLite calls are mocked in the browser.
set -euo pipefail
cd "$(dirname "$0")/../.."
HERE=scripts/e2e-video-pages
PORT=${PORT:-3111}
node "$HERE/seed.mjs"
FAKE_PORT=${FAKE_PORT:-54399}; export FAKE_PORT   # a second copy can run on other ports (PORT, FAKE_PORT)
SEED="$PWD/$HERE/seed.json" node "$HERE/fake-supabase.cjs" & FAKE=$!
mkdir -p app/harness-e2e && cp "$HERE/harness-page.tsx" app/harness-e2e/page.tsx   # dev-only page that mounts the studio without sign-in
mkdir -p app/harness-e2e-library && cp "$HERE/harness-library.tsx" app/harness-e2e-library/page.tsx   # dev-only page that mounts the saved-section/template panel with a fixed owner
mkdir -p app/harness-e2e-cue && cp "$HERE/harness-cue-editor.tsx" app/harness-e2e-cue/page.tsx   # dev-only page that mounts the real PageEditor alone (visual cue editor spec)
mkdir -p app/harness-e2e-task01 && cp "$HERE/harness-task01.tsx" app/harness-e2e-task01/page.tsx   # dev-only page: discovery panels with a fixed owner (task01 spec)
mkdir -p app/harness-e2e-task04 && cp "$HERE/harness-task04.tsx" app/harness-e2e-task04/page.tsx   # dev-only page: the real review + shared-profile store with fixed owners (task04 spec)
mkdir -p app/harness-e2e-task05 && cp "$HERE/harness-task05.tsx" app/harness-e2e-task05/page.tsx   # dev-only page: the real Create-from-website picker with a fixed owner (task05 spec)
for n in editor publish analytics drafts reply-review tooltips profile-account; do mkdir -p "app/harness-e2e-$n" && cp "$HERE/harness-$n.tsx" "app/harness-e2e-$n/page.tsx"; done   # dev-only pages for signed-in-only panels
cleanup() { kill "$FAKE" "${NEXT:-0}" 2>/dev/null || true; rm -rf app/harness-e2e app/harness-e2e-library app/harness-e2e-editor app/harness-e2e-publish app/harness-e2e-analytics app/harness-e2e-drafts app/harness-e2e-reply-review app/harness-e2e-tooltips app/harness-e2e-profile-account app/harness-e2e-cue app/harness-e2e-task01 app/harness-e2e-task04 app/harness-e2e-task05; }
trap cleanup EXIT
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_$(printf 'example.clerk.accounts.dev$' | base64)" CLERK_SECRET_KEY=sk_test_dummy \
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:$FAKE_PORT SUPABASE_URL=http://127.0.0.1:$FAKE_PORT NEXT_PUBLIC_SUPABASE_ANON_KEY=fake SUPABASE_SERVICE_ROLE_KEY=fake \
  ${NEXT_CMD:-npx next} dev --port "$PORT" ${NEXT_BUNDLER_FLAG---turbopack} > "$HERE/next.log" 2>&1 & NEXT=$!
PROBE=${PROBE_PATH:-/}   # SPECS mode probes the harness page instead of "/" (the landing page is the heaviest compile and is not needed)
[ -n "${SPECS:-}" ] && PROBE=/harness-e2e
for i in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$PORT$PROBE" && break; sleep 2; done
[ -z "${SPECS:-}" ] && curl -s -o /dev/null --max-time 170 "http://127.0.0.1:$PORT/p/SparkPage01" || true   # warm the first compile
# SPECS="task03 task02 scenarios-a-flow" runs only those features-<name>.cjs files (or a file of this folder named as is) (BASE/PORT/FAKE_PORT as above) and stops; handy for one feature.
if [ -n "${SPECS:-}" ]; then
  # a name that is an existing file of this folder ("scenarios-a-flow", "public") runs as it is; anything else is features-<name>.cjs
  CLIP=""; if command -v ffmpeg >/dev/null; then ffmpeg -y -loglevel error -f lavfi -i testsrc=duration=6:size=320x180:rate=15 -c:v libvpx -b:v 200k "${TMPDIR:-/tmp}/vp-clip.webm" && CLIP="${TMPDIR:-/tmp}/vp-clip.webm"; fi
  rc=0; for spec in $SPECS; do f="$HERE/features-$spec.cjs"; [ -f "$HERE/$spec.cjs" ] && f="$HERE/$spec.cjs"; CLIP="$CLIP" BASE="http://localhost:$PORT" FAKE="http://127.0.0.1:$FAKE_PORT" node "$f" || rc=1; done; exit $rc
fi
node "$HERE/public.cjs"
# new enhancement checks (real browser; BASE defaults to localhost so the dev server serves its own chunks)
node "$HERE/enhancements.cjs"
# saved sections, templates and proposal acceptance
node "$HERE/library.cjs"
CLIP=""; if command -v ffmpeg >/dev/null; then ffmpeg -y -loglevel error -f lavfi -i testsrc=duration=6:size=320x180:rate=15 -c:v libvpx -b:v 200k "${TMPDIR:-/tmp}/vp-clip.webm" && CLIP="${TMPDIR:-/tmp}/vp-clip.webm"; fi
CLIP="$CLIP" node "$HERE/interactive.cjs"
# per-feature specs (results saved to $E2E_OUT; see docs/video-pages/BROWSER_TEST_REPORT.md). A slow dev compile can time out one scenario: re-run it with ONLY=<name>.
for spec in discovery task01 task02 task03 task03a-embeds task03a-public task04 task05 site2page task06 personalise t05-content t06-leads t0506-workflows booking-embed offer-clock task07 task08 featured profile-persist editor interactive publish analytics drafts events variants variant-authoring ab video-reply reply-review hls cue-editor interactive-report t08-analytics t07-analytics t07-security designs-layout t07-bulk t09-bulk t09-csv closeout tooltips library-sync profile-account; do CLIP="$CLIP" node "$HERE/features-$spec.cjs" || echo "features-$spec.cjs reported failures (publish ones are the deferred server enforcement)"; done
node "$HERE/studio.cjs" || echo "studio.cjs reported failures"
# interactive video runtime verification on the published page (questions, branching, playlist, transcript, cues, replay, editor round trip); needs three real clips
if command -v ffmpeg >/dev/null; then CD="${TMPDIR:-/tmp}/vp-interactive-clips"; mkdir -p "$CD"; for n in intro:testsrc:8 buyer:testsrc2:6 seller:smptebars:6; do IFS=: read -r f src d <<< "$n"; ffmpeg -y -loglevel error -f lavfi -i "$src=duration=$d:size=320x180:rate=15" -c:v libvpx -b:v 150k -g 15 "$CD/$f.webm"; done; CLIP_DIR="$CD" SB="${SB:-http://127.0.0.1:54399}" node "$HERE/features-interactive-verify.cjs" || echo "features-interactive-verify.cjs reported failures"; fi
# owner-scenario specs A-J (docs/video-pages/ACCEPTANCE_SCENARIOS.md): cross-feature flows against the same stand-ins
for spec in a-flow b-isolation de-leads-analytics c-mobile j-failure i-compat; do CLIP="$CLIP" node "$HERE/scenarios-$spec.cjs" || echo "scenarios-$spec.cjs reported failures"; done
# connected features: transcript (VP-062), lazy video + speed/quality (VP-127/068), "Form and scoring" questions on the public form; editor -> save -> reopen -> published -> phone
CLIP="$CLIP" node "$HERE/connected-features.cjs" || echo "connected-features.cjs reported failures"
