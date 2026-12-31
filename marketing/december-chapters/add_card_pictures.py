"""Puts each page's own screenshot on the offer cards that have no video. Safe to run twice.

Usage: python3 add_card_pictures.py <sale site root>   (after apply_offer_cards.py)
"""
import pathlib
import sys

# page: {card title: picture number in upgrades/<page>/img/}
PICTURES = {
    'ai-apps': {'Training': 2},
    'go-viral': {'Stay in control': 4},
    'smartagentsdr': {'Reach out': 9, 'Reply and close': 10},
    'smartwarmupai': {'Warm up': 2, 'Campaigns': 3, 'Replies and deals': 4, 'Deliverability': 6},
    'white-label': {'What you get': 3},
}
STYLE = '<style>img.oc-pic{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px}</style>'

root = pathlib.Path(sys.argv[1])
for slug, cards in PICTURES.items():
    page = root / f'upgrades/{slug}/index.html'
    html = page.read_text(encoding='utf-8')
    for title, n in cards.items():
        tile = f'<div class="oc-ph">{title}</div>'
        if tile not in html:
            continue
        src = f'/upgrades/{slug}/img/{n}.jpg'
        if not (root / src.lstrip('/')).exists():
            sys.exit(f'missing picture {src}')
        html = html.replace(tile, f'<img class="oc-pic" loading="lazy" src="{src}" alt="{title}">')
    if 'img.oc-pic{' not in html:
        html = html.replace('</head>', STYLE + '</head>')
    page.write_text(html, encoding='utf-8')
    print(slug, html.count('class="oc-pic"'), 'pictures')
