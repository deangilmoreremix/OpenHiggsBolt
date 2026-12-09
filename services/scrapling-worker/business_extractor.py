"""
Pure, credit-free business-fact extraction from already-fetched pages.

Every fact keeps its source page URL, extraction method and a heuristic
confidence (not a probability). Nothing is invented: a missing value stays
empty. Parsing uses Scrapling's Selector.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any, Iterable
from urllib.parse import urljoin, urlparse

from scrapling.parser import Selector

from schemas import (
    BrandProfile, BusinessContact, BusinessHours, BusinessProfile, CallToAction,
    Offer, ProductCatalogItem, ServiceCatalogItem, Testimonial,
)

_DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
_OFFER_RE = re.compile(
    r"(\b\d{1,2}\s?% off\b|\$\s?\d+(?:\.\d\d)? off\b|\bfree (?:estimate|quote|consultation|shipping|delivery)\b"
    r"|\bspecial offer\b|\blimited[- ]time\b|\bbuy one,? get one\b)", re.I)
_CTA_INTENTS = (
    ("booking", re.compile(r"\b(book|reserve|reservation|schedule|appointment)\b", re.I)),
    ("purchase", re.compile(r"\b(shop now|buy|order|add to cart|checkout)\b", re.I)),
    ("quote", re.compile(r"\b(get a? ?(free )?(quote|estimate)|request a? ?(quote|estimate))\b", re.I)),
    ("contact", re.compile(r"\b(contact|call us|call now|get in touch|email us)\b", re.I)),
)
_MAX_ITEMS = 50


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _as_list(v: Any) -> list:
    if v is None:
        return []
    return v if isinstance(v, list) else [v]


def _types(node: dict) -> set[str]:
    return {str(t).lower() for t in _as_list(node.get("@type"))}


def _flatten(node: Any) -> Iterable[dict]:
    if isinstance(node, list):
        for n in node:
            yield from _flatten(n)
    elif isinstance(node, dict):
        yield node
        for key in ("@graph", "itemListElement", "hasOfferCatalog", "makesOffer", "subOrganization", "department"):
            if key in node:
                yield from _flatten(node[key])
        item = node.get("item")
        if isinstance(item, (dict, list)):
            yield from _flatten(item)


def json_ld_nodes(page: Selector) -> list[dict]:
    out: list[dict] = []
    for el in page.css('script[type="application/ld+json"]'):
        raw = (el.text or "").strip()
        if not raw:
            continue
        try:
            out.extend(_flatten(json.loads(raw)))
        except (ValueError, TypeError):
            continue
    return out


def _s(v: Any) -> str | None:
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return None


def _image(v: Any, base: str) -> str | None:
    for item in _as_list(v):
        url = item.get("url") if isinstance(item, dict) else item
        url = _s(url)
        if url and not url.startswith("data:"):
            absolute = urljoin(base, url)
            if urlparse(absolute).scheme in ("http", "https"):
                return absolute
    return None


def _address(addr: Any) -> tuple[str | None, str | None]:
    if isinstance(addr, str):
        return _s(addr), None
    if isinstance(addr, dict):
        parts = [_s(addr.get(k)) for k in ("streetAddress", "addressLocality", "addressRegion", "postalCode")]
        city = _s(addr.get("addressLocality"))
        text = ", ".join(p for p in parts if p)
        return (text or None), city
    return None, None


def _price(offers: Any) -> str | None:
    for o in _as_list(offers):
        if isinstance(o, dict):
            price = o.get("price") if o.get("price") is not None else o.get("lowPrice")
            if price is not None and str(price).strip():
                cur = _s(o.get("priceCurrency")) or ""
                return f"{cur} {price}".strip()
    return None


def _hours(node: dict, url: str) -> list[BusinessHours]:
    out: list[BusinessHours] = []
    for spec in _as_list(node.get("openingHoursSpecification")):
        if not isinstance(spec, dict):
            continue
        for d in _as_list(spec.get("dayOfWeek")):
            day = str(d).rsplit("/", 1)[-1].lower()
            if day in _DAYS:
                out.append(BusinessHours(day=day, open=_s(spec.get("opens")), close=_s(spec.get("closes")),
                                         source_url=url, confidence=0.9))
    return out


def _cta_intent(text: str, href: str) -> str | None:
    hay = f"{text} {urlparse(href).path}"
    for intent, rx in _CTA_INTENTS:
        if rx.search(hay):
            return intent
    return None


_NON_BUSINESS = {"product", "service", "review", "offer", "videoobject", "person", "website", "webpage",
                 "breadcrumblist", "imageobject", "postaladdress", "listitem", "itemlist", "aggregaterating"}


def _is_business(node: dict, kinds: set[str]) -> bool:
    """Any schema.org business/organization-like node: by type, or by having contact/location fields."""
    if kinds & _NON_BUSINESS:
        return False
    if kinds & {"organization", "localbusiness"} or any(k.endswith(("business", "store", "restaurant")) for k in kinds):
        return True
    return bool(node.get("name")) and any(node.get(f) for f in ("address", "telephone", "openingHoursSpecification"))


def extract_business_profile(pages: dict[str, str], website_url: str) -> BusinessProfile:
    """Build one profile from {page_url: html}. The first entry should be the homepage."""
    profile = BusinessProfile(website=website_url, extraction_method="scrapling_static", extracted_at=_now())
    host = (urlparse(website_url).hostname or "").lower()
    seen_prod: set[str] = set()
    seen_svc: set[str] = set()
    seen_quote: set[str] = set()
    seen_cta: set[str] = set()
    seen_offer: set[str] = set()
    location_keys: set[str] = set()
    brand = BrandProfile(source_url=website_url, confidence=0.6)
    brand_touched = False

    for url, html in pages.items():
        if not html:
            continue
        try:
            page = Selector(html, url=url)
        except Exception:
            continue

        for node in json_ld_nodes(page):
            kinds = _types(node)
            if _is_business(node, kinds):
                addr, city = _address(node.get("address"))
                tel, mail = _s(node.get("telephone")), _s(node.get("email"))
                profile.name = profile.name or _s(node.get("name"))
                if addr and not profile.address:
                    profile.address, profile.city = addr, city
                if tel and not profile.phone:
                    profile.phone = BusinessContact(value=tel, source_url=url, method="json-ld", confidence=0.9)
                if mail and not profile.email:
                    profile.email = BusinessContact(value=mail.replace("mailto:", ""), source_url=url, method="json-ld", confidence=0.9)
                for link in _as_list(node.get("sameAs")):
                    link = _s(link)
                    if link:
                        h = (urlparse(link).hostname or "").lower().removeprefix("www.")
                        key = h.split(".")[0] if h else ""
                        if key and key not in profile.social_profiles:
                            profile.social_profiles[key] = link
                if not profile.opening_hours:
                    profile.opening_hours = _hours(node, url)
                if addr:
                    lk = addr.lower()
                    if lk not in location_keys:
                        location_keys.add(lk)
                        profile.locations.append({
                            "location_id": f"loc_{len(location_keys)}", "name": _s(node.get("name")),
                            "address": addr, "city": city, "phone": tel, "source_url": url,
                            "method": "json-ld", "confidence": 0.85,
                        })
                slogan = _s(node.get("slogan"))
                if slogan and not brand.slogan:
                    brand.slogan, brand_touched = slogan, True
                logo = _image(node.get("logo"), url)
                if logo and logo not in brand.logo_variants:
                    brand.logo_variants.append(logo)
                    brand_touched = True
            if "product" in kinds:
                name = _s(node.get("name"))
                if name and name.lower() not in seen_prod and len(profile.products) < _MAX_ITEMS:
                    seen_prod.add(name.lower())
                    profile.products.append(ProductCatalogItem(
                        name=name, description=_s(node.get("description")), price=_price(node.get("offers")),
                        image_url=_image(node.get("image"), url), source_url=url, confidence=0.9))
            if "service" in kinds:
                name = _s(node.get("name"))
                if name and name.lower() not in seen_svc and len(profile.services) < _MAX_ITEMS:
                    seen_svc.add(name.lower())
                    profile.services.append(ServiceCatalogItem(
                        name=name, description=_s(node.get("description")), price=_price(node.get("offers")),
                        image_url=_image(node.get("image"), url), source_url=url, confidence=0.9))
            if "review" in kinds:
                body = _s(node.get("reviewBody"))
                author = node.get("author")
                author = _s(author.get("name")) if isinstance(author, dict) else _s(author)
                if body and body not in seen_quote and len(profile.testimonials) < 20:
                    seen_quote.add(body)
                    profile.testimonials.append(Testimonial(text=body, author=author, source_url=url, confidence=0.9))
            if "offer" in kinds and (_s(node.get("description")) or _s(node.get("name"))):
                text = _s(node.get("description")) or _s(node.get("name"))
                if text and text not in seen_offer and _OFFER_RE.search(text):
                    seen_offer.add(text)
                    profile.offers.append(Offer(text=text, valid_until=_s(node.get("priceValidUntil")),
                                                source_url=url, method="json-ld", confidence=0.8))
            if "videoobject" in kinds:
                v = _s(node.get("contentUrl")) or _s(node.get("embedUrl"))
                if v and v not in profile.videos:
                    profile.videos.append(urljoin(url, v))

        # Page-level facts.
        for el in page.css("video[src], video source[src]"):
            v = urljoin(url, el.attrib.get("src", ""))
            if urlparse(v).scheme in ("http", "https") and v not in profile.videos:
                profile.videos.append(v)
        for el in page.css("blockquote"):
            cls = (el.attrib.get("class", "") + " " + (el.parent.attrib.get("class", "") if el.parent else "")).lower()
            text = el.get_all_text(strip=True)
            if ("testimonial" in cls or "review" in cls) and text and text not in seen_quote and len(profile.testimonials) < 20:
                seen_quote.add(text)
                profile.testimonials.append(Testimonial(text=text, author=None, source_url=url, confidence=0.5))
        for el in page.css("h1, h2, h3, p, li"):
            text = el.get_all_text(strip=True)
            if 8 <= len(text) <= 140 and _OFFER_RE.search(text) and text not in seen_offer and len(profile.offers) < 20:
                seen_offer.add(text)
                profile.offers.append(Offer(text=text, source_url=url, method="page-text", confidence=0.5))
        for el in page.css("a[href]"):
            href = urljoin(url, el.attrib.get("href", "").strip())
            if urlparse(href).scheme not in ("http", "https") or href in seen_cta:
                continue
            text = el.get_all_text(strip=True)[:80]
            intent = _cta_intent(text, href)
            if intent and text and len(profile.ctas) < 30:
                seen_cta.add(href)
                profile.ctas.append(CallToAction(url=href, text=text, intent=intent, source_url=url,
                                                 confidence=0.7 if (urlparse(href).hostname or "").lower() == host else 0.5))

        # Brand messaging from the homepage only (first page).
        if url == next(iter(pages)):
            def meta(sel: str) -> str | None:
                els = page.css(sel)
                return _s(els[0].attrib.get("content")) if len(els) else None
            profile.name = profile.name or meta('meta[property="og:site_name"]')
            desc = meta('meta[name="description"]') or meta('meta[property="og:description"]')
            if desc:
                brand.messaging, brand_touched = desc, True
            h1 = page.css("h1")
            if len(h1):
                brand.headline = _s(h1[0].get_all_text(strip=True)); brand_touched = brand_touched or bool(brand.headline)
            theme = meta('meta[name="theme-color"]')
            if theme and re.fullmatch(r"#[0-9a-fA-F]{3,8}", theme):
                brand.primary_color, brand_touched = theme, True

    if brand_touched:
        profile.brand = brand
    profile.multi_location = len(profile.locations) > 1
    return profile
