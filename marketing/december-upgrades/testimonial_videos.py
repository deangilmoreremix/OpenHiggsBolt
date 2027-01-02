"""python3 testimonial_videos.py SITE_ROOT -- adds the ten testimonial videos (from pull request 596)
to their customer story cards on the sale page and the six upgrade pages. Keeps every existing picture."""
import pathlib, sys, urllib.request

SRC = 'https://raw.githubusercontent.com/deangilmoreremix/OpenHiggsBolt/8243a74faf275e34d99ce7409edd3bd16137c09d/public/testimonials/'
NAMES = 'adam charles daniel jason kimberly louie mark maya mike terri'.split()
PAGES = [''] + ['upgrades/' + s for s in ('go-viral', 'video-outreach', 'smartwarmupai', 'smartagentsdr', 'ai-apps', 'white-label')]
EXTRA = ('<style>.stories .svid{display:block;width:100%;aspect-ratio:16/9;border-radius:12px;background:#000}</style>'
         "<script>document.addEventListener('play',function(e){if(e.target.classList&&e.target.classList.contains('svid'))"
         "document.querySelectorAll('video.svid').forEach(function(v){if(v!==e.target)v.pause()})},true)</script>")

root = pathlib.Path(sys.argv[1])
out = root / 'upgrades/stories/videos'
out.mkdir(parents=True, exist_ok=True)
for n in NAMES:
    for ext in ('mp4', 'jpg', 'vtt'):
        (out / f'{n}.{ext}').write_bytes(urllib.request.urlopen(SRC + f'{n}.{ext}', timeout=60).read())

for page in PAGES:
    f = root / page / 'index.html'
    h = f.read_text()
    if 'class="svid"' in h:
        print(page or 'sales', 'already done'); continue
    for n in NAMES:
        i = h.find(f'src="/upgrades/stories/{n}.jpg"')
        assert i > 0, (page, n)
        at = h.index('</div>', i) + len('</div>')
        v = (f'<video class="svid" controls playsinline preload="none" poster="/upgrades/stories/videos/{n}.jpg" '
             f'aria-label="{n.title()} story video"><source src="/upgrades/stories/videos/{n}.mp4" type="video/mp4">'
             f'<track kind="captions" srclang="en" label="English" src="/upgrades/stories/videos/{n}.vtt"></video>')
        h = h[:at] + v + h[at:]
    h = h.replace('</body>', EXTRA + '</body>', 1)
    f.write_text(h)
    print(page or 'sales', 'added', h.count('class="svid"'))
