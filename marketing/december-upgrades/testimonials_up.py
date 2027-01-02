"""python3 testimonials_up.py SITE_ROOT -- moves the customer stories up to just after the intro video
and adds a "Testimonials" header link, on the sale page and the six upgrade pages."""
import pathlib, re, sys

PAGES = [''] + [f'upgrades/{s}' for s in ('go-viral', 'video-outreach', 'smartwarmupai', 'smartagentsdr', 'ai-apps', 'white-label')]

def section(h, sid):
    m = re.search(r'<section\b[^>]*\bid="%s"' % sid, h)
    assert m, sid
    depth = 0
    for t in re.finditer(r'<section\b|</section>', h[m.start():]):
        depth += -1 if t.group(0) == '</section>' else 1
        if not depth:
            return m.start(), m.start() + t.end()
    raise AssertionError('unclosed ' + sid)

root = pathlib.Path(sys.argv[1])
for page in PAGES:
    f = root / page / 'index.html'
    h = f.read_text()
    if 'href="#stories"' in h:
        print(page or 'sales', 'already done'); continue
    a, b = section(h, 'stories')
    block, h = h[a:b], h[:a] + h[b:]
    end = section(h, 'vsl')[1]
    h = h[:end] + '\n' + block + h[end:]
    h, n = re.subn(r'<a\b[^>]*href="#vsl"[^>]*>Watch</a>', lambda m: m.group(0) + '<a href="#stories">Testimonials</a>', h)
    assert n, 'no header link in ' + (page or 'sales')
    f.write_text(h)
    print(page or 'sales', 'moved; links added', n)
