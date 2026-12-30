"""python3 offer_box.py SITE_ROOT  -- adds the always-on-screen offer box to the sale and six upgrade pages.
Safe to run twice."""
import pathlib
import re
import sys

PAY = 'https://buy.stripe.com/'
# folder: (name, was, now, checkout)
OFFERS = {
    '': ('SmartVideo GO', 299, 99, 'eVq3cu60A9Uk1XLe6I5Rm1C'),
    'go-viral': ('GO-Viral', 99, 49, '9B6eVcfBa3vW45TaUw5Rm1w'),
    'video-outreach': ('Video Outreach', 399, 49, 'eVq8wOdt2d6w59X1jW5Rm1x'),
    'smartwarmupai': ('SmartWarmupAI', 499, 99, '6oU00ibkU6I88m96Eg5Rm1y'),
    'smartagentsdr': ('SmartAgentSDR', 499, 99, 'bJe28qdt25E4gSF6Eg5Rm1z'),
    'ai-apps': ('AI Apps', 597, 199, 'aFabJ060A1nO45T9Qs5Rm1A'),
    'white-label': ('White Label', 999, 499, 'aFabJ0ex66I859XgeQ5Rm1B'),
}

# The links that offer upgrades as add-ons (see swap_links.py), used when a page already carries them.
NEW = {
    'eVq3cu60A9Uk1XLe6I5Rm1C': 'cNi00icoY9Uk59X4w85Rm1D',
    '9B6eVcfBa3vW45TaUw5Rm1w': '5kQ3cu2Ood6w31PbYA5Rm1E',
    'eVq8wOdt2d6w59X1jW5Rm1x': 'cNi4gy2OofeEauhfaM5Rm1F',
    '6oU00ibkU6I88m96Eg5Rm1y': 'bJe00idt2d6w6e19Qs5Rm1G',
    'bJe28qdt25E4gSF6Eg5Rm1z': '4gM8wO60A8Qgbyl9Qs5Rm1H',
    'aFabJ060A1nO45T9Qs5Rm1A': '8x27sK60AaYo7i58Mo5Rm1I',
}

CSS = ('<style id="obox-css">'
       '#obox{position:fixed;right:18px;bottom:18px;z-index:200;width:304px;box-sizing:border-box;background:#fff;color:#0d0f1a;border:2px solid #0d0f1a;'
       'border-radius:20px;overflow:hidden;box-shadow:5px 5px 0 #0d0f1a;padding:16px 18px 18px;text-align:left;line-height:1.35}'
       '#obox:before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background:linear-gradient(90deg,#dc2000,#d4005a 55%,#9400ff)}'
       '#obox .otag{display:inline-block;background:#fff0ec;color:#c22a12;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;border-radius:99px;padding:4px 10px}'
       '#obox .oname{display:block;font-size:19px;font-weight:800;margin:10px 0 2px}'
       '#obox .oprice{display:flex;align-items:baseline;gap:10px}'
       '#obox s{color:#6b6f7e;font-size:20px;font-weight:700;text-decoration-color:#e8371d;text-decoration-thickness:2px}'
       '#obox b{font-size:34px;font-weight:900}#obox .oonce{font-size:13px;color:#555a6a}'
       '#obox a.obuy{display:block;margin-top:12px;background:linear-gradient(90deg,#dc2000,#d4005a 55%,#9400ff);color:#fff;text-align:center;font-weight:800;text-decoration:none;border-radius:99px;padding:12px 14px}'
       '#obox a.obuy:hover{filter:brightness(1.1)}'
       '#obox button{position:absolute;top:8px;right:10px;border:0;background:none;color:#0d0f1a;font-size:22px;line-height:1;cursor:pointer;padding:4px}'
       '#obox.min{width:auto;padding:10px 14px}#obox.min .otag,#obox.min .oname,#obox.min .oonce,#obox.min button{display:none}'
       '#obox.min a.obuy{margin-top:6px}#obox.min b{font-size:24px}'
       '@media(max-width:760px){#obox,#obox.min{left:8px;right:8px;bottom:8px;width:auto;display:flex;align-items:center;justify-content:space-between;gap:10px;'
       'padding:8px 10px 8px 14px;border-top-width:2px;border-radius:99px}'
       '#obox .otag,#obox .oname,#obox .oonce,#obox button{display:none}#obox a.obuy,#obox.min a.obuy{margin:0;padding:11px 18px;white-space:nowrap}'
       '#obox b,#obox.min b{font-size:24px}#obox s{font-size:17px}body{padding-bottom:84px}}'
       '@media print{#obox{display:none}}'
       '</style>')

SCRIPT = ('<script id="obox-js">(function(){var b=document.getElementById("obox");'
          'b.querySelector("button").onclick=function(){b.classList.add("min")}})();</script>')


def box(name, was, now, link):
    return (f'<aside id="obox" aria-label="Offer for {name}"><button type="button" aria-label="Make this box smaller">&times;</button>'
            f'<span class="otag">December to Remember Sale</span><span class="oname">{name} is ${now}, one time.</span>'
            f'<span class="oprice"><s aria-label="was ${was}">${was}</s> <b>${now}</b> <span class="oonce">one-time payment</span></span>'
            f'<a class="obuy" href="{PAY}{link}">Get it for ${now} &rarr;</a></aside>')


def apply(root):
    for folder, (name, was, now, link) in OFFERS.items():
        path = root / 'upgrades' / folder / 'index.html' if folder else root / 'index.html'
        html = path.read_text(encoding='utf-8')
        html = re.sub(r'<style id="obox-css">.*?</style>|<aside id="obox".*?</aside>|<script id="obox-js">.*?</script>', '', html, flags=re.S)
        link = next((new for new in (NEW.get(link), link) if new and PAY + new in html), link)
        if PAY + link not in html or html.count('</head>') != 1 or html.count('</body>') != 1:
            sys.exit(f'{path}: checkout link or page structure has changed; check before adding the box')
        html = html.replace('</head>', CSS + '</head>').replace('</body>', box(name, was, now, link) + SCRIPT + '</body>')
        path.write_text(html, encoding='utf-8')
        print(path.relative_to(root), f'${was} -> ${now}')


if __name__ == '__main__':
    apply(pathlib.Path(sys.argv[1]))
