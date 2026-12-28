#!/usr/bin/env bash
# Synthetic stand-ins for the VO-09 repairs export check (no real person, no real voice). Usage: repairs-media.sh <media dir>
# rec.mp4 10 s blue "presenter" with a moving white box, silent for 3 s then a 220 Hz tone; rec3.mp4 the 3 s version.
# clips: ann-clip (2.4 s red, 440 Hz), ann-clip2 (2.4 s green, 660 Hz), omar-clip (2.0 s), jane-clip (3.0 s: does not fit the 3 s recording).
set -e; M="${1:?media dir}"; mkdir -p "$M"; cd "$M"
mk() { ffmpeg -y -v error -f lavfi -i "color=c=$2:s=1280x720:r=25:d=$3,drawbox=x='mod(t*120,1200)':y=20:w=60:h=30:color=white:t=fill,format=yuv420p" -f lavfi -i "sine=f=$4:d=$3:sample_rate=48000" ${5:+-af "volume=enable='lt(t,$5)':volume=0"} -c:v libx264 -pix_fmt yuv420p -c:a aac -ac 2 -shortest $1.mp4; }
mk rec 0x2050a0 10 220 3; mk rec3 0x2050a0 3 220 0.2; mk ann-clip 0xa03020 2.4 440; mk ann-clip2 0x30a050 2.4 660; mk omar-clip 0xa03020 2.0 440; mk jane-clip 0xa03020 3.0 440
tone() { ffmpeg -y -v error -f lavfi -i "sine=f=$2:d=$3:sample_rate=24000" -ac 1 -b:a 64k $1; }
tone g-bob.mp3 880 1.6; tone g-jane.mp3 1000 1.6; tone g-fallback.mp3 770 1.5; tone g-ann.mp3 1200 1.6
ffmpeg -y -v error -f lavfi -i "color=c=0xff6600:s=64x64" -frames:v 1 logo.png; ffmpeg -y -v error -f lavfi -i "color=c=0x30c0c0:s=1280x720" -frames:v 1 bg.jpg; ffmpeg -y -v error -f lavfi -i "color=c=0x2050a0:s=1280x720" -frames:v 1 still.jpg
ffmpeg -y -v error -f lavfi -i anullsrc=r=8000:cl=mono -t 0.1 silence.wav
