---
name: White Label page
area: landing
status: beta
added: 2026-12-13
route: /white-label (public; linked from the landing header and its "All studios" menu)
code:
  - app/white-label/page.tsx
  - components/landing/WhiteLabelPage.tsx
  - components/landing/LandingStudioMenu.tsx
  - src/data/whiteLabel.ts
  - components/landing/landingData.js
  - public/white-label/smartvideo-go-white-label.mp4
  - public/white-label/studio-reel/
  - tests/white-label-page.vitest.test.tsx
---

## What it does
A public sales page for the SmartVideo GO White Label Business Edition ($999/year). It shows the four-minute White Label film (rebuilt with OpenMontage from the real studio recordings; all studios and tools shown as included), the four things included (your own brand, logo and custom domain; every studio and tool, GO-Viral, Video Outreach, SmartWarmupAI and SmartAgentSDR included, plus personalization; resale rights plus client accounts; training plus a sales and launch kit), three ways to earn, three labelled-illustrative revenue examples, a four-step "how you make money" walkthrough, a build-it-yourself comparison table, a section listing every studio in the menu with its walkthrough (all included in the $999, with no Upgrade or Add-on labels; includes the newer AI Micro Drama, SmartChat, SmartReports and SmartSales AI, with the SmartSales demo video from `public/demos/smartsales.mp4`; Micro Drama, SmartChat and SmartReports show a description card until a recording exists), a "Made in GO AI Studio" reel (seven generated clips), eight personalized niche examples, ten proof videos recorded from the app, a launch roadmap and an FAQ. Every "Launch My White Label Business" button goes to the Stripe payment link. Videos are poster cards that load the video only when pressed.

## Where in the app
`/white-label`. On the landing page there is a "White Label" link in the header (between Pricing and FAQ), and in the header menu "All studios": the first row is "White Label" with a tag icon and the price (desktop panel and mobile sheet). The price, link, inclusions, disclaimers and video list all live in `src/data/whiteLabel.ts`.

## Depends on
The Stripe payment link in `WHITE_LABEL_BUY_URL` (live mode). Existing videos under `public/demos`, `public/deep-dives`, `public/landing`, `public/vsl` and `public/academy`. The film is a 720p web copy of the four-minute White Label film (rebuilt with OpenMontage from the real studio recordings; all studios and tools shown as included). The studio list is built from `components/studioMenuGroups.js`, so a new studio appears on the page automatically.

## How to test
`npx vitest run tests/white-label-page.vitest.test.tsx`. Open `/white-label`, press play on the film, then open the landing header "All studios" menu and click White Label.
