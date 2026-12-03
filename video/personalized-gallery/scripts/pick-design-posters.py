#!/usr/bin/env python3
"""Encodes each scene/transition design clip (out/designs/*.mp4, 960x540) for the landing page, opening on the frame where the design is most visible.

A paused card shows the video's own first frame, which for a scene or transition is often blank or plain footage. For each clip this compares
candidate frames with the same moment of the bare source clip (whole frame), picks the frame that differs most (the design), saves it as the
poster and writes the web clip rotated to start there: [t..end] then [0..t]. It still plays the whole loop.
Run from video/personalized-gallery after `npm run render:designs`. Needs ffmpeg, numpy, Pillow.
"""
import io, subprocess
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path('../../public/landing/design-looks')
SRC_DIR = Path('out/designs')
SOURCE = Path('public/sources/s03.mp4')
# Fades and letterbox wipes differ most from the bare clip when nearly black; use the moment where the sample brand is readable instead.
POSTER_AT = {'rve-fade-through-black': 1.5, 'rve-letterbox-reveal': 2.5}

def run(cmd):
    return subprocess.run(cmd, capture_output=True, check=True).stdout

def frame(path, t, scale=None):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(t), '-i', str(path), '-frames:v', '1']
    if scale: cmd += ['-vf', scale]
    return Image.open(io.BytesIO(run(cmd + ['-f', 'image2pipe', '-vcodec', 'png', '-']))).convert('RGB')

def duration(path):
    return float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)]).decode().strip())

OUT.mkdir(parents=True, exist_ok=True)
cache = {}
def base(t):
    if t not in cache: cache[t] = np.asarray(frame(SOURCE, t, 'scale=960:540'), dtype=np.int16)
    return cache[t]

for mp4 in sorted(SRC_DIR.glob('*.mp4')):
    d = duration(mp4)
    times = [round(0.3 + 0.2 * i, 1) for i in range(int((d - 0.6) / 0.2))]
    best, best_t, best_img = -1.0, None, None
    for t in (times if mp4.stem not in POSTER_AT else [POSTER_AT[mp4.stem]]):
        img = frame(mp4, t)
        score = float(np.abs(np.asarray(img, dtype=np.int16) - base(t)).mean())
        if score > best: best, best_t, best_img = score, t, img
    best_img.save(OUT / f'{mp4.stem}.jpg', quality=88)
    flt = (f'[0:v]trim=start={best_t},setpts=PTS-STARTPTS[a];[0:v]trim=end={best_t},setpts=PTS-STARTPTS[b];'
           '[a][b]concat=n=2:v=1:a=0[v]')
    run(['ffmpeg', '-v', 'error', '-y', '-i', str(mp4), '-filter_complex', flt, '-map', '[v]', '-c:v', 'libx264', '-crf', '27',
         '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', str(OUT / f'{mp4.stem}.mp4')])
    print(f'{mp4.stem}: starts at {best_t}s ({best:.1f})')
