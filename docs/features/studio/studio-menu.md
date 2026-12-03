---
name: Landing studio menu
area: studio
status: live
added: 2026-12-03
pr: deangilmoreremix/openhiggsbolt#0
route: Landing page header > All studios
code:
  - components/landing/LandingStudioMenu.tsx
  - components/landing/LandingNav.tsx
  - components/studioMenuGroups.js
  - tests/studio-menu-groups.vitest.test.ts
---

## What it does
The landing page header has an "All studios" menu that lists the studios in the order a user makes a video: Plan, Images, Video, Audio, Edit, Publish, Automate. Each studio has a one-line description. Studios that need an upgrade (GO-Viral, Video Outreach, AI Apps) show a badge and sit last in their group. Each link jumps to that studio's deep-dive video on the landing page, so no sign-in is needed.

## Where in the app
Landing page header (desktop: a panel of columns; mobile: a full-screen list with an accordion per group). The signed-in studio header is unchanged.

## Depends on
No API. Groups, labels and descriptions come from `components/studioMenuGroups.js`. Deep-dive anchors come from `src/data/studioDeepDives.ts` (`#deep-dive-<id>`; Media Hub is `media`, Video Outreach is `outreach`). Vibe Motion and Motion Studio are deliberately left out (`HIDDEN_FROM_MENU`).

## How to test
`vitest run tests/studio-menu-groups.vitest.test.ts` checks every studio is in exactly one group. Manually: open `/`, open All studios, click a studio and check the page scrolls to its deep dive.
