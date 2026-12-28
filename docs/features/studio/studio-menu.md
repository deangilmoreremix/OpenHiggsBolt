---
name: Grouped studio menu
area: studio
status: live
added: 2026-12-03
pr: deangilmoreremix/openhiggsbolt#0
route: Landing page header > All studios; Studio side menu > studios in workflow order (GO AI Studio first, Plan, Images, Video, Voice & Audio, Ready-Made Formats, Edit, Sell & Outreach, Automate)
code:
  - components/landing/LandingStudioMenu.tsx
  - components/landing/LandingNav.tsx
  - components/StandaloneShell.js
  - e2e/studio-side-menu.spec.ts
  - components/studioMenuGroups.js
  - tests/studio-menu-groups.vitest.test.ts
---

## What it does
The landing page header has an "All studios" menu, and the signed-in Studio has a side menu ([side menu](side-menu.md)). Both list the studios in the order a user makes a video: GO AI Studio first, Plan, Images, Video, Voice & Audio, Ready-Made Formats, Edit, Sell & Outreach, Automate. Paid studios (GO-Viral, Video Outreach, SmartWarmupAI, SmartAgentSDR) show an "Upgrade" badge, SmartSales AI, SmartReports, SmartChat, SmartDownloader and GO AI Studio show "Bonus", and AI Apps shows "Reseller"; a group never starts with an "Upgrade" studio. On the landing page each studio has a one-line description and its link jumps to that studio's deep-dive video, so no sign-in is needed. In the side menu each entry opens the studio (`/studio/<id>`), and badges show when the menu is expanded.

## Where in the app
Landing page header (desktop: a panel of columns; mobile: a full-screen list with an accordion per group). Studio: the left side menu; on a phone, the menu button.

## Depends on
No API. Groups, labels and descriptions come from `components/studioMenuGroups.js`. Deep-dive anchors come from `src/data/studioDeepDives.ts` (`#deep-dive-<id>`; SmartDownloader is `media`, Video Outreach is `outreach`). Vibe Motion and Motion Studio are deliberately left out (`HIDDEN_FROM_MENU`).

## How to test
`vitest run tests/studio-menu-groups.vitest.test.ts` checks every studio is in exactly one group. Manually: open `/`, open All studios, click a studio and check the page scrolls to its deep dive.
