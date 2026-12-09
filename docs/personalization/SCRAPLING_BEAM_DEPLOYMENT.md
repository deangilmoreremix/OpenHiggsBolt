# SmartVideo GO AI — Scrapling + Beam Deployment

**Canonical commit:** `87d744f85`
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

> **Note:** A `Dockerfile` for the scrapling-worker still needs to be created. The Beam deployment guide references `apps/smartvid/Dockerfile.beam` as an existing pattern.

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
