#!/usr/bin/env bash
# Encodes the rendered caption looks (out/caps/*.mp4, 960x540) for the landing page: H.264 faststart, no audio, plus a JPEG
# poster at 2 s, where the spoken word is already highlighted. Run after `npm run render:captions`.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=../../public/landing/caption-looks
mkdir -p "$OUT"
for f in out/caps/*.mp4; do
  id=$(basename "$f" .mp4)
  ffmpeg -v error -y -i "$f" -c:v libx264 -crf 27 -preset slow -tune animation -pix_fmt yuv420p -movflags +faststart -an "$OUT/$id.mp4"
  ffmpeg -v error -y -ss 2 -i "$f" -frames:v 1 -q:v 4 -update 1 "$OUT/$id.jpg"
done
ls "$OUT" | wc -l
