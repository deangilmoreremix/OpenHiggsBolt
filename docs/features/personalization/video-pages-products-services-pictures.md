---
name: Video Pages - products, services and business pictures from a website
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website; Video Pages editor > Business profile > Edit saved details
code:
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/savedProfile.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/profileImages.js
  - src/lib/landingPages/puck/ImageField.jsx
  - src/lib/landingPages/puck/context.js
  - src/apps/video-pages/BusinessProfileReview.tsx
  - src/apps/video-pages/MediaChooser.tsx
  - src/apps/video-pages/PageEditor.tsx
  - services/scrapling-worker/business_extractor.py
  - scripts/e2e-video-pages/features-task02.cjs
---

## What it does
When Video Pages reads a business website it now lists the products, services and pictures it found for you to check.
Each product and service shows its name, description, pictures, the price and currency only if the page published one, the page
it came from and when it was read. You can edit any of it, tick the ones you want, remove the ones you do not, and add your own.
A price or description the site did not publish stays empty; nothing is filled in for you. The same product found on two pages
is shown once.

Pictures (logo, hero, product, service, gallery and others) appear in a grid with their kind, size, source page and the product or
service they belong to. Filter the grid by kind. A picture can be used only when you approve it and say you own it or have a
licence; one whose address no longer loads is marked unavailable and cannot be approved. At most 120 pictures, 40 products and
24 services are shown, and the review says when some were left out.

Only what you approved reaches the page: approved products and services (with their approved pictures and published or typed
price) are written into the new page, and approved pictures are offered first in "Choose from my library" on every picture field
and in the media chooser. Everything is saved with the page, comes back after a reload, and "Refresh from website" keeps what you
typed, keeps removed items removed, and shows new items unapproved.

## Where in the app
Video Pages > New page > Create from website, then the review. In the editor: Business profile > Edit saved details.

## Depends on
The shared scraping worker (`services/scrapling-worker`): product and service JSON-LD, product cards (now with the card's own
sentence), headed service lists such as "Our services" (new), and picture links to every published product picture. The client
works with older worker answers; the new worker code is not deployed by this change.

## How to test
`node scripts/e2e-video-pages/features-task02.cjs` (Chromium, local stand-in worker and Supabase; a live worker run was not done).
Unit: `npx vitest run src/lib/landingPages src/apps/video-pages`. Worker: `python -m pytest services/scrapling-worker/tests`.
