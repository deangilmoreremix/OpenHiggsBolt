---
name: Video Pages - personalised video, thumbnail, products, services and offer for each prospect
area: landing
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > My pages > a page > Personal links > Campaign preparation (Videos, Thumbnails); page editor > Preview as > Show this prospect's own page
code:
  - src/lib/landingPages/enhance/variants.js
  - src/lib/landingPages/enhance/campaign.js
  - src/lib/landingPages/enhance/profileBlocks.js
  - src/lib/landingPages/puck/components.jsx
  - app/p/[slug]/page.tsx
  - src/apps/video-pages/CampaignPanel.tsx
  - src/apps/video-pages/PersonalThumbnails.tsx
  - src/apps/video-pages/PageEditor.tsx
  - src/apps/video-pages/tooltipCopy.ts
  - src/lib/landingPages/__tests__/enhanceVariants.test.js
  - src/lib/landingPages/__tests__/personalContent.test.jsx
  - scripts/e2e-video-pages/features-t05-content.cjs
---

## What it does
Each prospect's personal link can play its own video, wear its own thumbnail, and show only that business's approved products, services and offer. All of it reuses what already existed (the one video player, the embed facade, the 30 thumbnail styles, the saved business profile, the personal-link variants); nothing is downloaded, rehosted or invented.

- **Video per prospect** (Personal links > Videos): pick a library video, paste an https video file link, paste a YouTube, Vimeo or Wistia address, or upload a file. YouTube, Vimeo and Wistia play in the existing embed facade (the provider's player loads only after Play). A plain http link, a channel or search page, a video that is not approved with a rights decision in the saved profile, and any other page are refused or dropped; the page then keeps its own video.
- **Play state and errors**: a video file that cannot load shows "This video can't be played here" with "Open the video in a new tab". An embed the provider will not play shows "Watch it on YouTube/Vimeo/Wistia". Opening another prospect's link in the same tab starts their video from the beginning on their own picture.
- **Thumbnails** (Personal links > Thumbnails): choose one of the 30 existing thumbnail styles; each prospect's picture is drawn with their business name, their approved logo and a frame of their video (or a picture you upload), previewed per prospect, uploaded to your library and shown before their video plays. You can also upload a picture for one prospect. A frame can only be taken from a video file (YouTube, Vimeo and Wistia show their own picture). The page's sharing card stays generic on purpose (never a prospect's details).
- **Products and services**: only approved items from that business's saved profile, with the picture, published price and approved link when the profile has them. Uses the design's own product or service cards when it has them, otherwise its feature cards. No price is shown without a source.
- **Offers**: a prospect business's own published offer appears in its own section "Offer from <business>" with only the details it published (name, description, terms, price, discount, link, end date). It never replaces your own offer section or button bar, which stay as you wrote them. An offer whose end date has passed is removed on the server (not in the HTML) and again in the browser while the page stays open. A date-only end means the end of that day.
- **Editor preview**: Preview as > Show this prospect's own page renders exactly what their link shows (read-only; nothing is saved by looking).

## Where in the app
Video Pages > My pages > open a page > Personal links; and the Preview as selector above the page editor.

## Depends on
No new service, key, table or migration. Uses the asset library upload already used by the media chooser, the saved business profile and `landing_page_contacts.fields.variant`.

## How to test
`node node_modules/vitest/vitest.mjs run src/lib/landingPages/__tests__/enhanceVariants.test.js src/lib/landingPages/__tests__/personalContent.test.jsx` and `SPECS=t05-content bash scripts/e2e-video-pages/run.sh` (stand-ins, not production).
