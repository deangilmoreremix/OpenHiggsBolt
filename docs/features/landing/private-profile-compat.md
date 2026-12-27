---
name: Business profile stays private whether or not the private-data migration is applied
area: landing
status: live
added: 2026-12-23
route: (server only)
code:
  - src/lib/landingPages/server/privateData.js
  - src/lib/landingPages/server/pages.js
  - tests/landing-private-data.vitest.test.js
---

## What it does
A page's saved business profile and imported assets are owner-only. The shared database may move them out of the page row into an owner-only table; the server now reads them from either place, so saving and editing pages keeps working before and after that change. Visitors never receive them.

## Where in the app
No screen. It affects saving and loading pages in the Video Pages editor.
