# SmartVideo GO AI — Scrapling + Beam Deployment

**Canonical commit:** `6692a4fed`
**Status:** Pre-deployment (requires owner approval and Beam credentials)

## Deployment Target

**Service name:** `smartvideo-personalization-discovery`

## Initial Configuration (to be benchmarked)

| Setting | Value |
|---------|-------|
| CPU | 2 vCPU |
| Memory | 4 GB |
| GPU | none |
| Minimum containers | 0 |
| Maximum containers | 3 |
| Keep-warm | 10 seconds |
| Execution | serverless task queue |

## Beam CLI Deploy Command

```bash
beam deploy \
  --dockerfile services/scrapling-worker/Dockerfile \
  --name smartvideo-personalization-discovery \
  --cpu 2 --memory 4Gi \
  --min-replicas 0 --max-replicas 3 \
  --keep-warm-seconds 10 \
  --secrets BEAM_DISCOVERY_SECRET=<shared-secret>
```

> **Note:** The Dockerfile exists (`services/scrapling-worker/Dockerfile`). Deploy with `beam deploy services/scrapling-worker/beam_app.py:pod --name smartvideo-personalization-discovery` from the repo root. Before the first deploy with checkpoints, apply `supabase/migrations/20261210000000_scrapling_crawl_checkpoints.sql`, create the `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` Beam secrets and deploy with `BEAM_WITH_CHECKPOINTS=1`.

## Environment Variables (Server-Side Only)

| Variable | Purpose | Secret? |
|----------|---------|---------|
| `BEAM_DISCOVERY_URL` | Beam worker URL | No |
| `BEAM_DISCOVERY_SECRET` | Shared secret for server-to-server auth | Yes |
| `INTERNAL_FUNCTION_SECRET` | Internal dispatch secret (fallback) | Yes |

> **Never expose Beam API tokens or worker secrets to the browser.**

## Cost Controls

| Control | Implementation |
|---------|---------------|
| Global compute budget | Configurable (admin pilot: $10) |
| Per-user discovery quotas | Rate-limited per IP/Clerk id |
| Max pages per website | Configurable (default 8, deep 24, complete 100) |
| Max job duration | 60 second run budget |
| Max response size | Configurable |
| Max downloaded asset size | 5 MB per image |
| Max concurrent tasks | Configurable (default 4) |
| Rate limiting | Per-IP, 10 req/min |
| Per-domain concurrency | DomainThrottle |
| Idempotency | Job id dedup by website URL + depth |
| Cache-hit metrics | Tracked in telemetry |
| Worker runtime metrics | Tracked per job |
| Cost estimation | Per-job compute estimate (estimates only) |
| Budget exhaustion rejection | Automatic rejection when budget exhausted |

> Estimated costs are estimates, not actual billing.

## Pilot Budget

**$10** in incremental compute, subject to owner approval and available Beam credits.

## Pre-Deployment Checklist

- [ ] Beam CLI installed and authenticated (`beam login`, `beam whoami`)
- [ ] Beam account has credits available
- [ ] Dockerfile created for scrapling-worker
- [ ] BEAM_DISCOVERY_URL and BEAM_DISCOVERY_SECRET configured
- [ ] `npm run build` exits 0
- [ ] Existing tests pass (no regressions)
- [ ] Owner approval for $10 pilot budget
- [ ] Feature flag configured for restricted rollout

## Post-Deployment Verification

Run the worker check first. It sends read-only requests, changes nothing, and never prints the secret:

```bash
BEAM_DISCOVERY_SECRET=... node scripts/verify-beam-worker.mjs --url https://<worker>.app.beam.cloud --expect-sha $(git rev-parse HEAD)
```

Add `--discover https://<a business site>` to run one small Quick discovery and print what it returned (pages, assets, services, FAQs, events, rating, fonts with weight and style, and whether every asset names its source page). Add `--depth deep --cancel` to start a Deep run and check that cancel stops it. Before the redeploy it fails 12 checks, because the running worker is the older build (no `/usage`, no FAQs, events, ratings, font weight or style). Known gap it reports as a warning: product records carry `features` but no `benefits` (services do).

- [ ] Existing quick discovery still works
- [ ] Deep discovery works through the deployed Beam worker
- [ ] Complete profiles populate the existing modal
- [ ] All studio entry points open the same modal
- [ ] Simple Mode and Advanced Mode share state
- [ ] Switching modes preserves results
- [ ] Existing rendering and generation still work
- [ ] Existing demo access is unchanged
- [ ] Entitlements are unchanged
- [ ] Workers scale down to zero when idle
- [ ] No regressions in existing production functionality

## Rollback

- Revert the feature flag to disable Beam discovery
- Revert `app/api/personalization/discover-assets/route.ts` and Netlify mirror to pre-integration state
- The existing TypeScript discovery engine continues to work unchanged

## What We Do NOT Do

- No `--always-on` or `--min-replicas 1` (would bill 24/7)
- No customer-facing domain
- No new login or custom domain
- No continuously running Beam workers
- No GitHub Actions for deployment


## Deploy steps (run by the owner; not yet run)

`services/scrapling-worker/beam_app.py` defines the Pod: 2 shared CPUs, 4 GiB, no GPU, `keep_warm_seconds=10`, one container. It has not been validated against a signed-in Beam account (building a Pod needs a login), so expect to fix small signature differences on the first run.

```bash
python3 -m venv .venv && source .venv/bin/activate && python -m pip install --upgrade beam-client
beam login
beam whoami
beam secret create BEAM_DISCOVERY_SECRET <same value as BEAM_DISCOVERY_SECRET in Netlify>
beam deploy services/scrapling-worker/beam_app.py:pod --name smartvideo-personalization-discovery
```

Then:
1. Put the printed `https://<id>.app.beam.cloud` address in the service registry (the pattern in `lib/mediaDownload/endpoint.mjs`) or in the env var the client reads.
2. `curl <url>/health` should answer `{"status":"ok",...}`; the same call to `/discover` without the `x-internal-service-token` header must be refused.
3. About a minute after the last request, `beam container list` must show no running containers (that is the scale-to-zero check).
4. For checkpoints that survive restarts, create `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets and add them to `SECRETS` in `beam_app.py`; until then they live on the container's disk and are lost when it stops.

Budget: unchanged, the $10 test limit. Nothing in this repo enforces it yet; watch usage in the Beam dashboard.
