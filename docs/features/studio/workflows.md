---
name: Workflows
area: studio
status: live
added: 2026-06-07
pr: TBD
route: /studio/workflows (editor at /workflow/<id>)
code:
  - packages/studio/src/components/WorkflowStudio.jsx
  - packages/studio/src/components/WorkflowUI.jsx
  - packages/workflow-builder
---

## What it does
Templates, My Workflows and Community workflows, with a node builder, an execution playground, results and API-related UI.

## Where in the app
Studio tab "Workflows" at `/studio/workflows`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio. A single workflow opens at `/workflow/<id>`.

## Depends on
`/api/workflow/*`; `packages/workflow-builder`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
