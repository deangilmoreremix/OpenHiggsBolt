# Deploying SmartChat to Beam (SmartVideo GO cyan build)

SmartChat is the OpenChatCut editor in the SmartVideo look. It is a Node server
plus a web UI in one container. Beam hosts it as a service; the SmartVideo host
page loads that URL in an iframe.

This copy lives in `OpenHiggsBolt` and is cyan. The `remix-new-editor` copy (`apps/video-agent-studio`) is lime and needs its own Beam app (`smartchat-remix`), because the skin is built into the bundle.

**Status: not deployed yet.** Everything below is ready; the deploy itself has to
run on a machine that can reach Beam over gRPC (see "Where to run this").

## What the container needs

| Need | How it is met |
| --- | --- |
| Node 24.22+, ffmpeg tooling, headless Chrome for server-side Remotion | `Dockerfile.beam` (the upstream Dockerfile: Node 24 plus the Chrome libraries) |
| A writable data directory that survives restarts | Beam durable disk at `/home/node/.openchatcut`. `docker/beam-entrypoint.sh` hands it to the `node` user at boot; a root-owned disk previously failed with `SQLITE_ERROR: unable to open database file` |
| The editor accepts requests that arrive under Beam's hostname | `OPENCHATCUT_EDITOR_URL` (the service's own public URL) and `OPENCHATCUT_ALLOWED_HOSTS` |
| Exactly one instance | SQLite and in-process editor state cannot be shared, so `--max-replicas 1` |

## Where to run this

Beam's CLI speaks gRPC. It cannot run from the sandboxed Claude Code session that
prepared this change, because that session's network proxy does not support gRPC.
Run the commands from your own computer or a CI runner:

```bash
curl -fsSL https://www.beam.cloud/install | sh   # or: pip install beam-client
beam login
beam whoami
```

## Deploy (two steps, because the URL is only known after the first deploy)

```bash
# 1. First deploy.
sh apps/openchatcut/deploy-beam.sh
```

Do not use the URL it prints: that one changes on every deploy. Use the stable
address, which has `-latest-` in it:
`https://<app-subdomain>-latest-5199.app.beam.cloud` (the app subdomain is shown in
the Beam dashboard). Redeploy with it, so the editor trusts its own public address.
Without this every request is refused with HTTP 403 ("registration failed").

```bash
# 2. Redeploy with the stable address. Use this form for every later redeploy too.
sh apps/openchatcut/deploy-beam.sh https://<app-subdomain>-latest-5199.app.beam.cloud
```

```bash
beam deployment list
```

```bash
beam logs smartchat-go
```

`--rollout replace` is required because Beam only attaches a writable disk when the
old version is stopped first; expect a short outage on each redeploy.

### Optional environment

- `OPENCHATCUT_MCP_TOKEN`: pin the external-agent token instead of generating one on the disk.
- Model and provider keys: save them in the editor's Settings screen (stored on the
  disk) or pass them as Beam secrets (`beam secret create NAME`, then `--secrets NAME`).
  Do not put keys in `--env`.

## Connect the host app

Set this where the host app is built or configured, using the same stable
`-latest-` address, then redeploy the host:

```bash
NEXT_PUBLIC_SMARTCHAT_URL=https://<app-subdomain>-latest-5199.app.beam.cloud   # OpenHiggsBolt env
```

The Content-Security-Policy in `middleware.js` allows this URL in `frame-src` once the
variable is set.

Until it is set, the SmartChat tab shows "SmartChat is not available yet".

## Check it works

1. Open the URL directly. The SmartChat dashboard loads in the cyan (#22d3ee) look.
2. Import a clip, add it to the timeline, and export MP4 (browser-side Remotion).
3. Restart the deployment (`beam deployment stop`, then `beam deployment start`) and
   confirm the project is still there. If it is gone, the disk is not attached.
4. Open the SmartChat tab in the host app and repeat step 2 inside the iframe.

## Decide before this is public

Upstream OpenChatCut is a single-user, local-device tool. It has no accounts: any
visitor to the URL gets a full editor, shares the same projects and saved provider
keys, and can read the external-agent token from `/api/external-agent/bootstrap`.
Beam services are public by default. Put access control in front before real users
reach it, for example by restricting who can learn the URL or by adding a gateway in
front of it. Beam's `authorized=True` option requires a Beam token that a browser
iframe cannot send, so it does not fit the iframe model.

## Rolling back

```bash
beam deployment list
beam deployment stop <deployment id>
```
