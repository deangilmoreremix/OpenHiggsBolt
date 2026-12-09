import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from business_extractor import extract_business_profile  # noqa: E402

HOME = """<html><head>
<meta property="og:site_name" content="Acme Plumbing"><meta name="description" content="Fast, honest plumbing.">
<meta name="theme-color" content="#0a5">
<script type="application/ld+json">%s</script></head><body>
<h1>Plumbers you can trust</h1><p>Free estimate on every job</p>
<a href="/book">Book online</a><a href="/shop">Shop now</a><a href="/contact">Contact us</a><a href="javascript:void(0)">Book now</a>
<video src="/tour.mp4"></video></body></html>"""

LD = json.dumps([
    {"@type": "Plumber", "name": "Acme Plumbing", "telephone": "555-0100",
     "address": {"streetAddress": "1 Main St", "addressLocality": "Austin", "addressRegion": "TX"},
     "sameAs": ["https://www.facebook.com/acme"],
     "openingHoursSpecification": [{"dayOfWeek": ["Monday", "Tuesday"], "opens": "08:00", "closes": "17:00"}]},
    {"@type": "LocalBusiness", "name": "Acme North", "address": "9 North Rd, Dallas"},
    {"@type": "Service", "name": "Drain cleaning", "description": "Clears clogs"},
])
SHOP = """<html><body><script type="application/ld+json">%s</script></body></html>""" % json.dumps({
    "@type": "Product", "name": "Faucet", "image": "/f.jpg",
    "offers": {"@type": "Offer", "price": "49.00", "priceCurrency": "USD"}})


def build():
    return extract_business_profile(
        {"https://acme.example/": HOME % LD, "https://acme.example/shop": SHOP}, "https://acme.example/")


def test_facts_keep_source_and_method():
    p = build()
    assert p.name == "Acme Plumbing"
    assert p.phone.value == "555-0100" and p.phone.method == "json-ld" and p.phone.source_url == "https://acme.example/"
    assert p.social_profiles["facebook"].endswith("/acme")
    assert [h.day for h in p.opening_hours] == ["monday", "tuesday"]
    assert p.services[0].name == "Drain cleaning"


def test_product_price_stays_blank_when_missing_and_image_absolute():
    p = build()
    assert p.products[0].price == "USD 49.00"
    assert p.products[0].image_url == "https://acme.example/f.jpg"
    assert p.products[0].source_url == "https://acme.example/shop"


def test_multi_location_and_offers_ctas_videos():
    p = build()
    assert p.multi_location and len(p.locations) == 2
    assert {c.intent for c in p.ctas} >= {"booking", "purchase", "contact"}
    assert any("Free estimate" in o.text and o.method == "page-text" for o in p.offers)
    assert p.videos == ["https://acme.example/tour.mp4"]
    assert p.brand.headline == "Plumbers you can trust" and p.brand.primary_color == "#0a5"


def test_empty_page_yields_empty_profile():
    p = extract_business_profile({"https://a.example/": "<html></html>"}, "https://a.example/")
    assert p.products == [] and p.offers == [] and p.brand is None and p.phone is None
