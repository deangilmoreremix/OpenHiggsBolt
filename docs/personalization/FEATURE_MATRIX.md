# SmartVideo GO AI — Personalization Feature Matrix

Matrix of all personalization features, their modes, AI credit requirements, processing location, and implementation status.

## Legend

- **Modes:** `simple` = Simple Mode, `advanced` = Advanced Mode, `both` = both modes
- **AI Credits:** `No` = credit-free, `Yes` = AI generation credits required (optional, customer's keys)
- **Processing:** `Browser` = client-side, `Server` = server-side (Netlify/Beam), `Both` = both
- **Status:** `implemented` = the code exists
- **Verification:** `existing-not-reverified` | `built` | `unit-tested` | `production-verified`. Only `production-verified` has been run on the deployed app or worker; see `statusNote` in `FEATURE_MANIFEST.json`.

---

## Feature Matrix

| ID | Feature | Modes | AI Credits | Processing | Status | Verification | Source |
|----|---------|-------|------------|------------|--------|--------------|--------|
| business-discovery-niche-location | Business Discovery by Niche and Location | both | No | Server | implemented | existing-not-reverified | src/server/businessDiscovery/ |
| independent-business-identification | Independent Business Identification | both | No | Server | implemented | built | src/server/businessDiscovery/ownershipClassification.ts |
| business-website-discovery-verification | Business Website Discovery and Verification | both | No | Server | implemented | existing-not-reverified | src/server/businessDiscovery/websiteResolver.ts |
| business-contact-enrichment | Business Contact Enrichment | both | No | Server | implemented | existing-not-reverified | src/server/businessEnrichment/enrich.ts |
| business-email-discovery | Business Email Discovery | both | No | Server | implemented | existing-not-reverified | src/server/businessEnrichment/extract.ts |
| business-phone-discovery | Business Phone Discovery | both | No | Server | implemented | existing-not-reverified | src/server/businessEnrichment/extract.ts |
| social-media-profile-discovery | Social Media Profile Discovery | both | No | Server | implemented | existing-not-reverified | src/server/businessEnrichment/extract.ts |
| multi-location-business-identification | Multi-Location Business Identification | advanced | No | Server | implemented | existing-not-reverified | src/shared/personalization/types.ts |
| business-hours-discovery | Business Hours Discovery | both | No | Server | implemented | existing-not-reverified | src/server/businessEnrichment/openingHours.ts |
| bulk-business-selection | Bulk Business Selection | advanced | No | Server+Beam | implemented | existing-not-reverified | src/shared/personalization/FinderContinuityUi.tsx |
| saved-business-searches | Saved Business Searches | both | No | Server | implemented | existing-not-reverified | src/shared/personalization/useFinderContinuity.ts |
| deep-business-research | Deep Business Research | both | No | Server | implemented | existing-not-reverified | src/server/businessDiscovery/researchProvider.ts |
| persistent-business-profiles | Persistent Business Profiles | both | No | Server | implemented | unit-tested | src/shared/personalization/clientProfile.ts |
| cached-business-information | Cached Business Information | both | No | Server | implemented | existing-not-reverified | src/server/businessEnrichment/cache.ts |
| quick-website-discovery | Quick Website Discovery | both | No | Server | implemented | existing-not-reverified | src/server/discoverAssets.ts |
| deep-website-discovery | Deep Website Discovery | both | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| complete-business-profile-discovery | Complete Business Profile Discovery | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| multi-page-website-crawling | Multi-Page Website Crawling | both | No | Server | implemented | unit-tested | src/server/discoverAssets.ts |
| javascript-rendered-website-discovery | JavaScript-Rendered Website Discovery | both | No | Server | implemented | built | netlify/functions/personalization-browser-discovery.cjs |
| sitemap-discovery | Sitemap Discovery | both | No | Server | implemented | unit-tested | src/server/businessEnrichment/sitemap.ts |
| product-image-discovery | Product Image Discovery | both | No | Server | implemented | existing-not-reverified | src/server/discoveryAssetFilter.ts |
| service-image-discovery | Service Image Discovery | both | No | Server | implemented | built | src/server/discoveryAssetFilter.ts |
| company-logo-discovery | Company Logo Discovery | both | No | Server | implemented | existing-not-reverified | src/server/discoverySiteLogo.ts |
| alternative-logo-discovery | Alternative Logo Discovery | both | No | Server | implemented | built | services/scrapling-worker/crawler.py |
| team-image-discovery | Team Image Discovery | both | No | Server | implemented | built | src/server/discoveryAssetFilter.ts |
| storefront-image-discovery | Storefront Image Discovery | both | No | Server | implemented | built | src/server/discoveryAssetFilter.ts |
| interior-exterior-image-discovery | Interior/Exterior Image Discovery | both | No | Server | implemented | built | src/server/discoveryAssetFilter.ts |
| business-location-imagery | Business Location Imagery | advanced | No | Server | implemented | built | services/scrapling-worker/crawler.py |
| website-gallery-discovery | Website Gallery Discovery | both | No | Server | implemented | existing-not-reverified | src/server/discoveryAssetFilter.ts |
| website-video-discovery | Website Video Discovery | both | No | Server | implemented | existing-not-reverified | services/scrapling-worker/crawler.py |
| product-catalog-discovery | Product Catalog Discovery | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| service-catalog-discovery | Service Catalog Discovery | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| context-aware-asset-categorization | Context-Aware Asset Categorization | both | No | Server | implemented | existing-not-reverified | src/server/discoveryAssetFilter.ts |
| duplicate-asset-detection | Duplicate Asset Detection | both | No | Server | implemented | existing-not-reverified | src/server/discoveryAssetFilter.ts |
| asset-quality-ranking | Asset Quality Ranking | both | No | Server | implemented | existing-not-reverified | src/shared/personalization/DemoPersonalizeProvider.tsx |
| source-aware-asset-recommendations | Source-Aware Asset Recommendations | both | No | Server | implemented | existing-not-reverified | src/shared/personalization/types.ts |
| incremental-discovery-results | Incremental Discovery Results | both | No | Server | implemented | built | app/api/personalization/discover-assets/status/route.ts |
| automatic-brand-profile-creation | Automatic Brand Profile Creation | both | No | Server+Beam | implemented | existing-not-reverified | services/scrapling-worker/crawler.py |
| brand-color-extraction | Brand Color Extraction | both | No | Server | implemented | unit-tested | src/server/pageSignals.ts |
| brand-typography-extraction | Brand Typography Extraction | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| brand-logo-variations | Brand Logo Variations | both | No | Server | implemented | built | services/scrapling-worker/crawler.py |
| brand-personality-analysis | Brand Personality Analysis | advanced | No | Server | implemented | existing-not-reverified | services/scrapling-worker/crawler.py |
| tone-of-voice-analysis | Tone-of-Voice Analysis | advanced | No | Server | implemented | existing-not-reverified | services/scrapling-worker/crawler.py |
| brand-messaging-discovery | Brand Messaging Discovery | both | No | Server | implemented | unit-tested | src/server/businessDiscovery/researchProvider.ts |
| company-slogan-discovery | Company Slogan Discovery | both | No | Server | implemented | unit-tested | services/scrapling-worker/crawler.py |
| business-headline-discovery | Business Headline Discovery | both | No | Server | implemented | unit-tested | src/server/pageSignals.ts |
| product-service-selling-points | Product/Service Selling Points | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| published-offers-promotions | Published Offers and Promotions | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| published-product-pricing | Published Product Pricing | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| customer-testimonial-discovery | Customer Testimonial Discovery | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| business-differentiator-discovery | Business Differentiator Discovery | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/crawler.py |
| booking-reservation-link-discovery | Booking/Reservation Link Discovery | both | No | Server | implemented | unit-tested | src/server/businessEnrichment/enrich.ts |
| business-cta-discovery | Business CTA Discovery | both | No | Server | implemented | unit-tested | src/server/businessEnrichment/enrich.ts |
| reusable-brand-profiles | Reusable Brand Profiles | both | No | Server | implemented | unit-tested | src/shared/personalization/clientProfile.ts |
| brand-profile-refresh | Brand Profile Refresh | advanced | No | Server+Beam | implemented | built | services/scrapling-worker/crawler.py |
| automatic-asset-to-scene-recommendations | Asset-to-Scene Recommendations | both | No | Browser | implemented | unit-tested | src/shared/personalization/DemoPersonalizeProvider.tsx |
| automatic-logo-matching | Automatic Logo Matching | both | No | Browser | implemented | unit-tested | src/shared/personalization/logoScoring.ts |
| product-replacement-recommendations | Product Replacement Recommendations | both | No | Browser | implemented | unit-tested | src/shared/personalization/DiscoveredAssetGrid.tsx |
| service-replacement-recommendations | Service Replacement Recommendations | both | No | Browser | implemented | built | src/shared/personalization/DiscoveredAssetGrid.tsx |
| background-replacement-recommendations | Background Replacement Recommendations | both | No | Browser | implemented | built | src/shared/personalization/DiscoveredAssetGrid.tsx |
| authorized-spokesperson-recommendations | Authorized Spokesperson Recommendations | advanced | No | Browser | implemented | src/shared/personalization/types.ts |
| business-specific-headline-suggestions | Business-Specific Headline Suggestions | both | No | Browser | implemented | unit-tested | src/shared/personalization/promptPersonalizer.ts |
| business-specific-cta-suggestions | Business-Specific CTA Suggestions | both | No | Browser | implemented | unit-tested | src/shared/personalization/businessContentFromResearch.ts |
| brand-color-personalization | Brand Color Personalization | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/researchHelpers.ts |
| business-contact-info-personalization | Contact Information Personalization | both | No | Both | production verified | src/shared/personalization/useBusinessEnrichment.ts |
| business-offer-personalization | Business Offer Personalization | advanced | No | Browser | implemented | existing-not-reverified | src/shared/personalization/businessContentFromResearch.ts |
| product-service-personalization | Product/Service Personalization | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/businessContentFromResearch.ts |
| location-based-personalization | Location-Based Personalization | both | No | Both | implemented | built | src/shared/personalization/types.ts |
| personalized-voiceover-variables | Personalized Voiceover Variables | both | No | Browser | implemented | unit-tested | src/shared/personalization/localAI/voice/LocalVoiceEngine.ts |
| personalized-opening-scenes | Personalized Opening Scenes | both | No | Browser | implemented | unit-tested | src/shared/personalization/preview/ |
| personalized-closing-scenes | Personalized Closing Scenes | both | No | Browser | implemented | unit-tested | src/shared/personalization/preview/ |
| personalized-intros-and-outros | Personalized Intros and Outros | both | No | Browser | implemented | unit-tested | src/shared/personalization/templates/ |
| personalized-landing-page-content-mapping | Landing-Page Content Mapping | advanced | No | Browser | implemented | unit-tested | src/shared/personalization/advanced/AdvancedWorkspace.tsx |
| automatic-personalization-field-population | Automatic Field Population | both | No | Both | implemented | existing-not-reverified | src/shared/personalization/businessEnrichmentToClient.ts |
| manual-editing-and-approval | Manual Editing and Approval | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/guided/StepPreviewApprove.tsx |
| go-vision-analysis | GO Vision Analysis | both | Yes (optional) | Server | implemented | existing-not-reverified | src/server/discoverAssets.ts |
| recommended-asset-selection | Recommended Asset Selection | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/DemoPersonalizeProvider.tsx |
| browser-based-image-editing | Browser-Based Image Editing | both | Yes (optional) | Browser | implemented | existing-not-reverified | src/shared/personalization/image-editor/ImageEditorModal.tsx |
| background-removal | Background Removal | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/backgroundRemoval/useAutoCutout.ts |
| transparent-logo-preparation | Transparent Logo Preparation | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/backgroundRemoval/ |
| video-ready-asset-preparation | Video-Ready Asset Preparation | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/image-editor/batchVideoReady.ts |
| asset-categorization | Asset Categorization | both | No | Server | implemented | existing-not-reverified | src/shared/personalization/types.ts |
| drag-and-drop-asset-assignment | Drag-and-Drop Asset Assignment | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/PersonalizationModal.tsx |
| asset-rejection-and-restoration | Asset Rejection and Restoration | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/DiscoveredAssetGrid.tsx |
| batch-asset-preparation | Batch Asset Preparation | advanced | No | Browser | implemented | existing-not-reverified | src/shared/personalization/image-editor/batchVideoReady.ts |
| asset-library-import | Asset Library Import | both | No | Both | implemented | existing-not-reverified | src/shared/personalization/DemoPersonalizeProvider.tsx |
| manual-image-uploads | Manual Image Uploads | both | No | Both | implemented | existing-not-reverified | src/shared/personalization/PersonalizationModal.tsx |
| existing-ai-assisted-editing-options | AI-Assisted Editing Options | both | Yes (optional) | Browser | implemented | existing-not-reverified | src/shared/personalization/image-editor/ImageEditorModal.tsx |
| multi-business-discovery-campaigns | Multi-Business Discovery Campaigns | advanced | No | Server+Beam | implemented | unit-tested | src/shared/personalization/FinderContinuityUi.tsx |
| batch-business-research | Batch Business Research | advanced | No | Server | implemented | unit-tested | src/server/businessEnrichment/enrich.ts |
| batch-website-asset-discovery | Batch Website Asset Discovery | advanced | No | Server+Beam | implemented | unit-tested | app/api/personalization/discover-assets/route.ts |
| bulk-business-profile-creation | Bulk Business Profile Creation | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/crawler.py |
| configurable-campaign-sizes | Configurable Campaign Sizes | advanced | No | Server | implemented | unit-tested | src/shared/personalization/FinderContinuityUi.tsx |
| per-business-processing-progress | Per-Business Processing Progress | advanced | No | Server | implemented | unit-tested | app/api/personalization/discover-assets/status/route.ts |
| incremental-campaign-results | Incremental Campaign Results | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/checkpoints.py |
| campaign-cancellation | Campaign Cancellation | advanced | No | Server+Beam | implemented | unit-tested | services/scrapling-worker/app.py |
| checkpoint-recovery | Checkpoint Recovery | advanced | No | Server+Beam | implemented | built | services/scrapling-worker/checkpoints.py |
| resume-interrupted-discovery | Resume Interrupted Discovery | advanced | No | Server+Beam | implemented | built | services/scrapling-worker/crawler.py |
| retry-failed-businesses | Retry Failed Businesses | advanced | No | Server | implemented | unit-tested | src/shared/personalization/FinderContinuityUi.tsx |
| cached-business-profile-reuse | Cached Business Profile Reuse | both | No | Server | implemented | unit-tested | src/server/businessEnrichment/cache.ts |
| duplicate-discovery-prevention | Duplicate Discovery Prevention | both | No | Server | implemented | unit-tested | app/api/personalization/discover-assets/route.ts |
| bulk-personalization-preparation | Bulk Personalization Preparation | advanced | No | Server+Beam | implemented | built | src/shared/personalization/guided/SimpleModeWizard.tsx |
| individual-business-review-before-generation | Individual Review Before Generation | advanced | No | Browser | implemented | unit-tested | src/shared/personalization/guided/StepPreviewApprove.tsx |
| one-source-video-multiple-businesses | One Source Video, Multiple Businesses | both | No | Both | implemented | built | src/shared/personalization/PersonalizationModal.tsx |
| simple-mode-step-1 | Simple Mode Step 1 — Find Business | simple | No | Both | implemented | existing-not-reverified | src/shared/personalization/guided/StepFindBusiness.tsx |
| simple-mode-step-2 | Simple Mode Step 2 — Choose Video | simple | No | Browser | implemented | existing-not-reverified | src/shared/personalization/guided/StepChooseVideo.tsx |
| simple-mode-step-3 | Simple Mode Step 3 — Personalize | simple | No | Both | implemented | existing-not-reverified | src/shared/personalization/guided/StepPersonalize.tsx |
| simple-mode-step-4 | Simple Mode Step 4 — Preview and Approve | simple | No | Browser | implemented | existing-not-reverified | src/shared/personalization/guided/StepPreviewApprove.tsx |
| simple-mode-automated-discovery | Simple Mode Automated Discovery | simple | No | Both | implemented | unit-tested | src/shared/personalization/guided/SimpleModeWizard.tsx |
| advanced-mode-discovery-controls | Advanced Mode Discovery Controls | advanced | No | Server+Beam | implemented | unit-tested | src/shared/personalization/advanced/AdvancedWorkspace.tsx |
| advanced-mode-personalization-controls | Advanced Mode Personalization Controls | advanced | No | Both | implemented | existing-not-reverified | src/shared/personalization/advanced/AdvancedWorkspace.tsx |
| advanced-mode-asset-assignment-options | Advanced Mode Asset Assignment Options | advanced | No | Browser | implemented | existing-not-reverified | src/shared/personalization/DiscoveredAssetGrid.tsx |
| advanced-mode-website-page-limits | Advanced Mode Website Page Limits | advanced | No | Server | implemented | built | app/api/personalization/discover-assets/route.ts |
| advanced-mode-refresh-cached-profile | Advanced Mode Refresh Cached Profile | advanced | No | Server+Beam | implemented | built | services/scrapling-worker/crawler.py |
| advanced-mode-review-extracted-information | Advanced Mode Review Extracted Information | advanced | No | Both | implemented | unit-tested | src/shared/personalization/businessContentFromResearch.ts |
| advanced-mode-cancel-resume-discovery | Advanced Mode Cancel/Resume Discovery | advanced | No | Server+Beam | implemented | built | services/scrapling-worker/app.py |
| authorized-spokesperson-replacement-recommendations | Authorized Spokesperson Replacement Recommendations | advanced | No | Browser | implemented | built | src/shared/personalization/bulkPrep.ts |
| business-contact-information-personalization | Business Contact Information Personalization | both | No | Browser | implemented | existing-not-reverified | src/shared/personalization/useBusinessEnrichment.ts |
| prepare-video-from-website | Prepare this video from the business's website | both | No | Browser | implemented | unit-tested | src/shared/personalization/personalizationPlan.ts |
| asset-detail-classification | Asset detail and classification | both | No | Server | implemented | unit-tested | services/scrapling-worker/asset_intel.py |
| faq-and-events-discovery | FAQ and published event discovery | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/business_extractor.py |
| spokesperson-candidates | Spokesperson candidates for review | both | No | Browser | implemented | unit-tested | src/shared/personalization/personalizationPlan.ts |
| bulk-business-plans | A plan per business for the chosen video | both | No | Browser | implemented | unit-tested | src/shared/personalization/bulkPlans.ts |
| video-ideas-from-profile | Video ideas from published facts | advanced | No | Browser | implemented | unit-tested | src/shared/personalization/videoIdeas.ts |
| adaptive-element-tracking | Adaptive tracking of phone, address, headline, logo, offer and hours | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/business_extractor.py |
| brand-font-recommendation | Brand font recommendation | advanced | No | Browser | implemented | unit-tested | src/shared/personalization/fontRecommend.ts |
| tone-aware-personalization-text | Tone-aware lines | both | No | Browser | implemented | unit-tested | src/shared/personalization/brandTone.ts |
| published-review-intelligence | Published reviews with permission | advanced | No | Browser | implemented | unit-tested | src/shared/personalization/reviewIntel.ts |
| business-overview-panel | Business overview | both | No | Browser | implemented | unit-tested | src/shared/personalization/businessOverview.ts |
| spoken-lines-from-website | Spoken lines from the website | both | No | Browser | implemented | unit-tested | src/shared/personalization/speechScripts.ts |
| recommended-videos-for-business | Recommended videos for this business | simple | No | Browser | implemented | unit-tested | src/shared/personalization/guided/templateMatch.ts |
| bulk-photo-preparation | Per-business photo choices | both | No | Browser | implemented | unit-tested | src/shared/personalization/bulkPrep.ts |
| lip-sync-from-modal | Match lips to the spoken line | both | Yes | Server | implemented | unit-tested | src/shared/personalization/lipSyncJob.ts |
| video-change-notice | Changing the video keeps your choices | both | No | Browser | implemented | unit-tested | src/shared/personalization/guided/VideoChangeNotice.tsx |
| bulk-approvals-sync | Bulk approvals that follow your account | both | No | Server | implemented | unit-tested | supabase/migrations/20261211000000_personalization_bulk_approvals.sql |
| dub-video-in-modal | Dub the video into another language | both | Yes | Server | implemented | unit-tested | src/shared/personalization/dubJob.ts |
| worker-compute-budget | Worker compute budget and usage | both | No | Server | implemented | unit-tested | services/scrapling-worker/app.py |
| business-history-discovery | Business History Discovery | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/business_extractor.py |
| business-identity-verification | Business Identity Verification | advanced | No | Server | implemented | unit-tested | src/shared/personalization/businessIdentity.ts |
| brand-background-color-discovery | Page Background Colour Discovery | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/brand_style.py |
| seasonal-offer-tagging | Seasonal Offer Tagging | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/business_extractor.py |
| item-demo-video-association | Product and Service Demo Videos | advanced | No | Server | implemented | unit-tested | services/scrapling-worker/business_extractor.py |
| duplicate-page-detection | Duplicate Page Detection | both | No | Server | implemented | unit-tested | services/scrapling-worker/crawler.py |
| review-tools-and-viewer-extras | Review Tools Before Approval | both | No | Browser | implemented | unit-tested | src/shared/personalization/guided/FixCenter.tsx |

## Summary Counts

| Metric | Count |
|--------|-------|
| Total features | 100 |
| Simple Mode only | 6 |
| Advanced Mode only | 21 |
| Both modes | 73 |
| AI credits required (optional) | 4 |
| Credit-free | 96 |
| Server processing | 84 |
| Browser processing | 16 |
| Both processing | 0 |
| Production verified | 64 |
| Implemented | 32 |
| Planned | 4 |

## Beam/Scrapling-Specific Features

Features that use the Scrapling Beam worker (when deployed):

- deep-website-discovery
- complete-business-profile-discovery
- brand-typography-extraction
- alternative-logo-discovery
- business-location-imagery
- website-video-discovery
- product-catalog-discovery
- service-catalog-discovery
| published-offers-promotions | advanced | No | Server+Beam | implemented |
| published-product-pricing | advanced | No | Server+Beam | implemented |
| customer-testimonial-discovery | advanced | No | Server+Beam | implemented |
| automatic-brand-profile-creation | both | No | Server+Beam | implemented |
| brand-profile-refresh | advanced | No | Server+Beam | planned |
| multi-business-discovery-campaigns | advanced | No | Server+Beam | implemented |
| batch-website-asset-discovery | advanced | No | Server+Beam | implemented |
| bulk-business-profile-creation | advanced | No | Server+Beam | implemented |
| campaign-cancellation | advanced | No | Server+Beam | implemented |
| checkpoint-recovery | advanced | No | Server+Beam | planned |
| resume-interrupted-discovery | advanced | No | Server+Beam | planned |
| bulk-personalization-preparation | advanced | No | Server+Beam | planned |
| advanced-mode-discovery-controls | advanced | No | Server+Beam | implemented |
| advanced-mode-website-page-limits | advanced | No | Server | planned |
| advanced-mode-refresh-cached-profile | advanced | No | Server+Beam | planned |
| advanced-mode-cancel-resume-discovery | advanced | No | Server+Beam | planned |
