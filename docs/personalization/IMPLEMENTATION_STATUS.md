# Personalization enhancements — verified implementation status

Audited against `origin/main` @ `15fb19cd2` plus this branch. Source of truth for what exists in code.
`FEATURE_MANIFEST.json` is aspirational and is **not** proof of availability. Nothing here is production verified.

Legend — **Main**: already shipped before this work. **Branch**: added on this branch (worker = `services/scrapling-worker`).
**UI**: reachable by a customer in the personalization modal today.

## What already exists on main (do not rebuild)

| Capability | Code | PR |
|---|---|---|
| Business contact enrichment with provenance (emails, phones, addresses, socials, contact names, site signals), robots-aware, 4 pages/site, 5 sites/request | `src/server/businessEnrichment/{enrich,extract,robots}.ts`, `app/api/personalization/enrich-business` | #176, #171 |
| 7-day durable public enrichment cache | `businessEnrichment/durableCache.ts`, `cache.ts` | — |
| Opening hours from the **OpenStreetMap listing** (parse, open-now, readable text) | `businessEnrichment/openingHours.ts` | #182 |
| Brand crawl: fonts, tone, personality, about text, offerings (≤12), testimonials (≤4), images (≤40), ≤4 subpages | `src/server/brandKitCrawl.ts` — exposed **only** by `netlify/functions/brand-kit.mts`, used by **Video Outreach** `BrandKitModal`; the personalization modal does not call it | #144 |
| Research: title, description, logo, brand colours, socials, JSON-LD, page markdown, promo-video signal → client form via no-clobber merge | `research-business` route, `businessContentFromResearch.ts`, `mergeAutoFilledContent` | #144, #176 |
| Asset discovery jobs (queued/running/complete/error), merge, ad/tracker blocking, JS-shell escalation | `discoverAssets.ts`, `discoveryJobs.ts`, `pageSignals.ts`, `adDomains.ts` | #144, #152 |
| Category → section auto-placement; client auto-import of best logo + 3 photos per empty Products/Brand card; people never auto-placed | `autoPlacementEngine.ts`, `pickAutoImportAssets` (provider) | — |
| Copy suggestions in Simple step 3 (from entered name/location/offer) | `copy/copyVariants.ts`, `guided/CopySuggestionsPanel.tsx` | — |
| Goal suggestion and design recommendations; CTA chips prefer site email/handle and show hours; end card with contact details | `templates/recommendations.ts` (`suggestGoal`, `recommendDesigns`), #182 end card | #182 |
| Overlay placement recommendation | `preview/placement/engine.ts` | — |
| Social icons in Business Finder cards and Simple step 1 | `guided/foundSocialLinks.ts` | #171, #212 |
| Saved projects; saved searches; leads; outreach draft | `app/api/personalization/{project,saved-searches,leads}`, `outreachDraft.ts` | #182 |
| Spoken-variable / translate / batch-speech panels | `guided/{SpokenPersonalizationPanel,TranslatePanel,BatchSpeechPanel}.tsx` | #297 |
| Video Outreach app (brand kit, prospects, landing pages) ported in | `apps/video-outreach/` | #300 |
| Website colour swatches in Step 3 (primary/accent/text), `researchedPalette()` | `guided/` + `researchHelpers.ts`, `docs/features/personalization/brand-discovery-from-websites.md` | #258 |
| Landing pages pick up the personalization client (name, logo, brand colours) and make a personal link | `src/lib/landingPages/customerProfile.js`, `customerSources.js` | #195 |
| Finder insights: site signals (form/booking/video), open-now, similar/competitors, CSV export, provider status | `businessEnrichment/siteSignals.ts`, `LeadInsightChips`, `LeadInsightsPanel` | #179 |
| Finder continuity: saved searches, "looks wrong" flags, durable enrichment cache (RLS, service-role RPCs) | `app/api/personalization/{saved-searches,lead-feedback}` | #189 |
| Placement engine, layout quality check, design recommendations by goal, asset states (imported/assigned/in video) | `preview/placement/`, `templates/recommendations.ts` | #161 |
| Beam endpoint registry pattern for hosted services | `lib/mediaDownload/endpoint.mjs` | #244 |

## Per-item status (25)

| # | Feature | Main | Branch (worker / UI) | Remaining |
|---|---|---|---|---|
| 01 | Product images | category by URL/alt keywords; auto-placed to Products card | worker: same keywords; JSON-LD product image in catalog only | association image↔product name; product filter in grid |
| 02 | Service images | keyword category only | same | service association |
| 03 | Brand identity | fonts/tone in `brandKitCrawl` (**not wired to modal**); colours + logo via research; **colour swatches in Step 3 (#258)** | worker: logo variants, `theme-color` | wire existing brand crawl into modal; palette/typography review UI; dark/light logo variants |
| 04 | Team images | `team`/`person` categories; people never auto-placed | worker: keyword category | caption/Person association; consent flow stays manual |
| 05 | Location images | `storefront`/`office` categories | worker: same | location ID link; background suggestions |
| 06 | Product catalog | none | worker: JSON-LD Product + price/currency/image/source; UI: names → `productService` | catalog picker, price review |
| 07 | Service catalog | `offerings` strings (≤12) in brand crawl, not in modal | worker: JSON-LD Service; UI: names → `productService` | picker; reuse `offerings` |
| 08 | Offers | user-entered `offer` field only | worker: offers with source/method/validity; **never auto-filled** | review UI; expiry filtering |
| 09 | CTA discovery | site-signals booking flag; CTA chips prefer site email/handle | worker: links classified booking/purchase/contact/quote; never auto-filled | review UI; map to CTA fields |
| 10 | Testimonials | ≤4 in brand crawl (not in modal) | worker: JSON-LD Review + class-gated blockquote | review UI |
| 11 | Selling points | none | schema field exists, nothing populates it | extraction + UI |
| 12 | Brand messaging | description → `brandDescription` (main); about text in brand crawl | worker: meta description, H1, slogan; UI: `brandDescription` (no-clobber) | headline/slogan suggestions UI |
| 13 | Multi-location | none | worker: JSON-LD addresses → `locations` with IDs | branch selector; per-branch assets |
| 14 | Business hours | **OSM listing hours only** (#182) | worker: JSON-LD `openingHoursSpecification` | merge website vs OSM hours; conflict review |
| 15 | Website media | promo-video **signal** only | worker: video URLs listed | importable media; MIME/size checks |
| 16 | Asset→scene matching | category→section auto-placement + `pickAutoImportAssets` (rank = recommended+scores) | none | ranker using product/service name, aspect, alpha; Step 3 review action |
| 17 | Headline suggestions | `suggestCopy` from entered fields | none | feed discovered facts (cited) |
| 18 | CTA suggestions | CTA chips (#182) | none | discovered booking/contact links |
| 19 | Product replacement | none | none | catalog→slot mapping |
| 20 | Background replacement | placement engine (overlays) | none | location-asset ranking |
| 21 | Voiceover variables | spoken-variable panels (#297) | none | business facts as variables |
| 22 | Intro/outro | end card with site email/handle/hours (#182) | none | logo/CTA/location mapping |
| 23 | Landing-page mapping | **#195: landing pages already read name, logo, brand colours from the personalization client** and make a personal link | none | products/offers/CTA/headline not passed; approved-profile snapshot |
| 24 | Saved business profile | saved projects + 7-day public cache | none | user-owned versioned snapshot; refresh without clobber |
| 25 | Bulk preparation | Business Finder, saved searches + CSV export (#179, #189), leads; batch speech | none | queued per-business discovery, resume/retry |

## Delivered on this branch (beyond #318)
Quick/Deep/Complete selector with cancel; polling through `/status`; result normalisation; no-clobber profile autofill;
worker: real Scrapling parsing, per-hop SSRF validation, body cap, single-crawl profile, JSON body on cancel.

## Known limits
DNS rebinding (resolve-then-connect) not pinned; worker job state is per-container memory; Scrapling browser fetcher not wired
for JS pages; durable checkpoints untested against the real table; the live Beam deployment is not confirmed to run this code.

## Open PRs checked (all 10)
Only #298 (Personalize rail / practice studio; touches `DemoPersonalizeProvider.tsx` +28 lines, `rail/brandDiscovery.js` calls the existing
`/api/demo/discover`) and #239 (one-file frame-sampler proxy fix) touch personalization; neither delivers any of the 25 items.
Trial merges: this branch + `main` conflicts only in `components/landing/LandingPage.js` (unrelated landing changes carried in #318 — to be removed);
this branch + #298 conflicts only in `docs/features/README.md` (provider auto-merges). #282, #293, #321, #265, #248, #236, #233 are unrelated.
No PR, open or merged, contains the worker, Beam client, deep discovery UI or any item marked "none" above.

## Progress update (latest session)

**Built and unit-tested (not deployed, not browser-tested):**
- Review panel for offers, products, services, testimonials, call-to-action links, hours and locations, each with source and apply buttons (1-15 UI).
- "Suggested for your video" panel: asset-to-section matching, headline/CTA/offer text labelled extracted vs drafted, intro/outro data (16-22).
- Saved business profile snapshot, restore, staleness and change diff (24); profile CSV/JSON export (43).
- Bulk business preparation, 30 max, dedupe, cache reuse, cancel, retry failed (25).
- Cancel route that stops the paid Beam job; landing-page suggestions from a saved profile (23); discovered values fill speech variables (21).
- Worker: robots.txt (RFC 9309) and crawl-delay (35), sitemap (27), section include/exclude (28 backend), find_similar catalog cards (29), selling points, Shopify products.json (26), fonts/colours from same-host CSS (3), junk-image filter (41), 429 Retry-After throttle (34).

**Not built / not possible yet:** JS rendering via browser fetcher, DNS-rebinding guard, durable cross-container job state and verified checkpoints (31, 33, 36), streaming (37), Markdown (38), API capture (39), feeds (40), teach-it selectors (42), dry-run preview (44), CLI fixtures (45), per-scene background layer (20), team/location/service image association, website-hours vs OpenStreetMap reconciliation (14).

**Unverified:** live Beam worker (old code; needs redeploy and matching `BEAM_DISCOVERY_SECRET`), scale-to-zero, budget guard, 100-site benchmark, screenshots, Video Outreach (30 items, not started).

Manifest statuses were reset: no feature is marked tested or production verified.

Every feature now carries a `verification` level in `FEATURE_MANIFEST.json` and in the Verification column of `FEATURE_MATRIX.md`: `existing-not-reverified` (already on main, not re-checked), `built` (code exists, no test recorded), `unit-tested` (automated tests pass) or `production-verified` (run on the deployed app or worker; set by hand only). Today: 49 existing-not-reverified, 22 built, 64 unit-tested, 0 production-verified. Run `node scripts/sync-feature-verification.mjs` after editing a `statusNote`; `--check` fails if the two files are out of date.
