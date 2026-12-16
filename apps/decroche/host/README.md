# SmartSales AI host layer (apps/decroche/host)

What turns the vendored Décroche app — a **single-company** Symfony application — into one deployment that serves many
unrelated SmartVideo customers, each signing in with their existing SmartVideo account.

Upstream files are **not edited in git**. `apply.mjs` copies `overlay/` over a build copy and makes thirty-four anchored
insertions into upstream files; a changed anchor fails the build instead of producing a half-patched app. The Dockerfile
does this in its `host` stage, so the running image always contains the patched tree.

```bash
node host/apply.mjs           # what would change (changes nothing)
node host/apply.mjs --apply   # apply to this tree
node host/apply.mjs --check   # fail unless fully applied
node host/apply.mjs --list    # every overlay file and patch, with why
node --test host/apply.test.mjs
```

## What it adds

| Piece | File | Why |
|---|---|---|
| Tenant | `src/Host/Tenant.php`, `TenantRepository.php` | One row per Clerk identity (`externalId`); owns one company |
| Current tenant | `src/Host/TenantContext.php` | Set per request from the signed-in member, cleared on terminate (FrankenPHP workers reuse processes) |
| Sign-in | `src/Host/SsoToken.php`, `HostSsoController.php` | Verifies the 60-second token from `netlify/functions/smartsales-session.js` (HMAC, aud, iss, exp with a 30 s clock-skew tolerance on the PHP side only, iat, single-use `jti`), provisions the workspace, signs the member in, redirects home |
| Provisioning | `src/Host/TenantProvisioner.php` | Find-or-create tenant + company + manager. Idempotent; refuses an email already owned by another tenant |
| Tenancy enforcement (company) | patch to `CompanyRepository::get()` | The single chokepoint every page uses; with a tenant it returns that tenant's company, and the per-request id cache is skipped |
| Tenancy enforcement (lists) | patches to `MemberRepository::team()`, `CallRepository::all()`, `ScenarioRepository::library()/allLibrary()`, `MissionRepository::all()/forMember()`, `InvitationRepository::pending()/findPendingByEmail()`, `Scenario::visibleTo()/editableBy()`, `CallVoter`, `MissionType`, `Mcp\TeamTools` | Upstream has one company per instance, so its list queries read the whole table. Each now filters on the current tenant; with no tenant in context (CLI, a legacy install) the upstream query is left exactly as it was |
| Tenancy enforcement (by id) | patch to `TeamController` | Every action that takes an id (`member`, `role`, `password`, invitation `withdraw`, mission `remove`) 404s when the row belongs to another tenant. Scenarios and calls resolved by id are already behind `ScenarioVoter`/`CallVoter`, which now compare tenants too |
| Session | patch to `Member::__serialize()` | The session never carries the tenant (native lazy objects can hold a half-initialised association). `HostRequestListener` reloads the member by id, and so the tenant, on the next request |
| BYOK | `src/Host/TenantApiKey.php`, `TenantApiKeyStore.php`, `HostKeyController.php` (+ `src/Ai/*` in the app proper) | Customer key encrypted at rest with **AES-256-GCM** (`App\Ai\OpenAiKeyCrypto`, shared with the standalone instance key; rows from the first release's libsodium secretbox still read and are converted by `app:openai-key:rotate`), validated against the provider, masked on display (`••••` + last four), never returned. `TenantApiKeyStore` implements `App\Ai\TenantCredentialProvider`: while a tenant is in context, `OpenAiKeyResolver` asks it, and only it, for the key. The ONE decorator on `ai.http_client` (`App\Ai\OpenAiKeyAuthClient`) attaches it, only to https hosts of `AI_BASE_URL` + `AI_ALLOWED_CREDENTIAL_HOSTS`, with `max_redirects = 0`. No global env mutation, no cross-tenant sharing, no fallback to another tenant's, the instance's or (in `byok`) the platform's key; no key → `ModelException` before the network |
| Locale | `src/Host/HostLocaleListener.php` | Upstream's `LocaleListener` is moved after the firewall (it needs the tenant's company); this hands the resulting locale to the translator, which the framework had already set |
| Logout | `HostSsoController::logout()` | `POST /api/host/logout` ends the session, the remember-me cookie and the tenant; same-origin only |
| Framing | `src/Host/HostRequestListener.php` | `Content-Security-Policy: frame-ancestors` limited to the SmartVideo origins, `X-Frame-Options` dropped |
| Health | `src/Host/HealthController.php` | `GET /health` for Beam |
| Coaching dashboard | `src/Host/TrainingSummaryController.php`, `TrainingSummary.php` | `GET /api/host/training-summary`: the signed-in member's finished calls (totals, trend, per-criterion averages, recent calls) for the studio's Progress tab. Tenant-scoped through `CompanyRepository::get()`; CORS only for the origins allowed to frame the app |
| Practice deep links | `src/Host/HostPracticeContext.php`, `HostPracticeController.php`, patches to `HostSsoController` and `LibraryController::prepare` | The studio appends `source`, `businessId`, `businessName`, `videoId`, `industryId`, `objectionId`, `difficulty`, `lessonId` (and `scenarioId`) to the sign-in link. The exchange validates them, keeps the typed, length-capped context in the session (`smartsales_practice`), and redirects `GET /api/host/practice/start`, which consumes it once: an existing scenario id is replayed, a specific context is written into a rehearsal by the upstream `ScenarioWriter::prepare()` (tenant- and quota-scoped) and lands on its briefing, a thin context only prefills `/prepare` (`smartsales_practice_form`). Any failure redirects `/` |
| Hosted lock | patch to `OnboardingController::account()` | With `SMARTSALES_HOSTED=1`, no public form can create the first manager |
| Schema | `overlay/migrations/Version20261214120000.php`, `Version20261214130000.php` | `tenant`, `tenant_api_key`, `tenant_id` on company/member/invitation, with a legacy backfill and a real `down()` |

Endpoints (all under `^/api/host` are `PUBLIC_ACCESS` at the firewall and authenticate themselves):

| Endpoint | Auth | Answer |
|---|---|---|
| `GET\|POST /api/host/sso/exchange?token=…` | the signed 60 s, single-use token (aud `smartsalesai`) | 302 to `/` or the practice route, with the session cookie; any refusal is a plain `403` that never echoes the token |
| `GET /api/host/reauth` | none | tiny HTML page that `postMessage`s `smartsales:reauth` to the framing studio, which then mints a fresh link |
| `POST /api/host/logout` | the session cookie; `Origin` must equal the app's origin (or `Sec-Fetch-Site: same-origin`) | `200 {"signedIn":false}`, `Cache-Control: no-store`; invalidates the session and clears remember-me. Cross-origin or origin-less → `403`; idempotent |
| `GET /api/host/key` | session, or `Authorization: Bearer <key token>` (aud `smartsales-key`, reusable until its 5 min expiry) | `{configured, supported, mask, status, provider, checkedAt}`; never the key; `no-store` |
| `PUT\|POST /api/host/key` | same, plus `Content-Type: application/json` and a same-origin `Origin` (cookie auth only) | validates the key against `AI_BASE_URL/models`, stores it encrypted; `422 key_rejected`, `400 key_malformed`, `503 byok_not_configured` |
| `DELETE /api/host/key` | same | removes this tenant's key only |
| `GET /api/host/training-summary` | session; CORS only for the framing origins | the coaching dashboard's aggregates |
| `GET /api/host/practice/start` | the session the exchange just created | consumes the practice context once |
| `GET /health` | none | `200 {"status":"ok"}` or `503` when the database is down |

Without a session every JSON endpoint answers `401 {"error":"not_signed_in"}` (never a redirect), and every HTML page redirects to `/login`.
**Access revocation:** this backend cannot know a customer's entitlement; it trusts a signed token. The minting side (the Netlify
session function named in `SsoToken`, outside `apps/decroche`; it was not present in the tree this was written against, so verify it)
must check the `smartsalesai` entitlement and a verified email every time it mints a sign-in link or key token. Tokens live 60 s
(key tokens 5 min), so a revoked customer cannot enter again within a minute; a session already open ends when the studio calls
`POST /api/host/logout` (on sign-out or a failed entitlement check) or when the Symfony session expires.
The backend has no direct customer-facing login: `/login` exists but hosted members hold a random password nobody knows. The whole `^/api/host` prefix is `PUBLIC_ACCESS` at the firewall on purpose: each controller
answers its own JSON 401, so an expired session reaches the dashboard's `fetch` as a 401 instead of a 302 to the HTML login
page it cannot follow. The key endpoints require a session, a JSON body and a same-origin `Origin` header; the training
summary requires a session, and answers with CORS headers (credentials allowed) only for the origins in
`SMARTSALES_FRAME_ANCESTORS`, because the studio fetches it from the parent origin. That fetch also relies on the pod's
session cookie being sent: the studio and the pod share the `smartvid.app` site, so the default `SameSite=Lax` cookie is
included. Serving the studio from a different registrable domain would require `cookie_samesite: none` over HTTPS.
The practice route requires the session the exchange just created; it is in `OnboardingGuard::ALWAYS_OPEN` because the
handshake redirects to it before the workspace is onboarded, and it refuses to write anything (redirect `/`) when onboarding
or the member's profile is not finished. The studio must request a **fresh** sign-in link for each practice click: the token
is single-use, so reloading the link the iframe already redeemed would be refused as a replay.

## Environment

| Variable | Needed | Meaning |
|---|---|---|
| `SMARTSALES_SSO_SECRET` | yes (hosted) | 32+ chars, the same value as the Netlify function's. Without it the handshake refuses everything |
| `SMARTSALES_HOSTED` | yes in production | `1` disables public manager registration and makes an untrusted invitation unusable. `docker/beam-entrypoint.sh` exports a default of `1`, because `getenv()` in PHP only sees exported variables |
| `SMARTSALES_FRAME_ANCESTORS` | optional | space-separated origins allowed to frame the app (default `https://smartvid.app https://www.smartvid.app`) |
| `DEFAULT_URI` | yes in production | absolute base for links generated outside a request (invitation links, MCP call links); `https://smartsales.smartvid.app` |
| `MCP_ALLOWED_HOSTS` | yes in production | comma-separated MCP host allow-list; must name the public host, because a blank value becomes an empty list (`%env(csv:…)`) |
| `AI_PROVIDER_MODE` | yes | `byok` (default: each customer's own key, `AI_API_KEY` is never used), `platform` (the customer's key if they have one, else `AI_API_KEY`) or `disabled` (nothing is sent). Anything else = `disabled`. `docker/beam-entrypoint.sh` exports `byok` and refuses to boot `platform` without `AI_API_KEY` |
| `SMARTSALES_OPENAI_KEY_ENCRYPTION_KEY` | for BYOK | base64 of 32 random bytes (`openssl rand -base64 32`); falls back to `OPENAI_ENCRYPTION_KEY`. Without it no key can be saved and AI stays off |
| `OPENAI_ENCRYPTION_KEY_PREVIOUS` | during rotation | comma-separated old keys, decrypt only. Rotate: set the new primary key, move the old to `PREVIOUS`, run `php bin/console app:openai-key:rotate` (`--dry-run` first), then empty `PREVIOUS` |
| `AI_ALLOWED_CREDENTIAL_HOSTS` | optional | comma-separated extra hosts (besides `AI_BASE_URL`'s) that may receive a customer's key; https only; default none |
| `AI_API_KEY` (only for `platform`), `AI_BASE_URL`, `AI_*_MODEL`, `AI_*_REASONING` | `AI_BASE_URL` and the models yes | the platform provider (see `env.example`) |
| `SOURCE_URL` | before public launch | the published corresponding source (AGPL) |

## Tenancy: what is enforced, and what is not

- **Enforced on the backend:** every page reads the company through `CompanyRepository::get()`, which is tenant-scoped. Members, scenarios, calls, debriefs, missions and invitations all reference the tenant, and the list queries that used to read the whole table (`MemberRepository::team()`, `CallRepository::all()`, `ScenarioRepository::library()/allLibrary()`, `MissionRepository::all()/forMember()`, `InvitationRepository::pending()/findPendingByEmail()`, the mission assignee list, the MCP team lookup) now filter on the current tenant (`TenantContext::current()`, or the member's own tenant in `MissionRepository::forMember()`). `Scenario::visibleTo()/editableBy()` and `CallVoter` refuse a scenario or call from another tenant, and every `TeamController` action that resolves a row by id 404s when the row belongs to another tenant. `TeamManager::create()/invite()/accept()` attach the tenant, so an invited seller never lands in the legacy "first company" branch; on a hosted instance an invitation with no tenant is refused.
- **Sessions:** `Member::__serialize()` leaves the tenant out of the session payload, because Doctrine's native lazy objects can hold a half-initialised association. `HostRequestListener` reloads the member by id (normally an identity-map hit) and takes the tenant from that copy.
- **Still to check:** a new upstream query that reads a table directly (rather than through the scoped methods above) is a tenant-isolation review item. `MemberRepository::hasAny()` stays global (it gates first-run onboarding, where there is no tenant yet) and `findOneByEmail()` stays global on purpose (it is the authentication lookup, and `TenantProvisioner` uses it to refuse an email already owned by another tenant). A mission with neither an assignee nor a surviving creator carries no tenant to compare, so `TeamController::removeMission` cannot attribute it; that only happens when both members were deleted.
- **Email uniqueness** is global upstream (`member.email` unique). Two workspaces cannot share one address; the second sign-in is refused rather than merged. Fine for one-person-per-purchase; revisit for teams that resell.
- **PostgreSQL** is not supported by the upstream migrations (SQLite DDL). See `docs/SMARTSALES_AI_DEPLOYMENT.md` §8.

## Testing

- `node --test host/apply.test.mjs` — anchors, idempotency, fail-closed behaviour, and the landing of the tenant/serialization/
  security patches. Runs without PHP.
- PHP tests of the overlay live in `overlay/tests/Host/` and run on the PATCHED tree (the build copy), together with the whole
  upstream suite. Never patch the checked-in tree to run them; use a scratch copy:

  ```bash
  cp -r apps/decroche /tmp/dec-build && rm -rf /tmp/dec-build/var && node host/apply.mjs --apply --target /tmp/dec-build
  cd /tmp/dec-build && APP_ENV=test vendor/bin/phpunit      # vendor/ is needed in the copy (the Docker build installs it)
  ```
  `tests/Host/TenantIsolationTest.php` (two unrelated customers), `TenantByokTest.php` (two tenants, two keys, rotation, legacy
  rows), `HostHardeningTest.php` (hosted lock, no session → 401/redirect, single-use sign-in, key endpoints, logout),
  `SsoTokenTest.php`, `InvitationTenantTest.php`, `MigrationTenantTest.php`, `TrainingSummaryTest.php`.
- `tests/Unit/Ai/*`, `tests/Functional/OpenAiKeySettingsTest.php`, `ProviderBootTest.php` (in the app proper) run on both trees.
- Evidence of what was run and its output: `docs/SMARTSALES_VERIFICATION.md`.
