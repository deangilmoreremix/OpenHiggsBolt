"""Fills every industry tab with the demos in gallery.json and puts the three "how to personalize"
steps in front of the gallery.

python3 apply_gallery.py page.html [more.html ...]     (run once, after apply_starts.py)
Pages without the gallery are left alone. Writes dist/upgrades/gallery-prompts.json.
"""
import html
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent
GALLERY = json.loads((HERE / 'gallery.json').read_text())
PROMPTS = '/upgrades/gallery-prompts.json'

STEPS = [
    ('Press the Personalize tab', 'Pick your industry, find a demo you like and press the &#10022; Personalize tab on the side of the video.'),
    ('Add a website and a first name', 'Type your website, or your prospect&rsquo;s, and a first name. Open &ldquo;More details&rdquo; for company, role and offer.'),
    ('Slide to compare, then keep it', 'Drag the slider from the original to your version. Press &ldquo;Approve and keep&rdquo; and your details show on every demo on the page.'),
]


def esc(value):
    return html.escape(str(value), quote=True)


def card(demo):
    title, use, tag, slug = esc(demo['title']), esc(demo['useCase']), esc(demo['tag']), esc(demo['slug'])
    src, thumb, start = esc(demo['src']), demo['thumb'], f"{demo['start']:g}"
    return (
        f'<div class="card pzcard"><div class="pzmedia" data-src="{src}#t={start}" data-poster="{thumb}" data-title="{title}" '
        f'data-real="https://go.smartvid.app/demo/{slug}"><div class="vid" data-src="{src}" data-start="{start}" data-title="{title}" '
        f'role="button" tabindex="0" aria-label="Play: {title}"><img loading="lazy" src="{thumb}" alt="{title}">'
        f'<div class="play"><span>&#9654;</span></div><div class="cap">{title}</div></div><span class="pztag">{tag}</span>'
        f'<button type="button" class="pzrail" aria-expanded="false" aria-haspopup="dialog" aria-label="Personalize this demo: {title}">'
        f'&#10022; Personalize</button><div class="pzov" aria-hidden="true"></div></div><div class="body">'
        f'<p class="small"><strong>{title}</strong><br><span class="muted">{use}</span></p><div class="pzbtns">'
        f'<button type="button" class="btn ghost pzopen2">&#10022; Personalize this demo</button>'
        f'<button type="button" class="btn ghost pzvp" data-ph="/demo/{slug}" data-t="{title}" data-d="{use}" data-tag="{tag}">View prompt</button>'
        f'<a class="ulink small" href="https://go.smartvid.app/demo/{slug}" target="_blank" rel="noopener">Open on GO AI &rarr;</a>'
        f'</div></div></div>'
    )


def how_to(page):
    """The page's own "How it works" section, with the same drawings and classes, about personalizing."""
    start = page.index('<section id="how"')
    how = page[start:page.index('</section>', start) + len('</section>')]
    how = how.replace('<section id="how"', '<section id="howto-personalize"', 1)
    head = ('<div class="sec-c"><div class="eyebrow">How to personalize</div>'
            '<h2>Make any demo yours, <span class="mark">in three steps</span>.</h2>'
            '<p class="muted">It works on every demo below. Your details stay in your browser.</p>'
            '<div class="hand big-hand">Try it. It takes a minute.</div></div>')
    how, n = re.subn(r'<div class="sec-c">.*?</div></div>(?=<div class="steprow")', lambda m: head, how, count=1, flags=re.S)
    assert n == 1, 'heading of the how section not found'
    shots = iter(range(1, 4))

    def shot(m):
        i = next(shots)
        label = esc(STEPS[i - 1][0])
        return (f'<div class="pshot"><div class="vid still"><img loading="lazy" src="/upgrades/howto/step{i}.jpg" alt="{label}">'
                f'<div class="cap">{label}</div></div></div>')

    how = re.sub(r'<div class="pshot"><div class="vid[^>]*><img[^>]*><div class="cap">[^<]*</div></div></div>', shot, how)
    titles = iter(t for t, _ in STEPS)
    how = re.sub(r'(<h3 class="hand">)[^<]*(</h3>)', lambda m: m.group(1) + next(titles) + m.group(2), how)
    cards = iter(STEPS)

    def text(m):
        title, body = next(cards)
        return f'{m.group(1)}<h3>{title}</h3><p>{body}</p>'

    how, n = re.subn(r'(<div class="sk">Step 0\d<span>(?:&rarr;|→)</span></div>)<h3>.*?</h3><p>.*?</p>', text, how, flags=re.S)
    assert n == 3 and next(shots, None) is None, f'the three steps were not all replaced ({n})'
    return how


def apply(page):
    if 'class="indpanel"' not in page:
        return page, 0
    total = 0

    def panel(m):
        nonlocal total
        demos = GALLERY[m.group(2)]
        total += len(demos)
        return m.group(1) + ''.join(map(card, demos)) + '</div></div>'

    # each tab: heading, then the grid of cards, which this replaces; the next tab or the section's end follows
    page, n = re.subn(r'(<div class="indpanel" data-ind="([^"]+)"[^>]*>(?:(?!<div class="cols).)*<div class="cols c3"[^>]*>)'
                      r'.*?</div></div></div></div></div>(?=\s*(?:<div class="indpanel"|</div></section>))', panel, page, flags=re.S)
    assert n == len(GALLERY), f'replaced {n} of {len(GALLERY)} tabs'
    page = re.sub(r'\b134 demos in 19 groups\b', f'{total} demos in {len(GALLERY)} groups', page)
    page, n = re.subn(r'(<meta name="go-prompts" content=")[^"]*(")', rf'\g<1>{PROMPTS}\2', page)
    if not n:
        page = page.replace('</head>', f'<meta name="go-prompts" content="{PROMPTS}"></head>', 1)
    at = page.index('<section id="industries"')
    return page[:at] + how_to(page) + page[at:], total


if __name__ == '__main__':
    prompts = {f"/demo/{d['slug']}": {'m': d['model'], 'd': d['duration'], 'a': d['aspect'], 'p': d['prompt']}
               for demos in GALLERY.values() for d in demos if d['prompt']}
    (HERE / 'dist' / 'upgrades' / 'gallery-prompts.json').write_text(json.dumps(prompts, separators=(',', ':')), encoding='utf-8')
    for name in sys.argv[1:]:
        path = pathlib.Path(name)
        page, total = apply(path.read_text(encoding='utf-8'))
        path.write_text(page, encoding='utf-8')
        print(path.parent.name or path.name, total, 'demos')
