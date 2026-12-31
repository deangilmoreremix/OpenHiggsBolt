# Scrapling worker: Beam deploy runbook (OpenHiggsBolt main)

Written 2026-12-29 from the source only. **Nothing was deployed, no Beam login or credential was used, and Beam was not called.** The owner must approve the deploy. The deployment name is `smartvideo-personalization-discovery`; deploy to that name only (no duplicate deployment).

## 1. What is in source versus what is live

| Item | In source (verified here) | Live deployment |
|---|---|---|
| Worker folder | `services/scrapling-worker/` (FastAPI `app.py`, `crawler.py`, `business_extractor.py`, `site_signals.py`, ...) | Not verifiable here |
| Version | `WORKER_VERSION = "2026.12.28"` (`app.py`) | `docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md` says the live worker is "still the old build"; `config/beam-services.json` lists the service as `UNKNOWN` with no deployment id |
| Pod settings | `beam_app.py`: `Pod(name="smartvideo-personalization-discovery")`, `cpu=2`, `cpu_tier="shared"`, `memory="4Gi"`, port 8000, `keep_warm_seconds=10`, `authorized=False`, one container (job state is in memory), no GPU | Not verified on Beam |
| Image | `Dockerfile`: python 3.11-slim, Chromium via Playwright, `requirements.txt` (`scrapling[fetchers]==0.5.1`, fastapi 0.115.0, uvicorn 0.32.1, pydantic 2.9.2, supabase 2.3.0, httpx) | n/a |
| Endpoints | `GET /health` (public), `GET /usage`, `POST /discover`, `GET /discover/status?job_id=`, `POST /discover/cancel` (all but `/health` need header `x-internal-service-token`) | n/a |
| Tests | `services/scrapling-worker/tests`: 401 passed offline here (see section 3) | n/a |
| Beam CLI | `beam` is not installed here and no Beam credentials exist in this session. Nothing could be listed, not even read-only | Cannot say whether the deployment exists, which version runs, or whether it scales to zero |

The App side (Netlify) uses `src/server/discoveryBeamClient.ts` with `BEAM_DISCOVERY_URL` and `BEAM_DISCOVERY_SECRET`. remix-new-editor has its own copy of the client and the cancel route (`netlify/functions/_personalization/src/server/discoveryBeamClient.ts`, `/discover/cancel`). Its worker folder differs from this one (see `docs/video-outreach/evidence/vo-05-worker-reconciliation.md`); this repo's worker is the source of truth to deploy.

## 2. Environment variable names (names only)

- Beam secrets: `BEAM_DISCOVERY_SECRET` (always; same value as in Netlify; `INTERNAL_FUNCTION_SECRET` is an accepted fallback name in the app); `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` only with `BEAM_WITH_CHECKPOINTS=1` (a deploy that names a missing secret fails).
- Optional worker settings (no secret): `SCRAPLING_RENDER_JS`, `SCRAPLING_MAX_CONCURRENT_JOBS` (3), `SCRAPLING_MAX_JOB_SECONDS` (300), `SCRAPLING_MAX_BROWSERS` (1), `SCRAPLING_RESULT_CACHE_TTL_SECONDS` (21600), `SCRAPLING_BUSY_SECONDS_BUDGET`, `SCRAPLING_COST_PER_BUSY_SECOND`, `WORKER_BUILD_SHA`, `WORKER_BUILT_AT`.
- Netlify: `BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`.
- Database: migrations `20261210000000_scrapling_crawl_checkpoints` and `20261210000300_scrapling_adaptive_elements` (per the existing deploy doc, already applied; confirm).

## 3. Pre-deploy checklist (owner approves first)

- [ ] Owner approval for the deploy and the pilot budget (existing doc: $10 incremental).
- [ ] Beam account has credits; `beam login` and `beam whoami` done by the owner (not by an agent).
- [ ] `beam secret list` shows `BEAM_DISCOVERY_SECRET` (and the two Supabase secrets if checkpoints are wanted). Create missing ones in a terminal with `beam secret create NAME`, never in chat.
- [ ] `beam deployment list` (read-only) shows whether `smartvideo-personalization-discovery` already exists. Deploying the same name creates a new version of it; a different name would create a duplicate and must not be used.
- [ ] Working tree is the commit to ship: `git rev-parse HEAD`; clean tree.
- [ ] Focused worker tests pass (run offline; no Beam needed):

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r services/scrapling-worker/requirements.txt pytest
(cd services/scrapling-worker && python -m pytest tests -q -p no:cacheprovider)
node scripts/worker-parity.mjs --check
```

Result on 2026-12-29 at main `992436fd1`: **401 passed** in about 7 s (no network, Chromium not needed by the tests; 371 deprecation warnings for `datetime.utcnow`). `worker-parity.mjs` was not run.

## 4. Deploy commands (existing deployment name; owner runs them)

From the repository root:

```bash
bash services/scrapling-worker/stamp_build.sh      # writes build_info.json so /health reports the commit
python3 -m venv .venv && . .venv/bin/activate && pip install --upgrade beam-client
beam login && beam whoami
beam secret list
# without durable checkpoints:
beam deploy services/scrapling-worker/beam_app.py:pod --name smartvideo-personalization-discovery
# or with durable checkpoints (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY secrets):
BEAM_WITH_CHECKPOINTS=1 beam deploy services/scrapling-worker/beam_app.py:pod --name smartvideo-personalization-discovery
```

Note: `services/scrapling-worker/README.md` also shows an older `beam deploy --dockerfile ... --min-replicas 0 --max-replicas 3` form. Do not use it: the pod must be exactly one container and `beam_app.py` is the source of truth. Then set or confirm `BEAM_DISCOVERY_URL` in Netlify to the printed address (owner action).

## 5. Post-deploy checks

Read-only script that already exists: `scripts/verify-beam-worker.mjs` (no new script added). It changes nothing and never prints the secret.

```bash
curl -s https://<printed address>/health       # status ok, worker scrapling_beam, version 2026.12.28, build_sha = the commit, cpu_only true
BEAM_DISCOVERY_SECRET=... node scripts/verify-beam-worker.mjs --url https://<printed address> --expect-sha $(git rev-parse HEAD)
BEAM_DISCOVERY_SECRET=... node scripts/verify-beam-worker.mjs --url https://<printed address> --discover https://<a business site> --depth deep --cancel
```

The first two check `/health`, `/openapi.json`, `/usage` refusal without a token and the expected fields. The third runs one small discovery and a cancel. Also confirm `/discover` without a token answers 401/403.

Scale-to-zero and idle settings to verify after the deploy (the source settings are not evidence): `keep_warm_seconds=10`; exactly one container; about a minute after the last request `beam container list` (or the dashboard) shows no running container; `Pod` sets no autoscaler, timeout or concurrency argument, so check the dashboard for any default on the deployment.

## 6. Rollback

- App side first (instant): unset `BEAM_DISCOVERY_URL` / turn off the Beam discovery flag in Netlify; the in-app TypeScript discovery engine keeps working.
- Worker: redeploy the previous good commit with the same command (same name, new version), or use the Beam dashboard to reactivate the previous version of `smartvideo-personalization-discovery` (not verified which CLI subcommand does this; check `beam deployment --help`).
- Rotating `BEAM_DISCOVERY_SECRET` (both Beam and Netlify) cuts access if a leak is suspected.

## 7. Cost notes

CPU only (2 shared CPUs, 4 GiB), billed while a container runs: busy time plus the 10 s idle window. Max 3 concurrent jobs, 300 s per job, 1 headless browser, result cache 6 h. Do not raise `keep_warm_seconds` or add replicas (a second replica cannot answer status polls for another's jobs). `docs/smartvideo/BEAM_COST_OPTIMIZATION.md` has the full table. Figures there are estimates; the Beam dashboard is the source of truth.

## 8. Owner decisions and credentials needed

1. Approve the deploy and the pilot budget.
2. Beam login (workspace) and credit; secrets `BEAM_DISCOVERY_SECRET` and, if wanted, the two Supabase secrets.
3. Choose with or without durable checkpoints (`BEAM_WITH_CHECKPOINTS=1`) and whether to set `SCRAPLING_RENDER_JS=1`.
4. Set `BEAM_DISCOVERY_URL` in Netlify after the deploy.
5. Record the new deployment id and version in `config/beam-services.json` / `docs/BEAM_SERVICE_INVENTORY.md` (still `UNKNOWN`).

## 9. Not verified

Anything about the live Beam deployment (existence, version, id, resources, idle behaviour, secrets present); the Docker image build and Chromium start (no Docker or Beam here); the worker running against real sites; `scripts/worker-parity.mjs`.
