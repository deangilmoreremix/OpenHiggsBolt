#!/usr/bin/env bash
# SYNTHETIC fixtures for the VO-07 browser check (audio.cjs). Output dir: $1 (default /tmp/claude-0/vo07/media).
#  src.mp4   12 s, 1280x720, 30 fps, AAC. Speech stand-in = a repeating 300-550 Hz glide at 0.35 amplitude during 0.5-3.5 s and 7-10 s,
#            exact digital silence elsewhere, so the speech ranges (and how deep the music ducks under them) are known.
#  cont.mp4  12 s, same picture, the speech stand-in runs the whole time (continuous speech).
#  prov.mp3  a short original tone phrase encoded as MP3: the file the stand-in "provider host" serves when a library result is added.
set -e
D="${1:-/tmp/claude-0/vo07/media}"; mkdir -p "$D"; cd "$D"
A="aevalsrc='0.35*sin(2*PI*(300+250*mod(t,1))*t)*(between(t,0.5,3.5)+between(t,7,10))':s=48000:d=12"
ffmpeg -loglevel error -y -f lavfi -i "testsrc=s=1280x720:r=30:d=12" -f lavfi -i "$A" -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 128k -shortest src.mp4
ffmpeg -loglevel error -y -f lavfi -i "aevalsrc='0.4*sin(2*PI*(392+98*floor(mod(t,2)*2)/2)*t)*exp(-3*mod(t,0.5))':s=44100:d=8" -c:a libmp3lame -b:a 128k prov.mp3
# cont.mp4: the same picture, but the speech stand-in runs the WHOLE 12 s (no silence at all), for the "ducking after trimming both ends" check (ducking-trim.cjs).
ffmpeg -loglevel error -y -f lavfi -i "testsrc=s=1280x720:r=30:d=12" -f lavfi -i "aevalsrc='0.35*sin(2*PI*(300+250*mod(t,1))*t)':s=48000:d=12" -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 128k -shortest cont.mp4
ls -l .   # the current directory: $D may have been given as a relative path, which no longer resolves after the cd above
