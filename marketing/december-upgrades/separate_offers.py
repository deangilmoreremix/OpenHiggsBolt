"""python3 separate_offers.py SITE_ROOT -- each December offer is bought on its own.
Puts back the single-product checkout links (undoes swap_links.py) and removes the wording that
offered upgrades as add-ons at another offer's checkout. Safe to run twice."""
import pathlib
import re
import sys

# single-product link -> the same product's link with add-ons
SWAPS = {  # old (single product) -> new (same product, with optional upgrades)
    'eVq3cu60A9Uk1XLe6I5Rm1C': 'cNi00icoY9Uk59X4w85Rm1D',  # front end
    '9B6eVcfBa3vW45TaUw5Rm1w': '5kQ3cu2Ood6w31PbYA5Rm1E',  # GO-Viral
    'eVq8wOdt2d6w59X1jW5Rm1x': 'cNi4gy2OofeEauhfaM5Rm1F',  # Video Outreach
    '6oU00ibkU6I88m96Eg5Rm1y': 'bJe00idt2d6w6e19Qs5Rm1G',  # SmartWarmupAI
    'bJe28qdt25E4gSF6Eg5Rm1z': '4gM8wO60A8Qgbyl9Qs5Rm1H',  # SmartAgentSDR
    'aFabJ060A1nO45T9Qs5Rm1A': '8x27sK60AaYo7i58Mo5Rm1I',  # AI Apps
}

root = pathlib.Path(sys.argv[1])
files = sorted(root.rglob('*.html')) + sorted(root.rglob('*.js'))

WORDS = [
    (r'Optional upgrades can be added at checkout\. White Label already includes[^<]*?five add-ons\.',
     'Upgrades are separate offers, each bought on its own.'),
    (r'Add them at checkout with SmartVideo GO AI, or buy one on its own here\. Each is a one-time payment\. White Label already includes[^<]*?five add-ons\.',
     'Each is a separate offer with its own one-time payment.'),
    (r'You can add upgrades at checkout, or buy any of them on its own from the offer section above\. White Label already includes[^<]*?five add-ons\.',
     'Buy any of them on its own from the offer section above.'),
    (r'Add any of them at checkout or buy one on its own\.', 'Each is bought on its own.'),
    (r', so you don(?:&rsquo;|’)t need those five add-ons', ''),
    (r'If you add White Label at the SmartVideo GO AI checkout, you don(?:&rsquo;|’)t need those five add-ons\. ', ''),
    (r' At the combined SmartVideo GO AI checkout, White Label buyers don(?:&rsquo;|’)t need those five add-ons\.', ''),
    (r', so White Label buyers don(?:&rsquo;|’)t need this add-on', ''),
]

links = words = 0
for path in files:
    text = original = path.read_text(encoding='utf-8')
    for old, new in SWAPS.items():
        links += text.count(new)
        text = text.replace(new, old)
    for pattern, replacement in WORDS:
        text, count = re.subn(pattern, replacement, text)
        words += count
    if text != original:
        path.write_text(text, encoding='utf-8')
print('links put back:', links, 'sentences changed:', words)
left = [str(p.relative_to(root)) for p in files
        if re.search(r'at checkout|five add-ons|this add-on, |combined SmartVideo', p.read_text(encoding='utf-8'))]
if left:
    print('check these for combined-offer wording:', left)
