---
name: Video Pages - find my business from a website (modes, progress, cancel, saved profile)
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website; Video Pages editor > Business profile
code:
  - src/lib/landingPages/enhance/discoveryModes.js
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/createFrom.js
  - src/apps/video-pages/useBusinessDiscovery.ts
  - src/apps/video-pages/DiscoveryStatus.tsx
  - src/apps/video-pages/discoveryRecovery.ts
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - src/apps/video-pages/BusinessProfileReview.tsx
  - app/api/personalization/discover-assets/cancel/route.ts
  - scripts/e2e-video-pages/features-task01.cjs
---

## What it does
Type a website address and Video Pages reads it into a business profile you can check and edit: name, description, contact details,
locations, services, products, offers, pictures, videos, testimonials and the source of each fact. Pick how much to read: Quick
(4 pages), Deep (15 pages, 100 pictures, the default) or Complete (30 pages, 200 pictures). Progress shows the real state of the
read with pages read and pictures found. You can stop a read, try again, or keep a partial result, which is always labelled
partial. Nothing is invented: a field the site does not publish stays empty for you to fill in, and you can add your own services,
products and offers. The profile you approve is saved with the page, reopens after a reload with your edits, and "Refresh from
website" shows what changed and keeps what you typed. Two businesses never share data.

## Where in the app
Video Pages > New page > Create from website (or Saved business to reuse a saved profile). In the editor, the Business profile panel
has Refresh from website and Edit saved details.

## Depends on
POST /api/personalization/discover-assets (+ /status, /cancel), the shared scraping worker (depth `complete_profile`), the pages table
(owner-only RLS) for the saved profile, and the browser's IndexedDB for recovering a running read after a reload.
Limits: the route accepts 1..50 pages and 6..200 pictures and the worker caps complete reads at 40 pages, so the modes are
never sent above 40 pages / 200 pictures.

## How to test
`node scripts/e2e-video-pages/features-task01.cjs` (Chromium, local stand-in worker and Supabase; a live worker run was not done).
Unit: `npx vitest run src/lib/landingPages src/apps/video-pages tests/discover-assets-cancel.vitest.test.ts`.
