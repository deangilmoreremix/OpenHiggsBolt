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
  - apps/video-outreach/src/lib/outreach/personalLink.js
  - apps/video-outreach/src/lib/outreach/campaignReview.js
  - apps/video-outreach/src/lib/outreach/prospectPage.js
  - apps/video-outreach/src/lib/outreach/personalPage.js
  - apps/video-outreach/src/lib/outreach/hostBridge.js
  - src/lib/outreach/personalPagePublish.ts
  - src/lib/landingPages/enhance/variants.js
  - src/lib/landingPages/enhance/publishing.js
  - src/lib/landingPages/puck/components.jsx
  - tests/outreach/personalLinkHostPlayer.vitest.test.tsx
  - app/p/[slug]/page.tsx
  - tests/outreach/bulk/pageShare.vitest.test.ts
  - tests/outreach/personalLink.vitest.test.ts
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
- **Publish (N)** (`data-page-review-publish`): confirms (how many links go live, how many stay off), switches off the links of unticked pages, then publishes the campaign's master page once (every personal link on it opens). The server's own checks apply; a page that cannot be published stays a draft and the reasons are shown.
- **Share the approved pages**: Download links (CSV: prospect, company, personal link, thumbnail URL, status), Copy all links, Copy all email texts, and per prospect Copy link, Copy email (subject and body with their link), QR (PNG), Preview what they see.

## Limits
- The social preview picture and title come from the page the link opens: only the picture is personal (a validated https still; an animated GIF is never used). The title and description stay the page's own, so a name or company never appears in a link preview.
- Publish switches off every personal link whose page you did not tick (it shows the generic page) before the campaign page goes live, and switches a ticked one back on; if a link cannot be switched off, nothing is published. The confirm says how many links go live and how many stay off.
- "Preview what they see" opens the link with `?preview=1`. It is not counted as a visit only while you are signed in as the page's owner; signed out, or for anyone else, the flag changes nothing and the visit is recorded.

## Which link the owner copies
- Until a prospect's personal page is published, their link is the video page (`/watch/<id>?c=...`), exactly as before.
- Once their page is ticked AND published (status "Approved, published" in the table), the "Open landing page" button, Copy link, the share modal, the links CSV, the "Page link" column of the campaign export, email text and the share pack all use that page (`/p/<page id>?c=<contact id>`: forms and the video-reply block). `publishedPageUrl` in `personalLink.js` decides; it reads the review rows and never changes an approval. The link carries only the campaign player's own parameters, from an explicit list (`isPlayerParam` in `landingPage.js`: name tokens, website, job title, the image tokens and their `__f` / `__l` crop and brightness); `email` and any other parameter, such as `returnUrl` or `nextUrl`, is never copied. The "Draft pages: review and share" card builds its rows with the same function, so its Copy link, CSV, Copy all, email text and QR carry them too.
- **The published `/p/` page plays the campaign video.** A page made through the app host stores the campaign's `/watch/<id>` address as its video. `VideoPlayer` in `src/lib/landingPages/puck/components.jsx` first works out the slot's video in the native player's order (the active playlist or branching clip, then the section's own video with tokens filled, then the page's video) and recognises that address (on this site, not in the editor preview, not "still only") and shows the campaign player in an iframe built by `outreachPlayerSrc` (the studio's own renderer uses the same helper): `/watch/<id>?embed=1` plus the prospect's greeting and website-background parameters, and their outreach contact id handed over as `pc` -> `c` (on a `/p/` page `c` is the page's own contact). Any other video (a file, HLS, YouTube/Vimeo/Wistia) stays a native player, and a playlist or branching clip, or a section that sets its own video, keeps it even when the page's video is a campaign address (clips are file addresses, so a clip is never itself a campaign address). The iframe is set in the browser after the page is shown, so the server HTML and first render agree. Not checked in a real browser or on production: `/watch/` is served by the Smart Video site, and the iframe depends on that site allowing the page to frame it.
- A draft, an approved-but-not-published, an unticked or an out-of-date page (new thumbnail since) is never used; that prospect keeps the `/watch/` link.
- A plain `/watch/` link also carries `thumb=<the prospect's own https still>`. The page host reads it for the link preview picture (og:image / twitter:image) and accepts it only from its own storage; any other value is ignored and today's picture is shown. This app does not serve `/watch/` itself, so the host (the Remix editor site's `netlify/edge-functions/watch-embed.js`) must carry the matching change.

## Known design limit: personal data in the link
A prospect's link carries their first name, last name, company, email, website and job title in the address (`?firstName=...&company=...`). Those values can end up in browser history, in referrer headers sent to sites the page links to, and in analytics tools. This is by design today (the link works with no lookup) and is not changed here. Options: keep it as is, or replace the details with one opaque short token that the page looks up on the server (needs a stored record per prospect and a server call before the page shows). Send these links only to the person they were made for.

## Where in the app
Video Outreach > Generate & share. Needs the Video Pages tools of the host app (the table says so when they are missing).

## Depends on
Nothing new: Video Pages' existing page, contact and publish calls, the studio's thumbnails and the installed `qrcode` package. No database table, migration, entitlement or paid request.

## How to test
`npx vitest run tests/outreach/bulk/pageShare.vitest.test.ts tests/outreach/bulk/pageReview.vitest.test.ts src/lib/landingPages/__tests__/personalThumbnail.test.js src/lib/landingPages/__tests__/personalThumbnailRoute.test.tsx src/lib/landingPages/__tests__/personalThumbnailRender.test.jsx`. Browser: see `scripts/e2e-outreach-vo10c/render.cjs` and docs/video-outreach/IMPLEMENTATION.md (VO-10 slice C).
