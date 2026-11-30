---
name: Workflow Builder package
area: apps
status: live
added: 2026-11-05
pr: TBD
route: packages/workflow-builder (shown in /studio/workflows)
code:
  - packages/workflow-builder/src/WorkflowBuilder.jsx
  - packages/workflow-builder/VENDORED.md
---

## What it does
Node-based workflow editor used by the Workflows studio. It is a vendored copy of the `packages/workflow-builder` folder from a fork of SamurAIGPT/Vibe-Workflow, copied at commit `ea65f1f`, keeping only the editor.

## Where in the app
Workflows studio at `/studio/workflows` and `/workflow/<id>`.

## Depends on
See `VENDORED.md`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
