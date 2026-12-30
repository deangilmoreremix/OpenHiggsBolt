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
  - src/lib/landingPages/enhance/objectives.js
  - src/lib/landingPages/enhance/templateRecommend.js
  - src/lib/landingPages/enhance/qualityGate.js
  - src/lib/landingPages/server/publishGate.js
  - src/apps/video-pages/CreateFromPanel.tsx
  - src/shared/profileBridge/profileBridge.ts
  - src/shared/profileBridge/savedProfileStore.ts
  - docs/video-pages/WEBSITE_TO_PAGE_GUIDE.md
  - docs/video-pages/SHARED_PROFILE.md
  - scripts/e2e-video-pages/features-discovery.cjs
  - scripts/e2e-video-pages/features-discovery-live.cjs
  - scripts/e2e-video-pages/features-profile-persist.cjs
  - scripts/e2e-video-pages/features-site2page.cjs
---

## What it does
The user types a business website, or picks a business already saved in their clients (Create from > Saved business: nothing is read again), and a goal: Get leads, Personalized video outreach, Agency service presentation, Website audit, Product demonstration, Service promotion, Appointment booking, Business introduction or Sell products. The goal changes which three of the 77 existing designs are recommended (deterministic, no AI); any other design can still be chosen. The app reads the site through the same shared discovery service Personalization uses and shows what it found: business name, offers, contact details, locations, testimonials, pictures and videos, each with the page it came from and how sure the app is. Pictures, videos and testimonials start unapproved; the owner approves each and says whether they own or license it. Nothing reaches a page until approved. The app then recommends three designs with the reason for each, asks for the video (required, as for every Video Page) and opens the editor with the approved text, pictures and brand colours applied. Later, Design > Business profile can refresh from the website, show what changed, apply selected suggestions and undo the last apply in one step. Links on buttons are never changed automatically. A website's "JavaScript did not run" warning is left out of the description and hero text.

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

## Publishing a page made from a business profile
A page created from a website or a saved business (it carries `config.publish.samplesOk: false`) is not published while it still shows the design's made-up names, numbers or quotes, or placeholder words such as "lorem ipsum". The editor lists them in the Quality check, and the server refuses the publish (422 PUBLISH_BLOCKED) for every caller. The owner can still choose to publish: the question "Publish anyway?" saves `config.publish.samplesOk: true` with the page. Pages with no `samplesOk` setting (other ways of making a page) keep the old warning and confirmation. In the Business profile panel, a change to wording the owner already changed from the design's own text is offered but not ticked by default.

## Task 03 verification
`scripts/e2e-video-pages/features-site2page.cjs` (real Chromium, stand-in worker and stand-in Supabase in front of the real data layer; not production): Saved business reuse with zero discovery requests, nine goals, three designs each, publish gate, real /p/ page at 390 and 1280 px (axe colour-contrast), late answer of a cancelled read, explicit Refresh without timers or background requests.
