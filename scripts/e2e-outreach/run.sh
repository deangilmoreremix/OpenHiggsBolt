#!/usr/bin/env bash
# Video Outreach browser checks: builds the studio into a scratch dir, serves it with the stand-in host page, runs the five specs.
#   bash scripts/e2e-outreach/run.sh          (about 6 minutes; needs Playwright's Chromium and ffmpeg only for make-assets.sh)
# Writes docs/outreach/browser-results/*.json and docs/outreach/screenshots/*.png. Nothing leaves the machine.
set -u
cd "$(dirname "$0")/../.." || exit 1
export OV_BUILD="${OV_BUILD:-$(mktemp -d)/ovbuild}" PORT="${PORT:-3222}"
[ -f scripts/e2e-outreach/assets/v.webm ] || bash scripts/e2e-outreach/make-assets.sh
bash scripts/e2e-outreach/build.sh || exit 1
node scripts/e2e-outreach/serve.cjs & SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
sleep 1
rc=0
for spec in prospects vo05 insights thumbnails recorder recorder-denoise recorder-recovery videopages styles bulk sharedprofile; do node "scripts/e2e-outreach/$spec.cjs" || rc=1; done
exit $rc
