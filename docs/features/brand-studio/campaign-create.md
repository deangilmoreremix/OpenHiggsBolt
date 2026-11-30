---
name: New Campaign
area: brand-studio
status: live
added: 2026-10-09
pr: TBD
route: /brand/[id]/campaigns/new
code:
  - app/(brand-studio)/brand/[id]/campaigns/new/page.tsx
  - app/api/campaigns
---

## What it does
Choose a campaign goal (and a direction) for a brand and generate campaign concepts.

## Where in the app
Opened from a brand's page (Create campaign).

## Depends on
`POST /api/campaigns` (`lib/campaignGenerator`); entitlement check.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
