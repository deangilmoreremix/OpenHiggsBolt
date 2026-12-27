---
name: Video Pages help tooltips
area: apps
status: live
added: 2026-12-25
pr: deangilmoreremix/OpenHiggsBolt#none-yet
route: Video Pages studio > editor (Design, Analytics, Personal links, Publish settings)
code:
  - src/apps/video-pages/VpTip.tsx
  - src/apps/video-pages/tooltipCopy.ts
  - src/apps/video-pages/__tests__/tooltipCopy.test.tsx
  - scripts/e2e-video-pages/features-tooltips.cjs
  - scripts/e2e-video-pages/harness-tooltips.tsx
---

## What it does
A small "i" button next to the newer Video Pages controls opens a short, plain-language explanation of what the control does, taken from the real behaviour in the code. It opens on hover, keyboard focus and tap, and closes on Escape, leaving, or a tap elsewhere. All wording lives in `tooltipCopy.ts`.

Covered: Featured item and Featured video; accent colour, heading/body font, logo and "Apply brand colours and fonts"; Personal links and personal page approval; the bulk campaign panel (heading note on how fast it runs, Select all/none, Videos step, CSV import, Cancel/Resume/Retry, same-name warning, business booking/checkout link option); after-the-form-is-sent choice and after-send rules; the analytics numbers (views, unique visitors, plays, play rate, completed, completion rate, button clicks, leads, lead conversion rate); QR code and branded sharing pictures; the "This page changed somewhere else" save message; go-live and take-down times; offer dates.

## Where in the app
Video Pages editor. Puck fields show the button through `labelIcon`; the React panels render it beside their headings and labels.

## Depends on
No library and no server. The bubble is drawn in a portal at the page root, fixed to the viewport and kept inside it, so it never widens the page. The button is a 44 px tap target with negative margins, so it takes no extra layout room. There is no animation, so reduced motion needs nothing extra.

## How to test
`node node_modules/vitest/vitest.mjs run src/apps/video-pages/__tests__/tooltipCopy.test.tsx` and `SPECS=tooltips bash scripts/e2e-video-pages/run.sh` (stand-ins, not production).
