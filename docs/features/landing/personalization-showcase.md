---
name: Personalize window showcase (films and feature recordings)
area: landing
status: live
added: 2026-12-30
pr: deangilmoreremix/OpenHiggsBolt#589
route: Landing page > "Any video, made for one business" (below the personalized video stats)
code:
  - components/landing/PersonalizationShowcaseSection.tsx
  - components/landing/__tests__/PersonalizationShowcaseSection.test.tsx
  - src/data/personalizationShowcase.json
  - public/landing/personalization-showcase
  - scripts/personalization-showcase
---

## What it does
Shows what the Personalize window can do: one hero film, one film for each of its eight feature groups, and a short
captioned recording of every feature. Pick a group, then a clip; it plays in the player at the top. Every feature clip is a
real recording of the app with a made-up business (Ember & Oak Burger Co.).

## Where in the app
Landing page, right after "The numbers behind personalized video". Direct link: `/#personalization-showcase`.

## Depends on
Nothing at run time: static video and image files, and one data file. A video downloads only when its play button is pressed.
The files are made by `scripts/personalization-showcase` (see its README). The recorder answers every API call itself, so
making them costs nothing and touches no account.

## How to test
Open the landing page, press play on the film, choose another group, then a clip. Automated:
`npx vitest run components/landing/__tests__/PersonalizationShowcaseSection.test.tsx`.
