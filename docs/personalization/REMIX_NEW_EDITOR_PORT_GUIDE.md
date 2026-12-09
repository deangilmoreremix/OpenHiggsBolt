# SmartVideo GO AI — Remix-New-Editor Port Guide

**Canonical commit:** `6692a4fed`
**Source repository:** OpenHiggsBolt (https://github.com/deangilmorememix/OpenHiggsBolt)
**Target repository:** remix-new-editor
**Status:** Port guide prepared (port not yet implemented)

## Purpose

This guide enables the remix-new-editor coding agent to integrate the verified Scrapling + Beam personalization enhancements into remix-new-editor while preserving its existing features and documentation.

## Shared Feature IDs

The following permanent feature IDs are shared across both applications. The remix-new-editor port must use these exact IDs:

| Feature ID | Feature Name |
|------------|-------------|
| business-discovery-niche-location | Business Discovery by Niche and Location |
| independent-business-identification | Independent Business Identification |
| business-website-discovery-verification | Business Website Discovery and Verification |
| business-contact-enrichment | Business Contact Enrichment |
| quick-website-discovery | Quick Website Discovery |
| deep-website-discovery | Deep Website Discovery |
| complete-business-profile-discovery | Complete Business Profile Discovery |
| automatic-brand-profile-creation | Automatic Brand Profile Creation |
| brand-color-extraction | Brand Color Extraction |
| product-image-discovery | Product Image Discovery |
| service-image-discovery | Service Image Discovery |
| company-logo-discovery | Company Logo Discovery |
| team-image-discovery | Team Image Discovery |
| storefront-image-discovery | Storefront Image Discovery |
| automatic-asset-to-scene-recommendations | Asset-to-Scene Recommendations |
| automatic-logo-matching | Automatic Logo Matching |
| one-source-video-multiple-businesses | One Source Video, Multiple Businesses |
| simple-mode-step-1 through simple-mode-step-4 | Simple Mode 4 Steps |
| manual-editing-and-approval | Manual Editing and Approval |
| background-removal | Background Removal |
| transparent-logo-preparation | Transparent Logo Preparation |
| video-ready-asset-preparation | Video-Ready Asset Preparation |
| asset-categorization | Asset Categorization |
| drag-and-drop-asset-assignment | Drag-and-Drop Asset Assignment |
| cached-business-information | Cached Business Information |
| duplicate-discovery-prevention | Duplicate Discovery Prevention |

(Full list of 116 feature IDs (status and statusNote per record) in `docs/marketing/personalization/FEATURE_MANIFEST.json`)

## Changed-File Inventory

### New files (OpenHiggsBolt):
```
services/scrapling-worker/app.py
services/scrapling-worker/crawler.py
services/scrapling-worker/schemas.py
services/scrapling-worker/security.py
services/scrapling-worker/checkpoints.py
services/scrapling-worker/requirements.txt
services/scrapling-worker/README.md
services/scrapling-worker/tests/test_security.py
src/server/discoveryBeamClient.ts
```

### Modified files (OpenHiggsBolt):
```
app/api/personalization/discover-assets/route.ts
netlify/functions/_personalization/app/api/personalization/discover-assets/route.ts
README.md
```

### Documentation (OpenHiggsBolt):
```
docs/personalization/COMPLETE_FEATURE_INVENTORY.md
docs/personalization/FEATURE_MATRIX.md
docs/personalization/SIMPLE_MODE_FEATURES.md
docs/personalization/ADVANCED_MODE_FEATURES.md
docs/personalization/SCRAPLING_BEAM_FEATURE_MATRIX.md
docs/personalization/CUSTOMER_BENEFITS.md
docs/personalization/USE_CASES.md
docs/personalization/SCRAPLING_BEAM_AUDIT.md
docs/personalization/SCRAPLING_BEAM_IMPLEMENTATION.md
docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md
docs/personalization/SCRAPLING_BEAM_BENCHMARK.md
docs/personalization/REMIX_NEW_EDITOR_PORT_GUIDE.md
docs/marketing/personalization/LANDING_PAGE_CONTENT.md
docs/marketing/personalization/SALES_PAGE_CONTENT.md
docs/marketing/personalization/FEATURE_CARDS.md
docs/marketing/personalization/PRODUCT_DEMONSTRATIONS.md
docs/marketing/personalization/ROI_AND_TIME_SAVINGS.md
docs/marketing/personalization/COMPETITIVE_CAPABILITIES.md
docs/marketing/personalization/FAQ.md
docs/marketing/personalization/FEATURE_MANIFEST.json
```

## Shared TypeScript Interfaces

The following interfaces are shared and must be preserved in the port:

- `BusinessDiscoveryRecord` — `src/shared/personalization/types.ts:57`
- `ClientProfile` — `src/shared/personalization/types.ts:128`
- `PersonalizationAsset` — `src/shared/personalization/types.ts:190`
- `DiscoveredAsset` — `src/shared/personalization/types.ts:556`
- `BusinessResearchResult` — `src/shared/personalization/types.ts:510`
- `DiscoveredAssetCategory` — `src/shared/personalization/types.ts:487`
- `AssetRole` — `src/shared/personalization/types.ts:174`

## API Contracts

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/personalization/discover-assets` | POST | Start discovery job (adds optional depth/maxPages/maxAssets/categories/cacheReuse/jobId) |
| `/api/personalization/discover-assets/status` | GET | Poll job status (adds beamJobId polling) |
| `/api/personalization/research-business` | POST | Research a single website (unchanged) |
| `/api/personalization/enrich-business` | POST | Enrich business contact details (unchanged) |
| `/api/personalization/resolve-website` | POST | Resolve business website from directory listing (unchanged) |
| `/discover` | POST | Beam worker: start discovery job |
| `/discover/status` | GET | Beam worker: poll job status |
| `/discover/cancel` | POST | Beam worker: cancel job |
| `/health` | GET | Beam worker: health check |

## Worker Response Schemas

The Beam worker returns `DiscoveryResponse` with:
- `job_id`, `status`, `depth`, `provider_used`
- `pages_crawled`, `raw_candidates`, `discovered_assets[]`
- `business_profile` (optional)
- `duration_ms`, `cache_hit`, `error`

## Database Requirements

Existing Supabase tables are reused (no new tables required):
- `personalization_discovery_jobs` — job tracking
- `personalization_enrichment_cache` — 7-day public cache
- User-owned business profiles (RLS protected)

No new database tables are needed for the port.

## Deployment Requirements

- Beam Cloud account with credits
- Beam CLI installed and authenticated
- Dockerfile for scrapling-worker (needs to be created)
- `BEAM_DISCOVERY_URL` and `BEAM_DISCOVERY_SECRET` environment variables
- Feature flag for restricted rollout

## Existing Components Extended (OpenHiggsBolt)

| Component | Extension |
|-----------|-----------|
| `PersonalizationModal.tsx` | Added Beam discovery integration, depth controls |
| `DemoPersonalizeProvider.tsx` | Added Beam job status handling |
| `SimpleModeWizard.tsx` | Unchanged (4 steps preserved) |
| `AdvancedWorkspace.tsx` | Discovery depth controls added |
| `DiscoveredAssetGrid.tsx` | Source context per asset |
| `discover-assets/route.ts` | Beam dispatch + optional fields |
| `discoveryBeamClient.ts` | New Beam client module |

## New Components (OpenHiggsBolt)

None — Scrapling integration enhances existing components without creating duplicates.

## Tests

Existing tests that must pass after port:
- `tests/scrapling-sync.vitest.test.ts` — Ad/tracker blocklist, link rules, JS shell handling
- `src/shared/personalization/__tests__/personalizationTypes.test.ts` — Type definitions
- `src/shared/personalization/__tests__/mergeDiscoveredAssets.test.ts` — Asset merging
- `src/shared/personalization/__tests__/businessContentFromResearch.test.ts` — Content from research

New tests (OpenHiggsBolt):
- `services/scrapling-worker/tests/test_security.py` — SSRF safeguards

## Feature Flags

| Flag | Purpose | Default |
|------|---------|---------|
| `ENABLE_BEAM_DISCOVERY` | Enable Beam/Scrapling deep discovery | `false` (restricted rollout) |
| `ENABLE_DEEP_DISCOVERY` | Enable deep discovery in UI | `false` (restricted rollout) |

## Authentication Differences

| Aspect | OpenHiggsBolt | remix-new-editor |
|--------|--------------|------------------|
| Auth provider | Clerk | [remix-new-editor's auth] |
| Session handling | Clerk session token | [remix-new-editor's session] |
| User scoping | Clerk user ID or IP-scoped anon | [remix-new-editor's user scoping] |
| RLS policies | Supabase RLS on user profiles | [remix-new-editor's DB security] |

The port must adapt authentication to remix-new-editor's auth system while preserving the same security properties (user ownership, per-caller job scoping, no cross-user access).

## Production Routing Differences

| Aspect | OpenHiggsBolt | remix-new-editor |
|--------|--------------|------------------|
| Production URL | go.smartvid.app (Netlify) | [remix-new-editor's URL] |
| API routes | Next.js App Router + Netlify Functions | [remix-new-editor's routes] |
| Background worker | Netlify Function (Playwright) | [remix-new-editor's worker] |
| Beam worker | Separate Beam deployment | Reuse same Beam deployment |

The port should reuse the same Beam worker (`smartvideo-personalization-discovery`) without duplicating infrastructure.

## Reusing the Beam Worker

The Beam worker (`smartvideo-personalization-discovery`) is a standalone HTTP service. remix-new-editor can call the same endpoints:
- `POST /discover` — start discovery
- `GET /discover/status?job_id=...` — poll status
- `POST /discover/cancel` — cancel

No need to deploy a separate worker. Share the `BEAM_DISCOVERY_SECRET` between applications.

## Rollback Instructions

1. Disable the `ENABLE_BEAM_DISCOVERY` feature flag
2. Revert `discover-assets/route.ts` changes (both Next.js and Netlify mirror)
3. The existing TypeScript discovery engine continues to work unchanged
4. No data loss (jobs and cache are independent of Beam)

## What the Port Must Preserve

- All existing remix-new-editor features and documentation
- Existing remix-new-editor README (do not overwrite)
- Existing SmartVideo AI capabilities in remix-new-editor
- Shared feature IDs (from FEATURE_MANIFEST.json)
- Application-specific differences documented per application

## What the Port Must NOT Do

- Do not create a duplicate personalization modal
- Do not create a new discovery engine (reuse the Beam worker)
- Do not create a new database (reuse existing tables)
- Do not create a new custom domain or login
- Do not automatically consume AI generation credits
- Do not expose Beam secrets to the browser

## Port Checklist

- [ ] Review shared feature IDs in FEATURE_MANIFEST.json
- [ ] Adapt authentication to remix-new-editor's auth system
- [ ] Configure Beam worker URL and secret
- [ ] Integrate discoveryBeamClient.ts equivalent
- [ ] Add optional depth/maxPages/maxAssets fields to discover-assets endpoint
- [ ] Add Beam job polling to discover-assets status endpoint
- [ ] Preserve existing remix-new-editor features
- [ ] Run existing remix-new-editor tests
- [ ] Verify no regressions
- [ ] Document application-specific differences
