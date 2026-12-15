---
name: Décroche (sales-call trainer)
area: apps
status: beta
added: 2026-12-15
pr: deangilmoreremix/OpenHiggsBolt
route: Standalone app on Beam Cloud (vendored in apps/decroche; no in-app route)
code:
  - apps/decroche/src/Agent/Persona/LookUp.php
  - apps/decroche/src/Agent/Coach/FindInTranscript.php
  - apps/decroche/src/Agent/Writer/RecentCalls.php
  - apps/decroche/src/Call/CallManager.php
  - apps/decroche/src/Call/Persona/PersonaAgent.php
  - apps/decroche/src/Call/Coach/Coach.php
  - apps/decroche/src/Scenario/ScenarioFactory.php
  - apps/decroche/src/Voice/VoiceCasting.php
  - apps/decroche/src/Mcp/CallTools.php
  - apps/decroche/templates/call/phone.html.twig
  - apps/decroche/assets/styles/app.css
  - apps/decroche/Dockerfile
  - apps/decroche/beam.yaml
  - apps/decroche/BEAM_DEPLOY.md
---

## What it does

Décroche is a PHP/Symfony 8 sales-call trainer: you talk out loud to an AI client shown on a phone screen, then get graded by a coach agent. Guided onboarding reads your website and writes your offer sheet plus 14–18 call situations; you rehearse them, follow progress, and share a team board. It also exposes an MCP server so an assistant such as Claude can answer on its e-mail thread. This copy is a byte-for-byte vendored fork of the upstream open-source app `mbetixio/decroche` (commit `78d172b1e50d71d16f8e23b9a91592b6baee9bed`, AGPL-3.0-or-later), reskinned to this repo's electric-cyan-on-near-black palette by changing design tokens only — no PHP, Twig or feature code was modified.

## Where in the app

It is a standalone web app, not a surface inside SmartVideo: the vendored source lives in `apps/decroche/` and it is deployed on its own Beam Cloud pod (see `apps/decroche/beam.yaml` and `apps/decroche/BEAM_DEPLOY.md`). Routes are served from the app root (`/`): onboarding (`/welcome` → `/offer`, `/situations`, `/scorecard`), practice (`/prepare`, `/call/new`, `/call/{id}`), history (`/calls`), progress (`/progress`), the team board (`/team`), the situation library (`/library`) and account/settings (`/account`, `/settings`), with the MCP endpoint advertised from `templates/mcp/`.

## Depends on

A language-model key (`AI_API_KEY`, e.g. a Hugging Face `hf_…` token, or any OpenAI-compatible provider with `AI_BASE_URL` and the three model vars) — the container exits at boot without it. Voice uses Kyutai Pocket TTS (downloaded into `/var/decroche/hf`) with `edge-tts` and the browser voice as fallbacks. All runtime state (SQLite database, sessions, synthesized voices, generated secrets) lives under `/var/decroche` on a durable Beam disk. Beam env: `DEFAULT_URI`, `MCP_ALLOWED_HOSTS`, `SOURCE_URL`, `DECROCHE_DEMO`, `DECROCHE_LANGUAGE`.

## How to test

`apps/decroche/tests/` (PHPUnit: `Unit/`, `Functional/`, `Fake/`). Manual: open the deployed Beam URL, complete onboarding (pick a language, create the manager account, give a website), then press **New call** and allow the microphone; speech recognition and the mic need the HTTPS context the Beam URL provides. On Firefox there is no speech recognition, so the on-screen keypad is used to type instead.
