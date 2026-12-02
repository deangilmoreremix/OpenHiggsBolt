#!/usr/bin/env bash
# Encodes the rendered caption looks (out/caps/*.mp4, 960x540) for the landing page: H.264 faststart, no audio, each clip rotated to
# open on the frame where its caption is most visible, with that frame as the poster. See scripts/pick-caption-posters.py.
# Run after `npm run render:captions`.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/pick-caption-posters.py > /dev/null
ls ../../public/landing/caption-looks | wc -l
