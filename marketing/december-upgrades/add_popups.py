"""python3 add_popups.py SITE_ROOT  -- puts each upgrade page's own exit popup back.
The popup text comes from dist/upgrades/*/index.html; the script is the live sale page's, adjusted per page.
Run before swap_links.py so the popup buttons get the current checkout links. Safe to run twice."""
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent
SLUGS = ['go-viral', 'video-outreach', 'smartwarmupai', 'smartagentsdr', 'ai-apps', 'white-label']
DIALOG = re.compile(r'<dialog class="bye".*?</dialog>', re.S)

root = pathlib.Path(sys.argv[1])
script = (root / 'sale' / 'december-sale.js').read_text(encoding='utf-8')
for old, new in [
    ("var KEY = 'december-signoff-seen'", "var KEY = 'december-signoff-seen:' + location.pathname"),
    ("(n === 1 ? ' studio' : ' studios')", "(n === 1 ? ' item' : ' items')"),
    ("if (e.target.closest('.bye-go')) { e.preventDefault(); close(true); }", "if (e.target.closest('.bye-go')) return;"),
]:
    if old not in script:
        sys.exit(f'popup script changed, not found: {old}')
    script = script.replace(old, new)
(root / 'upgrades' / 'bye.js').write_text(script, encoding='utf-8')

for slug in SLUGS:
    path = root / 'upgrades' / slug / 'index.html'
    html = path.read_text(encoding='utf-8')
    dialog = DIALOG.search((HERE / 'dist' / 'upgrades' / slug / 'index.html').read_text(encoding='utf-8')).group(0)
    if 'id="offer"' not in html or '/sale/december-sale.css' not in html:
        sys.exit(f'{path}: offer section or popup styles missing')
    html = DIALOG.sub('', html)
    html, swapped = re.subn(r'src="(/sale/december-sale\.js|/upgrades/bye\.js)[^"]*"', 'src="/upgrades/bye.js"', html)
    if swapped != 1 or html.count('</body>') != 1:
        sys.exit(f'{path}: page structure has changed')
    path.write_text(html.replace('</body>', dialog + '</body>'), encoding='utf-8')
    print(slug, 'popup added')
