---
name: Video Outreach opens the main app's Video Pages, Personalized Images and all 30 thumbnail styles
area: studio
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Outreach > Page step (Choose landing page / Edit page), Record step toolbar (Images, Thumbnail)
code:
  - src/lib/outreach/hostModals.ts
  - src/apps/video-outreach/VideoOutreachStudio.tsx
  - apps/video-outreach/src/lib/outreach/hostBridge.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - apps/video-outreach/src/components/outreach/ThumbnailDesigner.js
  - scripts/outreach-engine-parity.mjs
---

## What it does
Inside Video Outreach, "Choose landing page" and "Edit page" open the same Video Pages window as the rest of the app (every Puck template, the visual editor, your saved pages). The page is saved as a draft and remembered on the campaign; nothing is published from here. An "Images" tool opens the main app's Personalized Images window for one prospect. The thumbnail designer offers all 30 styles with a picture of each; the QR code style appears once the prospects' personal links exist.

A personalized picture from the Images tool becomes that prospect's page hero image. A bulk thumbnail run started from the thumbnail designer shows a Stop button beside its progress; stopping keeps what was made and "Make the missing" finishes the rest.

## Where in the app
Video Outreach > Page step; Record step toolbar > Images and Thumbnail > "See every style".

## Depends on
`window.__ovOpenVideoPages`, `__ovOpenPersonalization`, `__ovOpenMyPages` (set by the host, `src/lib/outreach/hostModals.ts`). Without them the studio falls back to its embedded picker. `npm run check:outreach-engine` keeps the bundled thumbnail engine in step with `components/social-publishing/thumbnail/designer/personalized/`.

## How to test
`bash scripts/e2e-outreach/run.sh` (specs `videopages`, `styles`, `bulk`), `OV_BUILD=<built bundle> bash scripts/e2e-outreach/host.sh` (the real host windows), `npx vitest run tests/outreach`. See `docs/VIDEO_OUTREACH_INTEGRATION_TRACKER.md` for what is and is not verified.
