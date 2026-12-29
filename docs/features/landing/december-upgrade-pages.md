---
name: December sale upgrade pages
area: landing
status: beta
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#0
route: smartvideo-go-december.netlify.app/upgrades/<name>/
code:
  - marketing/december-upgrades/build.ts
  - src/data/upgradePricing.ts
  - src/data/upgradeContent.ts
  - src/data/whiteLabel.ts
---

## What it does
A sales page for each upgrade (GO-Viral, Video Outreach, SmartWarmupAI, SmartAgentSDR, AI Apps, White Label) in the look of the December to Remember sale page.

## Where in the app
Not in the app: separate static pages on the sale site, under `/upgrades/`.

## Depends on
The sale site's `/assets/site.css`, `site.js`, logo script and `/deep-dives/` videos. White Label's film loads from go.smartvid.app and its buy button is a Stripe link; the other buy buttons open go.smartvid.app.

## How to test
`npx tsx marketing/december-upgrades/build.ts`, then commit `dist/` with `git add -f` and copy it onto the sale site. Open each page, play its video and check phone width.
