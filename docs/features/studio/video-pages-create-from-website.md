---
name: Video Pages - Create from website
area: studio
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt
route: Video Pages > Choose a landing page > Create from website
code:
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/video-pages/useBusinessDiscovery.ts
  - src/apps/video-pages/BusinessProfileReview.tsx
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - src/apps/video-pages/SavedProfileBridge.tsx
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/workerProfile.js
  - src/lib/landingPages/enhance/savedProfile.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/createFrom.js
  - src/lib/landingPages/enhance/brand.js
  - src/shared/profileBridge/profileBridge.ts
  - src/shared/profileBridge/savedProfileStore.ts
  - docs/video-pages/WEBSITE_TO_PAGE_GUIDE.md
  - docs/video-pages/SHARED_PROFILE.md
  - scripts/e2e-video-pages/features-discovery.cjs
  - scripts/e2e-video-pages/features-discovery-live.cjs
  - scripts/e2e-video-pages/features-profile-persist.cjs
---

## What it does
The user types a business website and a goal (leads, bookings, sales). The app reads the site through the same shared discovery service Personalization uses and shows what it found: business name, offers, contact details, locations, testimonials, pictures and videos, each with the page it came from and how sure the app is. Pictures, videos and testimonials start unapproved; the owner approves each and says whether they own or license it. Nothing reaches a page until approved. The app then recommends three designs with the reason for each, asks for the video (required, as for every Video Page) and opens the editor with the approved text, pictures and brand colours applied. Later, Design > Business profile can refresh from the website, show what changed, apply selected suggestions and undo the last apply in one step. Links on buttons are never changed automatically.

## Where in the app
Video Pages window > the design picker (title "Choose a landing page") > "Create from website". Reviewed profiles can be saved for the owner's clients and reused by Personalization and Video Outreach (this device only).

## Depends on
`POST/GET /api/personalization/discover-assets` (shared worker; env names `BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`), the saved-profile bridge in `src/shared/profileBridge/`, and page config `config.businessProfile` saved with the page (never present on the public page).

## Verification status (from docs/video-pages/FEATURE_MATRIX.md, VP-001..VP-022)
- Verified live on production: a deep read of python.org and example.com through the shared worker found pictures and showed them for review (VP-001, VP-006).
- Not seen live: business text fields (name, hours, offers), a real small-business site, the complete-profile scope. Sites that block automated access return an error by design.
- Worker facts (selling points, calls to action, social links, brand wording, fonts, video addresses) are mapped from the worker's extractor output run on a local sample (`workerProfile.js`, `workerProfileMapping.test.js`), not from a live complete-profile run (VP-003, VP-007, VP-022: partial).
- Applying a profile fills cards a design already has; it does not add new product, service or FAQ sections (VP-017..VP-021: partial). Headlines and descriptions are implemented (VP-015, VP-016); template matching is implemented (VP-014).
- Sharing a saved profile with Personalization and Video Outreach is partial: on this device only, and Video Outreach's Personalize tool reads it through the host (see video-pages-locations-testimonials-shared-profiles.md).
- The flow is covered in a real browser against stand-in data by `scripts/e2e-video-pages/enhancements.cjs` and `features-discovery.cjs`; the stand-in demo video is listed in `docs/marketing/demos/README.md`.

## How to test
`npx vitest run src/apps/video-pages src/lib/landingPages`. Browser: `bash scripts/e2e-video-pages/run.sh` (stand-in Supabase, dummy Clerk keys, mocked discovery). By hand: Create from website with an invalid address (rejected), then a real public site; approve a picture and mark its rights; pick a design; confirm the editor opens with only approved items.
