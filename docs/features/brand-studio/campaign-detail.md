---
name: Campaign
area: brand-studio
status: live
added: 2026-10-09
pr: TBD
route: /campaign/[id]
code:
  - app/(brand-studio)/campaign/[id]/page.tsx
  - app/api/assets
---

## What it does
Shows a campaign's goal and concepts. Pick a concept and generate assets platform by platform, with per-platform progress ("Generating...", "Done", or the failure), then browse the generated assets.

## Where in the app
Opened after creating a campaign.

## Depends on
`/api/assets?campaign_id=`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
