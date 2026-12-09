# Reusing the shared discovery backend

Video Outreach does not have its own crawler. It calls the same discovery route the personalization modal uses.

## Contract used

| Call | Purpose |
|---|---|
| `POST /api/personalization/discover-assets` body `{ websiteUrl, depth: quick\|deep\|complete_profile, maxPages, categories, jobId }` | Start. Returns `202 { jobId, status: 'pending' }`. The same `jobId` starts the job once (idempotent). |
| `GET /api/personalization/discover-assets?jobId=` | Status and result. |
| `DELETE /api/personalization/discover-assets?jobId=` | **New.** Cancel. Authenticated. Only moves a job that is still unfinished, so a result that arrived first is kept. |
| Worker `POST /discover`, `GET /discover/status?job_id=`, `POST /discover/cancel` | The worker side. Cancel is new. |

The app route falls back to the older quick worker when the deep worker is not configured. The client reports that as `degraded` rather than pretending a deep scan ran.

## Deep results

`profile_extract.py` reads structured data (organisation, local business, product, service, review, offer, event) and page text. `profile.js` normalises both snake_case and camelCase and drops anything rejected or empty. Every fact keeps `sourceUrl`, `method` and `discoveredAt`.

## Not connected

The existing quick enrichment route (`/api/personalization/enrich-business`: emails, phones, socials) is not used by the research card, so quick scans find no contact details. See VO-P03.

## Deployment mirror

Netlify serves a hand-maintained copy under `netlify/functions/_personalization`. Every route change was applied to both, and `tests/mirror-discover-assets.vitest.test.ts` fails if the copy loses a file the route needs (it was written after the first mirror was found missing the deep client).

## Environment variable names (no values)

`BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`, `INTERNAL_FUNCTION_SECRET`, `NEXT_PUBLIC_SITE_URL`. Worker: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_TIMEOUT_MS`, `ALLOW_UNAUTHENTICATED_DEV`.
