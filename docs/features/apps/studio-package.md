---
name: Studio Package
area: apps
status: live
added: 2026-06-08
pr: TBD
route: packages/studio
code:
  - packages/studio/src/index.js
  - packages/studio/package.json
---

## What it does
The shared package that holds most studio components (Image, Video, Edit, Audio, Lip Sync, Cinema, Marketing, Layers, Workflows, Agents, Apps and more). `StandaloneShell` loads each studio from it with `import('studio')`.

## Where in the app
Everything under `/studio/<tab>`.

## Depends on
Babel and Tailwind config in the package.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
