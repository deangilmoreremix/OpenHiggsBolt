"""Adds the feature chapters to the December sale page. Safe to run twice.

Run from anywhere: python3 apply_chapters.py <sale site root>

Puts each chapter-*.html before the "Every studio" section of index.html and copies its
CSS, JS and pictures into <root>/chapters/. It edits nothing else, so it can run on top of
whichever version of the page is being published.
"""
import pathlib
import shutil
import sys

HERE = pathlib.Path(__file__).parent
ANCHOR = '<section class="ddsec" id="studios">'
CHAPTERS = ['chapter-modal.html', 'chapter-free.html', 'chapter-thumbs.html', 'chapter-pages.html']
MARK = '<!-- feature-chapters -->'


def apply(root):
    page = root / 'index.html'
    html = page.read_text(encoding='utf-8')
    if MARK not in html:
        for needle in (ANCHOR, '</head>', '</body>'):
            if html.count(needle) != 1:
                sys.exit(f'expected exactly one {needle!r} in {page}, found {html.count(needle)}')
        body = ''.join((HERE / name).read_text(encoding='utf-8') for name in CHAPTERS)
        html = html.replace(ANCHOR, f'{MARK}\n{body}{ANCHOR}')
        html = html.replace('</head>', '<link rel="stylesheet" href="/chapters/go-chapters.css"></head>')
        html = html.replace('</body>', '<script src="/chapters/go-chapters.js" defer></script></body>')
        page.write_text(html, encoding='utf-8')
    else:
        print('chapters already in the page; refreshing files only (restore index.html to change the copy)')
    out = root / 'chapters'
    out.mkdir(exist_ok=True)
    for f in [HERE / 'go-chapters.css', HERE / 'go-chapters.js', *sorted((HERE / 'media').iterdir())]:
        shutil.copy(f, out / f.name)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    apply(pathlib.Path(sys.argv[1]))
