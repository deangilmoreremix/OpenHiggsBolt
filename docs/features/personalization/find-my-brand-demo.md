---
name: Free Demo (Find My Brand)
area: personalization
status: live
added: 2026-10-13
pr: TBD
route: /demo
code:
  - app/demo/page.tsx
  - src/components/FreeDiscoveryDemo.tsx
  - app/api/demo/discover
---

## What it does
Free, signed-out demo: find a brand and preview its brand assets, without an account.

## Where in the app
Public page `/demo`.

## Depends on
`POST /api/demo/discover`; `/api/demo/download-image`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
