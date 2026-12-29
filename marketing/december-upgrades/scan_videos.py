"""Finds, for every video on the given pages, a picture to show and the moment to start at.

python3 scan_videos.py home.html [more.html ...]
Writes video-starts.json and new thumbnails into dist/upgrades/thumbs/. Downloads are cached in CACHE.
"""
import concurrent.futures
import hashlib
import html
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.parse

from PIL import Image, ImageChops, ImageStat

HERE = pathlib.Path(__file__).parent
DIST = HERE / 'dist'
CACHE = pathlib.Path(os.environ['CACHE'])
BASE = os.environ['BASE']  # a deploy of the sale site, for relative addresses
SIZE = (64, 36)


def attr(tag, name):
    m = re.search(rf'\s{name}="([^"]*)"', tag)
    return html.unescape(m.group(1)) if m else ''


def videos(page):
    """(video, thumbnail, fixed start) for every place a video can be played from."""
    for m in re.finditer(r'<div class="vid[^"]*"[^>]*>', page):
        tag = m.group(0)
        src = attr(tag, 'data-src')
        if not src:
            continue
        inner = page[m.end():page.index('<div class="play"', m.end())] if '<div class="play"' in page[m.end():m.end() + 1500] else ''
        img = re.search(r'<img[^>]*>', inner)
        yield src.split('#')[0], attr(img.group(0), 'src') if img else '', attr(tag, 'data-start')
    for m in re.finditer(r'<(?:button|div)[^>]*\sdata-src="[^"]*"[^>]*>', page):
        tag = m.group(0)
        if 'data-poster=' in tag:
            yield attr(tag, 'data-src').split('#')[0], attr(tag, 'data-poster'), ''


def fetch(url):
    if url.startswith('/upgrades/'):
        return DIST / url.lstrip('/')
    full = url if url.startswith('http') else BASE + url
    out = CACHE / (hashlib.sha1(full.encode()).hexdigest()[:16] + os.path.splitext(urllib.parse.urlparse(full).path)[1])
    if not out.exists():
        subprocess.run(['curl', '-sSfL', '-m', '180', '--retry', '2', '-o', str(out) + '.part', full], check=True)
        os.replace(str(out) + '.part', out)
    return out


def frames(video):
    """Four small grey frames a second."""
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(video), '-vf', f'fps=4,scale={SIZE[0]}:{SIZE[1]},format=gray',
                                   '-f', 'rawvideo', '-'])
    n = SIZE[0] * SIZE[1]
    return [Image.frombytes('L', SIZE, raw[i:i + n]) for i in range(0, len(raw) - n + 1, n)]


def blank(img):
    stat = ImageStat.Stat(img)
    return stat.stddev[0] < 10


def diff(a, b):
    return ImageStat.Stat(ImageChops.difference(a, b)).mean[0]


def first_good(shots, begin=0):
    """First moment from `begin` with a picture that stays for half a second."""
    typical = sorted(ImageStat.Stat(f).stddev[0] for f in shots)[len(shots) // 2]
    for i in range(begin, len(shots)):
        run = shots[i:i + 3]
        if all(not blank(f) for f in run) and ImageStat.Stat(run[0]).stddev[0] >= 0.5 * typical:
            return i
    return next((i for i in range(begin, len(shots)) if not blank(shots[i])), begin)


def scan(key):
    src, thumb, fixed = key
    name = '|'.join(key)
    try:
        video = fetch(src)
        shots = frames(video)
        start = None
        if fixed:
            at = min(int(round(float(fixed) * 4)), len(shots) - 1)
            if not blank(shots[at]):
                return name, {'start': float(fixed), 'thumb': ''}
            start = first_good(shots, at)
        elif thumb and not thumb.endswith('.svg'):
            picture = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(fetch(thumb)), '-frames:v', '1', '-vf',
                                               f'scale={SIZE[0]}:{SIZE[1]},format=gray', '-f', 'rawvideo', '-'])
            picture = Image.frombytes('L', SIZE, picture)
            d = [diff(picture, f) for f in shots]
            best = min(d)
            if not blank(picture) and best <= 25:
                i = next((i for i, x in enumerate(d) if x <= best * 1.15 + 1 and not blank(shots[i])), first_good(shots))
                return name, {'start': 0 if d[0] < 12 and not blank(shots[0]) else i / 4, 'thumb': ''}
        if start is None:
            start = first_good(shots)
        out = DIST / 'upgrades' / 'thumbs' / (hashlib.sha1(f'{src}@{start}'.encode()).hexdigest()[:14] + '.jpg')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(start / 4 + 0.05), '-i', str(video), '-frames:v', '1',
                        '-vf', "scale='min(640,iw)':-2", '-q:v', '5', str(out)], check=True)
        return name, {'start': start / 4, 'thumb': f'/upgrades/thumbs/{out.name}'}
    except Exception as e:  # reported below, never silently skipped
        return name, {'error': str(e)[:200]}


if __name__ == '__main__':
    (DIST / 'upgrades' / 'thumbs').mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    keys = sorted({k for f in sys.argv[1:] for k in videos(open(f, encoding='utf-8').read())})
    print(len(keys), 'video and thumbnail pairs', flush=True)
    out = HERE / 'video-starts.json'
    done = json.loads(out.read_text()) if out.exists() else {}
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        for name, result in pool.map(scan, [k for k in keys if 'error' in done.get('|'.join(k), {'error': 1})]):
            done[name] = result
            out.write_text(json.dumps(done, indent=1, sort_keys=True))
    errors = {k: v for k, v in done.items() if 'error' in v}
    print(len(done), 'scanned;', sum(1 for v in done.values() if v.get('thumb')), 'need a new picture;', len(errors), 'errors')
    for k, v in list(errors.items())[:10]:
        print(' ', k, v['error'])
