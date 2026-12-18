---
name: Per-business photo choices in a campaign
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Find business > Bulk
code:
  - src/shared/personalization/bulkPrep.ts
  - src/shared/personalization/bulkReviewStore.ts
  - src/shared/personalization/BulkDiscoveryPanel.tsx
  - src/shared/personalization/savedProfile.ts
---

## What it does
Each business keeps references to its own photos with its saved profile. After a bulk run, every business gets ranked picks per slot (logo, product scenes, service, background, opening, closing), a status (for example Ready for review, Missing required assets, Needs manual approval), what is missing and what is low confidence. A campaign strategy (best product, selected service, offer, general) changes what is featured. A person can filter to exceptions, swap a photo, approve selected plans, or open one business with its photos loaded. Photos are never shared between businesses; presenter photos are only listed and never picked; nothing is generated or sent.

## Limits
An approval is only valid for what it was given on: the photos, strategy, source video and roles, and also the profile values the plan shows and exports (name, phone, email, offers, calls to action, headline, slogan and messaging, brand colors, fonts and tone, and the product and service names). If a refreshed profile changes any of them, the business goes back to "needs approval" with the note that the plan changed. Overrides and approvals are stored in the browser only (not synced) unless you are signed in. A saved profile without photo references is read once more to get them. "Approve selected plans" is not the same as applying them to a video.

Status: built and unit-tested (including a no-leakage test), not live-verified.
