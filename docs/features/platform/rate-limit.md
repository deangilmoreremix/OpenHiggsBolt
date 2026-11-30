---
name: API Rate Limiting
area: platform
status: live
added: 2026-08-11
pr: TBD
route: API routes
code:
  - lib/rateLimit.ts
---

## What it does
Per-caller rate-limit keys for API routes: the signed-in Clerk user id when available, otherwise the client IP.

## Where in the app
No UI.

## Depends on
None.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
