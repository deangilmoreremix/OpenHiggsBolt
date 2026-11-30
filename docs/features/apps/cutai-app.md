---
name: CutAI
area: apps
status: beta
added: 2026-06-24
pr: TBD
route: apps/cutai
code:
  - apps/cutai/backend/main.py
  - apps/cutai/backend/routers
  - apps/cutai/backend/services
  - apps/cutai/frontend
---

## What it does
Standalone app with a FastAPI backend and a Vite frontend. The backend has project, scene, script and storyboard routers, and services for script parsing, scene analysis, image generation and LLM calls. TBD: confirm how it is deployed and whether it is linked from the main app.

## Where in the app
Not part of the main Next.js app.

## Depends on
Python backend (`apps/cutai/backend/requirements.txt`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
