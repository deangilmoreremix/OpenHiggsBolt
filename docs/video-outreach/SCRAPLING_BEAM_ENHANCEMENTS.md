# Reusing the shared discovery backend

Video Outreach does not have its own crawler. It calls the same discovery route the personalization modal uses.

## Contract used

| Call | Purpose |
|---|---|
| `POST /api/personalization/discover-assets` body `{ websiteUrl, depth: quick\|deep\|complete_profile, maxPages, categories, jobId }` | Start. Returns `202 { jobId, status: 'pending' }`. The same `jobId` starts the job once (idempotent). |
| `GET /api/personalization/discover-assets?jobId=` | Status and result. |
| `POST /api/personalization/discover-assets/cancel` body `{ jobId }` | Cancel (already on `main`). Owner-scoped; a job that already finished is returned unchanged. |
| Worker `POST /discover`, `GET /discover/status?job_id=`, `POST /discover/cancel` | The worker side, as on `main`. |

The app route falls back to the older quick worker when the deep worker is not configured. The client reports that as `degraded` rather than pretending a deep scan ran.

## Deep results

The worker on `main` builds the business profile (organisation, products, services, testimonials, offers, brand). `structured_facts.py` adds FAQs, job postings, menu items, listings and credentials from each page's own schema.org data; a page without it gives nothing. `profile.js` normalises both snake_case and camelCase and drops anything rejected or empty. Every fact keeps `sourceUrl`, `method` and `discoveredAt`.

## Not connected

The existing quick enrichment route (`/api/personalization/enrich-business`: emails, phones, socials) is not used by the research card, so quick scans find no contact details. See VO-P03.

## Deployment mirror

Netlify serves a hand-maintained copy under `netlify/functions/_personalization`. Every route change was applied to both, and `tests/mirror-discover-assets.vitest.test.ts` fails if the copy loses a file the route needs (it was written after the first mirror was found missing the deep client).

## Environment variable names (no values)

`BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`, `INTERNAL_FUNCTION_SECRET`, `NEXT_PUBLIC_SITE_URL`. Worker: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_TIMEOUT_MS`, `ALLOW_UNAUTHENTICATED_DEV`.

## VO-05 worker additions (source only, not deployed)

Worker `2026.12.28` (`2026.12.27` plus the remix-new-editor parity merge): `basis` (extracted/inferred) on every fact and `business_profile.provenance`, finished-result cache, shared per-host throttle, job progress in the checkpoint row, headless-browser limit, stable asset ids. See `services/scrapling-worker/README.md` and `docs/video-outreach/evidence/vo-05-worker-reconciliation.md`. The divergence found with `remix-new-editor` `develop` is closed on branch `feat/vo-05-parity` (and `claude/vo-05-worker-parity` there): see `docs/scrapling-worker/VO-05-PARITY.md`.
