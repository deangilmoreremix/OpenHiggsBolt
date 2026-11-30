---
name: Marketing Studio
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/marketing
code:
  - packages/studio/src/components/MarketingStudio.jsx
---

## What it does
Campaign and ad generation workflow with the main ad controls. TBD: confirm formats and inputs.

## Where in the app
Studio tab "Marketing Studio" at `/studio/marketing`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
