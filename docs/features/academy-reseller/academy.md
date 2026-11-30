---
name: Academy
area: academy-reseller
status: live
added: 2026-08-14
pr: TBD
route: /academy
code:
  - app/academy/page.tsx
  - components/academy/AcademyCourse.tsx
  - components/academy/useCourseProgress.ts
  - src/lib/academyCourseProgress.ts
  - src/lib/academyLessons.ts
  - app/api/academy
---

## What it does
The Academy course "AI Video Ads & UGC", with lessons, templates and assets. Progress is saved in the browser and synced to the account: one save at a time, older saves are rejected by the server, and browser progress is never shared between accounts. Each studio also links to a step-by-step Academy guide, and the page has a Personalize trigger.

## Where in the app
Public page `/academy`; studio help links open the matching guide.

## Depends on
`/api/academy/content`, `/api/academy/progress`. Related PR: #164 (progress sync fixes).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
