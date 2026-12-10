---
name: Business overview
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Business profile
code:
  - src/shared/personalization/businessOverview.ts
  - src/shared/personalization/BusinessOverview.tsx
  - src/shared/personalization/BusinessProfilePanel.tsx
---

## What it does
One organised view of what the site told us: identity, brand, products, services, locations, marketing proof, assets and readiness, each value with its source page. It lists what could be applied to the form, lets a person tick which details to apply, pick products and services, refresh, and save to the saved-business profile. Nothing is applied automatically.

## Depends on
A discovered profile. Uses the existing saved-business sync. No AI credits.

Status: built and unit-tested, not live-verified.
