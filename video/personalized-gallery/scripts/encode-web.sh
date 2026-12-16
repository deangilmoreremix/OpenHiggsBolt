#!/usr/bin/env bash
# Encodes the rendered reels for the landing page: H.264 (faststart) with the reel's AAC audio (voiceover and music), plus a JPEG poster
# taken mid-slider, where both the original and the personalized version are on screen.
# 16:9 comes from out/*.mp4 -> public/landing/personalized/<id>.mp4 (960 px wide); the other shapes come from out/<shape>/*.mp4 ->
# public/landing/personalized/<shape>/<id>.mp4 and keep their rendered size (render them with SCALE=0.5: 540 px wide).
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=../../public/landing/personalized
enc() { # <in> <out dir> <scale filter>
  local f="$1" out="$2" vf="$3" id
  id=$(basename "$f" .mp4)
  mkdir -p "$out"
  ffmpeg -v error -y -i "$f" -vf "$vf" -c:v libx264 -crf 26 -preset slow -tune animation -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 96k "$out/$id.mp4"
  ffmpeg -v error -y -ss 1.75 -i "$f" -frames:v 1 -vf "$vf" -q:v 4 -update 1 "$out/$id.jpg"
}
for f in out/*.mp4; do [ -e "$f" ] && enc "$f" "$BASE" "scale=960:-2:flags=lanczos"; done
for shape in 9x16 1x1 4x5; do
  for f in out/$shape/*.mp4; do [ -e "$f" ] && enc "$f" "$BASE/$shape" "scale=iw:ih"; done
done
find "$BASE" -type f | wc -l
