---
name: Prompt model labels (View Prompt and demo pages)
area: landing
status: live
added: 2026-11-17
pr: deangilmoreremix/OpenHiggsBolt#205
route: Landing page > any demo card > View Prompt > Model; /demo/[slug] > Model
code:
  - src/data/types.ts
  - components/landing/DemoPromptModal.tsx
  - app/demo/[slug]/page.tsx
  - src/data/__tests__/modelLabel.test.ts
---

## What it does
The Model field in the View Prompt window and on each demo page names the model the prompt was written for, such as "MiniMax Hailuo" or "Seedance 2.5". It used to show "SmartVideo GO AI" for every prompt.

## Where in the app
- Landing page: any demo card > View Prompt > Model.
- The demo's own page (`/demo/<slug>`): the details list > Model.

## Depends on
`getModelLabel(demo)` in `src/data/types.ts` picks the label in this order:
1. **The demo's own model:** its `modelName`, when it has one.
2. **Its collection's model**, from its `sourceRepo` via `MODEL_BY_SOURCE`:
   - `minimax-h3` → MiniMax Hailuo
   - `seedance-25` → Seedance 2.5
   - `seedance-1` → Seedance 1
   - `seedance2prompt` → Seedance 2.0
3. **Otherwise "Community prompt"**, used for Prompt Feed's mixed-model prompts.

When adding a demo collection, add its `sourceRepo` to `MODEL_BY_SOURCE`.

## How to test
- Unit tests:
  - `src/data/__tests__/modelLabel.test.ts`, which also checks that no catalog demo is labelled "SmartVideo";
  - the View Prompt test in `components/landing/__tests__/DemoMediaCard.test.tsx`.
- By hand: open View Prompt on the first reel card. It shows "Model: MiniMax Hailuo".
