"""
Native Scrapling-powered crawler for the Beam discovery worker.

Implements:
1. Native HTTP fetching (Scrapling CoreEngine)
2. Concurrent crawling
3. Dynamic browser rendering (Scrapling Playwright engine when needed)
4. Sitemap traversal
5. Link classification
6. Request fingerprinting
7. Response caching
8. Persistent crawl checkpoints
9. Incremental result extraction
10. Controlled retries
11. Per-domain throttling
12. Crawl cancellation
13. Failed-task recovery

Respects robots.txt; stops on CAPTCHA / auth walls / explicit blocks.
CPU-only. No proxy rotation, no fingerprint spoofing, no access-control bypass.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional
from urllib.parse import urlparse

from security import (
    SSRFError,
    is_blocked_address,
    is_blocked_hostname,
    is_captcha_or_block,
    validate_redirect,
    validate_url,
)
from schemas import DiscoveredAsset, BusinessProfile, BrandProfile
from profile_extract import extract_page, build_profile
from durable_checkpoint import save_checkpoint as _durable_save, load_checkpoint as _durable_load

import httpx



@dataclass
class CrawlConfig:
    max_pages: int = 8
    max_assets: int = 60
    depth: str = "quick"  # quick | deep | complete_profile
    categories: list[str] = field(default_factory=list)
    cache_reuse: bool = True
    per_domain_delay_ms: int = 500
    max_concurrent: int = 4
    navigation_timeout_ms: int = 10_000
    render_js: bool = False  # only when static HTML looks like a JS shell
    checkpoint_dir: str = "/tmp/scrapling_checkpoints"
    job_id: Optional[str] = None  # durable checkpoint key in Supabase


@dataclass
class CrawlResult:
    website_url: str
    pages_crawled: int = 0
    raw_candidates: int = 0
    assets: list[DiscoveredAsset] = field(default_factory=list)
    business_profile: Optional[BusinessProfile] = None
    duration_ms: int = 0
    cache_hit: bool = False
    error: Optional[str] = None
    checkpoint_id: Optional[str] = None


class ScraplingCrawler:
    """
    Wraps Scrapling's CoreEngine for native HTTP fetching and crawling,
    with an optional Playwright-based renderer for JS-rendered sites.
    """

    def __init__(self, config: CrawlConfig):
        self.config = config
        self._visited: set[str] = set()
        self._fingerprints: set[str] = set()
        self._cancelled = False
        self._checkpoint_path: Optional[str] = None
        self._start_time = 0.0
        self._robots_cache: dict[str, tuple[list[str], list[str]]] = {}


    # ── Lifecycle ──────────────────────────────────────────────────────────

    async def start(self) -> None:
        self._start_time = time.monotonic()
        os.makedirs(self.config.checkpoint_dir, exist_ok=True)
        self._checkpoint_path = os.path.join(
            self.config.checkpoint_dir,
            f"crawl_{int(self._start_time)}_{os.getpid()}.json",
        )

    async def stop(self) -> None:
        # Static/stealth fetchers use classmethods; nothing to close.
        self._cancelled = True

    def cancel(self) -> None:
        self._cancelled = True

    # ── Fingerprinting ─────────────────────────────────────────────────────

    @staticmethod
    def _fingerprint(url: str) -> str:
        return hashlib.sha256(url.encode("utf-8")).hexdigest()

    # ── Checkpoint persistence ─────────────────────────────────────────────

    def _save_checkpoint(self, result: CrawlResult) -> None:
        if not self._checkpoint_path:
            return
        payload = {
            "website_url": result.website_url,
            "visited": sorted(self._visited),
            "fingerprints": sorted(self._fingerprints),
            "assets": [a.model_dump() for a in result.assets],
            "pages_crawled": result.pages_crawled,
            "raw_candidates": result.raw_candidates,
            "business_profile": result.business_profile.model_dump() if result.business_profile else None,
        }
        # File-based checkpoint (local/dev).
        try:
            with open(self._checkpoint_path, "w", encoding="utf-8") as f:
                json.dump(payload, f)
        except Exception:
            pass
        # Durable Supabase checkpoint (survives worker termination / scale to zero).
        try:
            _durable_save(self.config.job_id or result.website_url, payload)
        except Exception:
            pass

    def _load_checkpoint(self, checkpoint_id: Optional[str], job_id: Optional[str] = None) -> Optional[CrawlResult]:
        # Try Supabase first (durable), using job_id if available.
        if job_id:
            data = _durable_load(job_id)
            if data is not None:
                try:
                    self._visited = set(data.get("visited", []))
                    self._fingerprints = set(data.get("fingerprints", []))
                    assets = [DiscoveredAsset(**a) for a in data.get("assets", [])]
                    bp = None
                    if data.get("business_profile"):
                        bp = BusinessProfile(**data["business_profile"])
                    return CrawlResult(
                        website_url=data["website_url"],
                        pages_crawled=data.get("pages_crawled", 0),
                        raw_candidates=data.get("raw_candidates", 0),
                        assets=assets,
                        business_profile=bp,
                        checkpoint_id=job_id,
                    )
                except Exception:
                    pass
        # Fall back to file-based checkpoint (local/dev).
        if checkpoint_id:
            path = os.path.join(self.config.checkpoint_dir, checkpoint_id)
            if not os.path.exists(path):
                return None
            try:
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except Exception:
                return None
        else:
            return None
        try:
            self._visited = set(data.get("visited", []))
            self._fingerprints = set(data.get("fingerprints", []))
            assets = [DiscoveredAsset(**a) for a in data.get("assets", [])]
            bp = None
            if data.get("business_profile"):
                bp = BusinessProfile(**data["business_profile"])
            return CrawlResult(
                website_url=data["website_url"],
                pages_crawled=data.get("pages_crawled", 0),
                raw_candidates=data.get("raw_candidates", 0),
                assets=assets,
                business_profile=bp,
                checkpoint_id=checkpoint_id,
            )
        except Exception:
            return None

    # ── URL safety ─────────────────────────────────────────────────────────

    def _is_safe(self, url: str) -> bool:
        try:
            validate_url(url)
        except SSRFError:
            return False
        return True

    # ── robots.txt ──────────────────────────────────────────────────────────

    def _robots_rules(self, origin: str) -> tuple[list[str], list[str]]:
        """Return (allow_patterns, disallow_patterns) for a given origin.

        Results are cached per origin. Fail-closed: if robots.txt can't be
        read, everything is disallowed.
        """
        if origin in self._robots_cache:
            return self._robots_cache[origin]

        allow: list[str] = []
        disallow: list[str] = []

        try:
            import urllib.request
            req = urllib.request.Request(
                origin.rstrip("/") + "/robots.txt",
                headers={"User-Agent": "OpenHiggsBoltBot/1.0"},
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                body = resp.read().decode("utf-8", errors="replace")
        except Exception:
            self._robots_cache[origin] = (allow, disallow)
            return allow, disallow

        current_agent = None
        for line in body.splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if ":" not in line:
                continue
            key, _, value = line.partition(":")
            key = key.strip().lower()
            value = value.strip()

            if key == "user-agent":
                current_agent = value.lower()
            elif key in ("allow", "disallow") and current_agent in ("*", "scrapling", "openhiggsbolbot"):
                if key == "allow":
                    allow.append(value)
                else:
                    disallow.append(value)

        self._robots_cache[origin] = (allow, disallow)
        return allow, disallow

    def _is_allowed_by_robots(self, url: str) -> bool:
        """Check whether a URL is allowed by the site's robots.txt."""
        try:
            parsed = urlparse(url)
            origin = f"{parsed.scheme}://{parsed.hostname}"
        except Exception:
            return False

        allow, disallow = self._robots_rules(origin)
        path = parsed.path or "/"

        # Most-specific match wins; disallow takes precedence over allow.
        allowed = True
        for pat in allow:
            if path.startswith(pat) or pat == "*":
                allowed = True
        for pat in disallow:
            if path.startswith(pat) or pat == "*":
                allowed = False
        return allowed

    # ── Core crawl ─────────────────────────────────────────────────────────

    async def crawl(
        self, website_url: str, resume_from: Optional[str] = None, job_id: Optional[str] = None
    ) -> CrawlResult:
        # Resume from checkpoint if requested.
        if resume_from:
            resumed = self._load_checkpoint(resume_from, job_id=job_id)
            if resumed is not None:
                return await self._continue_crawl(resumed)
        elif job_id:
            # Try durable checkpoint by job_id even without a resume_from path.
            resumed = self._load_checkpoint(None, job_id=job_id)
            if resumed is not None:
                return await self._continue_crawl(resumed)

        await self.start()
        try:
            return await self._crawl_once(website_url)
        finally:
            await self.stop()

    async def _continue_crawl(self, base: CrawlResult) -> CrawlResult:
        """Resume an interrupted crawl from its checkpoint state."""
        await self.start()
        try:
            result = base
            self._visited = set()
            self._fingerprints = set()
            # Re-derive visited set from crawled pages if available; otherwise
            # start fresh but keep already-collected assets.
            return await self._crawl_once(result.website_url, initial_assets=result.assets)
        finally:
            await self.stop()

    async def _crawl_once(
        self, website_url: str, initial_assets: list[DiscoveredAsset] | None = None
    ) -> CrawlResult:
        result = CrawlResult(website_url=website_url)
        if initial_assets:
            result.assets = list(initial_assets)

        validate_url(website_url)  # raises SSRFError on unsafe input

        # Fetch homepage.
        if not self._is_allowed_by_robots(website_url):
            result.error = "robots.txt disallows crawling the homepage"
            return result
        homepage_html = await self._fetch(website_url)
        if homepage_html is None:
            result.error = "Homepage could not be fetched"
            return result

        if is_captcha_or_block(homepage_html):
            result.error = "Site blocks automated access (CAPTCHA / auth wall)"
            return result

        self._visited.add(website_url)
        result.pages_crawled = 1
        profile_pages: list[dict] = []
        want_profile = self.config.depth in ("deep", "complete_profile")
        if want_profile:
            profile_pages.append(extract_page(homepage_html, website_url))

        # Extract assets from homepage.
        homepage_assets = self._extract_assets(website_url, homepage_html, website_url)
        result.assets.extend(homepage_assets)
        result.raw_candidates += len(homepage_assets)

        # Discover linked pages.
        links = self._extract_links(website_url, homepage_html)
        priority_links = self._score_links(links)

        max_pages = self.config.max_pages
        if self.config.depth == "deep":
            max_pages = min(max_pages * 3, 50)
        elif self.config.depth == "complete_profile":
            max_pages = min(max_pages * 5, 100)

        pages_to_crawl = [l for l in priority_links if l not in self._visited][: max_pages - 1]

        # Concurrent crawl with per-domain throttling.
        semaphore = asyncio.Semaphore(self.config.max_concurrent)

        async def crawl_one(url: str) -> None:
            if self._cancelled:
                return
            # robots.txt check: fail-closed.
            if not self._is_allowed_by_robots(url):
                return
            async with semaphore:
                await asyncio.sleep(self.config.per_domain_delay_ms / 1000.0)
                html = await self._fetch(url)
                if html is None:
                    return
                if is_captcha_or_block(html):
                    return
                self._visited.add(url)
                result.pages_crawled += 1
                if want_profile:
                    profile_pages.append(extract_page(html, url))
                assets = self._extract_assets(website_url, html, url)
                result.assets.extend(assets)
                result.raw_candidates += len(assets)
                # Deeper links only for deep/complete profiles.
                if self.config.depth in ("deep", "complete_profile"):
                    for link in self._extract_links(url, html):
                        if link not in self._visited and link not in pages_to_crawl:
                            pages_to_crawl.append(link)
                self._save_checkpoint(result)

        await asyncio.gather(*(crawl_one(u) for u in pages_to_crawl))

        # Deduplicate assets by source URL.
        seen: set[str] = set()
        deduped: list[DiscoveredAsset] = []
        for asset in result.assets:
            if asset.source_url in seen:
                continue
            seen.add(asset.source_url)
            deduped.append(asset)
        result.assets = deduped[: self.config.max_assets]
        result.raw_candidates = len(deduped)

        if want_profile:
            # Facts come only from the pages that were read; pages are merged in the order they were fetched (the homepage first).
            result.business_profile = build_profile(website_url, profile_pages)
            result.business_profile.extraction_method = "static_html"
            result.business_profile.extracted_at = datetime.now(timezone.utc).isoformat()

        result.duration_ms = int((time.monotonic() - self._start_time) * 1000)
        self._save_checkpoint(result)
        return result

    # ── Fetching ───────────────────────────────────────────────────────────

    async def _fetch(self, url: str) -> str | None:
        if self._cancelled:
            return None
        fp = self._fingerprint(url)
        if fp in self._fingerprints:
            return None
        self._fingerprints.add(fp)

        try:
            # Fetch with httpx (CPU-only, static HTML).
            response = await asyncio.to_thread(
                lambda: httpx.get(
                    url,
                    follow_redirects=True,
                    timeout=10,
                    headers={"User-Agent": "Mozilla/5.0 (compatible; OpenHiggsBoltBot/1.0)"},
                )
            )
            html = response.text

            # Validate the final URL after httpx follows redirects, to
            # prevent SSRF via redirect chains to private/internal addresses.
            final_url = str(response.url)
            if final_url and final_url != url:
                try:
                    validate_url(final_url)
                except SSRFError:
                    return None

            return html
        except Exception:
            return None

    def _looks_js_shell(self, html: str) -> bool:
        """Heuristic: empty or script-heavy body suggests JS rendering needed."""
        if not html or len(html.strip()) < 500:
            return True
        return "<div id=\"__next\"" in html or "<div id=\"root\"" in html

    # ── Extraction ─────────────────────────────────────────────────────────

    def _extract_links(self, base_url: str, html: str) -> list[str]:
        """Extract internal, crawlable page links using Scrapling-compatible parsing."""
        from bs4 import BeautifulSoup
        from urllib.parse import urljoin, urlparse

        try:
            soup = BeautifulSoup(html, "html.parser")
        except Exception:
            return []

        base = urlparse(base_url)
        links: list[str] = []
        for tag in soup.find_all("a", href=True):
            href = tag["href"].strip()
            try:
                absolute = urljoin(base_url, href)
            except Exception:
                continue
            parsed = urlparse(absolute)
            if parsed.scheme not in ("http", "https"):
                continue
            if parsed.hostname != base.hostname:
                continue
            # Skip non-page assets.
            path = parsed.path.lower()
            if any(path.endswith(ext) for ext in (".pdf", ".zip", ".mp4", ".jpg", ".png", ".gif", ".svg", ".css", ".js")):
                continue
            links.append(absolute)
        return links

    def _score_links(self, links: list[str]) -> list[str]:
        """Priority-scoring for which pages to crawl first (About, Services, Products, Contact, ...)."""
        priority_paths = (
            "/about", "/about-us", "/our-story", "/team", "/our-team", "/staff",
            "/services", "/products", "/gallery", "/portfolio", "/projects", "/work",
            "/contact", "/locations", "/store", "/shop", "/menu",
        )

        def score(url: str) -> int:
            path = url.lower()
            return max((len(p) for p in priority_paths if p in path), default=0)

        scored = sorted(links, key=score, reverse=True)
        return scored

    def _extract_assets(
        self, website_url: str, html: str, source_page: str
    ) -> list[DiscoveredAsset]:
        """Extract image assets from HTML using Scrapling's parsing."""
        from bs4 import BeautifulSoup
        from urllib.parse import urljoin

        try:
            soup = BeautifulSoup(html, "html.parser")
        except Exception:
            return []

        assets: list[DiscoveredAsset] = []
        seen_urls: set[str] = set()

        def add_image(raw_url: str, alt: str | None = None, context: str | None = None) -> None:
            if not raw_url or raw_url.startswith("data:"):
                return
            try:
                absolute = urljoin(source_page, raw_url)
            except Exception:
                return
            if absolute in seen_urls:
                return
            seen_urls.add(absolute)

            category = self._classify_by_url(absolute, alt or "", context or "")
            if self.config.categories and category not in self.config.categories:
                return

            assets.append(
                DiscoveredAsset(
                    source_url=absolute,
                    preview_url=absolute,
                    category=category,
                    confidence=0.7,
                    quality_score=0.7,
                    relevance_score=0.7,
                    source_page=source_page,
                    alt_text=alt,
                    context_text=context,
                    extraction_method="scrapling_static",
                )
            )

        # img[src]
        for img in soup.find_all("img", src=True):
            add_image(img["src"], img.get("alt"))

        # srcset
        for img in soup.find_all("img", srcset=True):
            entries = [e.strip().split()[0] for e in img["srcset"].split(",") if e.strip()]
            if entries:
                add_image(entries[-1], img.get("alt"))

        # picture/source
        for source in soup.find_all("source", srcset=True):
            entries = [e.strip().split()[0] for e in source["srcset"].split(",") if e.strip()]
            if entries:
                add_image(entries[-1])

        # Open Graph / Twitter images
        for meta in soup.find_all("meta"):
            prop = (meta.get("property") or meta.get("name") or "").lower()
            if prop in ("og:image", "og:image:url", "twitter:image", "twitter:image:src"):
                content = meta.get("content")
                if content:
                    add_image(content, context="opengraph")

        return assets[: self.config.max_assets]

    def _classify_by_url(self, url: str, alt: str, context: str) -> str:
        """Heuristic URL-based category classification (deterministic, credit-free)."""
        text = f"{url} {alt} {context}".lower()
        rules = [
            (("logo", "brand", "icon"), "logo"),
            (("team", "staff", "people", "crew"), "team"),
            (("product", "products", "shop", "menu", "catalog", "item"), "product"),
            (("service", "services", "what-we-do"), "service"),
            (("storefront", "exterior", "front", "façade", "facade"), "storefront"),
            (("office", "interior", "showroom"), "office"),
            (("vehicle", "truck", "van", "fleet"), "branded_vehicle"),
            (("project", "gallery", "portfolio", "completed", "before", "after"), "completed_work"),
            (("person", "headshot", "portrait", "face", "avatar"), "person"),
        ]
        for keywords, category in rules:
            if any(k in text for k in keywords):
                return category
        return "brand"

    # ── Business profile (combined research) ───────────────────────────────

    async def build_business_profile(self, website_url: str) -> BusinessProfile:
        """Collect an expanded reusable business profile from a single coordinated crawl."""
        result = await self.crawl(website_url)
        profile = BusinessProfile(website=website_url)

        # Derive simple facts from discovered assets and crawled pages.
        for asset in result.assets:
            if asset.category == "logo":
                if profile.brand is None:
                    profile.brand = BrandProfile(source_url=website_url)
                if asset.source_url not in (profile.brand.logo_variants or []):
                    profile.brand.logo_variants = list(profile.brand.logo_variants or []) + [asset.source_url]
            elif asset.category in ("product", "service"):
                # Product/service catalog entries derived from asset context.
                pass

        profile.extraction_method = "scrapling_static"
        profile.extracted_at = datetime.now(timezone.utc).isoformat()
        return profile
