#!/usr/bin/env bash
# Encodes the rendered reels for the landing page: 960x540 H.264 (faststart, no audio) plus a JPEG poster
# taken mid-slider, where both the original and the personalized version are on screen.
# Usage: scripts/encode-web.sh [id ...]   (no ids: every reel in out/)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=../../public/landing/personalized
mkdir -p "$OUT"
if [ $# -gt 0 ]; then
  files=()
  for id in "$@"; do files+=("out/$id.mp4"); done
  # Check every requested render first, so a mistyped id stops the run before anything is encoded.
  missing=0
  for f in "${files[@]}"; do [ -f "$f" ] || { echo "Not found: $f (render it first)" >&2; missing=1; }; done
  [ "$missing" -eq 0 ] || exit 1
else
  files=(out/*.mp4)
fi
for f in "${files[@]}"; do
  id=$(basename "$f" .mp4)
  ffmpeg -v error -y -i "$f" -vf scale=960:-2:flags=lanczos -c:v libx264 -crf 26 -preset slow -tune animation \
    -pix_fmt yuv420p -movflags +faststart -an "$OUT/$id.mp4"
  ffmpeg -v error -y -ss 1.75 -i "$f" -frames:v 1 -vf scale=960:-2 -q:v 4 -update 1 "$OUT/$id.jpg"
done
ls "$OUT" | wc -l
