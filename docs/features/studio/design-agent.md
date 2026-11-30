---
name: Design Agent AI
area: studio
status: live
added: 2026-06-20
pr: TBD
route: /studio/design-agent
code:
  - src/apps/design-agent/DesignAgent.tsx
  - src/apps/design-agent/ui.tsx
---

## What it does
Conversational design agent with a library of templates (for example Ad Creative, Brand Kit, Blog Header, Comic Strip, Explainer Video), file attachments, and a generated creative workflow that streams back assets.

## Where in the app
Studio tab "Design Agent AI" at `/studio/design-agent`.

## Depends on
`/api/design-agent/*` (chat, sessions, skills, jobs, approve/reject).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
