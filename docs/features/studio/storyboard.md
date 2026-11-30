---
name: Storyboard
area: studio
status: live
added: 2026-06-06
pr: TBD
route: /studio/storyboard
code:
  - src/apps/storyboard/Storyboard.tsx
  - src/apps/storyboard/ProjectBar.tsx
  - src/apps/storyboard/CharacterLibrary.tsx
  - src/apps/storyboard/SendToMenu.tsx
---

## What it does
Plan a story as scenes and shots and generate them. Has projects, a character library, camera controls, a model selector and a Send to menu that hands results to other studios.

## Where in the app
Studio tab "Storyboard" at `/studio/storyboard`.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`). `/api/storyboard/*`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
