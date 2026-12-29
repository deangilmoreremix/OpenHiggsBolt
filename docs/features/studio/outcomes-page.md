---
name: Outcomes page (/outcomes)
area: studio
status: beta
added: 2026-12-27
pr: deangilmoreremix/openhiggsbolt#0
route: /outcomes; public, no sign-in
code:
  - app/outcomes/page.js
  - src/studioGuides/outcomes.js
  - components/landing/LandingOutcomes.jsx
  - tests/outcomes-page.vitest.test.ts
---

## What it does
Visitors pick a goal (for example "Direct a film from an idea") and see the studios for it. Each goal explains how you get there (numbered steps, each naming an app and what you carry to the next one), what you need, what you walk away with and what it will not do. Each tile opens the studio's guide, with a second link to its demo where one exists.

## Where in the app
The same content is also on the public landing page (`/`, section `#outcomes`): each outcome is a collapsed block that expands to its steps, needs, results and limits. It is server-rendered from the same data.

There are 11 outcomes. The old `#win-clients` anchor lands on "Find leads and automate outreach".

Public page, not in the studio menu: open `/outcomes`, linked as "Outcomes" from the landing page header and footer and from the header of the guide and demo pages.

## Depends on
The goals in `src/studioGuides/outcomes.js`, studio names and descriptions in `components/studioMenuGroups.js`, the studio guides and `src/data/studioDemos.ts`. A new studio tab must be added to a goal and to a step in that goal's `OUTCOME_PATHS` entry (the test fails otherwise). Check any new claim against `src/data/askKb/`.

## How to test
`npx vitest run tests/outcomes-page.vitest.test.ts`, then open `/outcomes` signed out.
