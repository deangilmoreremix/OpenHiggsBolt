"""Adds the feature chapters to the December sale page. Safe to run twice.

Run from anywhere: python3 apply_chapters.py <sale site root>

Puts each chapter-*.html before the "Every studio" section of index.html and copies its
CSS, JS and pictures into <root>/chapters/. It edits nothing else, so it can run on top of
whichever version of the page is being published.
"""
import html as esc
import json
import pathlib
import shutil
import sys

HERE = pathlib.Path(__file__).parent
ANCHOR = '<section class="ddsec" id="studios">'
CHAPTERS = ['chapter-modal.html', 'chapter-free.html', 'chapter-thumbs.html', 'chapter-pages.html']
MARK = '<!-- feature-chapters -->'


# The dotted connectors of a row of 1, 2 or 3 steps: a dip under each gap, then an arrow out of the last.
DIPS = ['M250 330C300 410 420 400 412 290', 'M640 342C690 412 810 402 822 296']
SQUIGGLE = ('<svg class="sq" viewBox="0 0 60 10" width="60" height="10" aria-hidden="true">'
            '<path d="M2 5Q10 0 18 5T34 5 50 5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/></svg>')


def path(count):
    out = 'M930 46C990 -6 1100 -8 1150 20' if count == 3 else ''
    dots = ''.join(f'<path d="{d}"/>' for d in DIPS[:count - 1] + ([out] if out else []))
    head = '<path class="head" d="M1126 6 1152 20 1130 38"/>' if out else ''
    return f'<svg class="gc-path" viewBox="0 0 1200 410" preserveAspectRatio="none" aria-hidden="true">{dots}{head}</svg>'


def media(f, title):
    """A looping "how it's used" clip when features.json names one, otherwise a picture."""
    if not f.get('clip'):
        img = f'/chapters/{f["img"]}'
        return f'<a class="pshot" href="{img}" target="_blank" rel="noopener"><img loading="lazy" src="{img}" alt="{title}"></a>'
    base = f'/chapters/{f["clip"]}'
    return (f'<div class="pshot"><video muted loop playsinline preload="none" poster="{base}.webp" aria-label="How to use: {title}">'
            f'<source src="{base}.mp4" type="video/mp4"></video></div>')


def step(i, f):
    title, text = esc.escape(f['title']), esc.escape(f['text'])
    beta = ' <span class="gc-beta">beta</span>' if f.get('beta') else ''
    return (f'<article class="gc-step"><div class="card polaroid"><i class="tape"></i>'
            f'{media(f, title)}'
            f'<div class="pcap"><span class="stepnum n{i % 3 + 1}">{i + 1}</span><h3 class="hand">{title}</h3></div></div>'
            f'<div class="stepcard sc{i % 3}"><i class="tp"></i><div class="sk">Step {i + 1:02d}<span>&rarr;</span></div>'
            f'<h3>{title}{beta}</h3><p>{text}</p>{SQUIGGLE}</div></article>')


def features(chapter):
    """The chapter's tested features from features.json, as numbered steps, three to a row."""
    all_ = json.loads((HERE / 'features.json').read_text(encoding='utf-8')).get(chapter, [])
    base = f'/chapters/opener-{chapter}'
    rows = [f'<div class="gc-opener"><div class="pshot"><video muted loop playsinline preload="none" poster="{base}.webp" aria-label="Section introduction">'
            f'<source src="{base}.mp4" type="video/mp4"></video></div></div>']
    for start in range(0, len(all_), 3):
        group = all_[start:start + 3]
        steps = ''.join(step(start + n, f) for n, f in enumerate(group))
        rows.append(f'<div class="gc-row">{path(len(group))}{steps}</div>')
    return f'<div class="gc-features">{"".join(rows)}</div>'


def chapter(name):
    source = (HERE / name).read_text(encoding='utf-8')
    return source.replace('<!--features-->', features(name.removeprefix('chapter-').removesuffix('.html')))


def apply(root):
    page = root / 'index.html'
    html = page.read_text(encoding='utf-8')
    if MARK not in html:
        for needle in (ANCHOR, '</head>', '</body>'):
            if html.count(needle) != 1:
                sys.exit(f'expected exactly one {needle!r} in {page}, found {html.count(needle)}')
        body = ''.join(chapter(name) for name in CHAPTERS)
        html = html.replace(ANCHOR, f'{MARK}\n{body}{ANCHOR}')
        html = html.replace('</head>', '<link rel="stylesheet" href="/chapters/go-chapters.css"></head>')
        html = html.replace('</body>', '<script src="/chapters/go-chapters.js" defer></script></body>')
        page.write_text(html, encoding='utf-8')
    else:
        print('chapters already in the page; refreshing files only (restore index.html to change the copy)')
    out = root / 'chapters'
    out.mkdir(exist_ok=True)
    for f in [HERE / 'go-chapters.css', HERE / 'go-chapters.js', *sorted((HERE / 'media').iterdir())]:
        shutil.copy(f, out / f.name)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    apply(pathlib.Path(sys.argv[1]))
