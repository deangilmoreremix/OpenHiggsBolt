---
name: Body Swap (Recast)
area: studio
status: live
added: 2026-07-06
pr: TBD
route: /studio/recast
code:
  - packages/studio/src/components/RecastStudio.jsx
---

## What it does
Swap the person in a source video using a character or reference image, with model and option selection.

## Where in the app
Studio tab "Body Swap" at `/studio/recast`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
