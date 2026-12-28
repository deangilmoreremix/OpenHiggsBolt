# SmartDrama on the existing Beam Pod `smartvideo-microdrama`

One container with MySQL 5.7, Redis, the Java backend, the web app, the admin console and nginx on port 8000.
`supervisor.py` starts and stops them. The online updater is not included. **Nothing here has been deployed.**

## Read before deploying

- **Deploying replaces the server the current studio uses.** The deployment name, and so the gateway URL
  (`https://smartvideo-microdrama-<id>-latest-8000.app.beam.cloud`), now answers with SmartDrama. SmartDrama has
  none of the old `/jobs` or `/projects` routes, so the built-in Micro Drama studio in both apps stops working
  until the menus point at SmartDrama (below). Old projects stay on the volume `smartvideo-microdrama-data`,
  which this app never mounts, but users cannot see them while SmartDrama is the live version.
- **A custom domain is required.** Clerk production sessions only reach the Clerk instance's own domain and
  subdomains, so users cannot sign in on the `*.app.beam.cloud` address ([CLERK_SIGN_IN.md](../CLERK_SIGN_IN.md)).
  Put `smartdrama.smartvid.app` / `microdrama.go.smartvid.app` in front with your own reverse proxy (option B in
  [BEAM_VM.md](../BEAM_VM.md); Beam's Pod docs describe no custom domains). The proxy must send Beam's host name as
  `Host` and `X-Forwarded-Proto: https`, and pass WebSockets. Point it at the `-latest-` URL.
- One writable disk means one container, and each new deployment has a short outage.
- Cold start: the app needs its database and Java backend first, so the first visit after sleeping waits
  (about a minute or more; not measured on Beam).

## Secrets (once)

    beam secret create SMARTDRAMA_TOKEN_SECRET "$(openssl rand -hex 48)"
    beam secret create SMARTDRAMA_KEY_ENCRYPTION_SECRET "$(openssl rand -hex 32)"
    beam secret create SMARTDRAMA_ADMIN_PASSWORD "$(openssl rand -hex 9)"      # 16 to 20 characters
    beam secret create AID_CLERK_INSTANCES '<one line of JSON, format in ../CLERK_SIGN_IN.md>'

Keep a copy off Beam. Changing the key-encryption secret makes users re-enter their MuAPI keys.
`MICRODRAMA_GATEWAY_TOKEN` is not used.

## Deploy (from the repository root)

    AID_PUBLIC_URL=https://smartdrama.smartvid.app \
      beam deploy apps/smartdrama/deploy/beam-pod/beam_app.py:pod --rollout replace

Read on the deploying computer, all optional except one of the first two:

| Variable | Meaning |
| --- | --- |
| `AID_PUBLIC_URL` | Public address. Fills the admin's "Resource access URL" on first start only. |
| `AID_KEEPWARM_URL` | Address the container requests while jobs run; default `AID_PUBLIC_URL`. |
| `AID_ADMIN_HOST` | Host name that serves the admin console. Unset: no console, no admin sign-in. |
| `AID_KEEPWARM_MAX_HOURS` | Default 6. |
| `AID_CLERK_SESSION_MAX_MINUTES`, `JAVA_OPTS` | As in the app. |
| `NEXT_PUBLIC_SMARTVID_HOSTS` | Extra SmartVideo-themed host names (build time). |

Size: 2 CPUs, 6 GiB, 50 GiB disk (**the disk size cannot be changed later**).
Check: `https://<beam address>/health` returns 200 with JSON once the backend is up.

## Point the menus at it (only after sign-in works)

Set these build-time variables to the custom-domain https address, then rebuild each site:

- OpenHiggsBolt: `NEXT_PUBLIC_SMARTDRAMA_URL=https://microdrama.go.smartvid.app/`
- remix-new-editor (smartvid.app): `VITE_SMARTDRAMA_URL=https://smartdrama.smartvid.app/`

Then remove `MICRODRAMA_GATEWAY_URL` from both sites (the old studio's proxy then answers "not set up"
instead of calling SmartDrama).

## Admin console

Off by default, and `/aid/login` is closed on every public host name. To use it, deploy with
`AID_ADMIN_HOST=admin-studio.example.com` and have your proxy forward that name **with its own `Host`**.
If Beam will not route that `Host`, have the proxy set `Host: admin-studio.example.com` on the upstream request.
It is then on the internet, protected by the password (and best also by an IP allow-list on your proxy).
The user is `admin`; the password is `SMARTDRAMA_ADMIN_PASSWORD`, set before the backend starts, so
`admin123` never works. Changing the secret and restarting resets it.

## Scale to zero and keep-warm

The container stops after 600 idle seconds, and the app's pollers stop with it. While generation, extraction,
storyboard, audio or export jobs are active, `supervisor.py` requests `<AID_KEEPWARM_URL>/healthz` every 30
seconds. A job untouched for `AID_KEEPWARM_MAX_HOURS` no longer counts. Scheduled maintenance jobs (log
archive, payment checks) run only while the container is awake.

## Data, backup, restore

Disk `smartvideo-smartdrama-data` at `/data`: `mysql/`, `redis/`, `uploadPath*/`, `config/`, `logs/`.
The first start builds the database in `mysql.init/` and renames it, so an interrupted start repeats. Later
images re-apply changed `sql/zz-*.sql`; new `sql/v*.sql` upgrade files are **not** applied (run them by hand).

Beam snapshots the disk; changes since the last published snapshot can be lost with a worker, and a snapshot
of a running MySQL is only crash-consistent. So SQL dumps also go to the volume `smartvideo-smartdrama-backups`
(at shutdown, when jobs finish, every 6 hours while awake; last 14). **Uploads are not in the dumps**: copy them
yourself. Dumps hold user data; keep them private.

    beam ls smartvideo-smartdrama-backups
    beam cp beam://smartvideo-smartdrama-backups/aid-<time>.sql.gz .

Restore, in a shell in the running container (`beam container list`, `beam shell --container-id <id>`), at a quiet time:

    . /data/config/internal.env
    gunzip -c /backups/aid-<time>.sql.gz | LD_LIBRARY_PATH=/opt/mysql57/lib MYSQL_PWD=$MYSQL_ROOT \
      /opt/mysql57/bin/mysql --no-defaults -S /run/aid/mysql/mysql.sock -uroot aid

Then deploy again (or stop the container) so the app restarts.

## Roll back to the old studio (version 1)

    beam deployment list                              # note the IDs
    beam deployment stop <SmartDrama deployment id>
    beam deployment start <version 1 deployment id>

Then check that the `-latest-` URL answers with the old gateway (`/health`). If it still does not, use the
`-v1-` URL in `MICRODRAMA_GATEWAY_URL`, or redeploy the untouched old code as a new version:
`beam deploy apps/microdrama/beam_app.py:pod --name smartvideo-microdrama`. Restore
`MICRODRAMA_GATEWAY_URL` and unset the two `..._SMARTDRAMA_URL` variables. SmartDrama's disk and dumps remain.
