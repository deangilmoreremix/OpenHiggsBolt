#!/usr/bin/env bash
# Encodes the rendered reels for the landing page: 960x540 H.264 (faststart) with the reel's AAC audio (voiceover and music) plus a JPEG poster
# taken mid-slider, where both the original and the personalized version are on screen.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=../../public/landing/personalized
mkdir -p "$OUT"
for f in out/*.mp4; do
  id=$(basename "$f" .mp4)
  ffmpeg -v error -y -i "$f" -vf scale=960:-2:flags=lanczos -c:v libx264 -crf 26 -preset slow -tune animation \
    -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 96k "$OUT/$id.mp4"
  ffmpeg -v error -y -ss 1.75 -i "$f" -frames:v 1 -vf scale=960:-2 -q:v 4 -update 1 "$OUT/$id.jpg"
done
ls "$OUT" | wc -l
