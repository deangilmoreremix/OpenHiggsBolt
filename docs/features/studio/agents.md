---
name: Agents
area: studio
status: live
added: 2026-06-07
pr: TBD
route: /studio/agents (agent pages at /agents/<id>)
code:
  - packages/studio/src/components/AgentStudio.jsx
---

## What it does
Browse agents, open one and chat with it, and review your conversations (My Chats).

## Where in the app
Studio tab "Agents" at `/studio/agents`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio. An agent opens at `/agents/<agent_id>`; `/agents/create` and `/agents/edit/<id>` manage your own.

## Depends on
`/api/agents/*`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
