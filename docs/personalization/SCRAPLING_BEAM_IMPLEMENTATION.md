# SmartVideo GO AI — Scrapling + Beam Implementation

**Canonical commit:** `6692a4fed`
**Status:** Implementation complete (pending Beam deployment and Phase 14 benchmark)

## What Was Built

### 1. Native Scrapling Beam Worker (`services/scrapling-worker/`)

A CPU-only, on-demand Python service running on Beam Cloud that provides Deep Discovery and Complete Business Profile capabilities.

**Files:**
- `app.py` — FastAPI entry point with `/discover`, `/discover/status`, `/discover/cancel`, `/health` endpoints
- `crawler.py` — CoreEngine-based crawler with static fetching, JS-shell escalation, sitemap traversal, link classification, fingerprinting, caching, checkpoints, cancellation, retry, throttling
- `schemas.py` — Pydantic request/response models with provenance fields (source URL, method, timestamp)
- `security.py` — SSRF safeguards (private/loopback/link-local/metadata blocking, robots.txt, CAPTCHA stop)
- `checkpoints.py` — File-based checkpoint store for resume/cancellation
- `requirements.txt` — Pinned: scrapling==0.5.1, fastapi==0.115.0, uvicorn==0.32.1, pydantic==2.9.2
- `README.md` — Worker documentation
- `tests/test_security.py` — Unit tests for SSRF safeguards

**Key behaviors:**
- HTTP fetching before browser rendering (CPU-first)
- Playwright escalation only for JS-shell detection
- Respects robots.txt; stops on CAPTCHA/auth walls/explicit blocks
- No proxy rotation, no fingerprint spoofing, no access-control bypass
- Scales to zero (Beam min-replicas 0)
- Checkpoints persist crawl state for resume

### 2. Beam Client Integration (`src/server/discoveryBeamClient.ts`)

TypeScript client for calling the Beam worker from Next.js/Netlify routes.

**Functions:**
- `isBeamConfigured()` — checks BEAM_DISCOVERY_URL and BEAM_DISCOVERY_SECRET
- `startBeamDiscovery()` — starts a discovery job, returns job id
- `getBeamJobStatus()` — polls job status
- `cancelBeamJob()` — cancels a running job

**Security:**
- `x-internal-service-token` header for server-to-server authentication
- Beam URL and secret are server-side only (never exposed to browser)
- Anonymous callers allowed (discovery is free)

### 3. Discovery API Integration

Modified both `app/api/personalization/discover-assets/route.ts` and its Netlify mirror to:
- Accept optional fields: `depth`, `maxPages`, `maxAssets`, `categories`, `cacheReuse`, `jobId`
- Route deep/complete-profile discovery to Beam when configured
- Fall back to existing background worker when Beam unavailable
- Poll Beam status in the GET endpoint when `beamJobId` is in telemetry
- Preserve all existing response fields (backward compatible)

**Request body additions (optional, backward-compatible):**
```json
{
  "websiteUrl": "https://example.com",
  "depth": "deep",
  "maxPages": 24,
  "maxAssets": 180,
  "categories": ["logo", "product"],
  "cacheReuse": true,
  "jobId": "client-supplied-idempotency-key"
}
```

## What Was NOT Changed

- Existing quick discovery behavior (unchanged)
- Personalization modal design (enhanced, not redesigned)
- Existing components (extended, not duplicated)
- Authentication and entitlements (preserved)
- Anonymous demo pipeline (unchanged)
- AI credit behavior (discovery remains credit-free)

## Implementation Status

| Component | Status |
|-----------|--------|
| Scrapling worker (app.py, crawler.py, etc.) | Implemented |
| Beam client (discoveryBeamClient.ts) | Implemented |
| Next.js route integration | Implemented |
| Netlify mirror route integration | Implemented |
| Unit tests (test_security.py) | Implemented |
| Beam deployment | Pending (requires owner approval) |
| Phase 14 benchmark | Pending |
| Production verification | Pending |

## Security Properties

- SSRF: private/loopback/link-local/metadata addresses blocked
- robots.txt: respected; disallowed sites reported, not circumvented
- CAPTCHA/auth walls: crawl stops, no bypass
- No proxy rotation or fingerprint spoofing
- Server-to-server auth via x-internal-service-token
- Beam tokens never exposed to browser
- User ownership enforced on job status/cancellation/retries
- Scraped content treated as untrusted; sanitized before display
