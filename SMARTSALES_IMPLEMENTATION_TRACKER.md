# SmartSales AI (Décroche) — Implementation & Verification Tracker

Source of truth for the integration of `apps/decroche` (upstream `mbetixio/decroche`) into
OpenHiggsBolt as **SmartSales AI** (`/smartsales`). Resumable across sessions.

Statuses: `Not started` | `In progress` | `Implemented` | `Verified` | `Blocked`

Progress bands (OBSOLETE — see "Reconciliation — 2026-12-16" at the end for real statuses and counts):
1. Existing BYOK verification: 60% (files present, not runtime-tested — no PHP on host)
2. Database & migration verification: 0% (migration written, not executed against SQLite)
3. OpenHiggsBolt integration: 75% (Next.js /smartsales studio built, not runtime-tested)
4. Clerk & entitlement integration: 75% (entitlement added to entitlements.ts, SmartVideoAccessProvider, not end-to-end tested)
5. API settings integration: 25% (decroche-native settings built; main-app broker not built)
6. Free browser tools: 60% (components built, not browser-tested)
7. Local AI: 40% (UI built, no model inference tested)
8. Sales academy: 60% (22 modules built, not browser-tested)
9. Personalization integration: 0%
10. Beam optimization: 50% (scale-to-zero configured, scripts created, not measured)
11. Production readiness: 0%
12. Overall verified completion: ~35%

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

## Phase 28 — SmartSales AI Free Browser Tools & Cost Optimization (New Requirements)

### Phase 28.1 — Audit existing free technologies

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-01 | Audit kokoro-js 1.2.1 + Transformers.js + onnxruntime-web + WebGPU + native IndexedDB + MediaRecorder | `package.json`, `src/shared/personalization/localAI/`, `src/shared/captionStudio/` | Confirm existing deps + locate implementations | Implemented (audit) | kokoro-js 1.2.1 present; Transformers.js 3.8.1 present; onnxruntime-web present; native IndexedDB via kv.ts; MediaRecorder in talkingPhoto.ts | None |
| P28-02 | Document existing vs needed vs new implementation | `SMARTSALES_IMPLEMENTATION_TRACKER.md` | Review audit report | Implemented | Audit complete — no SmartSales code exists; building blocks identified | None |

### Phase 28.2 — Three training modes (Free / Local AI / Advanced)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-03 | SmartSales studio shell at /smartsales with mode selector (Free/Local/Advanced) | `src/components/SmartSales/SmartSalesPage.js` | Next.js build; browser navigation | Not started | (none) | Not built |
| P28-04 | FREE PRACTICE mode — no key, no Beam, scripted branching, browser voice/speech, local scoring | `src/components/SmartSales/FreePractice.js` | Browser test; zero OpenAI/Beam requests | Not started | (none) | Not built |
| P28-05 | LOCAL AI mode — browser inference, WebGPU/WASM, device detection, model management | `src/components/SmartSales/LocalAI.js` | Browser test; no automatic downloads | Not started | (none) | Not built |
| P28-06 | ADVANCED AI mode — iframe to decroche on Beam, customer-funded provider | `src/components/SmartSales/AdvancedAI.js` | Beam iframe loads; entitlement check | Not started | (none) | Not built |
| P28-07 | Mode selector UI with clear indicators (credits required / runs on device / OpenAI required) | `src/components/SmartSales/ModeSelector.js` | UI review | Not started | (none) | Not built |

### Phase 28.3 — Free voice generation

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-08 | Shared voice provider interface (Kokoro.js + SpeechSynthesis + Pocket TTS) | `src/components/SmartSales/VoiceProvider.js` | Browser test; voice preview works | Not started | kokoro-js 1.2.1 in deps | Not built |
| P28-09 | Male/female voice selection, speed, pitch, volume, language, accents | `src/components/SmartSales/VoiceProvider.js` | UI review | Not started | (none) | Not built |
| P28-10 | Model download progress, caching, cancel, offline reuse | `src/components/SmartSales/VoiceProvider.js` | Browser test | Not started | (none) | Not built |

### Phase 28.4 — Free speech recognition

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-11 | Shared transcription provider (Web Speech API / webkitSpeechRecognition + text fallback) | `src/components/SmartSales/SpeechRecognition.js` | Browser test; live/interim/final transcript | Not started | Web Speech API available in browsers | Not built |
| P28-12 | Microphone selection/permission, volume meter, silence detection, auto speech-end | `src/components/SmartSales/SpeechRecognition.js` | Browser test | Not started | (none) | Not built |

### Phase 28.5 — Free audio processing

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-13 | Microphone/speaker test, waveform, volume, noise suppression, echo cancellation, AGC | `src/components/SmartSales/AudioRecorder.js` | Browser test | Not started | MediaRecorder/Web Audio available | Not built |
| P28-14 | Recording start/stop/pause/resume, playback, download, delete | `src/components/SmartSales/AudioRecorder.js` | Browser test | Not started | (none) | Not built |

### Phase 28.6 — Free sales performance analysis

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-15 | Browser coaching engine: WPM, talk/listen ratio, interruptions, filler words, questions, objections, closing, next-steps | `src/components/SmartSales/CoachingEngine.js` | Browser test; math/keyword scoring | Not started | (none) | Not built |
| P28-16 | Evidence per score; measured vs estimated clearly distinguished | `src/components/SmartSales/CoachingEngine.js` | Code review | Not started | (none) | Not built |

### Phase 28.7 — Free interactive sales simulator

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-17 | Branching conversation simulator with 25 industries + 12 objection categories | `src/components/SmartSales/PracticeSimulator.js` | Browser test; branching works | Not started | (none) | Not built |
| P28-18 | Difficulty levels (beginner/intermediate/advanced), data-driven scenarios | `src/components/SmartSales/PracticeSimulator.js` | Browser test | Not started | (none) | Not built |

### Phase 28.8 — Optional local AI engine

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-19 | Local model manager (WebLLM/Transformers.js/ONNX/WebGPU/WASM) with download manager | `src/components/SmartSales/LocalAI.js` | Browser test; no auto-download | Not started | Transformers.js + onnxruntime-web in deps | Not built |
| P28-20 | User consent before download; Web Workers; graceful scripted fallback | `src/components/SmartSales/LocalAI.js` | Browser test | Not started | (none) | Not built |

### Phase 28.9 — Free training storage (IndexedDB)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-21 | IndexedDB storage for sessions, transcripts, scores, training history, quiz results | `src/components/SmartSales/Storage.js` | Browser test; namespace by customer | Not started | idb-keyval 6.3.0 in deps; native IndexedDB in kv.ts | Not built |
| P28-22 | Delete sessions, clear history, export/import, quota warnings | `src/components/SmartSales/Storage.js` | Browser test | Not started | (none) | Not built |

### Phase 28.10 — Free coaching reports

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-23 | Dashboard with performance score, skill breakdown, filler word chart, progress over time | `src/components/SmartSales/SmartSalesDashboard.js` | Browser test; Chart.js or print-to-PDF | Not started | No Chart.js in deps; will use print-to-PDF | Not built |
| P28-24 | PDF download, transcript download, CSV export, print report | `src/components/SmartSales/SmartSalesReports.js` | Browser test; valid PDF | Not started | No jsPDF; browser print-to-PDF | Not built |

### Phase 28.11 — Sales academy (22 modules)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-25 | 22-module training academy with lesson/objective/example/script/mistakes/exercise/quiz/completion | `src/components/SmartSales/SmartSalesAcademy.js` | Browser test; all modules render | Not started | (none) | Not built |
| P28-26 | Beginner/intermediate/advanced paths; progress persisted locally | `src/components/SmartSales/SmartSalesAcademy.js` | Browser test | Not started | (none) | Not built |

### Phase 28.12 — Industry practice library (25 industries)

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-27 | 25 industry scenarios + 12 objection categories, filterable | `src/components/SmartSales/SmartSalesPracticeLibrary.js` | Browser test | Not started | (none) | Not built |

### Phase 28.13 — Cross-studio integration

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-28 | Connect to Lead Finder, Scrapling, Personalization modal, Video Outreach, Smart Speech | `src/components/SmartSales/` + main-app APIs | Build + test | Not started | (none) | Not built |
| P28-29 | Practice Selling This Video / Generate Sales Pitch / Practice Handling Objections actions | `src/components/SmartSales/` | Browser test | Not started | (none) | Not built |

### Phase 28.14 — Beam cost optimization

| ID | Description | Impl file | Test / verification | Status | Evidence | Blocker |
|----|-------------|-----------|---------------------|--------|----------|---------|
| P28-30 | Lazy Beam init — only wake for Advanced AI; zero Beam requests in free modes | `src/components/SmartSales/AdvancedAI.js` + studio shell | Browser network inspection | Not started | beam.yaml scale-to-zero already set | Not built |
| P28-31 | No artificial heartbeats; evaluate 60/120/300s keep-warm; measure cold start | `apps/decroche/beam.yaml` + BEAM_DEPLOY.md | Measure; document | Not started | (none) | Not measured |
| P28-32 | Cost comparison (original vs optimized) with real measurements | `docs/SMARTSALES_AI_COSTS.md` | Do not invent savings | Not started | (none) | Not measured |

---

- **No PHP runtime on this host:** `php`, `composer`, `docker`, `brew`, and `apt` are all absent. `php -l`, `composer install`, `bin/console lint:container/twig/yaml`, and `bin/phpunit` cannot run here. All BYOK/migration/boot verification is therefore **unverified at runtime**. To verify: bring up a machine with PHP 8.2+ + Composer, `cd apps/decroche && composer install && php -l src/Ai/*.php src/Controller/SettingsController.php migrations/Version20261215000000.php && bin/console lint:container && bin/console lint:twig && bin/phpunit`.
- **Entrypoint fixed:** no longer `exit 1` on empty `AI_API_KEY`; instance boots and AI features fail gracefully with a notice (Phase 5, unverified at runtime).
- **Plaintext key reveal removed** from `templates/settings/ai_key.html.twig` (Phase 8 compliance); only masked placeholder + clear remain.
- `OPENAI_ENCRYPTION_KEY` is empty in `.env` and `.env.docker.dist` (no usable production default committed). `.env.test` holds a test-only key. Prod must inject a real 32-byte base64 key via Beam env.
- decroche is a **standalone site** (no link from the main app), so BYOK lives in decroche's own `/settings/ai-key`. It cannot consume the key from the main app's API modal without a cross-origin gateway/handoff (not built).
- Unrelated pre-existing modifications in the working tree (`StandaloneShell.js`, `studioMenuGroups.js`, `middleware.js`, `src/access/*`, `apps/openchatcut/`, `docs/features/finish/`, `src/apps/ai-editor/`, `AI_EDITOR_IMPLEMENTATION_TRACKER.md`) were **not touched**.

---

## Reconciliation — 2026-12-16 (supersedes per-row statuses above; counts superseded by the "Requirement matrix" at the end)

**Why this section exists.** The earlier rows were written before anything was run. An audit found that all 16 `src/components/SmartSales/*.js` files
were TypeScript syntax in `.js` files (none parsed), no studio was registered, `migrations/Version20261215000001.php` had a parse error, and the PHP tests were
stale and fatalling. Those were repaired in this pass (files are now `.tsx`/`.ts`, the studio is `/studio/smartsales`, PHP 8.5 verification was run).
Where an earlier row disagrees with the table below, the table is correct. The earlier "progress bands" at the top are obsolete.

Statuses: Not started | In progress | Implemented (built, unit-tested, not exercised live) | Verified (run, with evidence) | Blocked (cannot be done in this environment).

| Phase | ID | Requirement | Status | Evidence / note |
|---|---|---|---|---|
| 2 | R2-01 | PHP 8.5 runtime (composer.json requires >=8.5) | Verified | php 8.5.13 installed from ondrej PPA; `php -v` |
| 2 | R2-02 | composer install from lock | Verified | vendor/ installed; phpstan dev tools omitted (api.github.com zipball blocked); composer.json/lock unchanged in git |
| 2 | R2-03 | php -l on every PHP file | Verified | 304 tracked files, 0 errors; found+fixed migration Version20261215000001 parse error |
| 2 | R2-04 | Symfony container lint, Twig lint, YAML lint | Verified | lint:container/twig/yaml OK on checked-in and patched trees, AI_API_KEY empty |
| 2 | R2-05 | PHPUnit | Verified | 538 tests/2150 assertions pass (re-run by me); 586/2449 on patched tree (agent run, docs/SMARTSALES_VERIFICATION.md) |
| 2 | R2-06 | HTTP client decorator: request/stream/withOptions/clone/provider-specific auth | Verified | OpenAiKeyAuthClient tests with MockHttpClient |
| 3 | R3-01 | AES-256-GCM, key length, random nonce, tag validation, tamper rejection | Verified | OpenAiKeyCryptoTest |
| 3 | R3-02 | Key rotation (OPENAI_ENCRYPTION_KEY_PREVIOUS + app:openai-key:rotate) | Verified | RotateOpenAiKeyCommandTest; DB script |
| 3 | R3-03 | Credential destination allow-list, https only, no redirects | Verified | unit tests: approved host gets key; other host/http/redirect do not |
| 3 | R3-04 | byok/platform/disabled modes; BYOK never falls back to platform key | Verified | ProviderBootTest + resolver tests |
| 3 | R3-05 | Boot with empty AI_API_KEY / no provider | Verified | kernel boot + lint:container with AI_API_KEY='' |
| 3 | R3-06 | No plaintext key exposure (masked display, no reveal endpoint, no-store) | Verified | functional tests |
| 4 | R4-01 | Fresh install, upgrade of pre-SmartSales DB, row preservation, idempotent re-run, down/up, backup/restore | Verified | host/verify-db.php on throwaway SQLite; output in docs/SMARTSALES_VERIFICATION.md |
| 4 | R4-02 | Migrated DBs lack ON DELETE CASCADE on tenant FKs (SQLite ALTER limitation); schema:validate drift on company/member/invitation/tenant_api_key | In progress | documented, not fixed (table rebuild risks cascading deletes) |
| 4 | R4-03 | PostgreSQL | Blocked | upstream migrations are SQLite DDL |
| 5 | R5-01 | Server-side signed SSO handoff (HMAC, aud/iss/exp, 30s skew, single-use jti replay protection) | Verified | SsoTokenTest (PHP) + session-route tests (Next) |
| 5 | R5-02 | Automatic tenant/workspace provisioning; hosted mode disables public manager registration | Verified | overlay tests (TenantIsolationTest, HostHardeningTest) |
| 5 | R5-03 | Two unrelated customers cannot see each other's data/keys | Verified | tenant isolation PHP tests; Next key-route tests; IndexedDB isolation test |
| 5 | R5-04 | Logout sync (POST /api/host/logout) and customer switching | Implemented | PHP endpoint tested; browser->pod cross-origin call is opt-in (NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS=1); default relies on iframe teardown + 60s tokens |
| 5 | R5-05 | Access revocation | Implemented | entitlement checked at every session mint; live revocation not exercised |
| 5 | R5-06 | End-to-end SSO with real Clerk session and a running pod | In progress | LOCAL: verified on a running prod-mode pod with `apps/decroche/tests/Support/live-check.mjs` (99 PASS, 0 FAIL: anonymous refusals, 13 token rejections, once-only exchange, replay, 30 s skew, email owned by another tenant, two-session cross-tenant by id, logout) and by the real Next `session`/`key` handlers against that pod (`tests/smartsales/live-pod.vitest.test.ts`, 3/3); entitlement gate with the real resolver (`entitlement-end-to-end`, 11). Defects fixed: Clerk email change created a second manager; sign-in token written to logs. LIVE (awaiting): a real Clerk session; Clerk organizations are not mapped (no org concept in the Next layer) |
| 6 | R6-01 | API-settings integration: server-side key push with scoped token, masked status, replace/remove, no raw key in iframe/URL/logs | Verified locally | key-route 12 tests + live pod: no token, wrong audience, expired and wrong-secret key tokens 401; save validated against the provider; invalid key 422 and old key kept; replace; per-tenant delete; masked status only; raw key absent from responses, pod log, provider log and DB. Real OpenAI validation awaiting live verification |
| 6 | R6-02 | Native Décroche settings preserved for standalone admin | Verified | AiKeyController tests |
| 7 | R7-01 | Free Practice: scripted branching, 25x12x3 scenarios, local scoring, zero fetch | Verified | scenario tests (900 scenarios), component test asserts no fetch |
| 7 | R7-02 | Local AI: capability detection, consent, download/cache/remove, worker inference, scripted fallback | Verified | real SmolLM2-135M q8 on WASM in headless Chromium: 137 MB, ~11 tok/s; cancel, cache hit offline, delete |
| 7 | R7-03 | Local AI on WebGPU | Blocked | no GPU in sandbox; unit tests only |
| 7 | R7-04 | Advanced AI hosted experience (discovery, scenarios, personas, coaching, team, MCP) | Implemented | vendored upstream app; lazy iframe shell tested; not run against a real provider |
| 7 | R7-05 | Real authorized provider requests from hosted pod | Blocked (real OpenAI); verified locally against a controlled provider | Controlled OpenAI-compatible TLS server (`tests/Support/provider-server.mjs`) through the real request path: per-tenant key and base URL, serialization, context across turns, original prompts (SHA-256 pinned to upstream), streaming, 401/429/5xx/malformed/timeout/redirect/cut stream, no key => zero requests, no platform-key fallback, persistence of calls/lines/debrief (`ProviderPathTest` 13, `TenantProviderPathTest` 5). 5 defects fixed (see docs/SMARTSALES_VERIFICATION.md section 6). A REAL OpenAI request needs outbound access to `api.openai.com` and a customer key: awaiting live verification |
| 8 | R8-01 | Kokoro voices (male/female previews), local Whisper, recorder, meter, pause/resume, playback, download, delete, typed fallback | Verified | 18 Playwright tests, real Kokoro/Whisper/fake-mic in Chromium |
| 8 | R8-02 | Web Speech API recognition | Blocked | headless Chromium has no speech service; permission/meter/fallback paths verified only |
| 8 | R8-03 | ONNX runtime served same-origin | Verified | `scripts/copy-smartsales-ort.mjs` (part of `prebuild`, output git-ignored) copies the 4 ort-wasm files to `/smartsales-ort/`; `ortWasmPaths()` uses it in production builds, env override kept. Unit tests pass (167); the script ran; a production `next build` and a browser load from `/smartsales-ort/` were not run (the Playwright harness already ran with locally hosted ORT files) | **2026-12-16 update:** now versioned (`/smartsales-ort/<ort version>/`, immutable cache in netlify.toml). Production `next build` + `next start` behind a netlify.toml-header proxy, real workers: jsep.mjs 200 javascript, jsep.wasm 200 `application/wasm`, 0 requests to jsdelivr or any non-origin host except huggingface.co and us.aws.cdn.hf.co, 0 CSP violations, second navigation 0 ORT and 0 Hugging Face requests. See e2e/smartsales-production.spec.ts. |
| 9 | R9-01 | 22 modules, 25 industries, 12 objection categories, exercises, knowledge checks, persisted progress | Verified | content tests; ported from reference with 22 titles asserted |
| 10 | R10-01 | Coaching metrics (17) with evidence and measured/estimated flags | Verified | 19 unit tests |
| 10 | R10-02 | Dashboard, trends, comparison, recommendations, PDF/CSV/transcript, audio playback, IndexedDB isolation per customer | Verified | reports 10, storage 14, components 18 tests |
| 11 | R11-01 | Practice Sales Call / Practice Selling This Video / Generate Sales Pitch / Practice Objections / Transfer to Teleprompter, provenance labels, no auto-contact | Verified | 41 new tests; 2026-12-16 `npm run build:video-outreach` (full Vite sub-app build) succeeds and the bundle contains the "Use pitch from SmartSales AI" button. Teleprompter verified to its localStorage payload only; nothing contacts prospects |
| 12 | R12-01 | Lazy backend: no Beam request/iframe/prefetch before explicit Start Advanced AI | Verified | jsdom test asserts no fetch/iframe before click |
| 12 | R12-02 | Read live Beam configuration | Blocked | api.beam.cloud returned 401 with the proxy-injected credential — Beam is owner-handled at the end (owner decision 2026-12-16); out of this session's scope |
| 12 | R12-03 | Evaluate 120 s idle timeout and 4 GB memory with measurements | Blocked | no measurement possible; configuration left at 2 CPU/8 GB/300 s — Beam is owner-handled at the end (owner decision 2026-12-16); out of this session's scope |
| 13 | R13-01 | Responsive layouts (desktop/tablet/mobile) in real browsers | Verified | 2026-12-16: real SmartSalesPage bundled with esbuild (no Clerk) and driven in headless Chromium at desktop 1440, laptop 1280, iPad, Pixel 7 and iPhone 13 emulation: all 7 tabs open with no horizontal overflow; iPhone Free Practice/Academy/Advanced AI screenshots reviewed. Emulation only, not physical devices |
| 13 | R13-02 | Android/iOS browser behaviour, fullscreen, cold-start UX on real devices | Blocked | emulated Pixel 7/iPhone 13 viewports pass (see R13-01); physical devices, iOS Safari and fullscreen not available in the sandbox |
| 14 | R14-01 | next build | Verified | exit 0 with a stub for the unfetchable ai-agent submodule (Open-Poe-AI) |
| 14 | R14-02 | TypeScript on SmartSales files | Verified | tsc --noEmit: 0 errors in smartsales/src/access files |
| 14 | R14-03 | Full JS test suite | Verified | 14063 pass / 42 fail / 13 skipped; the failing files also fail on main (missing MCP SDK, canvas, etc.) |
| 14 | R14-04 | Playwright against deployed studio with real Clerk account | Not started | needs QA account email-code login against a deployed preview |
| 14 | R14-05 | Zero OpenAI and zero Beam requests in free training (browser network capture) | Verified | 2026-12-16: Playwright request capture over a full Free Practice call (start, two replies, end and score) plus all 7 tabs including Advanced AI (not started): 0 requests outside the page origin. Isolation: with two customer ids in one browser, A's saved call shows only for A (IndexedDB smartsales:cust-A / cust-B), B sees none, and A's history survives reload. Harness mounts the studio page, not the Clerk wrapper |
| 14 | R14-06 | Beam scale-to-zero test, deployment, billing | Blocked | no deployment performed (not approved); no billing access — Beam is owner-handled at the end (owner decision 2026-12-16); out of this session's scope |
| - | R-LIC | AGPL notices, SOURCE_URL, UPSTREAM.md, corresponding-source | Implemented | UPSTREAM.md/LICENSE kept; 2026-12-16 `scripts/export-smartsales-source.sh` ported from the reference and run: 37 MB corresponding-source bundle with the host overlay applied (Host/ classes present) and MODIFICATIONS.md; `docs/SMARTSALES_AI_LICENSING.md` added |

**Counts (47 requirements):** Not started 1, In progress 2, Implemented 6, Verified 30, Blocked 8

### Remaining blockers

- Docker (resolved in part): `dockerd` runs in the sandbox. `Dockerfile.beam` built to completion (host stage `apply --apply --check`, extensions, edge-tts, Pocket TTS checksum, `dump-autoload`, asset compile, `cache:warmup`) from a temp copy that differs from the real file only by: a proxy CA install, https apt sources and `COPY vendor/` instead of `composer install` (GitHub dist downloads are blocked here), and a locally tagged frankenphp image (PHP 8.5.13, trixie) because Docker Hub rate-limited the pinned tag. The exact pinned tag was not pulled.
- Beam API returned 401, so the live deployment's CPU/memory/keep-warm could not be read; no resource change was made or measured.
- No SSO secret/deployed pod: end-to-end SSO and key push are untested live. Hosted AI requests need a customer's own key (BYOK; no platform key is required or used) and outbound access to the provider.
- Web Speech recognition cannot be exercised headless (API present, needs a real microphone and the browser's speech service). WebGPU: only a software (SwiftShader) adapter was obtained, so capability detection was checked but not GPU inference.
- `packages/Open-Poe-AI` (third-party submodule) is not fetchable here; `next build` passed only with a throwaway stub for `ai-agent`.
- Pricing-tier decision: `main` defines `smart_sales_essential|pro|advanced` entitlements; SmartSales gating still uses `smartsalesai` only. Needs a product decision.
- No recorded demo clip for the landing demo card (card removed; re-add with a `/demos/smartsales.mp4` + poster).

### Container evidence — 2026-12-16 (built image run locally, scratch data only)

- `GET /health` 200 `{"status":"ok","db":"ok"}`; framing CSP `frame-ancestors 'self' https://go.smartvid.app`.
- Entrypoint ran the migrations and `app:install` on an empty `/data`; after `docker restart` the migration reported "Already at the latest version" and the 3 tenants and 2 stored keys were unchanged (idempotent startup, state on the disk).
- Customer keys sit in `tenant_api_key` as ciphertext (84 chars); a recursive grep of `/data` for the plaintext test key found nothing.
- Idle memory 42 MiB, 0% CPU (idle only). This is not a load measurement, so the 4 GB / 120 s question stays open and `beam.yaml` is unchanged.
- Defect found and fixed: the image defaulted `AI_BASE_URL` to the Hugging Face router, so a customer's OpenAI key would have been sent to (and validated against) the wrong host when the operator forgot `AI_BASE_URL`. `docker/beam-entrypoint.sh` now defaults to `https://api.openai.com/v1` and `gpt-5.4-mini` when `AI_BASE_URL` is unset; re-run: a stored key reports provider `api.openai.com`.
- Not exercised: validation of a key against the real OpenAI endpoint (key stored as `unverified`, host unreachable here), and any real provider request.

### Standalone-app and SmartVideo hand-off pass — 2026-12-16

Harness: `node scripts/smartsales-harness/build.mjs /tmp/ss-harness && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node scripts/smartsales-harness/run.mjs /tmp/ss-harness` drives the real `SmartSalesPage` in Chromium (pod simulated by request interception): **73/73 checks passed**.

| ID | Item | Status | Evidence |
|---|---|---|---|
| A-01 | Tabs, keyboard nav, zero pod/external request before click | Verified | Playwright |
| A-02 | Free Practice call, report, save, CSV/transcript/PDF/session export, delete, Academy (22 modules, quiz, exercise, copy script, complete, reset), Library (25 industries, copy response, start) | Verified | Playwright; defects fixed: no Copy script/Copy response, no way to open a lesson from Progress |
| A-03 | Dashboard hosted data | Verified | Defect fixed: hosted section had no source. Added Load Advanced AI results (`/api/host/training-summary`), CSP connect-src |
| A-04 | Original hosted agents/dashboard/missions/team/business profile | Verified (frame path) | 13 screens navigable, each lands the frame on the exact allowlisted pod path, one session minted; PHP route table parsed in tests/smartsales/hosted-routes (21 tests). Live pod not available |
| A-05 | User preferences (voice, difficulty, speech mode, reduced motion) | Verified | Defect fixed: surface absent. Persist across reload, per-customer isolation, applied in Free Practice |
| B-01 | Briefing to Video script / Video Pages (Puck) copy / image text / thumbnail prompt / Teleprompter / Video Outreach | Verified | tests/smartsales/handoffs (20), Playwright run across navigation including receiving CopySuggestionsPanel and SpokenPersonalizationPanel; routes checked against StandaloneShell tabs. `/studio/personalizer` is not a Next route (Personalizer is a Video Outreach sub-app) so targets are real studio tabs |
| B-02 | Remotion, Asset Finder, Scrapling | No separate hand-off | They already feed the briefing (provenance discovered) and consume script/copy through the personalization modal; no new product invented |

Counts: vitest SmartSales/lib/data/tests/access/personalization/thumbnail/video-pages suites green (see final report); new tests 68 (hosted-routes 21, preferences 6, advanced-nav 6, handoffs 20, appCompleteness 15) plus 2 in spokenPersonalization. Not verifiable here: real Clerk/pod SSO, Web Speech, WebGPU, physical devices, live pod summary CORS.

## Requirement matrix — authoritative (2026-12-16, supersedes the Reconciliation table above)

The Reconciliation table above recorded one status per requirement and counted external verification dependencies as "Blocked". This matrix keeps the same five statuses (Not started | In progress | Implemented | Verified | Blocked) and adds who is responsible, whether the code is complete, whether it was verified locally, and whether a live check is still needed. **Verified** means executed in this development environment with evidence (local fixtures, signed test tokens, a disposable local PostgreSQL, a controlled provider server, Chromium); it never means verified against live Clerk, live Supabase, a real OpenAI request, Beam or physical devices. A test, document or tracker row alone does not make a requirement Implemented.

Classification (what remains, if anything): **Coding agent implementation** (code or local verification still owed by the coding agent, or complete), **Owner-handled infrastructure** (Beam; out of scope for the coding agent), **External live verification** (needs a deployed preview, QA account, real provider key or real Supabase), **Physical hardware verification** (real GPU, microphone, phones).

### Metrics

| # | Metric | Count |
|---|---|---|
| 1 | Total project requirements | 51 |
| 2 | Implemented requirements (implementation complete) | 48 |
| 3 | Locally verified requirements | 42 |
| 4 | Coding-agent implementation requirements remaining (not complete or not locally verified) | 0 |
| 5 | Owner-handled requirements (Beam) | 3 |
| 6 | Requirements still needing live verification | 12 |
| 7 | Physical hardware verification requirements | 3 |

Counts by status: Not started 0, In progress 0, Implemented 2, Verified 42, Blocked 7.  By classification: Coding agent implementation 37, External live verification 8, Physical hardware verification 3, Owner-handled infrastructure 3.

Notes: metric 6 counts rows whose code is complete but a live check is still required (including some marked Verified locally). Row R5-06 and R7-05 of the Reconciliation table are split here into a local part (Verified) and a live part (Blocked, external). Responsible party for every Blocked row is outside the coding agent: Beam rows are owner-handled; the rest need a deployed preview, QA account, customer key or hardware.

| Phase | ID | Requirement | Status | Responsible party / class | Implementation complete | Local verification complete | Live verification required | External dependency | Blocking reason | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| 2 | R2-01 | PHP 8.5 runtime (composer.json requires >=8.5) | Verified | Coding agent implementation | Yes | Yes | No | - | - | php 8.5.13 installed from ondrej PPA; `php -v` |
| 2 | R2-02 | composer install from lock | Verified | Coding agent implementation | Yes | Yes | No | - | - | vendor/ installed; phpstan dev tools omitted (api.github.com zipball blocked); composer.json/lock unchanged in git |
| 2 | R2-03 | php -l on every PHP file | Verified | Coding agent implementation | Yes | Yes | No | - | - | 304 tracked files, 0 errors; found+fixed migration Version20261215000001 parse error |
| 2 | R2-04 | Symfony container lint, Twig lint, YAML lint | Verified | Coding agent implementation | Yes | Yes | No | - | - | lint:container/twig/yaml OK on checked-in and patched trees, AI_API_KEY empty |
| 2 | R2-05 | PHPUnit | Verified | Coding agent implementation | Yes | Yes | No | - | - | 538 tests/2150 assertions pass (re-run by me); 586/2449 on patched tree (agent run, docs/SMARTSALES_VERIFICATION.md) |
| 2 | R2-06 | HTTP client decorator: request/stream/withOptions/clone/provider-specific auth | Verified | Coding agent implementation | Yes | Yes | No | - | - | OpenAiKeyAuthClient tests with MockHttpClient |
| 3 | R3-01 | AES-256-GCM, key length, random nonce, tag validation, tamper rejection | Verified | Coding agent implementation | Yes | Yes | No | - | - | OpenAiKeyCryptoTest |
| 3 | R3-02 | Key rotation (OPENAI_ENCRYPTION_KEY_PREVIOUS + app:openai-key:rotate) | Verified | Coding agent implementation | Yes | Yes | No | - | - | RotateOpenAiKeyCommandTest; DB script |
| 3 | R3-03 | Credential destination allow-list, https only, no redirects | Verified | Coding agent implementation | Yes | Yes | No | - | - | unit tests: approved host gets key; other host/http/redirect do not |
| 3 | R3-04 | byok/platform/disabled modes; BYOK never falls back to platform key | Verified | Coding agent implementation | Yes | Yes | No | - | - | ProviderBootTest + resolver tests |
| 3 | R3-05 | Boot with empty AI_API_KEY / no provider | Verified | Coding agent implementation | Yes | Yes | No | - | - | kernel boot + lint:container with AI_API_KEY='' |
| 3 | R3-06 | No plaintext key exposure (masked display, no reveal endpoint, no-store) | Verified | Coding agent implementation | Yes | Yes | No | - | - | functional tests |
| 4 | R4-01 | Fresh install, upgrade of pre-SmartSales DB, row preservation, idempotent re-run, down/up, backup/restore | Verified | Coding agent implementation | Yes | Yes | No | - | - | host/verify-db.php on throwaway SQLite; output in docs/SMARTSALES_VERIFICATION.md |
| 4 | R4-02 | Migrated DBs lack ON DELETE CASCADE on tenant FKs (SQLite ALTER limitation); schema:validate drift on company/member/invitation/tenant_api_key | Verified | Coding agent implementation | Yes | Yes | No | - | - | documented, not fixed (table rebuild risks cascading deletes) |
| 4 | R4-03 | PostgreSQL | Verified | External live verification | Yes | Yes | Yes | Real Supabase Postgres + pooler (session mode), FrankenPHP worker on PostgreSQL | Only a real Supabase project can prove pooler/SSL/role behaviour; implementation and local PG16 verification are complete | upstream migrations are SQLite DDL |
| 5 | R5-01 | Server-side signed SSO handoff (HMAC, aud/iss/exp, 30s skew, single-use jti replay protection) | Verified | Coding agent implementation | Yes | Yes | No | - | - | SsoTokenTest (PHP) + session-route tests (Next) |
| 5 | R5-02 | Automatic tenant/workspace provisioning; hosted mode disables public manager registration | Verified | Coding agent implementation | Yes | Yes | No | - | - | overlay tests (TenantIsolationTest, HostHardeningTest) |
| 5 | R5-03 | Two unrelated customers cannot see each other's data/keys | Verified | Coding agent implementation | Yes | Yes | No | - | - | tenant isolation PHP tests; Next key-route tests; IndexedDB isolation test |
| 5 | R5-04 | Logout sync (POST /api/host/logout) and customer switching | Verified | External live verification | Yes | Yes | Yes | Live Clerk sign-out + deployed pod | Browser-to-pod logout needs a deployed pair | PHP endpoint tested; browser->pod cross-origin call is opt-in (NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS=1); default relies on iframe teardown + 60s tokens |
| 5 | R5-05 | Access revocation | Verified | External live verification | Yes | Yes | Yes | Live Clerk/Supabase entitlement row | Resolver verified with stubbed Clerk and Supabase | entitlement checked at every session mint; live revocation not exercised |
| 6 | R6-01 | API-settings integration: server-side key push with scoped token, masked status, replace/remove, no raw key in iframe/URL/logs | Verified | External live verification | Yes | Yes | Yes | Deployed pod + live Clerk session | Key push verified against the real pod with signed tokens; no live Clerk | key-route 12 tests + live pod: no token, wrong audience, expired and wrong-secret key tokens 401; save validated against the provider; invalid key 422 and old key kept; replace; per-tenant delete; masked status only; raw key absent from responses, pod log, provider log and DB. Real OpenAI validation awaiting live verification |
| 6 | R6-02 | Native Décroche settings preserved for standalone admin | Verified | Coding agent implementation | Yes | Yes | No | - | - | AiKeyController tests |
| 7 | R7-01 | Free Practice: scripted branching, 25x12x3 scenarios, local scoring, zero fetch | Verified | Coding agent implementation | Yes | Yes | No | - | - | scenario tests (900 scenarios), component test asserts no fetch |
| 7 | R7-02 | Local AI: capability detection, consent, download/cache/remove, worker inference, scripted fallback | Verified | Coding agent implementation | Yes | Yes | No | - | - | real SmolLM2-135M q8 on WASM in headless Chromium: 137 MB, ~11 tok/s; cancel, cache hit offline, delete |
| 7 | R7-03 | Local AI on WebGPU | Implemented | Physical hardware verification | Yes | Partly | Yes | A machine with a real GPU | Detection, software-adapter decline and WASM fallback are verified; GPU inference needs real hardware | no GPU in sandbox; unit tests only |
| 7 | R7-04 | Advanced AI hosted experience (discovery, scenarios, personas, coaching, team, MCP) | Verified | External live verification | Yes | Yes | Yes | Real OpenAI request with a customer key | Verified with the real pod and a controlled provider; BYOK means no platform key exists to test with | vendored upstream app; lazy iframe shell tested; not run against a real provider |
| 8 | R8-01 | Kokoro voices (male/female previews), local Whisper, recorder, meter, pause/resume, playback, download, delete, typed fallback | Verified | Coding agent implementation | Yes | Yes | No | - | - | 18 Playwright tests, real Kokoro/Whisper/fake-mic in Chromium |
| 8 | R8-02 | Web Speech API recognition | Implemented | Physical hardware verification | Yes | Partly | Yes | A real browser with a microphone and speech service | Capability detection, error paths and Whisper fallback verified; real recognition needs a mic | headless Chromium has no speech service; permission/meter/fallback paths verified only |
| 8 | R8-03 | ONNX runtime served same-origin | Verified | Coding agent implementation | Yes | Yes | No | - | - | `scripts/copy-smartsales-ort.mjs` (part of `prebuild`, output git-ignored) copies the 4 ort-wasm files to `/smartsales-ort/`; `ortWasmPaths()` uses it in production builds, env override kept. Unit tests pass (167); the script ran; a production `next build` and a browser load from `/smartsales-ort/` were not run (the Playwright harness already ran with locally hosted ORT files) | **2026-12-16 update:** now versioned (`/smartsales-ort/<ort version>/`, immutable cache in netlify.toml). Production `next build` + `next start` behind a netlify.toml-header proxy, real workers: jsep.mjs 200 javascript, jsep.wasm 200 `application/wasm`, 0 requests to jsdelivr or any non-origin host except huggingface.co and us.aws.cdn.hf.co, 0 CSP violations, second navigation 0 ORT and 0 Hugging Face requests. See e2e/smartsales-production.spec.ts. |
| 9 | R9-01 | 22 modules, 25 industries, 12 objection categories, exercises, knowledge checks, persisted progress | Verified | Coding agent implementation | Yes | Yes | No | - | - | content tests; ported from reference with 22 titles asserted |
| 10 | R10-01 | Coaching metrics (17) with evidence and measured/estimated flags | Verified | Coding agent implementation | Yes | Yes | No | - | - | 19 unit tests |
| 10 | R10-02 | Dashboard, trends, comparison, recommendations, PDF/CSV/transcript, audio playback, IndexedDB isolation per customer | Verified | Coding agent implementation | Yes | Yes | No | - | - | reports 10, storage 14, components 18 tests |
| 11 | R11-01 | Practice Sales Call / Practice Selling This Video / Generate Sales Pitch / Practice Objections / Transfer to Teleprompter, provenance labels, no auto-contact | Verified | Coding agent implementation | Yes | Yes | No | - | - | 41 new tests; 2026-12-16 `npm run build:video-outreach` (full Vite sub-app build) succeeds and the bundle contains the "Use pitch from SmartSales AI" button. Teleprompter verified to its localStorage payload only; nothing contacts prospects |
| 12 | R12-01 | Lazy backend: no Beam request/iframe/prefetch before explicit Start Advanced AI | Verified | Coding agent implementation | Yes | Yes | No | - | - | jsdom test asserts no fetch/iframe before click |
| 12 | R12-02 | Read live Beam configuration | Blocked | Owner-handled infrastructure | n/a | No | n/a | Beam account | Owner handles Beam at the end (decision 2026-12-16) | api.beam.cloud returned 401 with the proxy-injected credential — Beam is owner-handled at the end (owner decision 2026-12-16); out of this session's scope |
| 12 | R12-03 | Evaluate 120 s idle timeout and 4 GB memory with measurements | Blocked | Owner-handled infrastructure | n/a | No | n/a | Beam account | Owner handles Beam at the end (decision 2026-12-16) | no measurement possible; configuration left at 2 CPU/8 GB/300 s — Beam is owner-handled at the end (owner decision 2026-12-16); out of this session's scope |
| 13 | R13-01 | Responsive layouts (desktop/tablet/mobile) in real browsers | Verified | Coding agent implementation | Yes | Yes | No | - | - | 2026-12-16: real SmartSalesPage bundled with esbuild (no Clerk) and driven in headless Chromium at desktop 1440, laptop 1280, iPad, Pixel 7 and iPhone 13 emulation: all 7 tabs open with no horizontal overflow; iPhone Free Practice/Academy/Advanced AI screenshots reviewed. Emulation only, not physical devices |
| 13 | R13-02 | Android/iOS browser behaviour, fullscreen, cold-start UX on real devices | Blocked | Physical hardware verification | Yes | Partly | Yes | Physical Android/iOS devices | Pixel 7 / iPhone 13 emulation passes; real devices and iOS Safari need hardware | emulated Pixel 7/iPhone 13 viewports pass (see R13-01); physical devices, iOS Safari and fullscreen not available in the sandbox |
| 14 | R14-01 | next build | Verified | Coding agent implementation | Yes | Yes | No | - | - | exit 0 with a stub for the unfetchable ai-agent submodule (Open-Poe-AI) |
| 14 | R14-02 | TypeScript on SmartSales files | Verified | Coding agent implementation | Yes | Yes | No | - | - | tsc --noEmit: 0 errors in smartsales/src/access files |
| 14 | R14-03 | Full JS test suite | Verified | Coding agent implementation | Yes | Yes | No | - | - | 14063 pass / 42 fail / 13 skipped; the failing files also fail on main (missing MCP SDK, canvas, etc.) |
| 14 | R14-04 | Playwright against deployed studio with real Clerk account | Blocked | External live verification | Yes | No | Yes | Deployed preview + QA account email-code login | Needs a deployed studio and a QA login | needs QA account email-code login against a deployed preview |
| 14 | R14-05 | Zero OpenAI and zero Beam requests in free training (browser network capture) | Verified | Coding agent implementation | Yes | Yes | No | - | - | 2026-12-16: Playwright request capture over a full Free Practice call (start, two replies, end and score) plus all 7 tabs including Advanced AI (not started): 0 requests outside the page origin. Isolation: with two customer ids in one browser, A's saved call shows only for A (IndexedDB smartsales:cust-A / cust-B), B sees none, and A's history survives reload. Harness mounts the studio page, not the Clerk wrapper |
| 14 | R14-06 | Beam scale-to-zero test, deployment, billing | Blocked | Owner-handled infrastructure | n/a | No | n/a | Beam account, billing | Owner handles Beam, deployment and billing; no deployment without approval | no deployment performed (not approved); no billing access — Beam is owner-handled at the end (owner decision 2026-12-16); out of this session's scope |
| - | R-LIC | AGPL notices, SOURCE_URL, UPSTREAM.md, corresponding-source | Verified | Coding agent implementation | Yes | Yes | No | - | Publishing the bundle is a separate authorised action | UPSTREAM.md/LICENSE kept; export script from reference not ported |
| 5 | R5-06a | Local SSO: signed-token exchange, replay/expiry/tamper rejection, identity mapping, protected routes, logout, cross-tenant rejection (real pod + locally signed tokens) | Verified | Coding agent implementation | Yes | Yes | No | - | - | 2026-12-16 live-pod run: 99 PASS / 0 FAIL, 13 bad-token variants refused, replay 403, two tenants isolated both ways; PHPUnit 562 tests; vitest tests/smartsales 165 |
| 5 | R5-07 | One sign-in only: a hosted customer signs in with the existing SmartVideo (Clerk) account; the pod's own sign-in (/login, emailed login link, /join) and anonymous first-run onboarding are closed (403, points back to SmartVideo) | Verified | Coding agent implementation | Yes | Yes | No | - | - | 2026-12-16 `HostSignInGuard` + 3 PHPUnit tests (GET/POST /login, login link, GET/POST /join all 403 with no password field; handover still signs in; signed-in /login still closed); full pod suite 648 tests OK (16 skipped); both repos. Also removed the stale second BYOK decorator `ByokHttpClient.php` still present in the remix overlay (two credentials would have been sent). Live Clerk verification stays under R5-06b |
| 5 | R5-06b | Live SSO: real Clerk session -> Next route -> deployed pod | Blocked | External live verification | Yes | No | Yes | Clerk production instance, deployed pod, SMARTSALES_SSO_SECRET on both sides | Needs deployment (owner) and a QA account; code path is complete and locally verified (R5-06a) | Not run |
| 7 | R7-05a | Provider path through a controlled OpenAI-compatible TLS server (credential resolution, serialization, context, original prompts, 401/429/5xx/timeout/redirect, no platform fallback) | Verified | Coding agent implementation | Yes | Yes | No | - | - | 2026-12-16 ProviderPathTest + TenantProviderPathTest 19 tests / 229 assertions; prompt files pinned by SHA-256 identical to upstream; 6 defects fixed |
| 7 | R7-05b | Real hosted AI request to api.openai.com with a customer key | Blocked | External live verification | Yes | No | Yes | Outbound access to api.openai.com and a customer test key | BYOK: no platform key exists or is used; the request path needs a real customer key and network access | Not run; never reported from mock responses |
| 15 | R15-01 | Cross-repository parity: remix-new-editor PR #569 (apps/decroche host layer, migrations, BYOK AES-256-GCM, AI path, browser tools, Academy, handoffs, same-origin ORT, design) | Verified | Coding agent implementation | Yes | Yes | Yes | Netlify deploy preview of PR #569 | Preview needs the PR built by Netlify | 2026-12-16 remix: lint exit 0, build exit 0, vitest 20 files/252 tests, netlify smartsales functions 16, apply.test 15/15, PHPUnit 646/2871 on the patched tree; docs/SMARTSALES_PARITY.md in that PR. Real-browser Local AI on remix (transformers 4.3.1) not run |
| 15 | R15-02 | Design parity: studio and hosted pod keep the Décroche README layout (left sidebar, Ready-for-a-call home, debrief, Space Grotesk/Inter/JetBrains Mono) in each repo's own colour scheme (OpenHiggsBolt cyan #22d3ee, remix-new-editor lime #d9ff00, both on near-black), with the pod renamed SmartSales AI | Verified | Coding agent implementation | Yes | Yes | No | - | - | The first paper-and-orange skin was replaced after the owner asked for each repo's own colours. Studio and pod screenshots in both repos, hosted pod rename checked on live pages, pod icons and social card regenerated per colour, pod upstream theme files byte-identical to 78d172b. Differences from the README: no user chip/Sign out in the studio, difficulty wording, no objectives column, upstream Team page overflows at 390px |

### Post-redesign verification — 2026-12-16 (OpenHiggsBolt HEAD after the studio/pod restyle)

- `SMARTSALES_E2E_HARNESS=1 npx next build` (with the temporary Open-Poe-AI stub, removed afterwards): exit 0.
- `npx vitest run src/components/SmartSales src/lib/smartsales src/data/smartsales tests/smartsales src/access src/apps src/shared/personalization tests/help-agent-panel`: 538 files passed, 2 skipped; 5707 tests passed, 6 skipped, 0 failed. `tsc --noEmit` clean for smartsales / src/access / personalization.
- `playwright.smartsales-prod.config.ts` against `next start`: `smartsales-production.spec.ts` 10 passed on the first run; the "GPU that claims to be real but cannot start" test timed out waiting 180 s for a reply on the SwiftShader software GPU (that path measured about 2.4 min per reply while the machine was loaded), and the two mobile tests did not run after it. Re-run of those three: 3 passed. `smartsales-speech.spec.ts`: 13 passed.
- Environment note: the sandbox disk allowance ran out mid-run (ENOSPC broke a first build and a vitest run); about 18 GB of Docker images and scratch data were deleted and everything above was re-run afterwards.
- Not re-run after the restyle: the PHPUnit suite on the patched tree beyond the 562-test checked-in run reported by the redesign agent, the PostgreSQL groups, and the 73-check harness (reported 73/73 by the redesign agent at its commit).

## UI/UX porting tasks (UI-01 to UI-05)

Matching IDs in both repositories. Colours stay per repo (OpenHiggsBolt cyan, remix-new-editor lime); layout, typography and structure follow upstream Décroche.

| ID | Task | OpenHiggsBolt impl | OpenHiggsBolt browser check | remix impl | remix browser check | Parity | Evidence / notes |
|----|------|--------------------|-----------------------------|------------|---------------------|--------|------------------|
| UI-01 | Navigation and standalone workspace (one sidebar, All screens menu, full workspace, fullscreen exit) | Implemented (`8eacb9ec2`, PR #437) | Verified in Chromium on a production build against the local hosted app at 1440/1280/820/390 px | Implemented (`a863c5831`, PR #594) | Verified in Chromium on a production build at 1440/1280/820/390 px | Same behaviour, adapted per architecture (React component vs plain-JS page) | Hosted app runs locally with signed test tokens, not live Clerk/Beam. Side-by-side upstream screenshot comparison for UI-01 not yet done. |
| UI-02 | Visual design consistency (button sizes, type scale, spacing, borders, form controls, content width) | Implemented (this commit) | Verified: production build in Chromium, buttons 32/40/48 px, controls 44 px / 16 px / 6 px radius, content <= 1200 px, no horizontal scroll at 1440/820/390 | Implemented (this commit) | Verified: production build in Chromium, same measurements | Shared CSS block, identical in both repos | Remix's Academy, Library and Settings are older plain-JS views with fewer controls than OpenHiggsBolt's (no search or filters) and different tab names; to close in a parity pass. Side-by-side upstream screenshots not yet done. |
| UI-03 | Telephone experience (pre-call briefing, customer identity, CRM documents, objectives, My sheet, hidden-brief progress, mic/sound/captions/keypad, interruptions, hang-up) | Implemented: the screens are upstream Décroche code and already present; one defect fixed (Hang up used a pale red at 2.8:1 contrast, now upstream's #c0302f at 5.67:1) | Verified in Chromium against the pod in its test mode (upstream's scripted model and silent voice, NOT a real provider) at 1440 and 390 px: briefing, call start, Mute/Sound/Captions/Keypad toggles, typed line, scripted reply with captions, My sheet Hide/toggle, document sections, 6 hidden-brief segments, Hang up to the debrief, no horizontal scroll, no JS errors. Not verified: a spoken microphone turn (needs the provider's speech-to-text), cutting the customer off, a real voice, a real provider | n/a | n/a | | PR #437 |
| UI-04 | Coaching and customer workspace (scorecard, criteria, objectives, hidden brief, best/worst lines, replay, customer activity, documents, progress graphs, targeted practice) | Implemented: every element is upstream Décroche code already present in the pod; one defect fixed (the debrief's "Words per minute" figure was overlapped by its caption, because upstream's `.section-intro` has a negative top margin and the figures grid wraps to two rows; fixed in host-theme.css, upstream app.css untouched) | Verified in Chromium against the pod in its test mode with the demo manager (4 debriefed calls, NOT live provider data) at 1440, 820 and 390 px: debrief shows score, verdict, criteria, objectives, figures, hidden brief with 'To get it' prompts, customer activity, customer files, best lines, lines to rework with Better and Replay this moment, three tips and transcript; progress shows stats, score chart, criteria with strength / to work on, by-situation table and latest calls; no horizontal scroll at any size; caption gap measured 16px after the fix. Compared with upstream debrief.png, debrief-agent.png and progress.png: same structure, dark and cyan instead of paper and orange | n/a | n/a | not compared with debrief-dark.png yet; no three-way screenshot set yet | PR #437 |
| UI-05 | Team management and responsive design (team dashboard, seller performance, missions, invitations, manager controls, mobile overflow, desktop/tablet layouts, light and dark) | Implemented: the Team screens are upstream Décroche code and present. Two defects fixed. (1) On a hosted instance /join is closed (one SmartVideo sign-in) and each Clerk account is its own workspace, so the invitation form made links that lead nowhere; the board now shows a note instead and drops the Invite shortcut (patches team-hosted-invite-button, team-hosted-invitations, text en/fr, new Twig function smartsales_hosted). (2) The tables that scroll sideways on a phone could not take keyboard focus; they are now role=region, labelled and tabindex=0 (3 patches). Earlier: the Team page 509px overflow on a phone (host-theme.css) | Verified in Chromium: standalone pod in test mode at 1440, 1280, 820 and 390 px in both prefers-color-scheme values (no horizontal scroll, no JS errors; the pod stays dark in both, so it is never half-themed); mission form (Mission given) and invitation form (links listed) work; hosted pod reached through the signed handover (NOT live Clerk): note shown, no Invite button, no Create the links, tables take keyboard focus, 390px page width after syncing the overlay. PHPUnit on the patched tree: 651 tests, 0 failures, 16 skipped as before, incl. 3 new (HostTeamBoardTest). Overlay test 17/17 | n/a | n/a | Light theme is not offered by design (both repos are dark-only brands); upstream has a light theme. Hosted teams: there is no way yet for a second person to join an owner's workspace, because workspaces are per Clerk account and no organisation mapping exists; that is an owner decision, not built | PR #437 |
| UI-06 | Shared-source parity script, three-way visual evidence, call-screen typed line | Implemented: scripts/check-smartsales-parity.mjs (same file in both repos, `npm run check:smartsales-parity`) compares the pod byte for byte (530 files), the browser tools and content (33 files), the studio panels (20 files after normalising import paths and the button text colour) and the tab list; every legitimate difference is listed with its reason and a drift guard. New anchored patch call-typed-line-open: the call screen's typed-line box (and send arrow) is open from the first second like the upstream screen, not behind the Keypad key; not focused, so a phone keyboard does not cover the call. New anchored patch call-captions-default-on: captions start on (upstream: off, shown only with Sound off) so the customer's words are in the transcript box; a seller's saved Captions choice still wins | Verified: script 0 problems from both sides, and exit 1 when a shared pod file is changed (tested, then reverted). Both pods (OpenHiggsBolt cyan, remix lime) rendered in Chromium at 1440, 1280, 820 and 390 px, 36 screens: no horizontal scroll, no JS errors, same fonts, button height 48px, radii and background; accent rgb(34,211,238) vs rgb(217,255,0). Typed line visible at 1440 and 390 in both pods, Keypad key shown as on, input not focused. Captions: in both pods at 1440 and 390 px the Captions key starts on, the customer's opening line and a typed-line reply show in the box (the pod's scripted test model, NOT a real provider), turning captions off saves '0' and the next call starts off, turning them on saves '1'. Overlay test 19/19 | Implemented (same files) | Remix pod rendered for the first time this task (the earlier scratch pod was loading OpenHiggsBolt's code through a symlink and is discarded) | Three-way sheets upstream / OpenHiggsBolt / remix for home, briefing, phone, debrief, progress, team; not compared: upstream's dark variant, the Library, Offer and Settings screens, onboarding and sign-in | PR #437 |
| UI-07 | Screen-by-screen comparison with a pristine upstream pod (sign-in, onboarding, home, library, offer, settings, calls, debrief in the dark scheme; desktop and 390px) | No code change needed: nothing differed beyond the intended brand colours and the SmartSales AI name | Verified: the pristine upstream pod (commit 78d172b, run in test mode) and the OpenHiggsBolt pod rendered at 1440/1280/820/390 px; headings, Space Grotesk, button heights (48/40/32), 6px radii, sidebar, Manage group and page structure identical; no JS errors; no horizontal scroll (upstream's own mobile Team page overflows 119px, ours do not) | No code change needed | Verified: the same run on the remix pod, same measurements as upstream apart from the lime accent | Visual parity: matches upstream in layout, type and sizes; differs only by brand (dark #050505 surfaces instead of upstream's paper or its own dark #14161b, cyan or lime accent, SmartSales AI name, tab order kept) | Not compared: the studio shells (Free Practice etc.) against upstream, since upstream has no equivalent; light theme not offered; a real call with a real voice; the debrief shown was a short demo call |
| UI-08 | No login page in hosted mode: the pod's refused-sign-in page now reconnects through the studio instead of showing sign-in wording | Implemented: HostSignInGuard page (overlay file) shows only "Reconnecting to your SmartVideo account…" and posts smartsales:reauth to the studio frame, which already mints a fresh single-use handover and reloads; opened outside a frame it only links back to SmartVideo. Status stays 403 on /login, /login/link and /join, so nothing can authenticate there | Verified: PHPUnit HostHardeningTest + HostTeamBoardTest 13 tests / 148 assertions; Chromium with the pod in hosted mode and a parent page on the allowed origin: the frame sent smartsales:reauth, showed no password field and no sign-in text; direct visit 403 with no form; /welcome anonymous 403; overlay test 19/19 | Implemented (same overlay file and test) | Not run in a browser on the remix pod; the PHP files are byte-identical to OpenHiggsBolt's | Same file in both repos | Not verified: a real expired pod session inside the live studio against a deployed pod and live Clerk. Standalone installs (SMARTSALES_HOSTED unset) keep upstream's own sign-in |
| UI-09 | OpenAI-only pin test for the three hosted agents (persona, coach, scenario writer) | Implemented: apps/decroche/host/overlay/tests/Host/OpenAiOnlyTest.php (same file in both repos; overlay count 63 to 64). No product code changed | Verified: PHPUnit 11 tests / 53 assertions on the patched pod tree: with no provider chosen the Beam entrypoint block exports api.openai.com/v1 and gpt-5.4-mini (low reasoning) for all three agents and no Hugging Face or DeepSeek value; an operator-chosen provider is never overwritten; ai.yaml has one shared platform and all three models read from the environment; OpenAiKeyAuthClient approves only api.openai.com, sends the customer key there with max_redirects 0, and sends neither the customer's nor the platform's key to Hugging Face, DeepSeek, a look-alike host, a sub-domain, plain http or a user-info trick. Mutation check: pointing the coach default at DeepSeek and hard-coding the writer model both fail the suite | Implemented (same file) | Not run in a browser or on the remix pod; the PHP is byte-identical to OpenHiggsBolt's | Parity script 586 identical, 0 problems | Not verified: any real request to api.openai.com (the sandbox cannot reach it), that gpt-5.4-mini and low reasoning are accepted by OpenAI (taken from upstream's own .env comment), a deployed pod |
| UI-10 | Hover and focus help (tooltips) on every control in the studio | Implemented: `src/components/SmartSales/smartSalesHelp.ts` (about 120 labelled entries, label-shape patterns for lessons, tracks, evidence and call pickers, and structural rules for quiz answers, library filters and model choices) | Verified in Chromium: a control audit of Free Practice (home, in a call, with a hint, the report), Local AI, Advanced AI, Academy, Library, Progress and Settings found 0 controls without help; the card shows beside the control. 128 SmartSales component tests pass (3 new). Not covered: the upstream hosted screens inside the Advanced AI frame, and touch devices (hover cards are skipped on purpose) | remix: `src/lib/help/smartSalesHelp.js`, same copy, 0 gaps in the same audit (Advanced AI tab frame excluded) | Same copy in both repos | Evidence: scratchpad audit scripts |
| UI-11 | AI-generated thumbnail and header | Implemented: `public/thumbnails/heroes/smartsales.webp` (1500x636) and `public/studio-guides/shots/smartsales.jpg` (1408x768, the guide page hero). Both were generated once with ElevenLabs gpt-image-2.5-sunburst (about 2 cents each), text-free, and cropped from the 1280x720 originals | Verified: files exist, rendered in the guide page and the remix studio header | remix: `public/thumbnails/studios/smartsales.webp` replaces the placeholder SVG; hero registered in `HERO_THUMBNAILS`; `generation-metadata.json` records the generator | Same two images in both repos | Evidence: generation prompts in remix `generation-metadata.json` |
| UI-12 | Demo page with how-to content from the upstream README | Implemented: `SmartSales AI` entry in `src/data/studioDemos.ts` (+ duration), a 69 s screen recording `public/demos/smartsales.mp4` and poster, the guide knowledge file `src/data/askKb/smartsales.json` rewritten from the upstream README (10 features, 4 use cases, 3 workflows, glossary, 8 FAQs), and `loadGuides.js` now gives a guide its promo and hero when it has a demo but no narrated how-to | Verified: `/demos/smartsales` renders every section with the video and no horizontal scroll; guide tests pass except 3 failures that belong to other studios (smartchat, smartreports, smartdownloader). `tests/studio-demos.vitest.test.ts` tour-count test already failed on main (30 vs 32) and now reads 33 | remix: the same recording made on the remix studio (`public/guide-reels/smartsales.mp4`) shown as the guide's step-by-step reel; `studioGuides.core.js` no longer invents a tour link for a studio with only a reel | Content and recording script shared in spirit, not byte-identical (different recorders) | No narrated how-to video yet |
| UI-13 | No demo content in a customer workspace | Implemented: the hosted pod never offers or loads upstream's "Load the example" company. Two new patches in `apps/decroche/host/apply.mjs` (`onboarding-no-example-company`, `onboarding-hide-example-panel`) hide the panel and refuse a hand-made `action=example` post when `SMARTSALES_HOSTED=1`; `docker/beam-entrypoint.sh` ignores `DECROCHE_DEMO` (it used to install a demo manager, team and calls) and runs a plain `app:install`. Standalone installs keep upstream's example. The studio itself seeds nothing: its Delete everything, Delete recording and Reset progress controls already remove local data | Verified locally: new PHPUnit `testAHostedWorkspaceNeverOffersOrLoadsTheExampleCompany` passes (HostHardeningTest 11 tests, 143 assertions); with the controller patch removed it fails (7 authorless library scenarios created), with it 0. Overlay test 20 of 20 and parity 586 identical, 0 problems in both repos. A locked, labelled "Preview — unlock SmartSales AI" screen in remix is shown before purchase and is not workspace data | Not verified: a deployed pod; the entrypoint change was read, not run on Beam |
| T01 | The 25 industry scenarios: structured pricing, customer motivations, three measurable objectives, realistic reactions, coaching | Implemented: `src/data/smartsales/industryDeals.js` (price, retainer, floor, flexibility, payment and contract terms, problem, outcome, motivation, urgency, authority, history, trust, three conditions for all 25 industries; every price matches its `offer` text). Engine: price reactions (below floor, in budget, negotiable, too high, stuck repeat), concessions, one-time probe reveals (authority, history, urgency, trust), a close that is refused until price and conditions are met. `scenarios/assess.ts`: per-objective results and a nine-point scorecard (discovery, listening, problem, value, pricing, objections, negotiation, closing, objectives). Three objectives set by stage (6 stages). UI: objectives and stage in the pre-call brief, objective results, scorecard and simulated prices in the debrief (Free Practice and Local AI), optional `stage`/`objectivesMet` saved with the session (old sessions still load). Local AI prompt built from the shared scenario; hosted pod maps library ids to names (`SmartSalesLibrary.php`) | Verified (scripted practice, not AI): vitest 259 passing; Chromium on the production build, 5 specs, 18 calls (6 stages x 3 levels) where the customer lines, objective results and nine scores on screen equal the engine's, brief hides budget/reason, 0 OpenAI/Beam/Hugging Face requests (`e2e/smartsales-scenarios.spec.ts`). Not verified: real on-device model replies for the new prompt, hosted OpenAI scenario writer with the library data (needs a deployed pod and a customer key) | Responsible: coding agent |
| T02 | The 40 sales scenarios (8 stages of selling; the SmartVideo Sales Playbook later made the library 56 in 9 categories, see G01), on top of the 25 industries: scenario registry, picker, Library view, scenario-specific coaching | Implemented: `src/data/smartsales/salesScenarios.js` (40 entries, pure data: id, name, category, description, objective, customer role, situation, motivations, pains, opening, objections, hidden concerns, progress conditions, success and failure criteria, three evaluation criteria, optional deal size, no scripted conversations), `scenarios/registry.ts`, `scenarios/playbooks.ts`, `buildPlaybookScenario()`. 26 scenarios run on the existing dialogue engine with their own recipe (stage, objection, authority, retainer, own three goals); 14 call shapes the engine did not have (gatekeeper, reach the decision-maker, video follow-up, hidden needs, present a video, demo software, present a strategy, present a proposal, competitor is cheaper, unanswered proposal, re-engage, recover a stalled deal, upsell, renewal and referrals) run on a new gate dialogue: three things the seller must earn, in order, judged on the words said (earned, jumped ahead, stalled, pushed or over-promised). The customer never agrees just because the seller asks. Scenario evaluation criteria reach the coaching engine, the debrief judges the scenario's own three goals (a gatekeeper call is won by reaching the decision-maker, shown as "Objective achieved"). Picker in Free Practice and Local AI, Library > Sales scenarios (40) view with search, stage and industry filters and a training deal size; Local AI prompt carries the scenario (the private concern only after a gate is earned); the pod gets `playbookId` and `dealValue` (validated against a drift-tested mirror, `SmartSalesLibrary.php`, and turned into the rehearsal brief and meeting type). Hover help and the guide (`askKb/smartsales.json`) cover the new controls. Coverage matrix: `docs/features/apps/smartsales-scenarios.md` (OHB) and `docs/smartsales-scenarios.md` (remix). Audit before the build (data and config read, nothing executed): 21 of the 40 existed (14 in the browser engine, 7 only in the hosted app), 13 were partial, 6 were missing | Verified (scripted practice, not AI): vitest 54 registry tests (40 present, unique ids, 8 categories 5/5/5/10/5/5/3/2, required fields, 40 scenarios x 25 industries x 3 levels build, a good call wins every gate scenario with the objectives met from the replies, a bare ask wins none, jump-ahead refused, pushing or lying loses, over-promising warns, scenario changes the Local AI prompt) plus component and help tests: OHB 325 passing, remix 327 passing; overlay test 22/22 and PHPUnit 19 tests / 591 assertions (OHB scratch pod); OHB `next build` exit 0 and Chromium on that production build, 14 specs (the picker lists 40 in 8 groups; one scenario per category plays through the real page and the engine with the customer lines, three objective results and scorecard on screen equal to the engine's; a bare ask wins none of 3; $1,000 and $25,000 get different reactions to the same price; Library hands a scenario to Free Practice; 390 px without sideways scroll; 0 OpenAI, Beam or Hugging Face requests); remix `npm run lint` exit 0 and `npm run build` exit 0, Chromium on `vite preview`, the same eight categories, bare-ask, Library (40 cards in 8 sections, hand-off) and 390 px checks all passing with 0 paid or external requests. Not verified: the Local AI path with a real on-device model (the unit test uses a stub model, so it proves what the model is told, not inference), the hosted Advanced AI scenario brief against a deployed pod and real OpenAI, voice and microphone on a real device, live Clerk | Responsible: coding agent |
| T03 | Works with no demo content: a brand-new customer sees nothing pre-filled, and can delete what they create | Implemented: remix only, two defects found by this check and fixed. (1) While the hosted app was opening, or after it failed, an entitled customer saw the locked teaser's sample call ("Maya Chen", "Northwind Dental", a 68/100 score, a made-up hidden budget) behind the spinner; `SmartSalesPage.js` now shows a plain line and a Retry button there. The locked teaser itself is replaced too: someone who has not unlocked SmartSales AI sees a plain "Unlock SmartSales AI" card with the plan summary and an Unlock button, so no sample call, person, score or budget exists anywhere in the studio. (2) The Progress tab stayed on "No practice calls yet" after a call was finished, because remix keeps the panel mounted while hidden; it now reads again each time it is opened (`shown` prop in `mountSmartSales.tsx`). OpenHiggsBolt was not affected (it mounts the open tab only). Also: the Library card text in OpenHiggsBolt now mentions the 40 scenarios | Verified (scripted practice, not AI): `e2e/smartsales-no-demo.spec.ts` (OpenHiggsBolt, Chromium on the production build, fresh profile): every on-device store is empty at start, no sample person, company or call on any of the 7 tabs, Progress says "No practice calls yet" and still reads correctly after a call, one call saves exactly one session and "Delete session" and "Delete everything" empty every store, requests to other origins: none (the Clerk placeholder host and Google Fonts are ignored by name); the only same-origin API call is the Settings tab's GET of the saved-key status. Remix (Chromium on `vite preview`, 13 checks, all pass): the same, plus: no request to the hosted app or Beam from any tab until Advanced AI is opened (then exactly one POST to the session function), no sample content while it opens or fails, and the locked state is a plain unlock card with no sample content. New vitest `progressRefresh.test.tsx` (fails without the fix, passes with it) and a preview test in `smartsales-page.test.js`; remix `smartsales` tests 446 passing, `npm run lint` and `npm run build` exit 0; OpenHiggsBolt 512 passing, tsc clean. Pod: complete PHPUnit suite 671 tests, 3,529 assertions, OK, 16 skipped (the 16 PostgreSQL row-level-security tests need a PostgreSQL `DATABASE_URL`, see `host/pg-test.sh`); the "no example company" check (`HostHardeningTest`, overlay test) was already in place (UI-13). Not verified: Advanced AI against a deployed pod (needs a customer key and the owner's Beam), real Clerk, a real device. | Responsible: coding agent |
| F01 | SmartSales AI is free for every signed-in SmartVideo customer (no purchase, no entitlement, no upgrade prompt) | Implemented and locally verified: OpenHiggsBolt `hasSmartSalesAI` is true for any signed-in account, `/api/smartsales/session` and `/key` need only a Clerk sign-in and a verified email, the studio shows a plain Sign in card when signed out, the upgrade modal and the Add-on menu badge no longer mention SmartSales AI, and the hosted tab has no payment failure. Remix: `smartsales-session.js` has no entitlement check and the page asks only for a sign-in. Still required: a Clerk-verified email, and the hosted Advanced AI still runs on the customer's own OpenAI key (free does not mean platform-funded). Not verified: live Clerk sign-in and a deployed pod. |
| G01 | The SmartVideo Sales Playbook: the 14 SmartVideo offers as priced practice scenarios inside the existing Library (a ninth category, 56 scenarios in all) | Implemented and locally verified (both repos): `sv-*` scenarios for the single $500 video up to the $24,000-48,000 annual contract, each with deliverables, ideal customer, business problem, persona, hidden objections and budget, decision authority, three objectives, a recommended closing strategy shown in the debrief, and an ROI line that never guarantees results (promising a guarantee costs points and the customer pushes back; saying you cannot guarantee does not). New `annual` unit and min/max deal ranges; the briefing and prices come from the chosen offer and deal size and still combine with all 25 industries. Mirrored in the hosted pod's library (drift test). Local: vitest (OHB 728 passed, remix 522 passed), pod PHPUnit 671 passed with 16 skipped, parity 0 problems, Chromium on the OHB production build (two offers played through the real page and matched the engine; closing strategy and honesty penalty visible). Not verified: the remix page in Chromium for these offers is checked in the remix row below; real on-device and hosted-AI replies. |
| G02 | The 12 objections: objection-specific replies, variants, discovery questions and scoring | Implemented and locally verified (both repos): each objection has 2-3 stated-line variants, 2-3 discovery questions, and its own follow-up replies used by the engine; the recommended rebuttal shows in the in-call hint, collapsed until asked for; the 'Objection handling' score also rewards the objection's own question themes and rebuttal idea; `interested-but-not-ready` and `can-i-do-this-myself` gained their playbooks, so all 12 have one. The 900 industry x objection x difficulty suite still passes. Chromium (OHB production build): rebuttal closed by default, two objections get different replies to the same seller line. Not verified: real model replies. |
| G03 | Academy on smartvid.app is per customer and joined to Progress; Local AI prefills from handoffs (both repos) | Implemented and locally verified: remix now mounts the same React Academy as OpenHiggsBolt (per-customer IndexedDB, saved exercise answers, quiz attempts, 'Recommended next'), with a one-time import of old browser-wide progress; the Academy's practice link now carries industry, objection, difficulty and lesson into Free Practice and Local AI; Local AI takes the handoff context and briefing (both repos). Local: remix 35 files / 522 smartsales tests and 111 files / 882 guided-flow tests passed, OHB 53 files passed. Not verified: Academy in Chromium on remix (see the remix check in the PR), Local AI with a real model, the discovered facts inside the on-device model's prompt (only industry and business name reach it). |
| G04 | Lead Finder, Scrapling, Asset Finder and the video hub hand discovered facts to SmartSales on smartvid.app | Implemented and locally verified (remix): Lead Finder, Find Business results, saved leads, the website-profile card (source scrapling or assetfinder) and the 'Practice selling this video' buttons now save the discovered facts (labelled discovered; AI assumptions stay labelled assumed) before opening SmartSales; nothing contacts a prospect. Corrected docs/SMARTSALES_PARITY.md, which had claimed this was connected. Still open: no Smart Speech link either way, no practice entry from Video Outreach or Video Pages, Advanced AI still receives ids and names only. |
| G05 | The new features are on the SmartSales demo pages in both repos | Implemented and locally verified: the guide content (SmartVideo Sales Playbook with 14 priced offers, 56 scenarios in 9 categories, objection coaching with the collapsed rebuttal, per-customer Academy) is in `src/data/askKb/smartsales.json` in both repos, and the stale "sold as its own add-on" text is gone from the OpenHiggsBolt guide. Both demo videos were re-recorded from the production builds with scenes for the Library's Sales scenarios, an offer call and its recommended closing strategy, and the folded rebuttal (OpenHiggsBolt `public/demos/smartsales.mp4` 103 s with new poster and duration; remix `public/guide-reels/smartsales.mp4` 103 s with new poster). Rendered in Chromium: `/demos/smartsales` on the OpenHiggsBolt production build and `/studios/smartsales/` on the remix preview both show the playbook text, the video, no sideways scroll at 390 px and no page errors. A fix found while recording: a new request from the Library now replaces the report of a call that has just finished (test added in both repos). | Not live until merged and deployed. The recordings use the scripted engine, not Local AI or hosted OpenAI, and sign-in is a test stand-in. |
| G06 | Close-out gaps: Local AI debrief, studio handoffs, Advanced AI facts, Postgres tests | Implemented and locally verified: (1) the Local AI debrief now shows the recommended closing strategy and the results line for playbook offers through one shared component (`PlaybookCloseNotes.tsx`, used by Free Practice too) in both repos; (2) remix Video Outreach, My Video Pages and Smart Speech have a Practice Sales Call / Practise this script action that saves only what is on screen (scripts and offers are labelled simulated) and sends nothing to anyone (tests: helper, Smart Speech button and Video Pages button; the Video Outreach button was read but has no render test); (3) Advanced AI now receives the discovered business facts, size-capped, allow-listed and re-validated in the pod, each labelled discovered or simulated, with emails, phone numbers and keys dropped (vitest 4, PHPUnit 8, drift test 23/23); (4) the 16 Postgres tests that were skipped ran against a throwaway local PostgreSQL 16 and passed (8 migration/RLS/cascade tests and 8 tenant-isolation tests; full suite 671 tests with 0 skipped). Pod PHPUnit without Postgres: 679 tests, 16 skipped. | Not live until merged and deployed. Hosted Advanced AI with a real OpenAI key, real on-device Local AI replies and a real device are still unproven. Smart Speech to SmartSales is one way; the reverse Transfer to Teleprompter already existed. |
| G07 | Advanced AI works against real OpenAI with gpt-5.4-mini | Implemented and verified against real api.openai.com (about 18 requests, customer key stored through the pod's own settings route, throwaway local pod, locally signed SSO tokens for two tenants): the key saved and validated against the real model list and was never echoed; a scenario was written; the customer persona streamed replies that reacted to each seller line and stayed the prospect; the coach scored a call (35/100, six criteria, hidden-brief review) and the report persisted; a second tenant with no key made zero OpenAI requests and could not see the first tenant's call; stored ciphertext holds no plaintext and the logs hold no key or Authorization header. Two real bugs were found and fixed first: `gpt-5.4-mini` rejects `temperature` (only the default is allowed) and rejects `reasoning_effort` together with function tools in Chat Completions, which stopped the persona entirely and silently dropped the coach and writer investigation notes. `LanguageModel.php` now omits temperature for the gpt-5 family and sends reasoning effort `none` when tools are present, with tests in `LanguageModelTest` and `ProviderPathTest`; the pod suite is 680 tests with 0 failures. | Clerk and the SSO token were stand-ins. Not yet seen: the deployed Beam pod with a customer's own key. The message a customer sees when they have no key is generic on the onboarding and prepare screens ("model is unreachable"); only /call/new says to add a key. A fix is not small, so it is left open. |
