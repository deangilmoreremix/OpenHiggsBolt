"""python3 match_thumbs.py SITE_ROOT -- makes the AI Apps videos start on the picture their thumbnail shows.
Only the video tiles change. Safe to run twice."""
import pathlib
import re
import shutil
import sys

HERE = pathlib.Path(__file__).parent
NEW = '/upgrades/ai-apps/img/walkthrough-22.jpg'
TILE = re.compile(r'(<div class="vid"[^>]*data-src="/upgrades/ai-apps/video/walkthrough\.mp4"[^>]*>)(\s*<img[^>]*>)')

root = pathlib.Path(sys.argv[1])
(root / NEW[1:]).parent.mkdir(parents=True, exist_ok=True)
shutil.copy(HERE / 'media' / 'ai-apps-22s.jpg', root / NEW[1:])


def start(tag, seconds):
    if 'data-start="' in tag:
        return re.sub(r'data-start="[^"]*"', f'data-start="{seconds}"', tag)
    return tag[:-1] + f' data-start="{seconds}">'


def fix(match):
    tag, img = match.groups()
    if 'ai-apps/img/4.jpg' in img:          # this picture is in the video at 5 seconds
        return start(tag, 5.25) + img
    if any(name in img for name in ('ai-apps-poster.jpg', 'ai-apps/img/5.jpg', NEW)):
        return start(tag, 22) + re.sub(r'src="[^"]*"', f'src="{NEW}"', img)
    sys.exit(f'unexpected thumbnail: {img}')


total = 0
for path in sorted(root.rglob('*.html')):
    html = path.read_text(encoding='utf-8')
    fixed, count = TILE.subn(fix, html)
    if count:
        path.write_text(fixed, encoding='utf-8')
        print(path.relative_to(root), count)
        total += count
if not total:
    sys.exit('no AI Apps video tiles found')
print('video tiles set:', total)
