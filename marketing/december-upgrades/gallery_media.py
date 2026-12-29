"""Takes the first 50 candidates per tab whose video loads and has a real picture, and saves that
picture as the thumbnail. BASE=<a deploy of the sale site> python3 gallery_media.py
Writes gallery.json and dist/upgrades/gallery/*.jpg.
"""
import concurrent.futures
import hashlib
import json
import os
import pathlib
import subprocess

from PIL import Image, ImageStat

HERE = pathlib.Path(__file__).parent
OUT = HERE / 'dist' / 'upgrades' / 'gallery'
BASE = os.environ['BASE']
WANT = 50
W, H = 64, 36


def media(demo):
    src = demo['src']
    url = src if src.startswith('http') else BASE + src
    net = ['-rw_timeout', '20000000']
    try:
        raw = subprocess.run(['ffmpeg', '-v', 'error', *net, '-t', '15', '-i', url, '-an', '-vf', f'fps=2,scale={W}:{H},format=gray',
                              '-f', 'rawvideo', '-'], capture_output=True, timeout=120).stdout
        shots = [Image.frombytes('L', (W, H), raw[i:i + W * H]) for i in range(0, len(raw) - W * H + 1, W * H)]
        spread = [ImageStat.Stat(f).stddev[0] for f in shots]
        # the first real picture that stays for a second
        at = next((i for i in range(len(shots)) if all(s >= 25 for s in spread[i:i + 2])), None)
        if at is None:
            at = next((i for i in range(len(shots)) if spread[i] >= 15), None)
        if at is None:
            return None
        start = at / 2
        name = hashlib.sha1(f'{src}@{start}'.encode()).hexdigest()[:14] + '.jpg'
        if not (OUT / name).exists():
            subprocess.run(['ffmpeg', '-v', 'error', '-y', *net, '-ss', str(start + 0.05), '-i', url, '-frames:v', '1', '-vf',
                            "scale='min(560,iw)':-2", '-q:v', '6', str(OUT / name)], check=True, timeout=120)
        if not (OUT / name).exists():
            return None
        return {**demo, 'start': start, 'thumb': f'/upgrades/gallery/{name}'}
    except (subprocess.SubprocessError, ValueError):
        return None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    candidates = json.loads((HERE / 'gallery-candidates.json').read_text())
    skip = set(json.loads((HERE / 'gallery-skip.json').read_text())) if (HERE / 'gallery-skip.json').exists() else set()
    state = HERE / 'gallery.json'
    before = json.loads(state.read_text()) if state.exists() else {}
    known = {d['src']: d for tab in before.values() for d in tab}
    gallery = {}
    with concurrent.futures.ThreadPoolExecutor(10) as pool:
        for tab, demos in candidates.items():
            # a demo already chosen stays where it is; only the gaps are filled from the candidates
            chosen = [d for d in before.get(tab, []) if d['src'] not in skip]
            used = {d['src'] for v in [*before.values(), *gallery.values()] for d in v}
            rest = [d for d in demos if d['src'] not in skip and d['src'] not in used]
            while len(chosen) < WANT and rest:
                batch, rest = rest[:WANT - len(chosen)], rest[WANT - len(chosen):]
                chosen += [r for r in pool.map(lambda d: known.get(d['src']) or media(d), batch) if r]
            gallery[tab] = chosen
            print(tab, len(chosen), flush=True)
            state.write_text(json.dumps({**{t: v for t, v in gallery.items()}}))
    used = {d['thumb'].rsplit('/', 1)[1] for v in gallery.values() for d in v}
    for extra in OUT.glob('*.jpg'):
        if extra.name not in used:
            extra.unlink()
    print('total', sum(map(len, gallery.values())), 'distinct', len({d['src'] for v in gallery.values() for d in v}))


main()
