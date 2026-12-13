---
name: White Label page
area: landing
status: beta
added: 2026-12-13
route: /white-label (public; linked from the landing header "All studios" menu)
code:
  - app/white-label/page.tsx
  - components/landing/WhiteLabelPage.tsx
  - components/landing/LandingStudioMenu.tsx
  - src/data/whiteLabel.ts
  - public/white-label/smartvideo-go-white-label.mp4
  - tests/white-label-page.vitest.test.tsx
---

## What it does
A public sales page for the SmartVideo GO White Label Business Edition ($999/year). It shows the six-minute White Label film, the four things included (your own brand, logo and custom domain; all creative studios plus personalization; resale rights plus client accounts; training plus a sales and launch kit), three ways to earn, three labelled-illustrative revenue examples, ten proof videos recorded from the app, a launch roadmap and a short FAQ. Every "Launch My White Label Business" button goes to the Stripe payment link. Videos are poster cards that load the video only when pressed.

## Where in the app
`/white-label`. On the landing page, open the header menu "All studios": the first row is "White Label" with a tag icon and the price (desktop panel and mobile sheet). The price, link, inclusions, disclaimers and video list all live in `src/data/whiteLabel.ts`.

## Depends on
The Stripe payment link in `WHITE_LABEL_BUY_URL` (live mode). Existing videos under `public/demos`, `public/deep-dives`, `public/landing`, `public/vsl` and `public/academy`. The film is a 720p web copy of the six-minute White Label film.

## How to test
`npx vitest run tests/white-label-page.vitest.test.tsx`. Open `/white-label`, press play on the film, then open the landing header "All studios" menu and click White Label.
