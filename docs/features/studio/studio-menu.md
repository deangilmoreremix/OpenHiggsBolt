---
name: Grouped studio menu
area: studio
status: live
added: 2026-12-03
pr: deangilmoreremix/openhiggsbolt#0
route: Studio header > Plan / Images / Video / Audio / Edit / Publish / Automate
code:
  - components/StudioMenu.js
  - components/studioMenuGroups.js
  - components/StandaloneShell.js
  - tests/studio-menu-groups.vitest.test.ts
---

## What it does
The signed-in header groups the 29 studio tabs by the order a user makes a video: Plan, Images, Video, Audio, Edit, Publish, then Automate. Each group opens a panel with a one-line description per studio and a "Recently used" row. Studios that need an upgrade (GO-Viral, Video Outreach, AI Apps) stay visible with a badge and always sit last in their group.

## Where in the app
Studio header. On small screens the groups collapse into one menu button that opens a full-screen list with an accordion per group.

## Depends on
No API. Recently used studios are kept in localStorage (`studio_menu_recent_v1`). Vibe Motion and Motion Studio are deliberately left out of the menu (`HIDDEN_FROM_MENU`); their old URLs still open. Only existing tabs are listed; Video Pages, Social Publishing and Recipes are not tabs and are not in the menu.

## How to test
`vitest run tests/studio-menu-groups.vitest.test.ts` checks that every tab is in exactly one group. Manually: open /studio, open each group, pick a studio, check the URL is still /studio/<id>.
