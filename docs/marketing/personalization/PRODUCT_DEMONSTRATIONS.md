> **DRAFT: do not publish.** Features below are not production verified. See `FEATURE_MANIFEST.json` (`status`, `statusNote`) and `docs/personalization/IMPLEMENTATION_STATUS.md`. Only `implemented` features exist in code, and none has been browser-tested or run on a live Beam worker.

# SmartVideo GO AI — Personalization Product Demonstrations

Demonstration videos for significant new workflows. All demonstrations use real application screenshots, not invented mockups.

## Demonstration Index

| Demo ID | Feature ID | Feature | Status | Description |
|---------|-----------|---------|--------|-------------|
| demo-001 | business-discovery-niche-location | Business Discovery by Niche and Location | Pending | Search businesses by niche and location |
| demo-002 | deep-website-discovery | Deep Website Discovery | Pending | Deep crawl finds more assets |
| demo-003 | complete-business-profile-discovery | Complete Business Profile | Pending | One crawl, complete profile |
| demo-004 | automatic-brand-profile-creation | Automatic Brand Profile Creation | Pending | Brand profile builds itself |
| demo-005 | brand-color-extraction | Brand Color Extraction | Pending | Colors extracted from website |
| demo-006 | product-image-discovery | Product Image Discovery | Pending | Product images found automatically |
| demo-007 | company-logo-discovery | Company Logo Discovery | Pending | Right logo found automatically |
| demo-008 | automatic-asset-to-scene-recommendations | Asset-to-Scene Recommendations | Pending | Assets matched to scenes |
| demo-009 | automatic-logo-matching | Automatic Logo Matching | Pending | Logo matched to logo slot |
| demo-010 | business-specific-headline-suggestions | Business-Specific Headline Suggestions | Pending | Headlines from business site |
| demo-011 | business-specific-cta-suggestions | Business-Specific CTA Suggestions | Pending | CTAs from business site |
| demo-012 | location-based-personalization | Location-Based Personalization | Pending | Local references added |
| demo-013 | personalized-voiceover-variables | Personalized Voiceover Variables | Pending | Voiceover says business name |
| demo-014 | one-source-video-multiple-businesses | One Source Video, Multiple Businesses | Pending | One video, many versions |
| demo-015 | bulk-business-selection | Bulk Business Selection | Pending | Select many businesses |
| demo-016 | batch-website-asset-discovery | Batch Website Asset Discovery | Pending | Assets for whole list |
| demo-017 | simple-mode-step-1 | Simple Mode Step 1 — Find Business | Pending | Find business in Step 1 |
| demo-018 | simple-mode-step-4 | Simple Mode Step 4 — Preview and Approve | Pending | Preview and approve |

## Demonstration Requirements

- All demonstrations use real application screenshots
- No invented interface mockups
- Each demo associated with a feature ID
- No duplicate demonstrations for the same functionality (unless different use cases)
- Short demonstration videos for significant new workflows

## Screenshot Requirements

| Screenshot ID | Feature | Description | Status |
|--------------|---------|-------------|--------|
| personalization-modal-screenshot.png | Multiple | Modal overview | Existing |
| personalization-modal-preview.png | Multiple | Preview state | Existing |
| before-screenshot-desktop-1920.png | Before/After | Generic video (desktop) | Existing |
| before-screenshot-mobile-375.png | Before/After | Generic video (mobile) | Existing |
| before-screenshot-tablet-768.png | Before/After | Generic video (tablet) | Existing |
| after-screenshot-desktop-1920.png | Before/After | Personalized video (desktop) | Existing |
| after-screenshot-mobile-375.png | Before/After | Personalized video (mobile) | Existing |
| after-screenshot-tablet-768.png | Before/After | Personalized video (tablet) | Existing |

New screenshots needed (pending Beam worker verification):
- Deep discovery results panel
- Complete business profile view
- Brand colors and profile
- Discovered asset grid with source context
- Bulk campaign dashboard
- Campaign progress per business

## Where Demonstrations Will Be Stored

Following existing conventions: `video/` directory for demonstration videos, `personalization-modal-screenshot.png` and related PNGs in the workspace root.
