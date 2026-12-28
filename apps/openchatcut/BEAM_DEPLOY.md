# Deploying SmartChat to Beam (SmartVideo GO cyan build)

SmartChat is the OpenChatCut editor in the SmartVideo look. On Beam it runs behind a
sign-in gate (`hosted/`): the SmartVideo site signs a paid user in, and the gate starts
an editor for that user alone, under its own Linux user ID. The server runs only while
someone uses it.

This copy lives in `OpenHiggsBolt` and is cyan. The `remix-new-editor` copy (`apps/video-agent-studio`) is lime and needs its own Beam app (`smartchat-remix`), because the skin is built into the bundle.

**Status: the gate is not deployed yet.**

## How it behaves

| What | Value |
| --- | --- |
| Editors at once | 1. A second user is told "The editor is busy, try again in a few minutes" (two did not fit in 4 GB during an export) |
| An editor stops after | 5 minutes without a request from its user |
| The server stops after | 5 more minutes without any request (`--keep-warm-seconds 300`), then costs nothing |
| Storage per user | 1 GB |
| Exports | One at a time on the whole server |
| Data | Durable disk (10 GB) at `/home/node/.openchatcut`: `users/<id>/` for each user, `registry.json`, and `unassigned/` |

An open editor tab asks the server for work every 30 seconds, so it keeps the server
awake. The SmartVideo GO page pauses a hidden or idle tab for this reason.

Model and provider keys are per user: each saves their own in the editor's Settings.
Keys given to the server (`--env` or `--secrets`) do not reach any editor.

## Where to run this

Beam's CLI speaks gRPC. It cannot run from the sandboxed Claude Code session that
prepared this change, because that session's network proxy does not support gRPC.
Run the commands from your own computer or a CI runner:

```bash
curl -fsSL https://www.beam.cloud/install | sh   # or: pip install beam-client
beam login
beam whoami
```

## Before the first start of the gate

Only the SmartVideo GO site can sign users in. Its sign-in changes, `SMARTCUT_SSO_SECRET`
(step 2) and `SMARTCUT_URL` must be live on Netlify before the gate is deployed, or go
live at the same time. Otherwise nobody can open SmartChat.

The first start moves everything the old single shared editor saved (projects, media,
settings and keys) into `unassigned/`, which no user can read. Nothing is deleted, but
take a copy first.

1. Stop the running version and confirm there is a snapshot of the disk:

   ```bash
   beam deployment list
   beam deployment stop <deployment id>
   beam disk snapshots smartchat-go-data
   ```

   Go on only when the list shows a completed snapshot made after the stop. The Beam CLI
   (0.2.246) can list snapshots but has no command to make one, and it has not been
   checked here that stopping makes one. If there is none, ask Beam how to take one
   before you deploy.

2. Create the sign-in secret, at least 32 characters. The SmartVideo GO site (Netlify) needs
   the same value as `SMARTCUT_SSO_SECRET`:

   ```bash
   SECRET="$(openssl rand -hex 32)"
   beam secret create SMARTCUT_SSO_SECRET "$SECRET"
   echo "$SECRET"   # copy into Netlify, then close this terminal
   ```

## Deploy

From `apps/openchatcut`:

```bash
beam deploy --dockerfile Dockerfile.beam --name smartchat-go --port 5199 \
  --cpu 2 --memory 4Gi --cpu-tier shared \
  --min-replicas 0 --max-replicas 1 --keep-warm-seconds 300 \
  --disk smartchat-go-data:/home/node/.openchatcut:10Gi \
  --secrets SMARTCUT_SSO_SECRET \
  --env SMARTCUT_PUBLIC_ORIGIN=https://smartchat-go-d7607cf-latest-5199.app.beam.cloud \
  --env SMARTCUT_SITE_ORIGINS=https://go.smartvid.app \
  --rollout replace
beam deployment list
beam logs smartchat-go
```

- `SMARTCUT_PUBLIC_ORIGIN` is the server's own stable address (the one with `-latest-` in
  it, not the per-version address a deploy prints). The gate answers no other host name.
- `SMARTCUT_SITE_ORIGINS` lists the sites that may open the editor, separated by commas.
- Keep `--max-replicas 1`: the editors' databases and the export limit cannot be shared.
- `--rollout replace` is required because Beam only attaches a writable disk when the
  old version is stopped first; expect a short outage on each redeploy.

The server refuses to start, and says why in `beam logs`, if the secret or one of the two
addresses is missing.

## Connect the host app

Set these on go.smartvid.app (Netlify project `marvelous-strudel-a6dc23`), server side only, then redeploy the site:

```bash
SMARTCUT_URL=https://smartchat-go-d7607cf-latest-5199.app.beam.cloud   # the stable -latest- address
SMARTCUT_SSO_SECRET=...                                                # the value from step 2
```

Use the stable address shown by `beam deployment list` if it differs from the one above, here and in
`SMARTCUT_PUBLIC_ORIGIN`. `middleware.js` allows `SMARTCUT_URL` in the CSP `frame-src`. The tab signs the customer in
through `POST /api/smartcut/session`; `NEXT_PUBLIC_SMARTCHAT_URL` is now read in local development only.

## Check it works

1. `<address>/health` answers `ok`. `<address>/` on its own says "Reopen SmartCut to keep
   editing": nobody gets in without the site.
2. Sign in to go.smartvid.app, open SmartChat, create a project, upload a clip, add it
   to the timeline and export MP4.
3. With a second account (close the first and wait 5 minutes: one editor runs at a time),
   confirm that none of the first account's projects or media show. `node hosted/proof.mjs
   <address> <tokenA> <tokenB>` checks this from outside: it takes two fresh sign-in tokens
   (60 seconds) of throwaway accounts, takes about 10 minutes, and fails on any leak.
4. Close every SmartChat tab, wait 10 minutes, then confirm it scaled to zero:

   ```bash
   beam deployment list
   beam container list
   ```

   No container of `smartchat-go` should be running. Open SmartChat again and confirm
   the project is still there. If it is gone, the disk is not attached.

## Rolling back

The previous version has no sign-in: anyone with the address gets one shared editor, and it
takes ownership of every file on any disk it is given. So redeploy it **without the disk**,
to replace the gate, then stop it at once.

```bash
# In a checkout of the last commit before "run behind the gate on Beam":
beam deploy --dockerfile Dockerfile.beam --name smartchat-go --port 5199 \
  --cpu 2 --memory 4Gi --cpu-tier shared \
  --min-replicas 0 --max-replicas 1 --keep-warm-seconds 300 \
  --env OPENCHATCUT_ALLOWED_HOSTS=.app.beam.cloud \
  --env OPENCHATCUT_EDITOR_URL=https://smartchat-go-d7607cf-latest-5199.app.beam.cloud \
  --rollout replace
beam deployment list
beam deployment stop <deployment id>
```

The disk and everything on it stay as the gate left them. Do not add `--disk` to this
command: a single open tab would start the old version before you stop it.

If the old version has nonetheless run with the disk, the users' folders no longer belong
to their user IDs. Restoring the disk snapshot is the supported way back; the Beam CLI
(0.2.246) has no command for that, so ask Beam. Repairing the ownership by hand is
unverified: it needs a root shell on the disk, and none has been tried here.
