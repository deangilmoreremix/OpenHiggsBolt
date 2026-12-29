"""Takes the upgrades out of the sale page's main bundle offer.

Run in the sale site's root: python3 main-bundle.py
Rewrites index.html (adding an "Upgrades, sold separately" section) and writes vsl-v3/smartvideo-go-vsl-v37.mp4 (the walkthrough without the upgrade parts).
"""
import json
import pathlib
import re
import subprocess

UPGRADES = {  # data-dd slug: name shown on the page
    'go-ai-viral': 'GO-Viral',
    'apps': 'SmartVideo GO AI Apps',
    'outreach': 'Video Outreach',
    'smartwarmupai': 'SmartWarmupAI',
    'agentsdr': 'SmartAgentSDR',
}
CUTS = [(742.75, 753.7), (800.1, 810.0), (849.6, 870.8)]  # GO-Viral, AI Apps, Outreach and Warmup
OLD, NEW = 'vsl-v3/smartvideo-go-vsl-v36.mp4', 'vsl-v3/smartvideo-go-vsl-v37.mp4'

h = open('index.html', encoding='utf-8').read()
assert OLD in h, 'already applied, or not the expected page'


def drop(pattern, text, what, flags=re.S):
    out, n = re.subn(pattern, '', text, flags=flags)
    assert n, 'nothing found for ' + what
    print(f'{what}: removed {n}')
    return out


total = len(re.findall(r'<button[^>]*\bdata-dd="', h))
groups = {}
for slug, name in UPGRADES.items():
    fam = re.search(rf'<button[^>]*data-dd="{slug}"[^>]*data-fam="([^"]+)"', h).group(1)
    groups[fam] = groups.get(fam, 0) + 1
    h = drop(rf'<button[^>]*\bdata-dd="{slug}".*?</button>', h, name + ' video')
    h = drop(rf'<tr><td>{re.escape(name)}</td>.*?</tr>', h, name + ' offer row')
    h = re.sub(rf',?"{slug}":"(?:[^"\\]|\\.)*"', '', h)
h = drop(r'<span class="x">Video Outreach</span><svg class="x".*?</svg>', h, 'scrolling bar')
h = h.replace('branding, publishing and outreach', 'branding and publishing')

left = total - len(UPGRADES)
for pattern in [r'\b{n}(?= (?:studios|studio deep dives|deep dives|recorded walkthroughs|with a deep dive))',
                r'(?<=>All ){n}\b', r'(?<=<span data-total>){n}\b', r'(?<=<div><b>){n}(?=</b><span>studio deep dives)',
                r'(?<=The ){n}(?= studios)']:
    h = re.sub(pattern.format(n=total), str(left), h)


def shift(match):
    t = float(match.group(1))
    return f'data-seek="{int(t - sum(min(t, b) - a for a, b in CUTS if t > a))}"'


# only the walkthrough's chapter buttons move; the tutorial has its own
start = h.index(OLD)
end = h.index('</section>', start)
h = h[:start] + re.sub(r'data-seek="([\d.]+)"', shift, h[start:end]) + h[end:]
h = h.replace(OLD, NEW)
h = h.replace('30+ studios in one place', f'{left} studios in one place')
# the upgrades get their own section right after the sale offer card, marked as sold separately
CARDS = json.loads((pathlib.Path(__file__).parent / 'upgrade-cards.json').read_text(encoding='utf-8'))
cards = ''.join(
    f'<div class="card"><div class="body" style="padding:0">'
    f'<div class="vid" data-src="{video}" data-title="{name} walkthrough" role="button" tabindex="0" aria-label="Play: {name} walkthrough">'
    f'<img loading="lazy" src="{thumb}" alt="{name} walkthrough"><div class="play"><span>&#9654;</span></div><div class="cap">{name}</div></div></div>'
    f'<div class="body"><div class="eyebrow small-e">Sold separately</div><h3>{name}</h3><p class="muted">{what}</p>'
    f'<a class="btn" href="/upgrades/{page}/">See {name}</a></div></div>'
    for page, name, video, thumb, what in CARDS)
section = ('<section id="upgrades"><div class="container"><div class="sec-c"><div class="eyebrow small-e">Not part of the bundle</div>'
           '<h2>Upgrades, <span class="mark">sold separately</span>.</h2>'
           '<p class="muted">These six are optional extras. None of them is included in the December to Remember Sale bundle.</p></div>'
           f'<div class="cols c3" style="margin-top:28px">{cards}</div></div></section>\n')
h, n = re.subn(r'(?=<section id="how")', lambda m: section, h)
assert n == 1, 'how-it-works section not found'
open('index.html', 'w', encoding='utf-8').write(h)
print(f'studios: {total} -> {left}; per group removed: {groups}')

keep = ' + '.join(f'between(t\\,{a}\\,{b})' for a, b in CUTS)
# the Video Outreach screen arrives before its narration: hold the previous frame until the cut (25 fps)
graph = (f"[0:v]split[a][b];[a][b]freezeframes=first=21205:last=21240:replace=21204,"
         f"select=not({keep}),setpts=N/FRAME_RATE/TB[v]")
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', OLD,
                '-filter_complex', graph, '-map', '[v]', '-map', '0:a',
                '-af', f"aselect=not({keep}),asetpts=N/SR/TB",
                '-c:v', 'libx264', '-crf', '23', '-preset', 'medium', '-c:a', 'aac', '-b:a', '96k',
                '-movflags', '+faststart', NEW], check=True)
