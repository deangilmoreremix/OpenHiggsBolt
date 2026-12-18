#!/usr/bin/env bash
# Encodes the rendered scene/transition designs (out/designs/*.mp4) for the landing page. Run after `npm run render:designs`.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/pick-design-posters.py > /dev/null
ls ../../public/landing/design-looks | wc -l
