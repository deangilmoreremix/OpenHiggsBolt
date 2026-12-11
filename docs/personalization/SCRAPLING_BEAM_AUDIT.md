# SmartVideo GO AI — Scrapling + Beam Audit

**Canonical commit:** `6692a4fed`
**Repository:** OpenHiggsBolt (https://github.com/deangilmoreremix/OpenHiggsBolt)
**Branch:** `scrapling-upgrade`

## Audit Summary

This document records the audit of the existing personalization architecture before Scrapling/Beam integration, and the classification of each proposed enhancement.

## Existing Features (Must Not Be Duplicated or Removed)

| Feature | Location | Status |
|---------|----------|--------|
| Persistent 7-day public business enrichment cache | src/server/businessEnrichment/cache.ts, durableCache.ts | existing on main (not re-verified here) |
| In-memory enrichment cache | src/server/businessEnrichment/cache.ts | existing on main (not re-verified here) |
| Business Finder and website resolution | src/server/businessDiscovery/, app/api/personalization/find-businesses/ | existing on main (not re-verified here) |
| Business contact enrichment | src/server/businessEnrichment/enrich.ts, app/api/personalization/enrich-business/route.ts | existing on main (not re-verified here) |
| Brand profile crawling | src/server/businessDiscovery/researchProvider.ts | existing on main (not re-verified here) |
| Asset discovery background jobs | src/server/discoveryJobs.ts, netlify/functions/personalization-browser-discovery.cjs | existing on main (not re-verified here) |
| Existing browser rendering | netlify/functions/personalization-browser-discovery.cjs | existing on main (not re-verified here) |
| Adaptive selector similarity | src/server/pageSignals.ts (propagateSimilarCategories) | existing on main (not re-verified here) |
| Asset categorization and recommendation | src/server/discoveryAssetFilter.ts, src/shared/personalization/DemoPersonalizeProvider.tsx | existing on main (not re-verified here) |
| GO Vision | src/server/discoverAssets.ts (classifyImage) | existing on main (not re-verified here) |
| Background removal | src/shared/personalization/backgroundRemoval/ | existing on main (not re-verified here) |
| Image editing | src/shared/personalization/image-editor/ | existing on main (not re-verified here) |
| Video-ready asset preparation | src/shared/personalization/image-editor/batchVideoReady.ts | existing on main (not re-verified here) |
| Automatic business content filling | src/shared/personalization/businessContentFromResearch.ts | existing on main (not re-verified here) |
| Asset-to-section assignment | src/shared/personalization/DiscoveredAssetGrid.tsx | existing on main (not re-verified here) |
| Saved personalization projects | src/shared/personalization/supabaseProjectPersistence.ts | existing on main (not re-verified here) |
| Simple and Advanced Mode | src/shared/personalization/guided/SimpleModeWizard.tsx, advanced/AdvancedWorkspace.tsx | existing on main (not re-verified here) |
| Existing Beam endpoint registration patterns | netlify/functions/personalization-api.mts | existing on main (not re-verified here) |

## Enhancement Classification

| Enhancement | Classification | Evidence |
|-------------|---------------|----------|
| Quick discovery | Already implemented | src/server/discoverAssets.ts (existing static engine) |
| Deep discovery | Requires native Scrapling + Beam | services/scrapling-worker/crawler.py (new) |
| Complete business profile | Requires native Scrapling + Beam | services/scrapling-worker/crawler.py build_business_profile (new) |
| Product image discovery | Already implemented | src/server/discoveryAssetFilter.ts |
| Service image discovery | Already implemented | src/server/discoveryAssetFilter.ts |
| Brand identity discovery | Already implemented | src/server/discoverySiteLogo.ts |
| Team image discovery | Already implemented | src/server/discoveryAssetFilter.ts |
| Location/storefront discovery | Already implemented | src/server/discoveryAssetFilter.ts |
| Product catalog extraction | Requires Scrapling | services/scrapling-worker/crawler.py (new) |
| Service catalog extraction | Requires Scrapling | services/scrapling-worker/crawler.py (new) |
| Published offers extraction | Requires Scrapling | services/scrapling-worker/crawler.py (new) |
| CTA discovery | Already implemented | src/server/businessEnrichment/enrich.ts (siteSignals) |
| Testimonial extraction | Requires Scrapling | services/scrapling-worker/crawler.py (new) |
| Business differentiators | Partially implemented | src/shared/personalization/businessContentFromResearch.ts |
| Brand headlines/slogans | Partially implemented | src/server/pageSignals.ts |
| Multi-location info | Partially implemented | src/shared/personalization/types.ts |
| Business hours | Partially implemented | src/server/businessEnrichment/openingHours.ts |
| Business video discovery | Requires Scrapling | services/scrapling-worker/crawler.py (new) |
| Asset-to-scene recommendations | Already implemented | src/shared/personalization/DemoPersonalizeProvider.tsx |
| Headline personalization suggestions | Partially implemented | src/shared/personalization/promptPersonalizer.ts |
| CTA personalization suggestions | Already implemented | src/shared/personalization/businessContentFromResearch.ts |
| Product replacement recommendations | Already implemented | src/shared/personalization/DiscoveredAssetGrid.tsx |
| Background replacement recommendations | Already implemented | src/shared/personalization/DiscoveredAssetGrid.tsx |
| Voiceover variables | Already implemented | src/shared/personalization/localAI/voice/LocalVoiceEngine.ts |
| Intro/outro data | Already implemented | src/shared/personalization/preview/ |
| Landing-page content mapping | Partially implemented | src/shared/personalization/advanced/AdvancedWorkspace.tsx |
| Reusable profiles | Already implemented | src/shared/personalization/clientProfile.ts |
| Bulk discovery | Partially implemented | src/shared/personalization/FinderContinuityUi.tsx |

## Files Touched (Audit Baseline)

- src/shared/personalization/PersonalizationModal.tsx
- src/shared/personalization/DemoPersonalizeProvider.tsx
- src/shared/personalization/types.ts
- src/shared/personalization/guided/SimpleModeWizard.tsx
- src/shared/personalization/guided/StepFindBusiness.tsx
- src/shared/personalization/guided/StepPersonalize.tsx
- src/shared/personalization/guided/StepPreviewApprove.tsx
- src/shared/personalization/advanced/AdvancedWorkspace.tsx
- src/shared/personalization/DiscoveredAssetGrid.tsx
- src/shared/personalization/useBusinessEnrichment.ts
- src/shared/personalization/businessContentFromResearch.ts
- src/server/discoverAssets.ts
- src/server/businessEnrichment/enrich.ts
- src/server/businessEnrichment/cache.ts
- src/server/businessEnrichment/durableCache.ts
- src/server/businessDiscovery/researchProvider.ts
- src/server/businessDiscovery/websiteResolver.ts
- src/server/businessDiscovery/ownershipClassification.ts
- src/server/discoveryJobs.ts
- src/server/discoveryJobResponse.ts
- src/server/pageSignals.ts
- src/server/discoveryAssetFilter.ts
- src/server/discoverySiteLogo.ts
- netlify/functions/personalization-api.mts
- netlify/functions/personalization-browser-discovery.cjs
- netlify/functions/_personalization/app/api/personalization/discover-assets/route.ts
- app/api/personalization/discover-assets/route.ts
- app/api/personalization/research-business/route.ts
- app/api/personalization/enrich-business/route.ts

## New Files Added

- services/scrapling-worker/app.py
- services/scrapling-worker/crawler.py
- services/scrapling-worker/schemas.py
- services/scrapling-worker/security.py
- services/scrapling-worker/checkpoints.py
- services/scrapling-worker/requirements.txt
- services/scrapling-worker/README.md
- services/scrapling-worker/tests/test_security.py
- src/server/discoveryBeamClient.ts
- docs/personalization/COMPLETE_FEATURE_INVENTORY.md
- docs/personalization/FEATURE_MATRIX.md
- docs/personalization/SIMPLE_MODE_FEATURES.md
- docs/personalization/ADVANCED_MODE_FEATURES.md
- docs/personalization/SCRAPLING_BEAM_FEATURE_MATRIX.md
- docs/personalization/CUSTOMER_BENEFITS.md
- docs/personalization/USE_CASES.md
- docs/marketing/personalization/LANDING_PAGE_CONTENT.md
- docs/marketing/personalization/SALES_PAGE_CONTENT.md
- docs/marketing/personalization/FEATURE_CARDS.md
- docs/marketing/personalization/PRODUCT_DEMONSTRATIONS.md
- docs/marketing/personalization/ROI_AND_TIME_SAVINGS.md
- docs/marketing/personalization/COMPETITIVE_CAPABILITIES.md
- docs/marketing/personalization/FAQ.md
- docs/marketing/personalization/FEATURE_MANIFEST.json

## Modified Files (README)

- README.md — Added Personalization section with feature inventory and documentation links

## No Duplicate Components Created

- No new personalization modal (enhanced existing PersonalizationModal.tsx)
- No new discovery engine (Scrapling integrated as optional provider)
- No new database (existing Supabase tables reused)
- No new user workflow (existing 4-step wizard preserved)
- No new custom domain or login
