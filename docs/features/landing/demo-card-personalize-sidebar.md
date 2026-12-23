---
name: Demo card personalize sidebar
area: landing
status: beta
added: 2026-12-03
pr: deangilmoreremix/OpenHiggsBolt#298
route: / (demo cards) and any page that renders DemoMediaCard
code:
  - src/shared/personalization/rail/personalizeRail.js
  - src/shared/personalization/rail/personalizeRails.js
  - src/shared/personalization/rail/personalizeOverlayManager.js
  - src/shared/personalization/rail/recipes.js
  - components/landing/DemoMediaCard.tsx
---

## What it does
Each demo video card has a slim "Personalize" tab on the left edge of the video. Clicking it opens a slim 300px side panel beside the video (a bottom sheet on narrow cards, with a link to a bigger full-screen window) where a visitor types their name, company, role and offer (or pastes their website to auto-fill the company, logo and brand colours). Closing it shows their details as text on every demo video, live, with no sign-up. On first view the overlays cycle a few sample people across the demos so the effect shows before typing, and a small status chip counts the demos showing the visitor details. A small Before / After / Split bar on the video compares the original clip with the personalized one (drag the divider), and "Approve and keep" pins the details and warns if they change afterwards.

## Where in the app
Demo cards rendered by `DemoMediaCard` (landing carousels and showcases). Comparison demos (slug or title with vs, comparison or before/after) never get the sidebar. The card's own buttons are unchanged.

## Depends on
`POST /api/demo/discover` (free, SSRF-gated, rate limited) for the website auto-fill. Details are kept in this browser's localStorage only.

## How to test
`npx vitest run src/shared/personalization/rail`. Manually: open a demo card, click the left tab, type a name, close the panel.
