#!/usr/bin/env bash
# SYNTHETIC fixtures for sync.cjs: src_clap.mp4 / src_clap.webm (6 s, 1280x720, 30 fps; a white flash and a 1 kHz tone burst together at 2.000 s,
# a quiet 220 Hz hum underneath) and vo.wav (a 4.12 s chirp that never repeats, so a correlation finds exactly where each part of it is).
#   bash scripts/e2e-outreach-vo06/make-assets.sh [dir]     (default /tmp/claude-0/vo06w/assets)
set -e
D="${1:-/tmp/claude-0/vo06w/assets}"; mkdir -p "$D"; cd "$D"
V="color=c=black:s=1280x720:r=30:d=6,drawbox=x=0:y=0:w=1280:h=720:c=white:t=fill:enable='between(t,2,2.1)'"
A="aevalsrc='0.05*sin(2*PI*220*t)+0.8*sin(2*PI*1000*t)*between(t,2,2.1)':s=48000:d=6"
ffmpeg -loglevel error -y -f lavfi -i "$V" -f lavfi -i "$A" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest src_clap.mp4
ffmpeg -loglevel error -y -f lavfi -i "$V" -f lavfi -i "$A" -c:v libvpx -b:v 1M -c:a libopus -shortest src_clap.webm
ffmpeg -loglevel error -y -f lavfi -i "aevalsrc='0.5*sin(2*PI*(300+250*t)*t)':s=48000:d=4.12" -ac 1 vo.wav
ls -l "$D"
