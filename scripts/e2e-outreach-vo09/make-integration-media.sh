#!/usr/bin/env bash
# Synthetic stand-ins for integration.cjs (no real person, no real voice). Usage: make-integration-media.sh <assets dir> <portrait.png (a STILL AI-generated portrait, 640x480)>
# v.webm: the portrait (cropped to 640x360) with a small moving marker along the top (so a held still shows as "no motion"), 3 s of silence then a 220 Hz tone, 12 s.
# bob-greeting.mp3 (2.6 s tone), dan/cathy/there greetings (1.5 s tones), fallback.mp3 (2 s tone), logo.png.
set -e; A="${1:?assets dir}"; P="${2:?portrait png}"; mkdir -p "$A"
ffmpeg -y -v error -loop 1 -framerate 15 -t 12 -i "$P" -f lavfi -t 12 -i "sine=f=220:sample_rate=48000" \
  -vf "scale=640:-2,crop=640:360:0:60,drawbox=x='mod(t*55,600)':y=6:w=34:h=18:color=orange:t=fill,format=yuv420p" \
  -af "volume=enable='lt(t,3)':volume=0" -c:v libvpx -b:v 600k -c:a libvorbis -shortest "$A/v.webm"
tone() { ffmpeg -y -v error -f lavfi -i "sine=f=$2:d=$3:sample_rate=24000" -ac 1 -b:a 64k "$A/$1"; }
tone bob-greeting.mp3 550 2.6; tone dan-greeting.mp3 660 1.5; tone cathy-greeting.mp3 330 1.5; tone there-greeting.mp3 770 1.5; tone fallback.mp3 330 2
ffmpeg -y -v error -f lavfi -i "color=c=0xff6600:s=64x64" -frames:v 1 "$A/logo.png"
