#!/usr/bin/env python3
"""Contact sheet from extracted frames. usage: pm17-contact-sheet.py <out.jpg> <cols> <cellW> <cellH> <label::image>...
Pure layout (Pillow): no rendering of video content happens here."""
import sys
from PIL import Image, ImageDraw, ImageFont
out, cols, cw, ch = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
items = [a.split('::', 1) for a in sys.argv[5:]]
cap = 22
rows = (len(items) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * (ch + cap)), (24, 24, 27))
d = ImageDraw.Draw(sheet)
try:
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
except Exception:
    f = ImageFont.load_default()
for i, (label, path) in enumerate(items):
    x, y = (i % cols) * cw, (i // cols) * (ch + cap)
    im = Image.open(path).convert('RGB')
    im.thumbnail((cw, ch))
    sheet.paste(im, (x + (cw - im.width) // 2, y + cap))
    d.text((x + 6, y + 4), label, fill=(230, 230, 235), font=f)
sheet.save(out, quality=88)
print(out, sheet.size)
