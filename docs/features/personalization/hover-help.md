---
name: Hover help and Help drawer in the personalization window
area: personalization
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt
route: Personalization window > hover or focus any button, tab or field
code:
  - components/studio-tooltips/tooltipLayer.js
  - components/studio-tooltips/personalization/modalFeatures.js
  - components/studio-tooltips/personalization/personalizationHelp.js
  - components/studio-tooltips/personalization/testidHelp.js
  - src/shared/personalization/PersonalizationModal.tsx
  - src/shared/personalization/HelpDrawer.tsx
---

## What it does
Hovering or focusing a control in the personalization window shows a small card: its name, one line on what it does, and a longer note after a pause. It covers the buttons and fields a person needs to find a business, choose a video, personalize it and approve it. Anything that uses credits says so.

## Help drawer
The `?` button in the window header opens a side panel listing every feature in plain words, grouped by step, with a search box and a Show me button that jumps to a step or to Advanced Editing. It reads the same feature list as the hover cards.

## Where in the app
Open the personalization window, then hover (or tab to) a control in any of the four Simple Mode steps, the Advanced Editing tabs, the result view or the image editor. Controls in the layer editor keep their own tips.

## Depends on
The shared studio hover layer (`components/studio-tooltips/tooltipLayer.js`). The window root carries `data-pz-modal`, which makes the layer try the window's own copy first. Copy lives in `components/studio-tooltips/personalization/`.

## How to test
`npx vitest run components/studio-tooltips`. By hand: open the window, hover "Advanced Editing" and the Step 1 button, and check that a card appears above the window and the copy matches the control.
