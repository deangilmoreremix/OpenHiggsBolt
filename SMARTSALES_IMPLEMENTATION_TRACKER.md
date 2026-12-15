# SmartSales AI (Décroche) — Implementation & Verification Tracker

Source of truth for the integration of `apps/decroche` (upstream `mbetixio/decroche`) into
OpenHiggsBolt as **SmartSales AI** (`/smartsales`). Resumable across sessions.

Statuses: `Not started` | `In progress` | `Implemented` | `Verified` | `Blocked`

Progress bands (verified requirements / total requirements):
1. Existing BYOK verification: 0% (files present, not runtime-tested — no PHP on host)
2. Database & migration verification: 0% (migration written, not executed against SQLite)
3. OpenHiggsBolt integration: 0% (Next.js `/smartsales` studio not built)
4. Clerk & entitlement integration: 0% (not built)
5. API settings integration: 0% (decroche-native settings built; main-app broker not built)
6. Free browser tools: 0% (not built)
7. Local AI: 0% (not built)
8. Sales academy: 0% (not built)
9. Personalization integration: 0% (not built)
10. Beam optimization: 0% (scale-to-zero set; not measured)
11. Production readiness: 0% (not deployed with BYOK)
12. Overall verified completion: 0%

---

## Phase 1 — Preserve and audit current work

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P1-01 | Audit existing BYOK implementation (files present, uncommitted) | `apps/decroche/src/Ai/*`, `src/Repository/*`, `src/Entity/*`, `src/Controller/SettingsController.php`, `templates/settings/ai_key.html.twig`, `config/services.yaml`, `migrations/Version20261215000000.php` | Read every modified file; confirm vs agent report | Implemented (unverified) | All reported files exist; decorator registered in services.yaml; route registered | None |
| P1-02 | Remove plaintext key reveal from settings page (Phase 8 conflict) | `templates/settings/ai_key.html.twig` | Read template; confirm no `value="{{ stored }}"` plaintext input | Implemented | Plaintext `<input value="{{ stored }}">` removed; only masked + clear remain | None |
| P1-03 | Fix entrypoint boot dependency (Phase 5): stop hard-exiting on empty AI_API_KEY | `docker/entrypoint.sh` | `sh -n`; read logic | Implemented | Replaced `exit 1` with warning; app now boots with empty AI_API_KEY | `sh -n` only; runtime untested |

## Phase 2 — Install PHP and verify existing code

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P2-01 | Install PHP CLI + Composer (host has none: no php/composer/docker/brew/apt) | — | `php -v`, `composer -v` | Blocked | `php`/`composer`/`docker`/`brew`/`apt` all absent on host | No PHP runtime available; cannot run lint/tests here |
| P2-02 | `php -l` every new/modified PHP file | 12 PHP files | `php -l <file>` | Blocked | (none run) | No PHP |
| P2-03 | `composer install` then Symfony container validation | `composer.lock` | `composer install`, `bin/console lint:container` | Blocked | (none run) | No PHP/Composer/vendor |
| P2-04 | `bin/console lint:twig` + `lint:yaml config` | templates/, config/ | Symfony lint commands | Blocked | (none run) | No PHP |
| P2-05 | Run PHPUnit tests (new + existing) | `tests/` | `bin/phpunit` | Blocked | (none run) | No PHP/vendor |
| P2-06 | Verify `ai.http_client` decorator registered and injects key | `config/services.yaml`, `src/Ai/OpenAiKeyAuthClient.php` | `lint:container` + read decorator | Implemented (unverified) | Decorator declared in services.yaml wrapping `ai.http_client` with resolver | Runtime unwired test |

## Phase 3 — Database migration verification

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P3-01 | Migration `Version20261215000000` creates `openai_key_settings` | `migrations/Version20261215000000.php` | Run against a throwaway SQLite copy (never live DB) | Implemented (unverified) | Migration reads cleanly; `addSql CREATE TABLE ... CLOB`; `down` drops table | Not executed against SQLite |
| P3-02 | Fresh database install via `app:install` | `src/Command/InstallCommand.php`, entrypoint | `php bin/console app:install --no-interaction` on scratch DB | Blocked | (none run) | No PHP |
| P3-03 | Upgrade from previous DB version preserves customers/company/history | existing `data.db` schema + new migration | Migrate a representative pre-migration SQLite copy | Blocked | (none run) | No PHP; no live DB access |
| P3-04 | Repeated startup without duplicate migrations | `migration_versions` table (Doctrine) | Run migrate twice; confirm no re-apply | Blocked | Doctrine migration_versions guards re-runs by design | Not executed |

## Phase 4 — Encryption and security verification

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P4-01 | AES-256-GCM encrypt/decrypt with random nonce + tag | `src/Ai/OpenAiKeyCrypto.php` | Unit test round-trip/tamper/wrong-key/missing-key | Implemented (unverified) | Code reads: random_bytes(12) nonce, openssl_encrypt GCM, tag validation, base64(nonce||ct||tag) | PHPUnit not run |
| P4-02 | No usable production default for OPENAI_ENCRYPTION_KEY in committed files | `.env`, `.env.docker.dist`, `.env.test` | grep confirms empty in .env/.env.docker.dist; test-only key only in .env.test | Implemented | `.env`/` .env.docker.dist`: `OPENAI_ENCRYPTION_KEY=` empty; `.env.test` has test-only base64 key | None |
| P4-03 | HTTP decorator applies key only to the generic platform client | `config/services.yaml`, `src/Ai/OpenAiKeyAuthClient.php` | `lint:container`; confirm decorator binds `ai.http_client` only | Implemented (unverified) | `decorates: ai.http_client`, args `['@.inner','@App\Ai\OpenAiKeyResolver']` | Runtime wiring untested |
| P4-04 | Tenant isolation: credentials scoped per customer/workspace | `src/Entity/OpenAiKeySetting.php` (single row id=1) | Review multi-tenancy when embedded in OpenHiggsBolt | Not started | Current storage is instance-wide (id=1) — OK for standalone decroche, gap for embedded multi-tenant | Integration not built |
| P4-05 | No plaintext keys in browser responses / logs / analytics | controller + twig | Confirm "show" plaintext removed; Cache-Control no-store | Implemented | Plaintext input removed; Cache-Control: no-store on any reveal | None |
| P4-06 | CSRF protection on save/clear | `SettingsController.php`, twig `_token` | Read: `isCsrfTokenValid('settings-ai-key')` on POST | Implemented | CSRF validated on all POST actions | Runtime untested |
| P4-07 | Manager-only access | `SettingsController.php` `#[IsGranted('ROLE_MANAGER')]` | Read: class-level attribute; security.yaml protects `/settings` | Implemented | `ROLE_MANAGER` on controller; firewall protects `^/(team|settings)` | Runtime untested |

## Phase 5 — Remove platform key boot dependency

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P5-01 | App boots without AI_API_KEY (BYOK default) | `docker/entrypoint.sh` | `sh -n`; boot with AI_API_KEY unset | Implemented | `exit 1` replaced with warning; app:install + server run regardless | Runtime boot untested |
| P5-02 | Implement AI_PROVIDER_MODE (byok/platform/disabled) | `config/packages/ai.yaml`, resolver, entrypoint | Read: mode respected in resolver; missing key → notice not crash | Not started | Resolver returns stored key or envKey or null; no mode enum yet | Requires PHP to verify; design decision |
| P5-03 | Missing customer key disables AI action, doesn't crash | resolver returns null → no auth_bearer | Review: resolver returns null when no key | Implemented (unverified) | `withKey()` skips auth_bearer when key null | Runtime untested |

## Phase 6 — Integrate into OpenHiggsBolt (/smartsales studio)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P6-01 | Next.js studio at /smartsales using existing conventions | `app/layout.js`, `src/access/*` | Inspect files; build studio | Not started | (none) | Not built |
| P6-02 | Add studio to navigation, studio menu, Apps Studio, mobile nav, dashboard | Next.js app files | Build + review | Not started | (none) | Not built |

## Phase 7 — Clerk & entitlement integration

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P7-01 | Entitlement `smartsalesai` / permission `hasSmartSalesAI` | `src/access/entitlements.ts` (main app) | Inspect existing entitlement helpers | Not started | (none) | Not built |
| P7-02 | Clerk SSO handoff to Beam/decroche (short-lived token, no cookies in URLs) | `app/layout.js`, ClerkProvider | Build + test embedded session | Not started | (none) | Not built |

## Phase 8 — Existing SmartVideo API modal integration

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P8-01 | Centralized provider settings; no double entry of OpenAI key | `components/ApiKeyModal.js`, `src/shared/api/openaiKey.ts` | Inspect main-app modal; connect when embedded | Not started | (none) | Not built |
| P8-02 | No raw API keys via postMessage / URLs / analytics / error reports | main-app modal + decroche settings | Review data flow | Not started | (none) | Not built |

## Phase 9 — Multi-tenant customer isolation

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P9-01 | Tenant-scoped credentials (not instance-wide id=1 when embedded) | `src/Entity/OpenAiKeySetting.php` | Two-customer isolation test | Not started | Current storage is instance-wide | Not built |

## Phase 10 — Reuse reference SmartSales implementation

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P10-01 | Inspect `remix-new-editor` PR 552 branch `feature/smartsales-ai`; port reusable UI/logic | reference repo | Read reference components | Not started | (none) | External repo access |

## Phase 11 — Three training modes (Free / Local AI / Advanced)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P11-01 | Free Practice (no key, no Beam, browser voice/speech, scripted) | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P11-02 | Local AI (browser inference, WebLLM/Transformers.js/ONNX) | Next.js studio | Build + device test | Not started | (none) | Not built |
| P11-03 | Advanced AI (full decroche) | `apps/decroche` | Deploy + test | Not started | (none) | Not built |

## Phase 12–21 — Free browser tools (voice, speech, recording, coaching, simulator, academy, library, reports, personalization)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P12-21 | Kokoro.js 1.2.1 + browser SpeechSynthesis + Pocket TTS voice provider interface | existing kokoro-js in repo | Locate + reuse (do not re-add) | Not started | kokoro-js 1.2.1 present per prompt | Not built |
| P13 | Browser speech recognition (Web Speech API) | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P14 | Browser audio recording (Web Audio/MediaRecorder) | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P15 | Browser sales coaching engine (math/keyword scoring, no AI) | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P16 | Interactive branching sales simulator (scripted, not generative) | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P17 | Local AI inference (WebLLM/Transformers.js/ONNX/WebGPU/WASM) | Next.js studio | Build + device test | Not started | (none) | Not built |
| P18 | 22-module Sales Academy (no AI/Beam required) | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P19 | 25-industry practice library with objection categories | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P20 | IndexedDB local storage + coaching reports + PDF/CSV export | Next.js studio | Build + browser test | Not started | (none) | Not built |
| P21 | SmartVideo personalization/Lead Finder integration | Next.js studio + main-app APIs | Build + test | Not started | (none) | Not built |

## Phase 22 — Beam Cloud cost optimization

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P22-01 | Scale-to-zero configured (min 0, max 1, keep-warm 300s) | `apps/decroche/beam.yaml`, `BEAM_DEPLOY.md` | `beam deployment list` shows scale-to-zero; idle test | Implemented (unverified) | beam.yaml sets always_on: false, min_replicas: 0, keep_warm_seconds: 300 | Deployed instance currently old code; redeploy needed |
| P22-02 | Lazy backend init: Beam only wakes for Advanced AI features | Next.js studio + iframe loading | Browser network inspection (zero Beam requests in free modes) | Not started | (none) | Not built |
| P22-03 | Cost comparison (original vs optimized) | `docs/SMARTSALES_AI_COSTS.md` | Measure runtime; do not invent savings | Not started | (none) | Not measured |

## Phase 23 — Preserve upstream functionality

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P23-01 | Verify all upstream features present (onboarding, calls, scenarios, personas, coaching, MCP, etc.) | `apps/decroche` src/templates/tests | Diff vs upstream; feature checklist | Implemented (unverified) | Byte-for-byte vendor (diff: only 6 reskin files + 2 Beam files differ from 428 upstream files) | Runtime features untested |

## Phase 24 — User experience

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P24-01 | SmartSales AI UX: navigation, three mode indicators, beginner workflow | Next.js studio | Build + review | Not started | (none) | Not built |

## Phase 25 — Licensing (AGPL-3.0)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P25-01 | Preserve AGPL-3.0, copyright notices, SOURCE_URL, corresponding-source offer | `LICENSE`, `BEAM_DEPLOY.md`, docs | Review | Not started | `LICENSE` present (AGPL-3.0-or-later); SOURCE_URL in BEAM_DEPLOY.md | Docs not yet written |

## Phase 26 — End-to-end testing

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P26-01 | Full E2E: PHP syntax, composer, container, Twig, PHPUnit, migrations, JS tests, production build, Playwright, auth, entitlement, isolation | all | Run test suites; browser network inspection (zero OpenAI/Beam in free modes) | Blocked | (none run) | No PHP; production build not run |
| P26-02 | Record blocked tests with specific explanations | `docs/SMARTSALES_AI_BLOCKERS.md` | Document | In progress | This tracker documents PHP/runtime blockers | None |

## Phase 27 — Deployment and documentation

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P27-01 | Update `apps/decroche/BEAM_DEPLOY.md` + `docs/features/apps/decroche.md` with BYOK | `BEAM_DEPLOY.md`, `docs/features/apps/decroche.md` | Review docs | Implemented (unverified) | BEAM_DEPLOY.md updated with env + settings note; feature page exists (status beta) | Feature page not updated with BYOK |
| P27-02 | Create SMARTSALES_AI_*.md docs (setup/deployment/features/free-tools/costs/test-results/licensing/blockers/requirements) | `docs/SMARTSALES_AI_*.md` | Write docs | Not started | (none) | Not written |
| P27-03 | Prepare Beam deployment scripts + staging verification; pre-production redeployment package | — | Draft | Not started | (none) | Not written |

---

## Notes / blockers

- **No PHP runtime on this host:** `php`, `composer`, `docker`, `brew`, and `apt` are all absent. `php -l`, `composer install`, `bin/console lint:container/twig/yaml`, and `bin/phpunit` cannot run here. All BYOK/migration/boot verification is therefore **unverified at runtime**. To verify: bring up a machine with PHP 8.2+ + Composer, `cd apps/decroche && composer install && php -l src/Ai/*.php src/Controller/SettingsController.php migrations/Version20261215000000.php && bin/console lint:container && bin/console lint:twig && bin/phpunit`.
- **Entrypoint fixed:** no longer `exit 1` on empty `AI_API_KEY`; instance boots and AI features fail gracefully with a notice (Phase 5, unverified at runtime).
- **Plaintext key reveal removed** from `templates/settings/ai_key.html.twig` (Phase 8 compliance); only masked placeholder + clear remain.
- `OPENAI_ENCRYPTION_KEY` is empty in `.env` and `.env.docker.dist` (no usable production default committed). `.env.test` holds a test-only key. Prod must inject a real 32-byte base64 key via Beam env.
- decroche is a **standalone site** (no link from the main app), so BYOK lives in decroche's own `/settings/ai-key`. It cannot consume the key from the main app's API modal without a cross-origin gateway/handoff (not built).
- Unrelated pre-existing modifications in the working tree (`StandaloneShell.js`, `studioMenuGroups.js`, `middleware.js`, `src/access/*`, `apps/openchatcut/`, `docs/features/finish/`, `src/apps/ai-editor/`, `AI_EDITOR_IMPLEMENTATION_TRACKER.md`) were **not touched**.
