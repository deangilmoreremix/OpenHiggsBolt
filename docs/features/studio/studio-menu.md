---
name: Grouped studio menu
area: studio
status: live
added: 2026-12-03
pr: deangilmoreremix/openhiggsbolt#0
route: Landing page header > All studios; Studio header > Plan / Images / Video / Audio / Edit / Publish / Automate
code:
  - components/landing/LandingStudioMenu.tsx
  - components/landing/LandingNav.tsx
  - components/StudioMenu.js
  - components/StandaloneShell.js
  - e2e/studio-tab-row.spec.ts
  - components/studioMenuGroups.js
  - tests/studio-menu-groups.vitest.test.ts
---

## What it does
The landing page header has an "All studios" menu, and the signed-in Studio header has the same groups as dropdowns, that list the studios in the order a user makes a video: Plan, Images, Video, Audio, Edit, Publish, Automate. Each studio has a one-line description. Studios that need an upgrade (GO-Viral, Video Outreach, AI Apps) show a badge and sit last in their group. On the landing page each link jumps to that studio's deep-dive video, so no sign-in is needed. In the Studio header each item opens the studio (`/studio/<id>`), the open studio's step is underlined, each panel shows a "Recently used" row, and there is no per-studio guide link.

## Where in the app
Landing page header (desktop: a panel of columns; mobile: a full-screen list with an accordion per group). Studio header (desktop: one dropdown per step; mobile: one menu button that opens a full-screen list, with Academy, Video Pages and the balance in its footer).

## Depends on
No API. Recently used studios are kept in localStorage (`studio_menu_recent_v1`). Groups, labels and descriptions come from `components/studioMenuGroups.js`. Deep-dive anchors come from `src/data/studioDeepDives.ts` (`#deep-dive-<id>`; Media Hub is `media`, Video Outreach is `outreach`). Vibe Motion and Motion Studio are deliberately left out (`HIDDEN_FROM_MENU`).

## How to test
`vitest run tests/studio-menu-groups.vitest.test.ts` checks every studio is in exactly one group. Manually: open `/`, open All studios, click a studio and check the page scrolls to its deep dive.
