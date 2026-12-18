# SmartVideo GO AI — Scrapling + Beam Feature Matrix

Matrix comparing the existing TypeScript discovery engine against the native Scrapling + Beam Cloud integration.

## Provider Comparison

| Capability | Existing TypeScript Engine | Scrapling + Beam (Deep Discovery) | Notes |
|------------|---------------------------|-----------------------------------|-------|
| Static HTTP fetching | Yes (axios + Cheerio) | Yes (Scrapling CoreEngine) | Scrapling is native Python |
| Concurrent crawling | Yes (runWithConcurrency pool) | Yes (asyncio + semaphore) | Both bounded |
| Dynamic browser rendering | Yes (Playwright fallback) | Opt-in (`SCRAPLING_RENDER_JS=1`): StealthyFetcher when a page is an empty JS shell, at most 6 pages a crawl. Off by default; not yet run live | Netlify escalates selectively; Beam only when switched on |
| Sitemap traversal | Yes (businessEnrichment/sitemap.ts) | Yes (Scrapling-native) | Both support |
| Link classification | Yes (pageSignals.ts) | Yes (Scrapling-native) | Both |
| Request fingerprinting | No | Yes (SHA-256 of URL) | Scrapling addition |
| Response caching | Yes (in-memory Map) | Checkpoints only: local disk, plus Supabase `scrapling_crawl_checkpoints` when configured. No response cache | Checkpoints survive a restart only with Supabase configured |
| Persistent crawl checkpoints | No | Yes: JSON per job on local disk, and Supabase when configured. A restarted worker reports `interrupted` and the job is posted again to resume | Scrapling addition |
| Incremental result extraction | Yes (job polling) | Yes: assets found so far are returned on every status poll while the crawl runs | Both |
| Controlled retries | Yes (businessEnrichment/retry.ts) | Yes (Scrapling-native) | Both |
| Per-domain throttling | Yes (DomainThrottle) | Yes (asyncio sleep + semaphore) | Both |
| Crawl cancellation | No | Yes (cancel flag + endpoint) | Scrapling addition |
| Failed-task recovery | No | Yes (checkpoint resume) | Scrapling addition |
| robots.txt compliance | Yes (businessEnrichment/robots.ts) | Yes (security.py + crawler) | Both |
| SSRF protection | Yes (networkSafety.ts) | Yes (security.py) | Both |
| CPU-only | Yes | Yes | Both |
| GPU required | No | No | Both |
| Scale to zero | N/A (Netlify functions) | Yes (Beam min-replicas 0) | Beam feature |
| Continuous workers | No | No | Both scale to zero |

## Discovery Depth Comparison

| Setting | Quick Discovery (TypeScript) | Deep Discovery (Scrapling Beam) | Complete Profile (Scrapling Beam) |
|---------|------------------------------|----------------------------------|-----------------------------------|
| Max pages | 8 | 24 (3× quick) | 100 |
| Max assets | 60 | 180 (3× quick) | 500 |
| JS rendering | Fallback only | Selective escalation | Selective escalation |
| Sitemap traversal | Yes | Yes | Yes |
| Structured data extraction | Basic (JSON-LD, OpenGraph) | Enhanced | Full |
| Contact enrichment | Yes (4 pages) | Yes (more pages) | Full |
| Brand profile | Basic colors | Colors + typography + logos | Complete profile |
| Compute cost | Free (Netlify) | Beam CPU (estimates) | Beam CPU (estimates) |
| AI credits | None | None | None |

## Integration Points

| Integration | Existing | With Scrapling/Beam |
|-------------|----------|---------------------|
| `/api/personalization/discover-assets` | TypeScript background worker | Optional Beam dispatch for deep/complete |
| `/api/personalization/discover-assets/status` | Job polling | Beam job polling + fallback |
| `/api/personalization/research-business` | Static HTTP | Unchanged (TypeScript) |
| `/api/personalization/enrich-business` | TypeScript enrichment | Unchanged (TypeScript) |
| Client modal (`PersonalizationModal.tsx`) | DiscoveredAssetGrid | Same grid, richer results |
| Simple Mode wizard | 4 steps | Unchanged (discovery within steps) |
| Advanced Mode workspace | Client/Assets/Recast/Create | Discovery depth controls added |

## Backward Compatibility

- All existing request/response fields preserved
- Optional new fields: `depth`, `maxPages`, `maxAssets`, `categories`, `cacheReuse`, `jobId`, `beamJobId`
- Quick discovery remains the default (unchanged behavior)
- Deep/complete discovery falls back to existing worker when Beam is unavailable
- No breaking changes to existing callers

## Status

| Component | Status |
|-----------|--------|
| Scrapling Python package (v0.5.1) | Installed (requirements.txt pinned) |
| Beam worker service (app.py) | Implemented |
| Crawler with CoreEngine + Playwright | Implemented |
| Security (SSRF, robots.txt, CAPTCHA stop) | Implemented |
| Checkpoints and resume | Implemented |
| Beam client (discoveryBeamClient.ts) | Implemented |
| Next.js route integration | Implemented |
| Netlify mirror route integration | Implemented |
| Beam deployment | Pending (requires owner approval and Beam credentials) |
| Phase 14 benchmark (100 websites) | Pending |
| Production verification | Pending |

## Source Files

- `services/scrapling-worker/app.py` — FastAPI entry point
- `services/scrapling-worker/crawler.py` — CoreEngine crawl loop
- `services/scrapling-worker/schemas.py` — Pydantic models
- `services/scrapling-worker/security.py` — SSRF safeguards
- `services/scrapling-worker/checkpoints.py` — Checkpoint store
- `services/scrapling-worker/requirements.txt` — Pinned dependencies
- `src/server/discoveryBeamClient.ts` — Client Beam integration
- `app/api/personalization/discover-assets/route.ts` — Next.js route (modified)
- `netlify/functions/_personalization/app/api/personalization/discover-assets/route.ts` — Netlify mirror (modified)
