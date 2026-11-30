---
name: Finder Insights
area: personalization
status: live
added: 2026-11-15
pr: deangilmoreremix/OpenHiggsBolt#179
route: Personalization modal > Find business
code:
  - src/shared/personalization/leadInsights.ts
  - src/shared/personalization/LeadInsightsPanel.tsx
  - src/shared/personalization/LeadInsightChips.tsx
  - app/api/personalization/provider-status
---

## What it does
Adds insight to found businesses: site signals (contact form, booking, video, homepage quality), an opening-hours parser, status chips, open-now sorting, a "seen earlier" marker, CSV export, look-alikes and competitors, a website check, and a provider status endpoint.

## Where in the app
Inside the Business Finder results.

## Depends on
Related PR: #179. `/api/personalization/provider-status`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
