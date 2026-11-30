---
name: Enhance with AI
area: platform
status: live
added: 2026-08-13
pr: TBD
route: Result area of image and video studios
code:
  - components/AiAssistantModal.tsx
  - components/AiAssistantProvider.tsx
---

## What it does
A drop-in "Enhance with AI" step any studio can show in its result area. It returns either text or an image result. TBD: confirm which studios show it and which models it uses.

## Where in the app
Result area of studios that mount `AiAssistantProvider` (mounted by `StandaloneShell`).

## Depends on
OpenAI key (see Bring Your Own API Keys).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
