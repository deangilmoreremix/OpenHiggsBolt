# VO-05 worker reconciliation (OpenHiggsBolt, branch `feat/vo-05-worker`)

Scope: the Scrapling discovery worker only. Nothing here was run on Beam and Beam was not called. Where this file says "deployed" it quotes
repository documents, not a live check.

## 1. What exists

| Item | Finding |
|---|---|
| Worker source | `services/scrapling-worker/` (FastAPI `app.py`, `crawler.py` on Scrapling 0.5.3, `business_extractor.py`, `site_signals.py`, `structured_facts.py`, `security.py`, `robots.py`, `sitemap.py`, `brand_style.py`, `shopify.py`, `adaptive_store.py`, `checkpoints.py`, `durable_checkpoint.py`, `beam_app.py`). |
| Latest committed worker version before this change | `WORKER_VERSION = "2026.12.21"`, last touched by `c6723c040` (PR #453) on `origin/main` (`30164c526` at the time of this work). After this change: `2026.12.27`. |
| Deployed version | Not verifiable here. `config/beam-services.json` lists `smartvideo-personalization-discovery` with status `UNKNOWN`, no version, no deployment id. `docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md` says "Not deployed: the live worker is still the old build". `/health` reports `version` and `build_sha`; `scripts/verify-beam-worker.mjs --expect-sha` is the check to run after a deploy. No deployment id exists in the repository. |
| Deployment name | `smartvideo-personalization-discovery` (`beam_app.py`, `Pod(name=...)`). Still consistent across the docs and scripts; not confirmed against a Beam workspace. |
| Beam resources in code | `cpu=2`, `cpu_tier="shared"`, `memory="4Gi"`, no GPU, port 8000, one container (job state is in memory), `keep_warm_seconds=10`, `authorized=False` (the worker checks `x-internal-service-token`). Image from `services/scrapling-worker/Dockerfile` (python 3.11-slim + Chromium). |
| Endpoints | `GET /health` (open), `GET /usage`, `POST /discover`, `GET /discover/status?job_id=`, `POST /discover/cancel` (last three need the token). |
| Environment variables | Secrets: `BEAM_DISCOVERY_SECRET` (alias `INTERNAL_FUNCTION_SECRET`); `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` only with `BEAM_WITH_CHECKPOINTS=1`. Settings: `SCRAPLING_RENDER_JS`, `SCRAPLING_MAX_CONCURRENT_JOBS` (3), `SCRAPLING_MAX_JOB_SECONDS` (300), `SCRAPLING_BUSY_SECONDS_BUDGET`, `SCRAPLING_COST_PER_BUSY_SECOND`, `WORKER_BUILD_SHA`, `WORKER_BUILT_AT`; new in this change: `SCRAPLING_RESULT_CACHE_TTL_SECONDS` (21600), `SCRAPLING_MAX_BROWSERS` (1). No new secret or API key. |
| Supabase tables used by the worker | `scrapling_crawl_checkpoints` (job checkpoints; since this change also `cache:<hash>` result-cache rows and `payload.progress`) and `scrapling_adaptive_elements` (adaptive selectors). Both exist as migrations; no migration was added. No storage bucket is used by the worker (it returns picture addresses, it does not download or re-host). |
| Job management | In-memory `JOBS` plus Supabase checkpoints; job id is the idempotency key; identical requests in flight share one crawl (`INFLIGHT`/`ALIASES`); cancel stops a crawl (shared crawls keep running for other requesters); 3-job concurrency gate (503 + Retry-After); 300 s limit keeps partial results; `interrupted` status plus resume from checkpoint after a restart. The app side (Netlify `discoveryBeamClient/Poll/Resume.ts`, `discoveryJobs.ts`) owns user jobs, ownership and tenant checks. |
| Modes | `quick` (default 8 pages, up to 50), `deep` (24, fixed), `complete_profile` (40, fixed). Unchanged. Quick returns assets only; deep and complete build `business_profile`; complete adds rendered/CSS brand style and logo merge. |

## 2. Divergence between the two repositories (finding, not fixed here)

`remix-new-editor` `origin/develop` has a **different worker** from OpenHiggsBolt `main`: its manifest has 72 files and OHB's 71 (before this change). RNE has `published_facts.py` and its tests/fixtures (microdata and labelled-text FAQ, events, ratings, `job_usage`) and a smaller `crawler.py` (1097 vs 1200 lines), `business_extractor.py` (1248 vs 1851), `schemas.py` (339 vs 410), `security.py`; OHB has `site_signals.py` and eight test files RNE lacks. Both report `WORKER_VERSION 2026.12.21`. So the parity guard (`tests/test_worker_parity.py`, `scripts/worker-parity.mjs`) no longer holds across the two repos; each passes its own manifest. OHB `main` is the richer, more recent worker (RNE's last worker commit is `b2d6306be`, 2026-12-16; OHB's is 2026-12-18 and later). RNE's local unpushed branch was not inspected. **Resolved afterwards** on branch `feat/vo-05-parity` (RNE: `claude/vo-05-worker-parity`): RNE's one extra change was merged here and this worker was ported there; decisions per file are in `docs/scrapling-worker/VO-05-PARITY.md`.

## 3. Implemented but not deployed (as of this branch)

Everything since the last deploy plan: Phase 26 `site_signals` (ratings, events, team, headlines, industry hints, unanswered questions), challenge detection, usage metering, catalog/offer/contact/video/location/testimonial work (VP-007..012, 022-024), and all VO-05 additions below. The deploy plan in `SCRAPLING_BEAM_DEPLOYMENT.md` expects `/health` version `2026.12.21`; it must now expect `2026.12.27`.

## 4. Implemented but not connected to a UI (worker side)

`/usage` (no UI reads it); `usage` per job (app reads `usage`, no screen shows it); `blocked_reason` (app maps it to error wording); `unanswered_questions`, `ratings`, `events`, `team_members`, `industry_hints` (worker returns them; this task did not audit which the Personalization Modal, Video Outreach or Video Pages show: that belongs to the integration branch `feat/vo-05-integration`); the new `provenance`/`basis` fields, `cached_at`, stable asset ids and `payload.progress` (no reader exists yet).

## 5. The 19 categories: what the worker returns, and the evidence level

Evidence level for every row is **offline tests / fixture sites only** (`tests/`, 386 tests, plus the fixture crawls in `vo-05-worker-local-runs.md`). **No row has production or Beam verification and none was run against a live website** (the sandbox proxy refuses outbound hosts).

| Category | Where in the result | Methods (worker) | Source URL | extracted / inferred |
|---|---|---|---|---|
| Business name | `business_profile.name`, `name_source_url`, `name_method` (new) | JSON-LD business node, `og:site_name` | yes (new field) | by method |
| Description | `about_text`, `about_source_url`, `about_method` (new) | JSON-LD description, meta/og description, about-page paragraph | yes | json-ld/meta-tag extracted, page-text inferred |
| Logos | assets `category=logo` (+ `subtype`), `brand.logo_variants`; complete mode merges header/footer/og/icon candidates | markup, JSON-LD logo, icons | `source_page`/`source_url` | image address read; category by rule = inferred |
| Brand colours | `brand.primary/secondary/accent/background_color`, `palette` | theme-color, site CSS (complete mode, plus browser-computed style when rendering is on) | `brand.source_url` | read from CSS = extracted; which colour is "primary" is a frequency/name rule (noted in `provenance.py` docs) |
| Products, descriptions, prices | `products[]` (name, description, price, amount, currency, availability, variants, item_url, purchase_url) | JSON-LD Product/Offer, Shopify `products.json` (deep/complete), DOM cards, microdata | per row | per row |
| Product images | `ProductCatalogItem.image_url/image_urls`, assets with `related_kind=product` | same | per row | picture address read; category/association by rule |
| Services, descriptions, images | `services[]`, assets `related_kind=service` | JSON-LD Service, DOM cards | per row | per row |
| People / team | `people[]`, `team_members[]` | JSON-LD Person/employee, microdata, team sections | per row | name/role only; no contact data is read for people |
| Locations | `locations[]`, `multi_location`, branch-scoped contacts | JSON-LD, `<address>`, location pages | per row | per row |
| Videos | `video_items[]` (+ `videos[]`) | video tag, iframe (YouTube/Vimeo/Wistia), JSON-LD, og:video, links | per row | markup extracted |
| Offers / promotions | `offers[]` (discount, code, dates, conditions) | JSON-LD Offer, tracked elements, banner text | per row | JSON-LD extracted; page text inferred |
| Testimonials / reviews | `testimonials[]` (`published_by` site vs third-party widget), `ratings[]`, `rating_summary` | JSON-LD Review/AggregateRating, microdata, quote blocks, review-widget markup | per row | per row; star text is not parsed |
| Contact | `phone`, `email`, `contact_points[]`, `social_profiles`, `opening_hours` | tel/mailto, JSON-LD, `<address>`, contact forms, decoded obfuscated addresses | per row | per row |
| Headlines / messaging | `headlines[]`, `brand.headline/slogan/tagline/messaging` | h1, hero blocks, meta description, tagline class | per row | per row |
| Calls to action | `ctas[]` (intent + detail) | anchor text, booking platforms, `cta`/`btn-primary` classes | per row | anchor text extracted, class/platform rules inferred |
| Booking / purchase links | `ctas[]` with intent booking/purchase, `purchase_url`, `booking_url` | as above + offer URLs | per row | per row |
| Other assets | assets `storefront/office/team/brand/completed_work/branded_vehicle` | image tags, srcset, CSS backgrounds, filters for junk | `source_page` | inferred |

Gaps found in the audit and closed in this change: (1) no extracted-vs-inferred marker and no source address for the business name/description; (2) `cache_reuse`/`cache_hit` were in the contract but nothing cached; (3) per-domain delay did not space requests across the 4-wide pool or across jobs; (4) progress and the final state were not in the Supabase checkpoint row; (5) no bound on concurrent headless browsers; (6) asset ids were random per crawl, so an approval or rejection could not be kept by id when a site was re-read. Not gaps (already present and covered by existing tests): robots.txt, SSRF with address pinning (also for the browser), redirect handling, sitemap discovery, JSON-LD/microdata/Open Graph, adaptive selectors, JS-shell browser fallback (opt-in, 6 pages), challenge detection, URL canonicalisation and content-hash dedupe, asset dedupe by address, checkpoint resume, cancellation, 300 s job limit, concurrency gate, retry after 429/503 with back-off.

## 6. Preservation of approved assets during partial rediscovery

The worker holds no approvals (they belong to the app and the user's tenant). What the worker can offer is stable identity: asset ids are now a hash of the picture address, and every asset keeps `source_url`. Whether the app keys its approvals by id or by address, and merges a partial re-read without dropping approved assets, is in the Netlify/UI code owned by the integration branch and was not changed or verified here.

## 7. Cost controls: where each one lives

| Control | State |
|---|---|
| Scale to zero, idle timeout | `beam_app.py`: one shared-CPU pod, `keep_warm_seconds=10`. Effect on Beam not verified. |
| Request dedup | in-flight sharing (existing); finished-result cache (new). |
| Cached profiles/results | new `result_cache.py`, TTL 6 h default, memory + existing checkpoint table. |
| Per-domain throttling | new shared `throttle.py` + robots `Crawl-delay` + 429/503 back-off (existing). |
| Cancellation | existing, shared-crawl aware; the final checkpoint now says `cancelled`. |
| Checkpoint recovery | existing; pages are stored in the checkpoint so facts are not lost on resume. |
| Max crawl / execution time | page budgets per mode; 300 s limit; the Supabase row now says `timed_out`. |
| Bounded concurrency | 3 jobs, 4 fetches per job, 1 browser (new). |
| Retry limits | one retry after 429/503; none otherwise. |
| Browser cleanup | `StealthyFetcher.fetch` closes its browser per call; the new slot bound caps simultaneous browsers. Not verified under load. |
| Progress without polling the worker | `payload.progress` in the checkpoint row (writer exists; no reader yet). |
| No GPU, no always-on container, no new key | unchanged. |
