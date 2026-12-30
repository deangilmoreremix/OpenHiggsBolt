"""Adds the December fixes to a copy of the live sale site, keeping everything already on it.

python3 live_patch.py SITE_ROOT      (run once, on an unpatched copy)
Adds the 50-per-industry gallery and its steps to the sale and upgrade pages, gives videos their
pictures and start times, and copies the pictures those need. No other file of the site is replaced.
"""
import json
import pathlib
import re
import shutil
import sys

import apply_gallery
import apply_starts

HERE = pathlib.Path(__file__).parent
SLUGS = ['go-viral', 'video-outreach', 'smartwarmupai', 'smartagentsdr', 'ai-apps', 'white-label']
NAMES = {'video-outreach': 'Video Outreach', 'smartwarmupai': 'SmartWarmupAI', 'smartagentsdr': 'SmartAgentSDR', 'ai-apps': 'AI Apps'}
# Video Outreach's two faded pictures: (title, picture number, new start)
OUTREACH = [('One video, a whole list', 1, 6), ('Your campaigns', 10, 127.4)]


def section(page, ident):
    start = page.index(f'<section id="{ident}"')
    return start, page.index('</section>', start) + len('</section>')


def add_industries(page, source, slug):
    """Gives a page without the gallery the one on the GO-Viral page."""
    a, b = section(source, 'industries')
    gallery = source[a:b]
    words = (f'Personalization is not part of {NAMES[slug]}. It comes with <a href="/upgrades/go-viral/">GO-Viral</a>, '
             'sold separately. Press the ✦ Personalize tab on any demo to try it.')
    gallery, n = re.subn(r'(<p class="muted">).*?(</p>)', lambda m: m.group(1) + words + m.group(2), gallery, count=1, flags=re.S)
    assert n == 1, 'gallery heading not found'
    after = section(page, 'before-after')[1]
    page = page[:after] + gallery + page[after:]
    head = re.findall(r'<link[^>]*href="/assets/go-pz\.css[^"]*"[^>]*>|<script[^>]*src="/assets/go-pz\.js[^"]*"[^>]*></script>', source)
    assert len(head) == 2, head
    return page.replace('</head>', ''.join(t for t in head if t not in page) + '</head>', 1)


def keep_live(source, target):
    """Copies only what the site does not have: a newer live file is never replaced."""
    if not pathlib.Path(target).exists():
        shutil.copy2(source, target)


def main(root):
    root = pathlib.Path(root)
    paths = [root / 'index.html'] + [root / 'upgrades' / s / 'index.html' for s in SLUGS]
    pages = {p: p.read_text(encoding='utf-8') for p in paths}
    source = pages[paths[1]]
    for path, page in pages.items():
        assert 'howto-personalize' not in page, f'already patched: {path}'
        slug = path.parent.name
        if slug == 'video-outreach':
            for title, number, start in OUTREACH:
                page, n = re.subn(rf'(data-start=")[\d.]+("[^>]*data-title="{title}"[^>]*>\s*<img[^>]*src="/upgrades/video-outreach/img/{number}\.jpg")', rf'\g<1>{start}\g<2>', page)
                assert n, f'{title}: not found'
        page, _ = apply_starts.apply(page)
        if 'class="indpanel"' not in page:
            page = add_industries(page, source, slug)
        page, total = apply_gallery.apply(page)
        assert total == 950, f'{path}: {total} demos'
        path.write_text(page, encoding='utf-8')
        print(path.relative_to(root), total, 'demos')
    built = HERE / 'dist' / 'upgrades'
    for folder in ('gallery', 'howto', 'thumbs'):
        shutil.copytree(built / folder, root / 'upgrades' / folder, dirs_exist_ok=True, copy_function=keep_live)
    for _, number, _ in OUTREACH:
        shutil.copy(built / 'video-outreach' / 'img' / f'{number}.jpg', root / 'upgrades' / 'video-outreach' / 'img')
    prompts = {f"/demo/{d['slug']}": {'m': d['model'], 'd': d['duration'], 'a': d['aspect'], 'p': d['prompt']}
               for demos in apply_gallery.GALLERY.values() for d in demos if d['prompt']}
    (root / 'upgrades' / 'gallery-prompts.json').write_text(json.dumps(prompts, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    main(sys.argv[1])
