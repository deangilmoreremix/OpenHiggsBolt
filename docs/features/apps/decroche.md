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

Décroche is a PHP/Symfony 8 sales-call trainer: you talk out loud to an AI client shown on a phone screen, then get graded by a coach agent. Guided onboarding reads your website and writes your offer sheet plus 14–18 call situations; you rehearse them, follow progress, and share a team board. It also exposes an MCP server so an assistant such as Claude can answer on its e-mail thread. This copy is a byte-for-byte vendored fork of the upstream open-source app `mbetixio/decroche` (commit `78d172b1e50d71d16f8e23b9a91592b6baee9bed`, AGPL-3.0-or-later), with upstream's own design (warm paper background, orange-red accent, Space Grotesk / Inter / JetBrains Mono, light and dark) left unchanged.

## Where in the app

It is a standalone web app, not a surface inside SmartVideo: the vendored source lives in `apps/decroche/` and it is deployed on its own Beam Cloud pod (see `apps/decroche/beam.yaml` and `apps/decroche/BEAM_DEPLOY.md`). Routes are served from the app root (`/`): onboarding (`/welcome` → `/offer`, `/situations`, `/scorecard`), practice (`/prepare`, `/call/new`, `/call/{id}`), history (`/calls`), progress (`/progress`), the team board (`/team`), the situation library (`/library`) and account/settings (`/account`, `/settings`), with the MCP endpoint advertised from `templates/mcp/`.

## Depends on

A language-model key, supplied by the customer (BYOK, default), by the platform (`AI_PROVIDER_MODE=platform` + `AI_API_KEY`), or not at all (`disabled`). The container boots without any key; AI actions fail closed with a notice instead. Voice uses Kyutai Pocket TTS (downloaded into `/var/decroche/hf`) with `edge-tts` and the browser voice as fallbacks. All runtime state (SQLite database by default, or PostgreSQL via `DATABASE_URL`; sessions, synthesized voices, generated secrets) lives under `/var/decroche` on a durable Beam disk. Beam env: `DEFAULT_URI`, `MCP_ALLOWED_HOSTS`, `SOURCE_URL`, `DECROCHE_DEMO`, `DECROCHE_LANGUAGE`.

## SmartSales AI host layer

Hosted for SmartVideo customers as **SmartSales AI** (`/studio/smartsales`, see `docs/features/apps/smartsales-ai.md`). Upstream files stay unmodified in git; `apps/decroche/host/apply.mjs` overlays the multi-tenant layer at image build (37 anchored patches, 51 overlay files): per-customer tenants, SSO exchange from a 60-second signed SmartVideo token, tenant-scoped BYOK key store (AES-256-GCM, allow-listed destinations), `/api/host/*` endpoints, hosted lock on manager registration. Verification evidence and what was *not* verified: `apps/decroche/docs/SMARTSALES_VERIFICATION.md`.

### Database (SQLite default, PostgreSQL optional)

`DATABASE_URL=sqlite:///...` stays the default (Beam entrypoint unchanged). A `postgresql://` URL selects PostgreSQL: the PostgreSQL migration
history (`host/overlay/migrations_pgsql/`) is used instead of the SQLite one, the tables live in the dedicated schema `smartsales` (set by
`?search_path=smartsales`, or `SMARTSALES_DB_SCHEMA`), so it can share the existing Supabase Postgres database without colliding with `public`. The
tenant's `external_id` is the Clerk user id; there is no new identity table and no cross-schema foreign key.

- **Roles:** run `host/sql/postgres-bootstrap.sql` once as an admin; it creates an owner role (runs migrations) and a runtime role. Neither may be a
  superuser, and the runtime role must not have `BYPASSRLS` or own the tables (Supabase's `postgres` role bypasses RLS: do not run the app as it).
- **Row-Level Security:** `ENABLE` + `FORCE` on the nine tenant-owned tables, driven by `app.tenant_id`, which the app sets per statement from
  `TenantContext` and resets on worker reuse. It is defence in depth beside the application's tenant filters, not protection against code running
  as the runtime role. Needs a session-mode connection (no transaction-mode pooler).
- **Deleting a customer:** `php bin/console app:tenant:delete <clerk-user-id>` (cascades; other tenants untouched). SQLite databases created
  before this change are rebuilt by migration `Version20261216000000` so they match a fresh install (`doctrine:schema:validate` clean).
- **Backup/recovery, rollback, local verification (`sh host/pg-test.sh`):** `apps/decroche/host/README.md` ("Database") and
  `apps/decroche/docs/SMARTSALES_VERIFICATION.md` section 4b. Not provided: a SQLite to PostgreSQL data copy; not verified: a real Supabase
  project or pooler, FrankenPHP worker mode on PostgreSQL.

## How to test

`apps/decroche/tests/` (PHPUnit: `Unit/`, `Functional/`, `Fake/`; 609 tests pass on SQLite and on PostgreSQL with PHP 8.5; 16 of them are PostgreSQL-only and skip without one; run `php bin/console importmap:install` first) and `node --test apps/decroche/host/apply.test.mjs`. Manual: open the deployed Beam URL, complete onboarding (pick a language, create the manager account, give a website), then press **New call** and allow the microphone; speech recognition and the mic need the HTTPS context the Beam URL provides. On Firefox there is no speech recognition, so the on-screen keypad is used to type instead.
