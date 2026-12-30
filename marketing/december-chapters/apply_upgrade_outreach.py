"""Adds the Video Outreach feature videos to its upgrade page. Safe to run twice.

Run from anywhere: python3 apply_upgrade_outreach.py <sale site root>

Puts one section before the offer on upgrades/video-outreach/index.html and copies the videos into
<root>/chapters/. It edits nothing else, so it can run on top of whichever version is being published.
Card text is the voiceover script (../feature-videos/voiceover/narration.json).
"""
import json
import pathlib
import shutil
import sys

from apply_chapters import HERE, path, step

MARK = '<!-- outreach-features -->'
# Draws each row's arrow on scroll. go-chapters.js is not used: a click on its step videos opens full screen, not play.
ARROWS = ('<script>if(!matchMedia("(prefers-reduced-motion: reduce)").matches){var o=new IntersectionObserver(function(e){'
          'e.forEach(function(x){if(x.isIntersecting){x.target.classList.add("drawn");o.unobserve(x.target)}})},{threshold:.15});'
          'var s=document.getElementById("outreach-features");s.classList.add("gc-armed");'
          's.querySelectorAll(".gc-row").forEach(function(r){o.observe(r)})}</script>')
ANCHOR = '<section id="offer">'
STEPS = [
    ('campaign-types', 'Start a campaign'), ('recorder', 'Record once'), ('camera-effects', 'Change your background'),
    ('teleprompter', 'Use the teleprompter'), ('recording-checks', 'Check your recording'), ('ai-intro', 'Say each name'),
    ('page-wording', 'Write your page once'), ('landing-designs', 'Pick a page design'),
    ('thumbnail-designer', 'Design the thumbnail'), ('import-csv', 'Upload your list'), ('duplicates', 'Tidy duplicates'),
    ('research', 'Research their website'), ('draft-pages', 'Draft a page from facts'), ('review-approve', 'Review and approve'),
    ('generate', 'Generate the campaign'), ('personal-page', 'A page per prospect'), ('share-dialog', 'Share it'),
    ('email-thumbnails', 'Email thumbnails'), ('email-handoff', 'Hand off to your email'), ('exports', 'Download the files'),
    ('sent-status', 'Follow each status'), ('engagement', 'See who watched'), ('follow-up', 'Know who to follow up'),
    ('reuse-video', 'Reuse your video'),
]


def section():
    said = json.loads((HERE.parent / 'feature-videos/voiceover/narration.json').read_text(encoding='utf-8'))
    steps = []
    for slug, title in STEPS:
        name = f'outreach-{slug}'
        text = said[name].replace('A I ', 'AI ').replace('Q R ', 'QR ').replace('C S V ', 'CSV ')
        # step() plays nothing with sound; these cards get controls so the voiceover can be heard.
        card = step(len(steps), {'clip': name, 'title': title, 'text': text})
        steps.append(card.replace('<video muted loop playsinline', '<video controls playsinline').replace('aria-label="How to use: ', 'aria-label="'))
    rows = ''.join(f'<div class="gc-row">{path(len(steps[i:i + 3]))}{"".join(steps[i:i + 3])}</div>' for i in range(0, len(steps), 3))
    return ('<section id="outreach-features" class="gc"><div class="container"><div class="sec-c">'
            '<div class="eyebrow">Video Outreach</div><h2>Every step, <span class="mark">one video each</span>.</h2>'
            f'<p class="muted lead">Press play to see and hear each one.</p></div><div class="gc-features">{rows}</div></div></section>' + ARROWS)


def apply(root):
    page = root / 'upgrades/video-outreach/index.html'
    html = page.read_text(encoding='utf-8')
    if MARK not in html:
        for needle in (ANCHOR, '</head>'):
            if html.count(needle) != 1:
                sys.exit(f'expected exactly one {needle!r} in {page}, found {html.count(needle)}')
        html = html.replace(ANCHOR, f'{MARK}\n{section()}{ANCHOR}')
        if '/chapters/go-chapters.css' not in html:
            html = html.replace('</head>', '<link rel="stylesheet" href="/chapters/go-chapters.css"></head>')
        page.write_text(html, encoding='utf-8')
    out = root / 'chapters'
    out.mkdir(exist_ok=True)
    for f in [HERE / 'go-chapters.css', *sorted((HERE / 'media-outreach').iterdir())]:
        shutil.copy(f, out / f.name)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    apply(pathlib.Path(sys.argv[1]))
