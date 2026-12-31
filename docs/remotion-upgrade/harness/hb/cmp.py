"""Usage: python3 -I cmp.py <dir> [id...]  hot px (blur1, max-channel diff>90) and libverify-style mismatch (5x5 box blur, best +-1 shift, sum>90) between <id>-preview.png and <id>-export.png"""
import sys, glob, json, numpy as np
from PIL import Image, ImageFilter
d = sys.argv[1]
ids = sys.argv[2:] or sorted(p.split('/')[-1][:-12] for p in glob.glob(f'{d}/*-preview.png'))
def blur5(a):
    p = np.pad(a, ((2,2),(2,2),(0,0)), mode='edge'); c = np.cumsum(np.cumsum(p,0),1); c = np.pad(c, ((1,0),(1,0),(0,0)))
    return (c[5:,5:]-c[:-5,5:]-c[5:,:-5]+c[:-5,:-5])/25.0
out = {}
for i in ids:
    try: p = Image.open(f'{d}/{i}-preview.png').convert('RGB'); e = Image.open(f'{d}/{i}-export.png').convert('RGB')
    except FileNotFoundError: print(i, 'missing'); continue
    if e.size != p.size: e = e.resize(p.size, Image.LANCZOS)
    P = np.asarray(p).astype(float); E = np.asarray(e).astype(float)
    g = lambda im: np.asarray(im.filter(ImageFilter.GaussianBlur(1))).astype(int)
    hot = int((np.abs(g(p)-g(e)).max(axis=2) > 90).sum())
    A, B = blur5(P), blur5(E); h, w = A.shape[:2]; best = None
    for dy in (-1,0,1):
        for dx in (-1,0,1):
            ys,ye,xs,xe = max(0,-dy),h-max(0,dy),max(0,-dx),w-max(0,dx)
            c = int((np.abs(A[ys:ye,xs:xe]-B[ys+dy:ye+dy,xs+dx:xe+dx]).sum(2) > 90).sum()); best = c if best is None or c < best else best
    bg = P[0,0]; ink = int((np.abs(P-bg).sum(2) > 60).sum())
    out[i] = dict(hot=hot, mismatch=best, ink=ink, size=list(p.size))
    print(f'{i.ljust(24)} {p.size} hot={hot} libverify-mismatch={best} ink={ink}')
json.dump(out, open(f'{d}/compare.json','w'), indent=1)
