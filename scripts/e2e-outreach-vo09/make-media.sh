#!/usr/bin/env bash
# Synthetic stand-ins (no person, no real voice): an 8 s moving test pattern with a 220 Hz tone as the "presenter", a still of it at 0.1 s,
# an orange square as the prospect's "logo", and a 2.4 s 1 kHz tone as the "greeting". Writes to $VO09_WORK/vo09a-media.
set -e; M="${VO09_WORK:-.}/vo09a-media"; mkdir -p "$M"
ffmpeg -y -v error -f lavfi -i "testsrc2=s=1280x720:r=30:d=8" -f lavfi -i "sine=f=220:d=8:sample_rate=48000" -c:v libx264 -pix_fmt yuv420p -g 30 -c:a aac -shortest "$M/rec.mp4"
ffmpeg -y -v error -ss 0.1 -i "$M/rec.mp4" -frames:v 1 -q:v 2 "$M/still.jpg"
ffmpeg -y -v error -f lavfi -i "color=c=0xff6600:s=600x600" -frames:v 1 "$M/logo.png"
ffmpeg -y -v error -f lavfi -i "sine=f=1000:d=2.4:sample_rate=24000" -ac 1 "$M/greeting.wav"
