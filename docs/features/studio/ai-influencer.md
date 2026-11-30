---
name: AI Influencer Studio
area: studio
status: live
added: 2026-07-09
pr: TBD
route: /studio/ai-influencer
code:
  - packages/studio/src/components/AiInfluencerStudio.jsx
---

## What it does
Build an AI influencer character from many appearance options (ethnicity, species such as Alien or Amphibian, accessories, markings, styles) and generate images of them.

## Where in the app
Studio tab "AI Influencer Studio" at `/studio/ai-influencer`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`). Includes SmartVideo local app integrations.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
