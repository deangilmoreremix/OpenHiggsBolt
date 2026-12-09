"""
Sourced business-profile extraction from the HTML of pages the crawler already fetched.

Standard library only (html.parser, json, re). Deterministic: no AI, no guessing. Every fact carries the page it came from and how it was
found, with a confidence that reflects the method (structured data > meta tags > page headings). A fact that is not on a page is not invented.
What this does NOT do: read JavaScript-rendered content, follow product pagination, or judge whether an offer is still valid (offers come out
as bare text with no dates, and the app treats them as unreviewed).
"""

from __future__ import annotations

import json
import re
from html.parser import HTMLParser
from typing import Any, Optional
from urllib.parse import urljoin, urlparse

from schemas import (
    BrandProfile,
    BusinessContact,
    BusinessProfile,
    ProductCatalogItem,
    ServiceCatalogItem,
    Testimonial,
)

SOCIAL = {
    "facebook": re.compile(r"^(www\.|m\.)?facebook\.com$"),
    "instagram": re.compile(r"^(www\.)?instagram\.com$"),
    "linkedin": re.compile(r"^(www\.)?linkedin\.com$"),
    "twitter": re.compile(r"^(www\.)?(twitter|x)\.com$"),
    "youtube": re.compile(r"^(www\.|m\.)?youtube\.com$"),
    "tiktok": re.compile(r"^(www\.)?tiktok\.com$"),
}
# Share / intent links are not the business's own page.
SHARE_PATH = re.compile(r"/(sharer|share|intent|dialog|plugins|embed)\b", re.I)
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
TEXT_LIMIT = 400


def _clean(value: Any, limit: int = TEXT_LIMIT) -> str:
    text = re.sub(r"<[^>]*>", " ", str(value or ""))
    text = re.sub(r"[\x00-\x1f\x7f]", " ", text)
    return re.sub(r"\s+", " ", text).strip()[:limit]


_VOID = {"meta", "link", "img", "br", "hr", "input", "source", "area", "base", "col", "embed", "param", "track", "wbr"}


class _Page(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, str] = {}
        self.links: list[tuple[str, str]] = []  # (rel, href)
        self.anchors: list[str] = []
        self.jsonld: list[str] = []
        self.headings: list[tuple[str, str]] = []
        self.videos: list[str] = []
        self.fonts: list[str] = []
        self.quotes: list[str] = []
        self._stack: list[tuple[str, bool]] = []  # (tag, opens a testimonial/review section)
        self._buf: list[str] = []
        self._cap: Optional[str] = None
        self.title = ""

    def handle_starttag(self, tag: str, attrs: list) -> None:
        a = {k: (v or "") for k, v in attrs}
        flagged = bool(re.search(r"testimonial|review", a.get("class", "") + " " + a.get("id", ""), re.I))
        if tag not in _VOID:
            self._stack.append((tag, flagged))
        if tag == "meta":
            key = a.get("property") or a.get("name")
            if key and a.get("content"):
                self.meta[key.lower()] = a["content"]
        elif tag == "link":
            self.links.append((a.get("rel", "").lower(), a.get("href", "")))
            if "fonts.googleapis.com" in a.get("href", ""):
                self.fonts.append(a["href"])
        elif tag == "a" and a.get("href"):
            self.anchors.append(a["href"])
        elif tag in ("video", "source", "iframe") and (a.get("src") or a.get("data-src")):
            self.videos.append(a.get("src") or a.get("data-src"))
        elif tag == "script" and "ld+json" in a.get("type", "").lower():
            self._cap = "jsonld"; self._buf = []
        elif tag in ("h1", "h2", "title", "blockquote"):
            self._cap = tag; self._buf = []

    def handle_endtag(self, tag: str) -> None:
        if self._cap == tag or (self._cap == "jsonld" and tag == "script"):
            text = "".join(self._buf)
            if self._cap == "jsonld":
                self.jsonld.append(text)
            elif tag == "title":
                self.title = _clean(text, 160)
            elif tag in ("h1", "h2"):
                if _clean(text, 160):
                    self.headings.append((tag, _clean(text, 160)))
            elif tag == "blockquote" and any(f for _, f in self._stack) and _clean(text, TEXT_LIMIT):
                self.quotes.append(_clean(text, TEXT_LIMIT))
            self._cap = None; self._buf = []
        # Close the matching open tag (tolerating unclosed children), so a testimonial section only covers what is inside it.
        for i in range(len(self._stack) - 1, -1, -1):
            if self._stack[i][0] == tag:
                del self._stack[i:]
                break

    def handle_data(self, data: str) -> None:
        if self._cap:
            self._buf.append(data)


_LOCAL = {"Restaurant", "Store", "Plumber", "Electrician", "Dentist", "Physician", "Attorney", "Hotel", "Bakery", "CafeOrCoffeeShop", "BarOrPub", "AutoRepair", "RealEstateAgent", "HealthClub", "BeautySalon", "HairSalon", "Florist", "Locksmith", "RoofingContractor", "MovingCompany", "TravelAgency", "LodgingBusiness"}
_NOT_A_BUSINESS = {"Product", "Service", "Review", "Offer", "Event", "Person", "WebPage", "WebSite", "Article", "BlogPosting", "Place", "PostalAddress", "AggregateRating"}


def _types(node: dict) -> set[str]:
    t = node.get("@type")
    return {str(x) for x in (t if isinstance(t, list) else [t])} if t else set()


def _walk(data: Any):
    if isinstance(data, list):
        for x in data:
            yield from _walk(x)
    elif isinstance(data, dict):
        yield data
        for v in data.values():
            if isinstance(v, (dict, list)):
                yield from _walk(v)


def _image(node: dict, base: str) -> Optional[str]:
    img = node.get("image")
    if isinstance(img, list):
        img = img[0] if img else None
    if isinstance(img, dict):
        img = img.get("url")
    return urljoin(base, img) if isinstance(img, str) and img else None


def _price(node: dict) -> Optional[str]:
    offers = node.get("offers")
    if isinstance(offers, list):
        offers = offers[0] if offers else None
    if isinstance(offers, dict) and offers.get("price"):
        return _clean(f"{offers.get('priceCurrency', '')} {offers['price']}".strip(), 60)
    return None


def extract_page(html: str, page_url: str) -> dict:
    """Facts found on ONE page, each tied to this page's URL. Pure; safe to call on any HTML."""
    p = _Page()
    try:
        p.feed(html or "")
    except Exception:  # malformed markup: use what was read before it
        pass
    out: dict[str, Any] = {"url": page_url, "name": [], "address": [], "phone": [], "email": [], "social": {}, "products": [], "services": [],
                           "testimonials": [], "locations": [], "videos": [], "offers": [], "colors": [], "fonts": [], "slogan": None, "headline": None,
                           "description": None, "faqs": [], "jobs": [], "menu_items": [], "listings": [], "credentials": []}
    for raw in p.jsonld:
        try:
            data = json.loads(raw)
        except Exception:
            continue
        for node in _walk(data):
            kinds = _types(node)
            name = _clean(node.get("name"), 160)
            # Structured signals: only what the page's own schema.org data says. A page without them gives nothing here.
            if "Question" in kinds and name:
                ans = node.get("acceptedAnswer")
                out["faqs"].append((_clean(node.get("name"), 200), _clean(ans.get("text") if isinstance(ans, dict) else "", 400)))
            if "JobPosting" in kinds and (node.get("title") or name):
                out["jobs"].append((_clean(node.get("title") or name, 160), _clean(node.get("datePosted"), 40)))
            if "MenuItem" in kinds and name:
                out["menu_items"].append((name, _clean(node.get("description"), TEXT_LIMIT), _price(node)))
            if "RealEstateListing" in kinds and name:
                out["listings"].append((name, _price(node)))
            for key, kind in (("award", "award"), ("hasCredential", "credential"), ("memberOf", "membership")):
                for item in ([node[key]] if isinstance(node.get(key), (str, dict)) else (node.get(key) or [])):
                    text = _clean(item.get("name") if isinstance(item, dict) else item, 160)
                    if text: out["credentials"].append((kind, text))
            rating = node.get("aggregateRating")
            if isinstance(rating, dict) and rating.get("ratingValue") and (rating.get("reviewCount") or rating.get("ratingCount")):
                out["credentials"].append(("rating", _clean(f"{rating['ratingValue']} out of {rating.get('bestRating') or 5} from {rating.get('reviewCount') or rating.get('ratingCount')} reviews, as published by the business", 160)))
            # schema.org has hundreds of business subtypes (Plumber, Dentist, ...) and this code cannot know the hierarchy: a node counts as the business
            # when it is a named organisation type, or it carries its own address/phone and is not one of the things that merely HAVE an address.
            is_local = any(k.endswith("Business") for k in kinds) or bool(kinds & _LOCAL) or bool((node.get("address") or node.get("telephone")) and name and not kinds & _NOT_A_BUSINESS)
            if kinds & {"Organization"} or is_local:
                if name: out["name"].append((name, 0.9, "json-ld"))
                addr = node.get("address")
                if isinstance(addr, dict):
                    parts = [addr.get(k) for k in ("streetAddress", "addressLocality", "addressRegion", "postalCode")]
                    text = _clean(", ".join(str(x) for x in parts if x), 200)
                    if text: out["address"].append((text, 0.9, "json-ld", _clean(addr.get("addressLocality"), 80)))
                elif isinstance(addr, str) and _clean(addr, 200):
                    out["address"].append((_clean(addr, 200), 0.8, "json-ld", ""))
                if node.get("telephone"): out["phone"].append((_clean(node["telephone"], 40), 0.9, "json-ld"))
                if node.get("email"): out["email"].append((_clean(node["email"], 120), 0.9, "json-ld"))
                if node.get("slogan"): out["slogan"] = _clean(node["slogan"], 160)
                same = node.get("sameAs")
                for u in ([same] if isinstance(same, str) else (same or [])):
                    _social(str(u), out["social"])
                if addr and name and is_local:
                    out["locations"].append({"name": name, "address": out["address"][-1][0] if out["address"] else "", "source_url": page_url})
            elif "Product" in kinds and name:
                out["products"].append((name, _clean(node.get("description"), TEXT_LIMIT), _price(node), _image(node, page_url), 0.9))
            elif "Service" in kinds and name:
                out["services"].append((name, _clean(node.get("description"), TEXT_LIMIT), _price(node), _image(node, page_url), 0.9))
            elif "Review" in kinds and node.get("reviewBody"):
                author = node.get("author")
                author = author.get("name") if isinstance(author, dict) else author
                out["testimonials"].append((_clean(node["reviewBody"], TEXT_LIMIT), _clean(author, 80) or None, 0.8))
            elif "Offer" in kinds and (node.get("name") or node.get("description")) and not kinds & {"Product", "Service"}:
                out["offers"].append(_clean(node.get("name") or node.get("description"), 200))
    for href in p.anchors:
        h = href.strip()
        if h.lower().startswith("tel:"):
            out["phone"].append((_clean(h[4:], 40), 0.85, "tel-link"))
        elif h.lower().startswith("mailto:"):
            out["email"].append((_clean(h[7:].split("?")[0], 120), 0.85, "mailto-link"))
        else:
            _social(urljoin(page_url, h), out["social"])
    site = p.meta.get("og:site_name")
    if site: out["name"].append((_clean(site, 160), 0.7, "og:site_name"))
    if p.meta.get("description") or p.meta.get("og:description"):
        out["description"] = _clean(p.meta.get("description") or p.meta.get("og:description"), TEXT_LIMIT)
    if p.meta.get("theme-color") and HEX.match(p.meta["theme-color"].strip()):
        out["colors"].append(p.meta["theme-color"].strip().lower())
    for href in p.fonts:
        for fam in re.findall(r"family=([^&:]+)", href):
            out["fonts"].append(_clean(fam.replace("+", " "), 80))
    h1 = next((t for k, t in p.headings if k == "h1"), None)
    if h1: out["headline"] = h1
    for v in p.videos:
        if re.search(r"youtube\.com/embed|player\.vimeo\.com|\.mp4\b|\.webm\b", v, re.I):
            out["videos"].append(urljoin(page_url, v))
    out["testimonials"] += [(q, None, 0.5) for q in p.quotes]
    out["_headings"] = p.headings
    return out


def _social(url: str, bag: dict) -> None:
    try:
        u = urlparse(url)
    except Exception:
        return
    if u.scheme not in ("http", "https") or not u.hostname or SHARE_PATH.search(u.path) or u.path.strip("/") == "":
        return
    for net, rx in SOCIAL.items():
        if rx.match(u.hostname.lower()) and net not in bag:
            bag[net] = url


def _first(items: list):
    """The highest-confidence (value, confidence, ...) item; the earlier one wins a tie."""
    best = None
    for it in items:
        if best is None or it[1] > best[1]:
            best = it
    return best


def build_profile(website: str, pages: list[dict]) -> BusinessProfile:
    """Merge per-page facts into one profile. Nothing is dropped except duplicates; the most reliable source wins for single-valued fields."""
    prof = BusinessProfile(website=website)
    home = pages[0]["url"] if pages else website
    names = [n for pg in pages for n in pg["name"]]
    best = _first(names)
    if best: prof.name = best[0]
    addrs = [(a, c, m, city, pg["url"]) for pg in pages for (a, c, m, city) in pg["address"]]
    if addrs:
        a = max(addrs, key=lambda x: x[1]); prof.address = a[0]; prof.city = a[3] or None
    for field, attr in (("phone", "phone"), ("email", "email")):
        found = [(v, c, m, pg["url"]) for pg in pages for (v, c, m) in pg[field] if v]
        if found:
            v, c, m, src = max(found, key=lambda x: x[1])
            setattr(prof, attr, BusinessContact(value=v, source_url=src, method=m, confidence=c))
    for pg in pages:
        for net, url in pg["social"].items():
            prof.social_profiles.setdefault(net, url)
    seen: set[str] = set()
    for pg in pages:
        for (n, d, price, img, c) in pg["products"]:
            if n.lower() not in seen:
                seen.add(n.lower()); prof.products.append(ProductCatalogItem(name=n, description=d or None, price=price, image_url=img, source_url=pg["url"], confidence=c))
    seen = set()
    for pg in pages:
        for (n, d, price, img, c) in pg["services"]:
            if n.lower() not in seen:
                seen.add(n.lower()); prof.services.append(ServiceCatalogItem(name=n, description=d or None, price=price, image_url=img, source_url=pg["url"], confidence=c))
    seen = set()
    for pg in pages:
        for (t, who, c) in pg["testimonials"]:
            if t.lower() not in seen:
                seen.add(t.lower()); prof.testimonials.append(Testimonial(text=t, author=who, source_url=pg["url"], confidence=c))
    seen = set()
    for pg in pages:
        for loc in pg["locations"]:
            key = (loc["address"] or loc["name"]).lower()
            if key and key not in seen:
                seen.add(key); prof.locations.append(loc)
    prof.multi_location = len(prof.locations) > 1
    def _uniq(field, make, limit=20):
        seen, out = set(), []
        for pg in pages:
            for row in pg.get(field, []):
                item = make(row, pg["url"]); key = (item.get("question") or item.get("title") or item.get("name") or item.get("text") or "").lower()
                if key and key not in seen and len(out) < limit: seen.add(key); out.append(item)
        return out
    prof.faqs = _uniq("faqs", lambda r, u: {"question": r[0], "answer": r[1] or None, "source_url": u})
    prof.jobs = _uniq("jobs", lambda r, u: {"title": r[0], "posted": r[1] or None, "source_url": u})
    prof.menu_items = _uniq("menu_items", lambda r, u: {"name": r[0], "description": r[1] or None, "price": r[2], "source_url": u}, 40)
    prof.listings = _uniq("listings", lambda r, u: {"name": r[0], "price": r[1], "source_url": u})
    prof.credentials = _uniq("credentials", lambda r, u: {"kind": r[0], "text": r[1], "source_url": u})
    prof.videos = list(dict.fromkeys(v for pg in pages for v in pg["videos"]))
    colors = list(dict.fromkeys(c for pg in pages for c in pg["colors"]))
    fonts = list(dict.fromkeys(f for pg in pages for f in pg["fonts"]))
    slogan = next((pg["slogan"] for pg in pages if pg["slogan"]), None)
    headline = next((pg["headline"] for pg in pages if pg["headline"]), None)
    offers = list(dict.fromkeys(o for pg in pages for o in pg["offers"] if o))
    desc = next((pg["description"] for pg in pages if pg["description"]), None)
    if colors or fonts or slogan or headline or offers or desc:
        prof.brand = BrandProfile(
            primary_color=colors[0] if colors else None, palette=colors, typography=fonts[0] if fonts else None,
            slogan=slogan, headline=headline, messaging=desc,
            offers=offers, source_url=home, confidence=0.7 if (colors or slogan) else 0.5,
        )
    return prof
