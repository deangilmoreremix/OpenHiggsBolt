# Personalization enhancements — verified implementation status

Source of truth for what actually exists in code. The 100-record `FEATURE_MANIFEST.json`
is aspirational and must not be used as proof of availability. "Worker" = `services/scrapling-worker`;
"UI" = reachable by a customer in the personalization modal. Nothing here is production verified.

| # | Feature | Worker | UI | Notes / remaining |
|---|---|---|---|---|
| 01 | Product images | partial | partial | Assets classified by URL/alt keywords only; JSON-LD product images land in the catalog, not the asset list; no image↔product association |
| 02 | Service images | partial | partial | Same keyword classification; no service association |
| 03 | Brand identity | partial | none | Logos, `theme-color`, messaging, slogan. No typography or palette extraction |
| 04 | Team images | partial | partial | Keyword category only; no caption/Person association |
| 05 | Location images | partial | partial | storefront/office keyword category; not tied to a location ID |
| 06 | Product catalog | done (JSON-LD) | names only | Names go to `productService`; no catalog picker |
| 07 | Service catalog | done (JSON-LD) | names only | As above |
| 08 | Offers | done (provenance kept) | none | Never auto-filled (validity unknown); needs review UI |
| 09 | CTA discovery | done (intent classified) | none | Never auto-filled; needs review UI |
| 10 | Testimonials | done (JSON-LD + class-gated blockquote) | none | Needs review UI |
| 11 | Selling points | missing | none | Schema field exists, nothing populates it |
| 12 | Brand messaging | partial | description only | meta description → `brandDescription` (no-clobber) |
| 13 | Multi-location | done (JSON-LD addresses) | none | No branch selector |
| 14 | Business hours | done (JSON-LD only) | none | No text-based hours, no UI |
| 15 | Website media | partial | none | Video URLs listed; not importable |
| 16–22 | Scene matching, headline, CTA, product/background mapping, voiceover vars, intro/outro | missing | none | Needs deterministic ranker + Step 3 / Advanced panels |
| 23 | Landing-page mapping | missing | none | |
| 24 | Saved business profiles | partial | none | Existing 7-day public cache only; no user-owned snapshot |
| 25 | Bulk preparation | missing | none | |

Delivered so far: Deep / Complete-profile selector, cancel, polling through `/status`, result
normalisation, no-clobber profile autofill, per-hop SSRF validation in the worker, real Scrapling parsing.
Known limits: DNS rebinding (resolve-then-connect) is not pinned; worker job state is in-memory per container;
JS rendering is not yet wired through Scrapling's browser fetcher.
