"""Reviews: a star rating only when the page marks it up; the site's own average only when it publishes one."""
import json
from business_extractor import extract_business_profile

URL = "https://cafe.test/"


def page(ld):
    return f'<html><head><script type="application/ld+json">{json.dumps(ld)}</script></head><body><h1>Cafe</h1></body></html>'


def test_review_markup_keeps_rating_and_author():
    p = extract_business_profile({URL: page({"@context": "https://schema.org", "@type": "LocalBusiness", "name": "Cafe",
        "review": [{"@type": "Review", "reviewBody": "Best espresso in town, friendly staff.", "author": {"@type": "Person", "name": "Ana"},
                    "reviewRating": {"@type": "Rating", "ratingValue": "5"}}]})}, URL)
    t = p.testimonials[0]
    assert (t.author, t.rating, t.kind) == ("Ana", 5.0, "review")


def test_published_average_is_copied_not_computed():
    p = extract_business_profile({URL: page({"@context": "https://schema.org", "@type": "LocalBusiness", "name": "Cafe",
        "aggregateRating": {"@type": "AggregateRating", "ratingValue": "4.6", "reviewCount": "128", "bestRating": "5"}})}, URL)
    r = p.rating_summary
    assert (r.value, r.count, r.best, r.source_url) == (4.6, 128, 5.0, URL)


def test_no_rating_means_none_and_junk_is_ignored():
    p = extract_business_profile({URL: page({"@context": "https://schema.org", "@type": "LocalBusiness", "name": "Cafe",
        "aggregateRating": {"@type": "AggregateRating", "ratingValue": "lots"}})}, URL)
    assert p.rating_summary is None
