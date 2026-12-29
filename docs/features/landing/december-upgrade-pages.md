---
name: December sale upgrade pages
area: landing
status: beta
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#0
route: smartvideo-go-december.netlify.app/upgrades/<name>/
code:
  - marketing/december-upgrades/build.ts
  - marketing/december-upgrades/template.html
  - src/data/upgradePricing.ts
  - src/data/upgradeContent.ts
  - src/data/whiteLabel.ts
---

## What it does
A sales page for each upgrade (GO-Viral, Video Outreach, SmartWarmupAI, SmartAgentSDR, AI Apps, White Label) built on a copy of the December to Remember sale page: same sections and design, with the upgrade's content.

Every section is about that one upgrade. Screenshots and clips are cut from its own walkthrough video, at the moments listed in `marketing/december-upgrades/chapters.json`; the short demo comes from the app's `/demos/`.

GO-Viral and White Label include personalization, so they also carry the sale page's industry demo gallery and its Personalize tab (`/assets/go-pz.js`).

The logo and scrolling sale bar come from the sale page (`/brand/`, `/sale/`); the bar names the upgrade's own features. On screens up to 700px wide the logo is the finished still image, not the animation.

The sale page's bundle offer does not include the upgrades: `marketing/december-upgrades/main-bundle.py` removes their videos, offer rows and scrolling-bar entry from the sale page and cuts them out of the 16-minute walkthrough. It adds an "Upgrades, sold separately" section right after the sale offer card, with a video, a short description and a link for each of the six.

Demo videos start at the moment their thumbnail shows: `thumb-starts.json` holds the times, served as `upgrades/thumb-start.js`, which the sale page loads too. Chapter clips take their thumbnail from the clip's opening instead. After changing a thumbnail or video, measure its time again.

## Where in the app
Not in the app: separate static pages on the sale site, under `/upgrades/`.

## Depends on
The sale site's `/assets/site.css`, `site.js`, logo script and `/deep-dives/` videos. White Label's film loads from go.smartvid.app and its buy button is a Stripe link; the other buy buttons open go.smartvid.app.

## How to test
`npm i --no-package-lock` in `marketing/december-upgrades`, then `SITE_DIR=<local copy of the sale site> npx tsx marketing/december-upgrades/build.ts`, then commit `dist/` with `git add -f` and copy it onto the sale site. Open each page, play its video and check phone width.

Each upgrade page has the sale page's exit popup (its own feature list, price and checkout link) and, after its offer card, the other five upgrades as "sold separately" cards (`upgrade-cards.json`). Prices and checkout links are the one-time December to Remember Sale Stripe payment links, set in `SALE` in `build.ts`.

The sale page's bundle is $99 one time: `main-bundle.py` sets the price and points the three buy buttons and the popup button at the December to Remember Stripe payment link.

Every demo video has a real picture and a start time: `scan_videos.py` measures them into `video-starts.json`, and `apply_starts.py` writes them into the built upgrade pages (after `build.ts`) and the sale page (after `main-bundle.py`).

The industry gallery shows 50 logo-free demos per industry: `gallery-candidates.mts` picks them, `gallery_media.py` takes their thumbnails into `gallery.json` (`gallery-skip.json` lists clips removed by eye), and `apply_gallery.py` writes the cards and the three "how to personalize" steps into the pages, after `apply_starts.py`.

`live_patch.py` applies the gallery, steps and video fixes to a copy of the live site, without replacing its other files.
