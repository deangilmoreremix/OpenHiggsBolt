---
name: Storyboard — Send to lock and exact Fit
area: studio
status: deprecated
added: 2026-11-30
pr: deangilmoreremix/OpenHiggsBolt#264
route: Studio > Storyboard > planner (replaced by the remix-new-editor studio; see storyboard-studio-remix.md)
code:
  - src/apps/storyboard/pages/StoryboardPlanner.tsx
  - src/apps/storyboard/SendToMenu.tsx
---

## What it does
While a storyboard is generating, the "Send to" menu is greyed out, so switching to another studio can't throw away the result. "Fit" spreads the clip length across the scenes so their durations add up exactly to it, in half-second steps, keeping each scene's share in proportion. With more than two scenes per second of clip, an exact fit is impossible (each scene keeps at least 0.5 seconds), so the duration warning stays up.

## Where in the app
Studio > Storyboard. "Send to" sits in the planner's top bar next to Script, Animatic and Deck; "Fit" appears in the duration warning under the scene list when the scenes don't add up to the clip length.

## Depends on
The Storyboard context (`useStoryboard`) for the shots and clip length; the generation call in `src/shared/api/storyboard.ts`.

## How to test
`npx vitest run src/apps/storyboard`. By hand, signed in: start generating a storyboard and check "Send to" stays disabled until it finishes; then change scene lengths so they don't add up, press Fit, and check the total equals the clip length.
