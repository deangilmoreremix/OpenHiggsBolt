---
name: GO-Viral
area: studio
status: live
added: 2026-08-20
pr: TBD
route: /studio/go-ai-viral (/go-ai-viral redirects here)
code:
  - src/apps/go-ai-viral/GoAiViralStudio.tsx
  - src/apps/go-ai-viral/StudioTargetPicker.tsx
  - src/access/GoViralGate.tsx
---

## What it does
Continuously refreshed public feed of AI image and video prompts from X, with original authors, source links and preview media. Search and filter the concept cards, personalize one, and use Open in Studio to hand its prompt to another studio. Access is gated by `GoViralGate`.

## Where in the app
Studio tab "GO-Viral" at `/studio/go-ai-viral`.

## Depends on
`/api/go-ai-viral/*` (prompts, stats, seedance, health); entitlements in `src/access`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
