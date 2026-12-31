"""Redesigns the offer on each upgrade page as step cards. Safe to run twice.

Usage: python3 apply_offer_cards.py <sale site root>   (video-outreach: run apply_upgrade_outreach.py first, for its videos)

The price card (price, checkout link, limits) and the feature table are reused from the page as it is.
The table is folded under "See all features"; the limits sentences become a visible list.
"""
import pathlib
import re
import shutil
import sys

HERE = pathlib.Path(__file__).parent

MARK = '<!-- offer-cards -->'
# page: (name, unit, [(short title, video or None, highlights taken from the table's feature names)])
PAGES = {
    'video-outreach': ('Video Outreach', [
        ('Record', 'outreach-recorder', ['Screen and camera', 'Teleprompter', 'Camera effects']),
        ('Polish', 'outreach-edit', ['Trim and cut', 'Captions and transcript', 'Text and stickers']),
        ('Voice', 'outreach-ai-intro', ['Clone your own voice', 'Greeting with their details', 'Lip-sync the greeting']),
        ('Landing page', 'outreach-landing-designs', ['33 page designs', 'Booking button', 'Talk live']),
        ('Prospects', 'outreach-import-csv', ['Import a CSV', 'Check websites', 'Up to 500 per campaign']),
        ('Send', 'outreach-email-handoff', ['Email and thumbnails', 'Your own mailbox', 'MP4 and QR per contact']),
        ('Track', 'outreach-engagement', ['Live alerts', 'Who to follow up first', 'Watch depth'])]),
    'ai-apps': ('AI Apps', [
        ('Browse the apps', 'aiapps-search', ['Search and categories', 'Live demos', 'Deployment guides']),
        ('Set up and sell', 'aiapps-deployment-center', ['Setup documentation', 'Deployment Center guide', 'Set your own pricing']),
        ('Training', None, ['Instructor-led training', 'Guided lessons', 'Launch workshops'])]),
    'go-viral': ('GO-Viral', [
        ('Find a prompt', 'goviral-filters', ['Search', 'Filters', 'Categories']),
        ('Use it', 'goviral-copy-prompt', ['Copy the prompt', 'Create this style', 'Personalize a demo']),
        ('Stay in control', 'goviral-views-control', ['Made for small screens'])]),
    'smartagentsdr': ('SmartAgentSDR', [
        ('Build your list', 'sdr-preview', ['Leads database', 'Companies', 'Tables and enrichment']),
        ('Reach out', 'sdr-reach-out', ['Email', 'LinkedIn and WhatsApp', 'Follow-up sequences']),
        ('Reply and close', 'sdr-reply-close', ['Email inbox', 'Pipeline board', 'Analytics']),
        ('Set it up', 'sdr-help', ['Knowledge base', 'Your mailboxes', 'Help guides'])]),
    'smartwarmupai': ('SmartWarmupAI', [
        ('Warm up', 'warmup-warm-up', ['Connect mailboxes', 'Automatic warm-up', 'Ramp settings']),
        ('Campaigns', 'warmup-campaigns', ['Sequences', 'Contacts', 'Templates and forms']),
        ('Replies and deals', 'warmup-replies', ['Inbox', 'CRM', 'Automations']),
        ('Deliverability', 'warmup-deliverability', ['Analytics', 'Placement tests', 'Reports']),
        ('Your team', 'warmup-help-guides', ['Settings', 'Audit log', 'Help guides'])]),
    'white-label': ('White Label', [
        ('What you get', 'whitelabel-included', ['Your own brand', 'Every studio and tool', 'Resale rights']),
        ('Ways to sell it', 'whitelabel-academy', ['Sell software access', 'Sell video services', 'Do both'])]),
}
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
#offer .price-card .btn{max-width:100%;box-sizing:border-box;white-space:normal}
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


def cards(groups, counts):
    out = []
    for n, ((title, clip, points), count) in enumerate(zip(groups, counts), 1):
        media = (f'<video muted loop playsinline preload="none" poster="/chapters/{clip}.webp" aria-label="{title}">'
                 f'<source src="/chapters/{clip}.mp4" type="video/mp4"></video>') if clip else f'<div class="oc-ph">{title}</div>'
        items = ''.join(f'<li>{p}</li>' for p in points)
        out.append(f'<article class="oc-card">{media}<h3><b>{n}</b>{title}</h3><small>{count} features</small><ul>{items}</ul></article>')
    return f'<div class="oc-grid">{"".join(out)}</div>'


def redesign(section, name, groups):
    table = re.search(r'<table>.*?</table>', section, re.S).group(0)
    price = re.search(r'<div class="price-card best">.*?</a></div>', section, re.S).group(0)
    note = re.search(r'<p class="small muted">(.*?)</p>', price, re.S)
    if note:
        sentences = re.split(r'(?<=\.)\s+', note.group(1).strip())
        good = '<ul class="oc-good">' + ''.join(f'<li>{x}</li>' for x in sentences) + '</ul>'
        price = price.replace(note.group(0), '')[:-len('</div>')] + good + '</div>'
    counts = []
    for row in re.findall(r'<tr>(.*?)</tr>', table, re.S):
        if row.startswith('<td colspan="2">'):
            counts.append(0)
        elif counts and row.startswith('<td'):
            counts[-1] += 1
    if len(counts) != len(groups):
        sys.exit(f'{name}: expected {len(groups)} feature groups, found {len(counts)}')
    total = sum(counts)
    return (f'{MARK}<section id="offer">{STYLE}<div class="container"><h2>{name}: everything you get.</h2>'
            f'<p class="muted oc-sub">{total} features in {len(groups)} parts.</p>{cards(groups, counts)}{price}'
            f'<details class="oc-all"><summary>See all {total} features</summary><div class="scroll">{table}</div></details></div></section>{SCRIPT}')


def apply(root):
    (root / 'chapters').mkdir(exist_ok=True)
    for slug, (name, groups) in PAGES.items():
        page = root / f'upgrades/{slug}/index.html'
        html = page.read_text(encoding='utf-8')
        if MARK in html:
            print(f'{slug}: offer cards already there')
            continue
        found = re.findall(r'<section id="offer">.*?</section>', html, re.S)
        if len(found) != 1:
            sys.exit(f'{slug}: expected one offer section, found {len(found)}')
        for _, clip, _ in groups:
            for ext in ('mp4', 'webp') if clip else ():
                target = root / f'chapters/{clip}.{ext}'
                if not target.exists():
                    shutil.copy(HERE / f'media-offer/{clip}.{ext}', target)
        page.write_text(html.replace(found[0], redesign(found[0], name, groups)), encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    apply(pathlib.Path(sys.argv[1]))
