"""Profile extraction from page HTML, and the worker's auth / cancel behaviour. Run: pytest tests/"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ["BEAM_DISCOVERY_SECRET"] = "s3cret"

from fastapi.testclient import TestClient  # noqa: E402

import app as worker  # noqa: E402
from profile_extract import build_profile, extract_page  # noqa: E402

HOME = "https://acme.example/"
HOME_HTML = """<html><head><title>Acme Plumbing | Tampa</title>
<meta property="og:site_name" content="Acme Plumbing"><meta name="description" content="Fast, tidy plumbing.">
<meta name="theme-color" content="#0A5CFF"><link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400&display=swap" rel="stylesheet">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Plumber","name":"Acme Plumbing","telephone":"+1 813 555 0100",
 "address":{"@type":"PostalAddress","streetAddress":"12 Main St","addressLocality":"Tampa","addressRegion":"FL"},"slogan":"Fixed right, first time",
 "sameAs":["https://www.facebook.com/acmeplumbing","https://www.facebook.com/sharer/sharer.php?u=x"]}</script></head>
<body><h1>Tampa's plumbers</h1><a href="mailto:hello@acme.example?subject=hi">Email</a><a href="tel:+18135550100">Call</a>
<a href="https://www.instagram.com/acme">IG</a><a href="https://twitter.com/intent/tweet?text=x">Tweet</a>
<iframe src="https://www.youtube.com/embed/abc"></iframe>
<div class="testimonials"><blockquote>Fast and tidy.</blockquote></div><blockquote>Not a testimonial: outside any review section</blockquote></body></html>"""
PRODUCT_HTML = """<script type="application/ld+json">[{"@type":"Product","name":"Water heater","description":"Tankless <b>unit</b>","image":"/img/h.jpg",
 "offers":{"@type":"Offer","price":"1200","priceCurrency":"USD"}},{"@type":"Service","name":"Drain cleaning"},
 {"@type":"Review","reviewBody":"Great job","author":{"name":"J. Smith"}}]</script>"""


def test_extracts_sourced_facts_from_the_home_page():
    pg = extract_page(HOME_HTML, HOME)
    prof = build_profile(HOME, [pg])
    assert prof.name == "Acme Plumbing"
    assert prof.address == "12 Main St, Tampa, FL" and prof.city == "Tampa"
    assert prof.phone.value in ("+1 813 555 0100", "+18135550100") and prof.phone.source_url == HOME
    assert prof.email.value == "hello@acme.example" and prof.email.method == "mailto-link"
    assert prof.social_profiles == {"facebook": "https://www.facebook.com/acmeplumbing", "instagram": "https://www.instagram.com/acme"}  # share/intent links are not the business's pages
    assert prof.brand.primary_color == "#0a5cff" and prof.brand.typography == "Open Sans"
    assert prof.brand.slogan == "Fixed right, first time" and prof.brand.headline == "Tampa's plumbers"
    assert prof.videos == ["https://www.youtube.com/embed/abc"]
    assert [t.text for t in prof.testimonials] == ["Fast and tidy."]  # only quotes inside a testimonial/review section


def test_products_services_reviews_come_from_structured_data_with_their_own_page():
    pages = [extract_page(HOME_HTML, HOME), extract_page(PRODUCT_HTML, "https://acme.example/products/heater")]
    prof = build_profile(HOME, pages)
    assert prof.products[0].name == "Water heater" and prof.products[0].price == "USD 1200"
    assert prof.products[0].description == "Tankless unit"  # markup stripped
    assert prof.products[0].image_url == "https://acme.example/img/h.jpg"
    assert prof.products[0].source_url == "https://acme.example/products/heater"
    assert [s.name for s in prof.services] == ["Drain cleaning"]
    assert any(t.author == "J. Smith" and t.source_url.endswith("/products/heater") for t in prof.testimonials)


def test_nothing_is_invented_for_an_empty_or_broken_page():
    assert build_profile(HOME, [extract_page("", HOME)]).name is None
    assert build_profile(HOME, [extract_page("<div><p>unclosed <b>", HOME)]).products == []
    assert build_profile(HOME, []).brand is None
    bad = extract_page('<script type="application/ld+json">{not json</script>', HOME)
    assert build_profile(HOME, [bad]).name is None


def test_the_same_product_on_two_pages_appears_once():
    pages = [extract_page(PRODUCT_HTML, "https://acme.example/a"), extract_page(PRODUCT_HTML, "https://acme.example/b")]
    assert len(build_profile(HOME, pages).products) == 1


def test_multi_location_keeps_two_branches():
    one = '<script type="application/ld+json">{"@type":"LocalBusiness","name":"Acme Tampa","address":{"streetAddress":"1 A St","addressLocality":"Tampa"}}</script>'
    two = '<script type="application/ld+json">{"@type":"LocalBusiness","name":"Acme Miami","address":{"streetAddress":"2 B St","addressLocality":"Miami"}}</script>'
    prof = build_profile(HOME, [extract_page(one, HOME + "tampa"), extract_page(two, HOME + "miami")])
    assert prof.multi_location is True and len(prof.locations) == 2


# ---- auth and cancel -------------------------------------------------------------------------------------------------------------
client = TestClient(worker.app)
H = {"x-internal-service-token": "s3cret"}


def test_health_is_open_but_everything_else_needs_the_token():
    assert client.get("/health").status_code == 200
    assert client.get("/discover/status", params={"job_id": "x"}).status_code == 401
    assert client.get("/discover/status", params={"job_id": "x"}, headers={"x-internal-service-token": "wrong"}).status_code == 401
    assert client.post("/discover", json={"website_url": "https://example.com"}).status_code == 401
    assert client.post("/discover/cancel", params={"job_id": "x"}).status_code == 401
    assert client.get("/discover/status", params={"job_id": "nope"}, headers=H).status_code == 404  # authorised: reaches the handler


def test_fails_closed_when_no_secret_is_configured(monkeypatch):
    monkeypatch.delenv("BEAM_DISCOVERY_SECRET", raising=False)
    monkeypatch.delenv("INTERNAL_FUNCTION_SECRET", raising=False)
    assert client.get("/discover/status", params={"job_id": "x"}).status_code == 503
    monkeypatch.setenv("ALLOW_UNAUTHENTICATED_DEV", "1")
    assert client.get("/discover/status", params={"job_id": "x"}).status_code == 404


def test_cancel_accepts_the_json_body_the_app_sends_and_is_idempotent():
    worker.JOBS["j1"] = {"status": "running", "progress": 0.0}
    r = client.post("/discover/cancel", json={"job_id": "j1"}, headers=H)  # the TypeScript client's call
    assert r.status_code == 200 and r.json()["status"] == "cancelled" and r.json()["changed"] is True
    again = client.post("/discover/cancel", params={"job_id": "j1"}, headers=H)  # also the query form
    assert again.json()["changed"] is False
    assert client.post("/discover/cancel", json={}, headers=H).status_code == 422
    assert client.post("/discover/cancel", json={"job_id": "missing"}, headers=H).status_code == 404


def test_cancelling_a_finished_job_never_changes_it():
    worker.JOBS["j2"] = {"status": "complete", "progress": 1.0}
    r = client.post("/discover/cancel", json={"job_id": "j2"}, headers=H)
    assert r.json() == {"ok": True, "job_id": "j2", "status": "complete", "changed": False}
    assert worker.JOBS["j2"]["status"] == "complete"


STRUCTURED = """<html><head><script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
 {"@type":"Restaurant","name":"Luigi's","address":{"streetAddress":"1 High St","addressLocality":"Leeds"},
  "award":["Best pizza, Leeds Food Awards 2025"],"memberOf":{"@type":"Organization","name":"Slow Food UK"},
  "aggregateRating":{"@type":"AggregateRating","ratingValue":"4.7","reviewCount":"212"},
  "hasMenu":{"@type":"Menu","hasMenuSection":{"@type":"MenuSection","hasMenuItem":[{"@type":"MenuItem","name":"Margherita","description":"Tomato and basil","offers":{"@type":"Offer","price":"9.50","priceCurrency":"GBP"}}]}}},
 {"@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Do you take bookings?","acceptedAnswer":{"@type":"Answer","text":"Yes, online or by phone."}},{"@type":"Question","name":"Do you take bookings?","acceptedAnswer":{"@type":"Answer","text":"duplicate"}}]},
 {"@type":"JobPosting","title":"Line cook","datePosted":"2026-11-01"},
 {"@type":"RealEstateListing","name":"2 bed flat, Headingley","offers":{"@type":"Offer","price":"185000","priceCurrency":"GBP"}}
]}</script></head><body><h1>Luigi's</h1></body></html>"""


def test_structured_signals_come_only_from_the_page_s_own_schema_data():
    pg = extract_page(STRUCTURED, "https://luigis.example/")
    prof = build_profile("https://luigis.example/", [pg])
    assert [f["question"] for f in prof.faqs] == ["Do you take bookings?"]  # the duplicate question is kept once
    assert prof.faqs[0]["answer"] == "Yes, online or by phone." and prof.faqs[0]["source_url"] == "https://luigis.example/"
    assert prof.jobs == [{"title": "Line cook", "posted": "2026-11-01", "source_url": "https://luigis.example/"}]
    assert [m["name"] for m in prof.menu_items] == ["Margherita"] and prof.menu_items[0]["price"]
    assert [l["name"] for l in prof.listings] == ["2 bed flat, Headingley"]
    kinds = {c["kind"] for c in prof.credentials}
    assert kinds == {"award", "membership", "rating"}
    rating = next(c for c in prof.credentials if c["kind"] == "rating")
    assert "4.7" in rating["text"] and "212" in rating["text"] and "as published by the business" in rating["text"]


def test_a_page_without_structured_data_yields_none_of_them():
    prof = build_profile(HOME, [extract_page(HOME_HTML, HOME)])
    assert prof.faqs == [] and prof.jobs == [] and prof.menu_items == [] and prof.listings == [] and prof.credentials == []
    assert build_profile(HOME, [extract_page("<<<not html", HOME)]).faqs == []
