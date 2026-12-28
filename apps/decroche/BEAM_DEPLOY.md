# Deploying Décroche on Beam Cloud

This directory is a **vendored copy** of the upstream Décroche web app:

- Upstream: <https://github.com/mbetixio/decroche>
- Version: commit `78d172b1e50d71d16f8e23b9a91592b6baee9bed` (2026-11-17)
- License: AGPL-3.0-or-later (see `LICENSE`) — see "Licence" below.

The upstream source is copied **byte-for-byte**, then **one presentational
change** was applied on top: the house colour scheme (see "Reskin"). No PHP,
Twig, JavaScript or feature code was modified — every feature of the upstream
repo is ported as-is.

## Reskin (house colour scheme)

Only the design *tokens* changed; every screen, light and dark, now renders in
the shared palette (electric cyan `#22d3ee` on the `#050505` / `#0a0a0a` /
`#141414` near-black surfaces, zinc light theme) instead of upstream's orange:

- `assets/styles/app.css` — the token blocks (`--brand`, `--action`,
  `--action-hover`, `--brand-text`, the surfaces/ink, the paper sheet) and the
  two white-on-accent labels switched to a dark ink for contrast on cyan.
- `docs/index.html` — the standalone landing page (`--brand`, `--action`,
  surfaces, the `--night` panel, the two `.btn.primary` / `.msg .link` labels).
- `public/brand/logo.svg`, `docs/brand/logo.svg` — the accent stroke → cyan.
- `templates/base.html.twig` — the two `theme-color` metas.
- `public/site.webmanifest` — `theme_color`.

Not recoloured (skipped): the raster brand PNGs
(`favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`,
`og-image.png`) still carry the upstream orange, because they are binaries;
regenerate them from `public/brand/logo.svg` if an orange mark must not remain.

## Required environment

Décroche boots without any model key: the container no longer exits when
`AI_API_KEY` is empty. Provider mode is controlled by `AI_PROVIDER_MODE`:

- **byok (default):** the customer supplies their own OpenAI key in Settings
  (**/settings/ai-key**). `AI_API_KEY` is never used as a fallback, so missing
  customer credentials disable AI actions instead of creating platform costs.
  Set `AI_API_KEY=` (empty) and `AI_PROVIDER_MODE=byok`.
- **platform:** the server-side provider key is required. Set
  `AI_API_KEY=<your-token>` and `AI_PROVIDER_MODE=platform`.
- **disabled:** no provider requests at all. Set `AI_PROVIDER_MODE=disabled`;
  free browser features still work.

Use a Hugging Face token (`hf_…`, "Make calls to Inference Providers" ticked)
or any OpenAI-compatible provider key (then also set `AI_BASE_URL` and the
three model vars). See the upstream README's *Configuration* section.

`OPENAI_ENCRYPTION_KEY` is **base64 of 32 bytes** and encrypts the OpenAI key
that a manager saves in Settings (AES-256-GCM). It is required to save a key
there; generate one with:

```bash
php -r 'echo base64_encode(random_bytes(32)), "\n";'
```

Back it up with the instance's other secrets: if it is lost, a stored key
cannot be decrypted (clear it in Settings, or redeploy with the same key).
It is separate from `AI_API_KEY`: a key saved in Settings overrides
`AI_API_KEY` for model calls in platform mode, and in BYOK mode the stored key
is the only key used.

## Settings (bring your own key)

A manager can save an OpenAI key at **/settings/ai-key** (the "OpenAI key"
section on /settings links to it). The form takes the key, encrypts it with
AES-256-GCM using `OPENAI_ENCRYPTION_KEY`, and stores one row per
customer/workspace in `openai_key_settings`; "Clear saved key" deletes the row.
While a key is stored, every decroche model call (persona, coach, writer,
website analysis) uses it instead of `AI_API_KEY`; with none stored in BYOK
mode, AI actions are disabled with a configuration notice (the container still
runs). Keys are validated (at least 8 characters, surrounding whitespace/quotes
stripped) and are never logged. The page is manager-only (`/settings` access).

The container boots with an empty `AI_API_KEY` in BYOK mode, so the first boot
runs the migration that creates `openai_key_settings` even when no platform key
is set. `AI_API_KEY` is only required in platform mode.

## Deploy command (run from `apps/decroche`)

```bash
beam deploy --dockerfile Dockerfile --name decroche --port 80 \
  --cpu 2 --memory 8192 --cpu-tier shared \
  --scale-to-zero --min-replicas 0 --max-replicas 1 --keep-warm-seconds 300 \
  --disk decroche-data:/var/decroche:10Gi \
  --env AI_API_KEY= \
  --env AI_PROVIDER_MODE=byok \
  --env OPENAI_ENCRYPTION_KEY=BASE64_OF_32_BYTES \
  --env DEFAULT_URI=https://YOUR-BEAM-URL \
  --env MCP_ALLOWED_HOSTS=localhost,127.0.0.1,YOUR-BEAM-HOST \
  --env SOURCE_URL=https://github.com/mbetixio/decroche
```

**It does not run all the time.** `--scale-to-zero --min-replicas 0` means Beam
starts the container on the first request and stops it again once it has been
idle for `--keep-warm-seconds` (300s here), so nothing runs — or bills — while
nobody is using the app. There is no always-on replica. The trade-off is a cold
start on the first request after idle: the entrypoint re-runs the migration and
voice prune and Pocket TTS reloads, so that first page can take several seconds.
Raise `--keep-warm-seconds` for a longer warm window, or lower it (or use `0`)
to stop sooner.

`beam deploy` prints the public URL and deployment id. On the first deploy the
URL is not known yet, so `DEFAULT_URI` / `MCP_ALLOWED_HOSTS` may point at the
wrong host: **run the same command a second time with the printed URL** so call
links, invitations and the MCP endpoint use the right address.

## Live

- **Live URL:** <https://4615ad4d-34fc-4e29-b7f2-3ac685299f42-80.app.beam.cloud>
- **Beam deployment id:** `cc252783-1ab1-44b8-87df-8612f7e99b47`
- **Scaling:** scale-to-zero (`min-replicas 0`, `max-replicas 1`,
  `keep-warm-seconds 300`) — one replica starts on demand and stops when idle.
- **Verified:** `GET /welcome` → HTTP 200, `<title>Welcome · Décroche</title>`; the
  served `assets/styles/app-*.css` carries the house tokens (`#22d3ee`, `#06b6d4`,
  `#050505`) and **no** upstream orange. The container booted, migrated the SQLite
  database onto the durable disk, and pruned voices.

Six revisions were deployed while wiring this up (v1–v5 are stopped). The URL above
is the current one; every `beam deploy` reissues a new public URL and stops the
previous one.

## Redeploy / stop

```bash
# Redeploy (same flags as above, run from apps/decroche)
beam deploy --dockerfile Dockerfile --name decroche --port 80 \
  --cpu 2 --memory 8192 --cpu-tier shared \
  --scale-to-zero --min-replicas 0 --max-replicas 1 --keep-warm-seconds 300 \
  --disk decroche-data:/var/decroche:10Gi \
  --env AI_API_KEY= \
  --env AI_PROVIDER_MODE=byok \
  --env OPENAI_ENCRYPTION_KEY=BASE64_OF_32_BYTES \
  --env DEFAULT_URI=https://YOUR-BEAM-URL \
  --env MCP_ALLOWED_HOSTS=localhost,127.0.0.1,YOUR-BEAM-HOST \
  --env SOURCE_URL=https://github.com/mbetixio/decroche

# Stop the running deployment (find the id with `beam deployment list`):
beam deployment stop <deployment-id>
```

## Notes and limitations

- **The public URL is reissued on every deploy.** Beam assigns a fresh
  `<stub-id>-80.app.beam.cloud` host and stops the previous revision, so any
  value baked into `DEFAULT_URI` / `MCP_ALLOWED_HOSTS` goes stale the moment you
  redeploy. For stable call links and a stable MCP endpoint, put the instance
  behind a custom domain and set those two variables to it.
- **`http://` redirects (Beam TLS termination).** Beam terminates TLS at its
  edge and forwards plain HTTP to the container, so Symfony builds redirects from
  the in-container scheme: `GET /` returns `302 → http://<host>/login`. Telling
  Symfony to trust the proxy does not help, because FrankenPHP (Caddy) rewrites
  `X-Forwarded-Proto` to the scheme it actually served. Setting
  `TRUSTED_PROXIES=0.0.0.0/0` and `CADDY_GLOBAL_OPTIONS=trusted_proxies …` were
  both tried; this Caddy build (in `frankenphp:1.13.5`) answers
  `unrecognized global option: trusted_proxies` and the container crash-loops
  (HTTP 503), so that option was removed. `/welcome`, `/login` and every other
  page serve correctly over HTTPS; only the first hop from `/` is `http`. Fix it
  properly with a custom domain (Caddy then owns TLS and the scheme) or by
  shipping a Caddyfile that enables trusted proxies on a newer Caddy.
- **Runs only on demand (scale-to-zero).** `--scale-to-zero --min-replicas 0
  --keep-warm-seconds 300`: there is no always-on replica; the container starts on
  the first request after idle and stops 5 minutes after the last one, so it is
  not running (or billed) while nobody uses it. Cold start can take several
  seconds (migration + voice prune + Pocket TTS reload). Use
  `--keep-warm-seconds 0` to stop as soon as it is idle.
- **One instance maximum.** SQLite, the in-process call state and the single
  Pocket TTS server cannot be shared across replicas, so `--max-replicas 1`
  (never scale out beyond one).
- **Persistence works.** The `--disk decroche-data:/var/decroche:10Gi` mount is
  writable (the container runs as root); the boot logs show the database created
  and migrated and the voice cache pruned. Without the disk this state would live
  in the writable layer and be lost on redeploy.
- **Boot without a platform key.** The container boots with `AI_API_KEY` empty
  in BYOK mode (the default). The entrypoint no longer exits on a missing key;
  it logs a warning and AI-backed features fail gracefully until a customer key
  is saved in Settings. `AI_API_KEY` is only required in platform mode.
- **Voices.** Kyutai Pocket TTS downloads its model (~700 MB) into
  `/var/decroche/hf` on first use; on a fresh disk the first call pays that
  download. Until it answers, Microsoft Edge voices (`edge-tts`) take over, and
  the browser's voice after that.
- **HTTPS browser features.** Speech recognition and the microphone need a
  secure context; the Beam `https://…app.beam.cloud` URL provides it.

## SmartSales AI hosting (lazy start, cost control)

The SmartVideo studio at `/studio/smartsales` only wakes this deployment when a customer presses **Start Advanced AI**.
Free Practice, Local AI, the Academy, quizzes, browser voices, recording, local coaching/reports and browser settings make **no request** to this
origin (asserted by the jsdom tests in `tests/smartsales`; no real-browser network capture was run). No heartbeat, prefetch or preconnect exists.

Configuration in the repo: 2 CPU, 8192 MB, shared tier, `min_replicas 0`, `max_replicas 1`, `keep_warm_seconds 300`, persistent disk
`decroche-data:/var/decroche:10Gi`. **Live settings:** see "Canonical deployment" below, read from the workspace on 2026-12-28 (4096 MB, `keep_warm_seconds 900`). **Not changed:** no resource reduction was made. A 120 s idle timeout or 4096 MB memory should only be adopted after
measuring on the real deployment (peak RSS during a call with Pocket TTS loaded; first-request cold-start time). Procedure: deploy a staging copy,
run one scripted call, read memory from Beam's metrics, repeat with `--keep-warm-seconds 120` and `--memory 4096`, and keep the smaller setting only if
no OOM and cold start is acceptable. Coordinate with the session that owns account-wide Beam auditing before touching shared deployments.

### Canonical deployment (read from the live workspace, 2026-12-28)

One service is canonical: **`smartvideo-smartsales-ai`**, built from `Dockerfile.beam`. The older `decroche` deployment (v8, upstream image, `/var/decroche`
disk, placeholder AI key, no hosted overlay) is not used by the studios and was left running and untouched.

| Setting | Value |
|---|---|
| Port | the container listens on `$PORT`; Beam config is `PORT=8080` with `ports: [8080]` since v13. Use the stable `latest-8080` address, never a per-version one (it changes every deploy) |
| Disk | `smartvideo-smartsales-ai-data`, 10Gi, mounted at `/data` (database `/data/decroche/data.db`) |
| Scaling | `min_containers 0`, `max_containers 1`, 2 CPU, 4096 MB, `keep_warm_seconds 900` |
| Stable URL | `https://smartvideo-smartsales-ai-4b15d30-latest-8080.app.beam.cloud`: it follows redeploys. This is `SMARTSALES_URL` in Netlify production for **both** smartvid.app and go.smartvid.app |
| Health | `GET /health` answers `{"status":"ok","db":"ok"}` |

Why the studios showed an error: Netlify held a per-version URL (a stub id). Per-version URLs change on every deploy, so
Beam answered `503 Failed to connect to service`. Use the stable `latest` URL above and it cannot go stale.

Why the startup log said the SSO secret and encryption key were empty: both exist as workspace secrets but were **not bound** to the deployment, so the
container received empty variables. Binding them (config change only, same image, same disk) is:

```
SMARTSALES_SSO_SECRET=${{secret.SMARTSALES_SSO_SECRET}}
SMARTSALES_OPENAI_KEY_ENCRYPTION_KEY=${{secret.SMARTSALES_OPENAI_KEY_ENCRYPTION_KEY}}
AI_PROVIDER_MODE=byok
```

Docker build note: upstream's `.dockerignore` keeps `tests/` and `docs/` out of the build context, so the host stage cannot patch the three upstream test files (`tests/Functional/AccessTest.php`, `FunctionalTestCase.php`, `CommandTest.php`) and a strict `host/apply.mjs --check` fails with "missing (upstream moved or renamed it)". `Dockerfile.beam` therefore runs `node host/apply.mjs --apply --without-tests && node host/apply.mjs --check --without-tests`: only paths under `tests/` are skipped (the image ships no tests), every other patch is still applied and checked, and the plain strict check still runs in CI and locally.

Done with the Beam workspace MCP `set_env` (it deploys a new version; v10). Check after any redeploy: no `WARNING` / `is empty` lines at start, and the app config
lists both secret bindings. `SMARTSALES_SSO_SECRET` in Netlify must hold the same value as the Beam secret. After v10: `/health` 200, `/login` 403,
`/register` 404, an invalid SSO token 403, and `/api/host/key` without a session 401.

**Update, 2026-12-28 (v11, v12).** v11 added `SMARTSALES_FRAME_ANCESTORS=https://smartvid.app https://www.smartvid.app https://go.smartvid.app`, because the pod's own
`frame-ancestors` only allowed smartvid.app and so refused to be framed by go.smartvid.app. The two sites' Content-Security-Policy `frame-src` must in turn allow the
pod's stable address above (a per-version address goes dead on the next deploy). v12 followed a rotation of `SMARTSALES_SSO_SECRET`: the Beam secret and the value in Netlify
production (now a secret-flagged variable on both sites) had drifted apart, and the pod logged `[smartsales-sso] refused: signature` while its sign-in page said the
link was not valid. The two values now match; a Netlify deploy is required after changing the variable, because functions read it at deploy time. The customer-key
encryption secret was not touched, so saved customer keys are unaffected. If sign-in shows that message again, compare the two secrets first.

**Update (v13/v14, same day).** v13 moved the pod to port 8080 and gave it a new stable address, `https://smartvideo-smartsales-ai-4b15d30-latest-8080.app.beam.cloud`, replacing the `latest-80` one above. v14 re-bound `SMARTSALES_SSO_SECRET` to the workspace secret (the same value as in Netlify) and restored `SMARTSALES_FRAME_ANCESTORS`, both of which v13 had dropped. After a redeploy by hand, check that both are still present.

### Production environment (hosted)

| Variable | Notes |
|---|---|
| `SMARTSALES_HOSTED=1` | disables public manager registration (entrypoint default) |
| `SMARTSALES_SSO_SECRET` | 32+ chars, identical to the Next app's secret; handshake refuses everything without it |
| `SMARTSALES_FRAME_ANCESTORS` | origins allowed to frame the pod (smartvid.app, go.smartvid.app) |
| `AI_PROVIDER_MODE` | `byok` (default) / `platform` / `disabled` |
| `OPENAI_ENCRYPTION_KEY` (or `SMARTSALES_OPENAI_KEY_ENCRYPTION_KEY`) | base64 of 32 bytes; back it up |
| `AI_ALLOWED_CREDENTIAL_HOSTS` | extra https hosts a customer key may be sent to (default: only `AI_BASE_URL`'s host) |
| `DEFAULT_URI`, `MCP_ALLOWED_HOSTS`, `SOURCE_URL` | as above |

Next app: `SMARTSALES_SSO_SECRET`, `SMARTSALES_URL` (https pod origin), optional `NEXT_PUBLIC_SMARTSALES_ORT_PATH`, `NEXT_PUBLIC_SMART_SALES_AI_CHECKOUT_URL`.

### Deploy (needs explicit approval; nothing was deployed from this branch)

1. Build with `Dockerfile.beam` (applies `host/apply.mjs --apply` and `--check` in its `host` stage).
2. `beam deploy` with the flags above plus the hosted variables; re-run once with the printed URL for `DEFAULT_URI`/`MCP_ALLOWED_HOSTS`.
3. `GET /health` must return 200; then sign in through the studio and press Start Advanced AI.
4. Back up `/var/decroche` (SQLite `.backup`) before the first hosted migration: it adds tenant tables/columns and backfills a legacy tenant.

### Rollback

- Code: `beam deployment stop <new-id>` and redeploy the previous image; the SQLite file stays on the disk.
- Data: restore the pre-migration backup of `/var/decroche/data*.db`. `doctrine:migrations:migrate prev` also works but drops stored credentials by design (legacy business rows are kept).
- Studio: unset `NEXT_PUBLIC`/server `SMARTSALES_URL` (the session route answers 503 and the Advanced tab shows an unavailable notice); Free and Local modes keep working.

## Licence

Décroche is AGPL-3.0-or-later. If you run this instance as a network service
and modify it, you must offer the modified source to its users: keep
`SOURCE_URL` pointing at the source you actually run (the upstream repo, or
your fork that includes this reskin).

## Rotating the encryption key

Stored keys (the instance row and, hosted, each customer's `tenant_api_key` row) are AES-256-GCM under the primary key
(`SMARTSALES_OPENAI_KEY_ENCRYPTION_KEY`, else `OPENAI_ENCRYPTION_KEY`).

1. Generate a new key: `php -r 'echo base64_encode(random_bytes(32));'`.
2. Set it as the primary key and move the old one to `OPENAI_ENCRYPTION_KEY_PREVIOUS` (comma-separated, decrypt only). Redeploy: nothing is lost, the old key still reads everything.
3. `php bin/console app:openai-key:rotate --dry-run`, then `php bin/console app:openai-key:rotate`. It exits non-zero and leaves untouched any row no known key can read.
4. Empty `OPENAI_ENCRYPTION_KEY_PREVIOUS` and redeploy.

The key is only ever sent to `AI_BASE_URL`'s host (plus `AI_ALLOWED_CREDENTIAL_HOSTS`), over https, without following redirects.
Evidence of what was verified, and what was not (no Docker here): `docs/SMARTSALES_VERIFICATION.md`.

> Note (2026-12-16): the entrypoint now defaults `AI_BASE_URL` to `https://api.openai.com/v1` and the three models to `gpt-5.4-mini` when `AI_BASE_URL` is unset, so a forgotten variable can no longer point customer keys at the Hugging Face router. Set `AI_BASE_URL` explicitly to use another provider.
