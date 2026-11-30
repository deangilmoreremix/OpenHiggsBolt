---
name: Reseller Academy
area: academy-reseller
status: live
added: 2026-10-11
pr: TBD
route: /academy/reseller (apps at /academy/reseller/apps/<id>, launch at /academy/reseller/launch)
code:
  - app/academy/reseller
  - components/reseller/ResellerAcademyView.tsx
  - src/lib/resellerAcademyApps.ts
  - src/lib/resellerAcademyProgress.ts
  - app/api/reseller/academy
  - app/api/reseller/academy/progress
---

## What it does
Reseller training track, gated by the `apps_studio_training` entitlement (checked on the server). It includes the apps to resell and a 12-module setup walkthrough: choose an app, deploy it, connect Stripe and start selling. Progress is saved to the account.

## Where in the app
Linked from the Academy once the entitlement is present.

## Depends on
`/api/reseller/academy`, `/api/reseller/academy/progress`; Supabase migration `reseller_academy_progress`. Related PR: #164.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
