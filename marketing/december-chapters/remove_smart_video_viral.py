"""Smart Video Viral does not come with GO-Viral: takes the name out of every page. Safe to run twice.

Usage: python3 remove_smart_video_viral.py <sale site root>
"""
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1])
left = {}
for page in root.rglob('*.html'):
    old = page.read_text(encoding='utf-8')
    new = re.sub(r'\s*GO-Viral is also known as Smart Video Viral, and one payment covers it\.', '', old)
    new = re.sub(r'GO-Viral (?:&amp;|&|and) Smart Video Viral', 'GO-Viral', new)
    if new != old:
        page.write_text(new, encoding='utf-8')
        print(page.relative_to(root), 'changed')
    n = len(re.findall(r'(?i)smart[ -]?video[ -]?viral', new))
    if n:
        left[str(page.relative_to(root))] = n
if left:
    sys.exit(f'name still present: {left}')
