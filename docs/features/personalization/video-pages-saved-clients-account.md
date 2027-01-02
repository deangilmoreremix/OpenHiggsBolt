---
name: Saved clients follow you to other devices (Video Pages)
area: personalization
status: beta
added: 2026-12-26
pr: deangilmoreremix/OpenHiggsBolt#none-yet
route: Video Pages > Business profile > Save to my clients; Create page > From a website > saved client offer; Personalization > Client
code:
  - src/shared/profileBridge/profileServerSync.ts
  - src/apps/video-pages/SavedProfileBridge.tsx
  - src/shared/personalization/businessProfilesApi.ts
  - src/server/finderContinuity/validate.ts
  - scripts/e2e-video-pages/features-profile-account.cjs
---

## What it does
A business you approve and save from Video Pages is also kept in your own account (the existing saved-businesses store), so another device offers it with no new website read, and the Personalization Modal's saved-client picker lists it. Only what you approved is shared, only with your own account. A profile made on one device before you were known is labelled "saved on this device" until you press Claim; uploading it does not claim it. Without the account everything stays on this device.

Video Outreach does the same pull once when it opens, so a prospect whose website matches a saved business shows its shared profile in Personalize on a new device without opening Video Pages first (checked live on go.smartvid.app before the change: the profile only appeared after Video Pages had been opened once).

## Where in the app
Video Pages Business profile and the page picker's "Use saved profile" offer; Personalization Modal client picker.

## Depends on
Route `/api/personalization/business-profiles` and migration `20261210000100_personalization_business_profiles.sql` (existing). No new table.

## How to test
`node node_modules/vitest/vitest.mjs run src/shared/profileBridge src/apps/video-pages/__tests__/SavedProfileBridge.test.tsx`; `SPECS=profile-account bash scripts/e2e-video-pages/run.sh` (needs a local Postgres; stand-ins, not production).
