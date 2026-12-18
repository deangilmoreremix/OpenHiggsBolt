#!/usr/bin/env python3
"""Encodes each caption look for the landing page, starting on the frame where its caption is most visible.

Why: a card that is paused or evicted by the playback limiter shows the video's own first frame, and a look's first frame has no
caption yet (words animate in); a fixed-time poster has the same problem for looks that animate out. For each look this compares
candidate frames of the rendered clip with the same moment of the bare source clip (lower half of the frame), picks the frame
where they differ most (the caption), saves it as the poster, and writes the web clip rotated to start there:
[t..end] followed by [0..t]. It still plays the whole loop; it just opens on the caption.
Run from video/personalized-gallery after `npm run render:captions` (encode-caption-looks.sh calls it). Needs ffmpeg, numpy, Pillow.
"""
import io, subprocess
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path('../../public/landing/caption-looks')
CAPS = Path('out/caps')
SOURCE = Path('public/sources/s03.mp4')
TIMES = [round(0.8 + 0.1 * i, 1) for i in range(13)]  # 0.8 .. 2.0 s: the first full caption line, over the presenter shot

def run(cmd):
    return subprocess.run(cmd, capture_output=True, check=True).stdout

def frame(path, t, scale=None):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(t), '-i', str(path), '-frames:v', '1']
    if scale: cmd += ['-vf', scale]
    return Image.open(io.BytesIO(run(cmd + ['-f', 'image2pipe', '-vcodec', 'png', '-']))).convert('RGB')

OUT.mkdir(parents=True, exist_ok=True)
base = {t: np.asarray(frame(SOURCE, t, 'scale=960:540'), dtype=np.int16) for t in TIMES}
for mp4 in sorted(CAPS.glob('*.mp4')):
    best, best_t, best_img = -1.0, None, None
    for t in TIMES:
        img = frame(mp4, t)
        diff = np.abs(np.asarray(img, dtype=np.int16) - base[t])[270:, :, :].sum(axis=2)
        score = float((diff > 120).mean())  # share of lower-half pixels changed a lot = caption ink
        if score > best: best, best_t, best_img = score, t, img
    best_img.save(OUT / f'{mp4.stem}.jpg', quality=88)
    flt = (f'[0:v]trim=start={best_t},setpts=PTS-STARTPTS[a];[0:v]trim=end={best_t},setpts=PTS-STARTPTS[b];'
           '[a][b]concat=n=2:v=1:a=0[v]')
    run(['ffmpeg', '-v', 'error', '-y', '-i', str(mp4), '-filter_complex', flt, '-map', '[v]', '-c:v', 'libx264', '-crf', '27',
         '-preset', 'slow', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', str(OUT / f'{mp4.stem}.mp4')])
    print(f'{mp4.stem}: starts at {best_t}s ({best:.3f})')
