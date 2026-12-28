---
name: Grouped studio menu
area: studio
status: live
added: 2026-12-03
pr: deangilmoreremix/openhiggsbolt#0
route: Landing page header > All studios; Studio header > links in workflow order (Plan, Images, Video & Audio, Finish, Automate)
code:
  - components/landing/LandingStudioMenu.tsx
  - components/landing/LandingNav.tsx
  - components/StandaloneShell.js
  - e2e/studio-tab-row.spec.ts
  - components/studioMenuGroups.js
  - tests/studio-menu-groups.vitest.test.ts
---

## What it does
The landing page header has an "All studios" menu, and the signed-in Studio header shows the same studios as one row of plain links (no dropdowns), that list the studios in the order a user makes a video: Plan, Images, Video & Audio, Finish (Edit, then Publish), Automate. Each studio has a one-line description. Paid studios (GO-Viral, Video Outreach, SmartWarmupAI, SmartAgentSDR) show an "Upgrade" badge, SmartSales AI, SmartReports, SmartChat, SmartDownloader and GO AI Studio show "Bonus", and AI Apps shows "Reseller"; a group never starts with an "Upgrade" studio. On the landing page each link jumps to that studio's deep-dive video, so no sign-in is needed. In the Studio header each link opens the studio (`/studio/<id>`), a small label and divider mark each step, the open studio's link is underlined and scrolled into view, the row scrolls sideways (mouse wheel too), and there is no per-studio guide link. "Bonus" badges are solid amber; the others are outlined. On desktop the "All studios" panel fits the window height and scrolls inside.

## Where in the app
Landing page header (desktop: a panel of columns; mobile: a full-screen list with an accordion per group). Studio header: one scrolling row of links with step labels, on desktop and mobile.

## Depends on
No API. Groups, labels and descriptions come from `components/studioMenuGroups.js`. Deep-dive anchors come from `src/data/studioDeepDives.ts` (`#deep-dive-<id>`; SmartDownloader is `media`, Video Outreach is `outreach`). Vibe Motion and Motion Studio are deliberately left out (`HIDDEN_FROM_MENU`).

## How to test
`vitest run tests/studio-menu-groups.vitest.test.ts` checks every studio is in exactly one group. Manually: open `/`, open All studios, click a studio and check the page scrolls to its deep dive.
