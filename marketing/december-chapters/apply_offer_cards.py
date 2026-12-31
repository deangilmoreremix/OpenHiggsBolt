"""Redesigns the offer on the Video Outreach upgrade page as seven step cards. Safe to run twice.

Usage: python3 apply_offer_cards.py <sale site root>   (run apply_upgrade_outreach.py first: it supplies the videos)

The price card (price, checkout link, limits) and the feature table are reused from the page as it is.
The table is folded under "See all features"; the limits sentences become a visible list.
"""
import pathlib
import re
import sys

MARK = '<!-- offer-cards -->'
# (short title, video or None, three highlights taken from the table's feature names)
CARDS = [
    ('Record', 'recorder', ['Screen and camera', 'Teleprompter', 'Camera effects']),
    ('Polish', None, ['Trim and cut', 'Captions and transcript', 'Text and stickers']),
    ('Voice', 'ai-intro', ['Clone your own voice', 'Greeting with their details', 'Lip-sync the greeting']),
    ('Landing page', 'landing-designs', ['33 page designs', 'Booking button', 'Talk live']),
    ('Prospects', 'import-csv', ['Import a CSV', 'Check websites', 'Up to 500 per campaign']),
    ('Send', 'email-handoff', ['Email and thumbnails', 'Your own mailbox', 'MP4 and QR per contact']),
    ('Track', 'engagement', ['Live alerts', 'Who to follow up first', 'Watch depth']),
]
STYLE = '''<style>
.oc-sub{text-align:center;margin:0 0 34px}#offer h2{text-align:center}
.oc-grid{display:flex;flex-wrap:wrap;justify-content:center;gap:34px 44px;margin:0 0 40px}
.oc-card{position:relative;width:calc(25% - 33px);background:#fff;border:2px solid #0b0d17;border-radius:14px;padding:12px 12px 16px;box-shadow:4px 5px 0 rgba(11,13,23,.12);transform:rotate(-1deg)}
.oc-card:nth-child(even){transform:rotate(1deg)}
.oc-card::before{content:"";position:absolute;top:-11px;left:50%;width:70px;height:20px;margin-left:-35px;background:#d9ff1f;opacity:.9;transform:rotate(-3deg)}
.oc-card:not(:last-child)::after{content:"";position:absolute;top:36%;right:-40px;width:34px;height:10px;background:radial-gradient(circle,#0b0d17 2.5px,transparent 3px) 0 50%/11px 10px repeat-x;animation:oc-march 1s linear infinite}
.oc-card:nth-child(4)::after{display:none}
@keyframes oc-march{to{background-position:11px 50%}}
.oc-card video,.oc-ph{display:block;width:100%;aspect-ratio:16/9;border-radius:8px;object-fit:cover;background:#0b0d17}
.oc-ph{display:flex;align-items:center;justify-content:center;background:#fff1b8;font:700 26px Caveat,cursive}
.oc-card h3{display:flex;align-items:center;gap:10px;margin:12px 0 4px;font-size:1.15rem}
.oc-card h3 b{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;border:2px solid #0b0d17;background:#ff5a3c;color:#fff;font-size:.95rem}
.oc-card small{display:block;margin:0 0 6px;opacity:.65}.oc-card ul{margin:0;padding-left:18px;font-size:.92rem}
#offer .price-card{max-width:720px;margin:0 auto;text-align:center}
.oc-good{text-align:left;font-size:.85rem;opacity:.8;padding-left:18px}
.oc-all{margin:34px auto 0;max-width:900px}.oc-all summary{cursor:pointer;text-align:center;font-weight:800}
@media(max-width:1000px){.oc-card{width:calc(50% - 22px)}.oc-card::after{display:none}}
@media(max-width:620px){.oc-card{width:100%;max-width:420px}}
@media(prefers-reduced-motion:reduce){.oc-card::after{animation:none!important}}
</style>'''
SCRIPT = ('<script>(function(){var v=document.querySelectorAll(".oc-card video");'
          'if(matchMedia("(prefers-reduced-motion: reduce)").matches){v.forEach(function(x){x.controls=true});return}'
          'var o=new IntersectionObserver(function(e){e.forEach(function(x){if(x.isIntersecting)x.target.play().catch(function(){});else x.target.pause()})},{threshold:.4});'
          'v.forEach(function(x){o.observe(x)})})()</script>')


def cards(counts):
    out = []
    for n, ((title, clip, points), count) in enumerate(zip(CARDS, counts), 1):
        media = (f'<video muted loop playsinline preload="none" poster="/chapters/outreach-{clip}.webp" aria-label="{title}">'
                 f'<source src="/chapters/outreach-{clip}.mp4" type="video/mp4"></video>') if clip else '<div class="oc-ph">Edit and polish</div>'
        items = ''.join(f'<li>{p}</li>' for p in points)
        out.append(f'<article class="oc-card">{media}<h3><b>{n}</b>{title}</h3><small>{count} features</small><ul>{items}</ul></article>')
    return f'<div class="oc-grid">{"".join(out)}</div>'


def redesign(section):
    table = re.search(r'<div class="scroll"><table>.*?</table></div>', section, re.S).group(0)
    price = re.search(r'<div class="price-card best">.*?</a></div>', section, re.S).group(0)
    note = re.search(r'<p class="small muted">(.*?)</p>', price, re.S)
    sentences = re.split(r'(?<=\.)\s+', note.group(1).strip())
    good = '<ul class="oc-good">' + ''.join(f'<li>{s}</li>' for s in sentences) + '</ul>'
    price = price.replace(note.group(0), '') + ''
    price = price[:-len('</div>')] + good + '</div>'
    counts = []
    for row in re.findall(r'<tr>(.*?)</tr>', table, re.S):
        if re.match(r'<td colspan="2"><b>\d', row):
            counts.append(0)
        elif counts and row.startswith('<td'):
            counts[-1] += 1
    if len(counts) != len(CARDS):
        sys.exit(f'expected {len(CARDS)} feature groups, found {len(counts)}')
    total = sum(counts)
    return (f'{MARK}<section id="offer">{STYLE}<div class="container"><h2>Video Outreach: everything you get.</h2>'
            f'<p class="muted oc-sub">{total} features in seven steps.</p>{cards(counts)}{price}'
            f'<details class="oc-all"><summary>See all {total} features</summary>{table}</details></div></section>{SCRIPT}')


def apply(root):
    page = root / 'upgrades/video-outreach/index.html'
    html = page.read_text(encoding='utf-8')
    if MARK in html:
        return print('offer cards already there')
    found = re.findall(r'<section id="offer">.*?</section>', html, re.S)
    if len(found) != 1:
        sys.exit(f'expected one offer section, found {len(found)}')
    missing = [c for _, c, _ in CARDS if c and not (root / f'chapters/outreach-{c}.mp4').exists()]
    if missing:
        sys.exit(f'run apply_upgrade_outreach.py first; missing videos: {missing}')
    page.write_text(html.replace(found[0], redesign(found[0])), encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    apply(pathlib.Path(sys.argv[1]))
