---
name: Video Pages conversion path (visit events, lead de-duplication, publish enforcement)
area: landing
status: beta
added: 2026-12-23
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > Analytics tab, Leads tab, Publish; public page /p/<slug>
code:
  - src/lib/landingPages/tracker.js
  - src/lib/landingPages/server/interactions.js
  - src/lib/landingPages/server/leadStore.js
  - src/lib/landingPages/server/attribution.js
  - src/lib/landingPages/server/publishGate.js
  - src/lib/landingPages/server/pages.js
  - app/api/landing-pages/[id]/events/route.ts
  - app/api/landing-pages/[id]/lead/route.ts
  - src/lib/landingPages/__tests__/conversionPath.test.js
---

## What it does
Visitors to a published page are counted anonymously (view, video watch time, drop-off, button clicks, form start and send, scroll depth, device, traffic source) and the owner sees the real totals in Analytics. A lead sent twice is stored once and its campaign source is kept with it. A page cannot be published, or changed while live, into a state with a critical problem, and a private, not-yet-live or ended page collects no leads or events.

## Where in the app
Video Pages > a page > Analytics (visit events), Leads (source column, repeat flag), Publish. Public page: /p/<slug>.

## Depends on
- Public routes `POST /api/landing-pages/[id]/events` (batch up to 20 events, per-address and per-page rate limits, sent with sendBeacon on page hide) and `POST .../lead`.
- Tables from `supabase/migrations/20261210120000_landing_page_interactions.sql` (reversible, rollback in its header) and `20261210000000_landing_page_publish.sql`. Not applied by the change that added this page; until they are, the routes fall back to the old shape and Analytics shows totals only.
- Scroll depth uses IntersectionObserver markers (scroll listener fallback); traffic source is read with the URL API. No IP address, form value or free text is stored.

## How to test
`npx vitest run src/lib/landingPages/__tests__/conversionPath.test.js src/lib/landingPages/__tests__/interactionsServer.test.js src/lib/landingPages/__tests__/serverPublish.test.js src/lib/landingPages/__tests__/tracker.test.js`. Not checked in a browser.
