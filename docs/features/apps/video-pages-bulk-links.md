---
name: Video Pages bulk personal links
area: apps
status: live
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#none-yet
route: Video Pages studio > editor > Personal links > Prepare a campaign
code:
  - src/apps/video-pages/CampaignPanel.tsx
  - src/apps/video-pages/ContactsTab.tsx
  - src/lib/landingPages/enhance/campaign.js
  - src/lib/landingPages/server/contactVariantAdmin.js
  - app/api/landing-pages/[id]/contacts/[contactId]/regenerate/route.ts
  - src/lib/landingPages/__tests__/enhanceBulkSelection.test.js
  - scripts/e2e-video-pages/features-t07-bulk.cjs
---

## What it does
Pick many saved businesses (saved clients, Lead Finder results, imported contacts, or a CSV through the existing importer), personalise ONE existing page for all of them and get one unique link each. Duplicates (same website, same name, already a contact) and records with no name are left out with a reason. Each business shows Ready or Needs information (what is missing). Nothing is scraped; only saved profiles are used. Each prospect keeps the sender's own button and booking link.

## Where in the app
Video Pages > open a page > Personal links. "Prepare a campaign" shows `N selected, N ready, N completed, N need attention, N failed`. The contact list has Copy link, Preview, Turn link off/on, New link, Copy all links and Export links (CSV: name, business, link, status; no e-mail).

## Depends on
`landing_page_contacts` (no new migration). Routes: `POST /api/landing-pages/:id/contacts/:contactId/regenerate` (new), `revoke`, `variant`. A new link replaces the contact row under a new opaque id; the old id then resolves to the standard page. Past view counts stay with the old id.

## How to test
`node node_modules/vitest/vitest.mjs run src/lib/landingPages/__tests__/enhanceBulkSelection.test.js src/lib/landingPages/__tests__/serverContactVariant.test.js`; browser: `SPECS=t07-bulk bash scripts/e2e-video-pages/run.sh` (stand-ins, not production).
