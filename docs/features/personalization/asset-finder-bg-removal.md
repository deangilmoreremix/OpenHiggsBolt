---
name: Asset Finder Background Removal
area: personalization
status: live
added: 2026-11-12
pr: deangilmoreremix/OpenHiggsBolt#169
route: Personalization modal > discovered assets
code:
  - src/shared/personalization/backgroundRemoval/backgroundRemovalClient.ts
  - src/shared/personalization/backgroundRemoval/useAutoCutout.ts
  - src/shared/personalization/DiscoveredAssetGrid.tsx
  - src/shared/personalization/BeforeAfterSlider.tsx
---

## What it does
Automatically removes the background from discovered brand assets on the user's device using a worker, with a before/after slider. A later change extended it to signed-out (free) visitors.

## Where in the app
Inside the Personalization modal and the free demo, in the discovered asset grid.

## Depends on
Related PRs: #169 (introduced, with CSP), #172 (follow-up fixes), #173 (signed-out visitors). On-device model in a web worker; content security policy updated.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
