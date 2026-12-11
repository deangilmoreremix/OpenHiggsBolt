---
name: Motion Director review loop swaps scenes
area: studio
status: live
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#PRNUM
route: Studio > Motion Director (films made with AI, after the independent review)
code:
  - src/apps/motion-director/lib/sceneFixes.ts
  - src/apps/motion-director/components/useFilmDirector.ts
---

## What it does
After the independent review (stage 7), the finished film's storyboard is checked again against the feature → shot map, and what fails goes back to stage 3 (upstream final-review 7.3–7.4):
- a mapped feature with no scene gets its first-choice card, or its fallback if the first breaks a shot-card rule, in a scene that shows no mapped feature;
- a card used twice: the second use takes a card of the map the film doesn't use yet;
- a feature the reviewer names as not clearly shown (F1) gets its other card in the scene that shows it.

Every swap must keep the shot-card rules (caps, exclusions, look family), and the person's own picked cards are never swapped. The swapped scenes and any shots the reviewer failed (stage 5) are rebuilt together, once; the rest of the film is kept and its status returns to "review pending".

## Where in the app
Studio > Motion Director: make a film with AI (a site URL and "Let the director pick shots" or "Choose shot cards…"). The swaps are listed in the chat under "Correcting from the review".

## Depends on
- `reviewSceneFixes` (lib/sceneFixes.ts), `filmRuleViolations` (lib/shotRules.ts), the storyboard's `mapping`, and `rebuildFilm` in useFilmDirector.

## How to test
`npx vitest run src/apps/motion-director/__tests__/sceneFixes.test.ts`
