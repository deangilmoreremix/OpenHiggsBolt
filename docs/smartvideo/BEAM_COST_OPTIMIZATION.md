# Beam cost optimization (research worker)

What the repository actually configures for the Beam-hosted discovery worker ("Scrapling worker"), what keeps its running time and cost down, and what is not configured. Nothing here was measured on Beam: the Beam CLI was not run, nothing was deployed and no Beam setting was changed. Everything below is read from files.

**Status:** configuration as written in the repository. **Not verified on Beam.** The deployment doc itself says the live worker is an older build and that "scale to zero" is only evidenced by `beam container list` showing no running container after a deploy, not by the setting (`docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md`).

## The worker's Beam configuration (`services/scrapling-worker/beam_app.py`)

| Setting | Value in the file | Meaning |
|---|---|---|
| Service name | `smartvideo-personalization-discovery` | Pod name |
| CPU | `cpu=2`, `cpu_tier="shared"` | Not preemptible; the file says this is the tier the cost estimate assumed |
| Memory | `4Gi` | |
| `keep_warm_seconds` | **10** | Idle time billed after the last request. The file warns "Never raise keep_warm_seconds a lot" |
| `authorized` | `False` | Beam's own token is not required; the worker checks the `x-internal-service-token` header itself |
| Containers | exactly one (no replica setting exists in the file; the docstring says one container because job state is in memory) | |
| Secrets | `BEAM_DISCOVERY_SECRET`; with `BEAM_WITH_CHECKPOINTS=1` also `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | |
| Image | `services/scrapling-worker/Dockerfile` (python 3.11 slim, Chromium installed) | |

## What is NOT configured

- **No autoscaler settings.** `beam_app.py` is a `Pod(...)`; it sets no `min_containers`, `max_containers`, autoscaler, `concurrent_requests` or timeout argument. A grep of the file for these terms finds none. Beyond `keep_warm_seconds=10` the scale-to-zero behaviour is whatever Beam does by default for a pod, which was not read from Beam.
- **No Beam-level request timeout is set.** The only time limits are in the code (below).
- **No cap on total spend** unless the operator sets `SCRAPLING_BUSY_SECONDS_BUDGET`; unset means no cap. The cost figure only appears if `SCRAPLING_COST_PER_BUSY_SECOND` is set; no price is assumed.
- **JavaScript rendering is off** unless `SCRAPLING_RENDER_JS=1` is set on the pod (then at most 6 rendered pages per crawl, per the `beam_app.py` docstring).
- **No worker-side result cache.** `cache_reuse` is accepted in the request and stored in the crawl config (`crawler.py` line `cache_reuse: bool = True`), and the response has a `cache_hit` field, but the only uses of `cache_hit` and `cache_reuse` in `crawler.py` and `app.py` are those declarations and the pass-through into the response; nothing sets `cache_hit` to true. Treat worker-level result caching as not implemented.
- **No app-side result cache that works.** `app/api/personalization/discover-assets/route.ts` reads an in-memory `discoveryCache` map, but a search of `app/` and `netlify/functions/_personalization/app/` finds no code that writes to it, so the lookup can never hit. The map would also be per serverless instance. The route's behaviour is therefore: every accepted deep or complete request starts (or shares) a worker crawl.
- **Beam VM / always-on:** none configured. The docs say never to use one.
- Remix-side Beam services are separate: `apps/agentsdr/beam/app.py` sets `keep_warm_seconds=1800` (30 minutes, chosen because scheduled jobs pause while scaled to zero); the downloader in `docs/BEAM_DEPLOY.md` is deployed with `--keep-warm-seconds 300`, `--max-replicas 1`. Those are different services and are not the discovery worker.

## Limits that bound running time (all in code, all overridable by env on the pod)

| Limit | Default | Where |
|---|---|---|
| Crawls at once | 3 (`SCRAPLING_MAX_CONCURRENT_JOBS`) | `app.py`. Past it `/discover` answers 503 with `Retry-After: 15`; callers retry |
| Longest single crawl | 300 s (`SCRAPLING_MAX_JOB_SECONDS`, minimum 5) | `app.py`: the crawl is stopped with `asyncio.wait_for` and what was found is kept; counted in `jobs_timed_out` |
| Pages per crawl | quick 8 (max 50), deep 24, complete_profile 40 | `DEPTH_DEFAULT_PAGES`, `DEPTH_MAX_PAGES` in `app.py`. A number sent is the whole budget, never multiplied |
| Parallel page fetches inside a crawl | 4 (`max_concurrent`) | `crawler.py` |
| Delay between requests to one site | 500 ms (`per_domain_delay_ms`), raised by robots Crawl-delay and by 1 s per 429/503 seen (up to 5 s), total delay capped at 10 s | `crawler.py` |
| Image size | 5 MB per image | `SCRAPLING_BEAM_DEPLOYMENT.md` (cost-controls table); not re-read in `crawler.py` |
| Compute budget | none until `SCRAPLING_BUSY_SECONDS_BUDGET` is set; when exhausted `/discover` answers 429 `Retry-After: 300`; resets when the process restarts | `app.py` |

The page route clamps `maxPages` to 1 to 50 and `maxAssets` to 6 to 200 before calling the worker (`discover-assets/route.ts`).

## Shared discovery (one crawl, many requesters)

Confirmed in `app.py`:

- A request for the **same starting page, depth, page budget, asset limit, categories and section filters** while a crawl of it is still running does not start a second crawl. It is aliased to the running one (`shared_crawl: true`), takes no concurrency slot and makes no extra requests to the site (`crawl_key`, `INFLIGHT`, `ALIASES`). The key ignores the `www.` prefix, host case, trailing slash and fragment.
- The same `job_id` posted twice returns the existing job (idempotent).
- If one requester cancels while others share the crawl, the crawl keeps running for the others (`DETACHED`) and stops when the last one cancels.
- Progress is saved as checkpoints. Without the Supabase secrets they sit on the container's disk (`/tmp/scrapling_checkpoints`) and are lost on a restart; with `BEAM_WITH_CHECKPOINTS=1` they are saved to Supabase (migration `20261210000000_scrapling_crawl_checkpoints.sql`, reported applied in the deployment doc, not re-checked). After a restart the status says `interrupted`, and the app's status route re-posts the same job id to resume, at most twice (`status/route.ts`).
- This sharing only covers crawls running at the same moment. It is not a cache of finished crawls.

## Reuse that avoids a crawl (app side)

- **Bulk campaigns** (`bulkCampaign.ts`): before starting a crawl for a business, the drainer checks the user's saved profile for that website (`canReuse`). A saved profile is reused when its schema version matches, it has photo references, it is younger than 7 days (`SAVED_PROFILE_MAX_AGE_DAYS`), covers the requested sections, and is at least as deep as the campaign asks for. The item is then finished as `cached` with no worker call.
- The drainer (`netlify/functions/bulk-campaign-drain.mts`, runs every minute) starts and holds at most **3 crawls at once across all users** (`maxRunning`, `maxStart` default 3), gives up on an item after 25 minutes (`runningTimeoutMs`), allows 2 attempts (`maxAttempts`), and each worker call times out after 20 s (`WORKER_CALL_TIMEOUT_MS`). If the worker is not configured the drainer does nothing.
- **Video Pages "Create from website"** keeps a profile in browser memory for the session (`useBusinessDiscovery.ts`) so the same website and scope is not read twice while fresh, and offers "Use saved profile" for a business already saved in the user's clients (`SavedProfileBridge.tsx`), which skips the read.
- Quick discovery (`depth: quick`) does not use Beam at all when called from the shared route: only `deep` and `complete_profile` go to the worker (`useBeam = depth !== 'quick' && isBeamConfigured()`). Note that Video Pages asks for `complete_profile` with a small `maxPages` for every scope (see WEBSITE_TO_PAGE_GUIDE.md), so it does use Beam.

## Request-side limits on the Netlify side

- Worker calls from the app time out after 30 s each (`REQUEST_TIMEOUT_MS`, `discoveryBeamClient.ts`); status polling goes through the app's status route.
- The discover route allows 10 requests per minute per owner (an in-memory counter, so per serverless instance, not a global limit).
- Every request carries `x-internal-service-token`; an unauthenticated worker call is refused (401), so strangers cannot start billable crawls.

## Practical levers (for the owner, not applied)

These follow from the files; none was tried.

1. Keep `keep_warm_seconds` small (10 now). Each extra second is billed idle time per burst of use.
2. Set `SCRAPLING_BUSY_SECONDS_BUDGET` if a hard ceiling per container lifetime is wanted. It resets on restart, so it is not a monthly cap.
3. Keep `SCRAPLING_RENDER_JS` off unless needed; it adds a browser per crawl.
4. Lower `SCRAPLING_MAX_CONCURRENT_JOBS` or `SCRAPLING_MAX_JOB_SECONDS` to trade throughput for cost. The file says both are "not benchmarked: tune on real runs".
5. The benchmark that would justify any of these has not been run (`docs/personalization/SCRAPLING_BEAM_BENCHMARK.md` status: "Pending").

## Stale statements found

- `docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md` cost table says "complete 100" pages and "Job id dedup by website URL + depth"; the code caps `complete_profile` at 40 pages (`DEPTH_MAX_PAGES`) and de-duplicates on the wider `crawl_key` described above. The same table says "Rate limiting: per-IP, 10 req/min", which matches the route's per-owner counter only in number.
- A comment in `src/apps/video-pages/useBusinessDiscovery.ts` says the worker "crawls up to 5x" the requested `maxPages`, capped at 100. In `app.py` a number given is the whole budget and is never multiplied (`effective_max_pages`). The comment is wrong about the worker; a "quick" Video Pages read therefore requests 4 pages and a "deep" one 5. Not changed here (source files were out of scope).
- `docs/smartvideo/SMARTVIDEO_OUTREACH_PAGES_IMPLEMENTATION_TRACKER.md` row T says the Beam scale-to-zero config "was not inspected"; it is now recorded here.

## Source

Read: `services/scrapling-worker/beam_app.py`, `services/scrapling-worker/app.py` (concurrency, time limit, budget, crawl sharing, status), `services/scrapling-worker/crawler.py` (grep: `cache_reuse`, `cache_hit`, `max_concurrent`, throttle, `render_js`), `services/scrapling-worker/Dockerfile` (head only), `netlify/functions/_personalization/src/server/discoveryBeamClient.ts`, `app/api/personalization/discover-assets/route.ts` and `status/route.ts`, `netlify/functions/bulk-campaign-drain.mts`, `netlify/functions/_personalization/src/server/finderContinuity/bulkCampaign.ts` (reuse, limits, timeouts), `src/shared/personalization/savedProfile.ts` (7-day age), `src/apps/video-pages/useBusinessDiscovery.ts`, `apps/agentsdr/beam/app.py` (grep), `docs/BEAM_DEPLOY.md`, `docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md`, `SCRAPLING_BEAM_BENCHMARK.md` (head). **Skipped:** the rest of `crawler.py` and `app.py` (extraction logic, only the cost-related parts were read), `adaptive_store.py`, `durable_checkpoint.py`, the worker tests, Beam's own documentation (not accessible; the default behaviour of an unset autoscaler was not confirmed), and the Beam dashboard. The `netlify/functions/_personalization` copy of the routes was assumed identical to `app/api/personalization` (a mirror test is said to enforce this); only `app/` was read.
