"""python3 swap_links.py SITE_ROOT  -- points the December pages at the checkout links that offer upgrades as add-ons.
Run after offer_box.py. White Label keeps its link: it already includes the other upgrades. Safe to run twice."""
import pathlib
import sys

PAY = 'https://buy.stripe.com/'
SWAPS = {  # old (single product) -> new (same product, with optional upgrades)
    'eVq3cu60A9Uk1XLe6I5Rm1C': 'cNi00icoY9Uk59X4w85Rm1D',  # front end
    '9B6eVcfBa3vW45TaUw5Rm1w': '5kQ3cu2Ood6w31PbYA5Rm1E',  # GO-Viral
    'eVq8wOdt2d6w59X1jW5Rm1x': 'cNi4gy2OofeEauhfaM5Rm1F',  # Video Outreach
    '6oU00ibkU6I88m96Eg5Rm1y': 'bJe00idt2d6w6e19Qs5Rm1G',  # SmartWarmupAI
    'bJe28qdt25E4gSF6Eg5Rm1z': '4gM8wO60A8Qgbyl9Qs5Rm1H',  # SmartAgentSDR
    'aFabJ060A1nO45T9Qs5Rm1A': '8x27sK60AaYo7i58Mo5Rm1I',  # AI Apps
}
root = pathlib.Path(sys.argv[1])
total = 0
for path in sorted(p for p in root.rglob('*') if p.suffix in ('.html', '.js') and p.is_file()):
    text = path.read_text(encoding='utf-8')
    found = sum(text.count(PAY + old) for old in SWAPS)
    if not found:
        continue
    for old, new in SWAPS.items():
        text = text.replace(PAY + old, PAY + new)
    path.write_text(text, encoding='utf-8')
    total += found
    print(path.relative_to(root), found)
print('links replaced:', total)
