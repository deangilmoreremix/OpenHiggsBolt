---
name: Help Assistant (Ask SmartVideo)
area: platform
status: live
added: 2026-11-11
pr: TBD
route: Floating help in studios and Brand Studio
code:
  - components/help/HelpAgent.tsx
  - app/api/help/chat
  - src/lib/helpSearch.ts
  - src/lib/helpLlm.ts
  - src/data/academyStudioGuides.ts
---

## What it does
Help assistant that answers questions about the product and links to the Academy step-by-step guide for each studio. It does not retrieve paid reseller training for learners who do not have it. Mounted in the studios, Brand Studio and Photo Studio.

## Where in the app
Help button inside studios and the Brand Studio pages.

## Depends on
`POST /api/help/chat`; the user's OpenAI key. Related PR: #164 (mounted in Brand Studio and Photo Studio).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
