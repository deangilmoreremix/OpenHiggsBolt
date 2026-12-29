"""Gives every video on a page a real picture and a start time, from video-starts.json.

python3 apply_starts.py page.html [more.html ...]     (run once, on a freshly built page)
"""
import html
import json
import pathlib
import re
import sys

STARTS = json.loads((pathlib.Path(__file__).parent / 'video-starts.json').read_text())


def attr(tag, name):
    m = re.search(rf'\s{name}="([^"]*)"', tag)
    return html.unescape(m.group(1)) if m else ''


def set_attr(tag, name, value):
    value = html.escape(value, quote=True)
    if re.search(rf'\s{name}="', tag):
        return re.sub(rf'(\s{name}=")[^"]*"', lambda m: m.group(1) + value + '"', tag)
    return tag[:-1] + f' {name}="{value}">'


# text that the light theme left unreadable: dark on the black counts box, white on white cards, grey on black
READABLE = ('<style>.stats b{color:#fff}.stats span,.stats small,.stats div>span{color:#c9ced8}'
            '.rcard .rt strong{color:var(--ink)}.rcard details{background:transparent}'
            '.win span{background:#fff}.ddplayer .win span{background:#0a0b0f}</style>')


# studios whose picture was nearly black: the second to show and start at, or None to use the large player's picture
DARK = {'lipsync': 6, 'media': 57, 'design-agent': 66, 'layers': None, 'edit': None, 'skills': None}


def studio_player(m):
    before, tag = m.groups()
    start = attr(tag, 'data-start')
    if start:
        tag = set_attr(re.sub(r'\sdata-start="[^"]*"', '', tag), 'data-src', f'{attr(tag, "data-src").split("#")[0]}#t={start}')
    return before + tag


def studio_list(m):
    button, name, img = m.groups()
    if name not in DARK:
        return m.group(0)
    at = DARK[name]
    if at is not None:
        poster = f'/upgrades/thumbs/list-{name}.jpg'
        button = set_attr(button.rstrip(), 'data-poster', poster)
        button = set_attr(button, 'data-src', f'{attr(button, "data-src").split("#")[0]}#t={at}')
    return button + set_attr(img, 'src', attr(button, 'data-poster'))


def apply(page):
    assert '</head>' in page
    page = page.replace('</head>', READABLE + '</head>', 1)
    counts = {'videos': 0, 'pictures': 0, 'panel': 0}

    def player(m):
        tag, inner = m.group(1), m.group(2)
        src = attr(tag, 'data-src')
        if not src:
            return m.group(0)
        img = re.search(r'<img[^>]*>', inner)
        key = '|'.join((src.split('#')[0], attr(img.group(0), 'src') if img else '', attr(tag, 'data-start')))
        found = STARTS.get(key)
        assert found, 'video not scanned: ' + key
        counts['videos'] += 1
        if found['thumb']:
            counts['pictures'] += 1
            if img:
                inner = inner.replace(img.group(0), set_attr(img.group(0), 'src', found['thumb']))
            else:
                picture = f'<img loading="lazy" src="{found["thumb"]}" alt="{html.escape(attr(tag, "data-title"), quote=True)}">'
                inner, n = re.subn(r'<span class="ph"[^>]*>[^<]*</span>', '', inner)
                inner = picture + inner
        # a start time is always written, even 0, so no older one can take over
        if "start" in found:
            end = attr(tag, 'data-end')
            if end:
                # keep the clip as long as it was
                length = float(end) - float(attr(tag, 'data-start') or 0)
                tag = set_attr(tag, 'data-end', f'{max(float(end), found["start"] + length):g}')
            tag = set_attr(tag, 'data-start', f'{found["start"]:g}')
        return tag + inner + '<div class="play"'

    page = re.sub(r'(<div class="vid[^"]*"[^>]*>)((?:(?!<div class="vid)(?!<div class="play").){0,1500})<div class="play"',
                  player, page, flags=re.S)

    def panel(m):
        tag = m.group(0)
        if 'data-poster=' not in tag:
            return tag
        src, poster = attr(tag, 'data-src').split('#')[0], attr(tag, 'data-poster')
        found = STARTS.get('|'.join((src, poster, '')))
        assert found, f'panel video not scanned: {src}|{poster}'
        counts['panel'] += 1
        if found['thumb']:
            tag = set_attr(tag, 'data-poster', found['thumb'])
        # a start time is always written, even 0, so no older one can take over
        if "start" in found:
            tag = set_attr(tag, 'data-src', f'{src}#t={found["start"]:g}')
        return tag

    page = re.sub(r'<(?:button|div)[^>]*\sdata-src="[^"]*"[^>]*>', panel, page)
    # The studio player swaps its video address for the list's, which carries #t=. A data-start on it as
    # well gives the address two times, and browsers then ignore both; so its time goes in the address.
    page = re.sub(r'(<div class="(?:win )?ddplayer[^"]*"[^>]*>(?:(?!<div class="vid).){0,600})(<div class="vid[^>]*>)', studio_player, page, flags=re.S)
    page = re.sub(r'(<button[^>]*\sdata-dd="([^"]+)"[^>]*>\s*)(<img[^>]*>)', studio_list, page)
    return page, counts


if __name__ == '__main__':
    for name in sys.argv[1:]:
        path = pathlib.Path(name)
        page, counts = apply(path.read_text(encoding='utf-8'))
        path.write_text(page, encoding='utf-8')
        print(path.parent.name or path.name, counts)
