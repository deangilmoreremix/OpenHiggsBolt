---
name: Business Finder
area: personalization
status: live
added: 2026-10-13
pr: TBD
route: Personalization modal > Find business
code:
  - src/shared/personalization/guided/StepFindBusiness.tsx
  - src/shared/personalization/businessNiches.ts
  - src/shared/personalization/leadStages.ts
  - app/api/personalization/find-businesses
  - app/api/personalization/leads
---

## What it does
Search for businesses by niche and location, open one, and save it as a lead with a pipeline stage. A selected business is researched, its website resolved and its details enriched.

## Where in the app
Inside the Personalization modal, at the Find business step.

## Depends on
`/api/personalization/find-businesses`, `research-business`, `resolve-website`, `enrich-business`, `leads`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
