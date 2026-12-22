---
name: Shared business profiles, both ways
area: personalization
status: beta
added: 2026-12-22
pr: deangilmoreremix/OpenHiggsBolt#0
route: Video Pages > Business profile > Compare with saved profile; Personalization > Client; Video Outreach > Personalize
code:
  - src/shared/profileBridge/profileSync.ts
  - src/shared/profileBridge/savedProfileStore.ts
  - src/shared/profileBridge/sharedProfile.ts
  - src/apps/video-pages/SavedProfileBridge.tsx
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - src/shared/personalization/DemoPersonalizeProvider.tsx
---

## What it does
One business, read once, reused by Video Pages, the Personalization Modal and Video Outreach. A profile saved from the Modal can be compared with the profile on a Video Page: typed values and approvals stay, anything the saved copy changed must be approved again, and a saved copy older than the page's profile is reported and not applied. Video Pages saves only the pictures you approved with a rights decision, so the Modal shows those (a logo stays a logo); a Modal save keeps the Video Pages approvals beside the profile. Video Outreach gets the business facts you confirmed in the Modal, matched by signed-in owner and normalised website, never across owners or businesses.

## Where in the app
Video Pages > Business profile > Compare with saved profile (opens the same review as Refresh from website). Personalization > Client (saved clients). Video Outreach > Personalize.

## Depends on
Existing browser storage for saved clients and the existing server sync of saved businesses. No new table, no new paid API.

## How to test
`npx vitest run src/shared/profileBridge src/apps/video-pages/__tests__/SavedProfileBridge.test.tsx`. Browser spec `scripts/e2e-video-pages/features-task04.cjs` (stand-in services).
