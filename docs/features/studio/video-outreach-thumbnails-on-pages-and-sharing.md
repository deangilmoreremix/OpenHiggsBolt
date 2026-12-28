---
name: Video Outreach - thumbnail on each prospect's page, draft pages review and sharing
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Generate & share step (card "Draft pages: review and share")
code:
  - apps/video-outreach/src/components/outreach/PageReview.js
  - apps/video-outreach/src/components/outreach/PageReviewGlue.js
  - apps/video-outreach/src/components/outreach/BulkAndPages.js
  - apps/video-outreach/src/lib/outreach/pageShare.js
  - apps/video-outreach/src/lib/outreach/prospectPage.js
  - apps/video-outreach/src/lib/outreach/personalPage.js
  - apps/video-outreach/src/lib/outreach/hostBridge.js
  - src/lib/outreach/personalPagePublish.ts
  - src/lib/landingPages/enhance/variants.js
  - src/lib/landingPages/enhance/publishing.js
  - app/p/[slug]/page.tsx
  - tests/outreach/bulk/pageShare.vitest.test.ts
  - tests/outreach/bulk/pageReview.vitest.test.ts
  - src/lib/landingPages/__tests__/personalThumbnail.test.js
  - src/lib/landingPages/__tests__/personalThumbnailRoute.test.tsx
  - src/lib/landingPages/__tests__/personalThumbnailRender.test.jsx
  - scripts/e2e-outreach-vo10c/render.cjs
---

## What it does
Each prospect's own thumbnail now goes to their own video page. It is the picture the video shows before it plays, and the picture a chat or social app shows when that prospect's link is pasted. "Make draft pages for everyone" makes one draft page per prospect with approved facts, and a review table lets a person look at each one, tick it, and publish. Only ticked pages are offered for sharing: copy a link, copy all links, a QR code (PNG), the email text, a CSV. Nothing is sent from here and nothing is published without a tick, a Publish click and a confirm.

## Controls (card "Draft pages: review and share")
- **Make draft pages for everyone**: runs the existing bulk step (approved facts only, drafts only). Prospects with no approved facts are listed as failed by the bulk card with the reason.
- **Review table** (`data-page-review-row`): prospect, thumbnail (and whether it is on their page yet), the approved facts the page uses and what was left out, status, and their personal link. A tick (`data-page-review-approve`) means a person looked at it. A new thumbnail or new facts need an update and a new tick; an update with nothing new keeps the tick and the same link.
- **Publish (N)** (`data-page-review-publish`): confirms, then publishes the campaign's master page once (every personal link on it opens). The server's own checks apply; a page that cannot be published stays a draft and the reasons are shown.
- **Share the approved pages**: Download links (CSV: prospect, company, personal link, thumbnail URL, status), Copy all links, Copy all email texts, and per prospect Copy link, Copy email (subject and body with their link), QR (PNG), Preview what they see.

## Limits
- The social preview picture and title come from the page the link opens: only the picture is personal (a validated https still; an animated GIF is never used). The title and description stay the page's own, so a name or company never appears in a link preview.
- Publishing the master page opens every personal link on it, including links of pages that are still drafts. Draft pages are not offered for sharing from here, and the links are unguessable, but they are not blocked.
- "Preview what they see" opens the real personal link, so it counts as a visit from that prospect in the page statistics.

## Where in the app
Video Outreach > Generate & share. Needs the Video Pages tools of the host app (the table says so when they are missing).

## Depends on
Nothing new: Video Pages' existing page, contact and publish calls, the studio's thumbnails and the installed `qrcode` package. No database table, migration, entitlement or paid request.

## How to test
`npx vitest run tests/outreach/bulk/pageShare.vitest.test.ts tests/outreach/bulk/pageReview.vitest.test.ts src/lib/landingPages/__tests__/personalThumbnail.test.js src/lib/landingPages/__tests__/personalThumbnailRoute.test.tsx src/lib/landingPages/__tests__/personalThumbnailRender.test.jsx`. Browser: see `scripts/e2e-outreach-vo10c/render.cjs` and docs/video-outreach/IMPLEMENTATION.md (VO-10 slice C).
