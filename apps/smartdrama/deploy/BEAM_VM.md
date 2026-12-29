# SmartDrama on a Beam VM

Installs SmartDrama **from this repository** (not the upstream download). Do not run `aid.sh`,
`build-release-from-source.sh`, `install-updater.sh`, or a bare `docker compose up -d` (it also starts the updater).

Beam facts below come from [VM CLI](https://docs.beam.cloud/v2/vm/cli), [Docker](https://docs.beam.cloud/v2/vm/docker)
and [Networking](https://docs.beam.cloud/v2/vm/networking).

## 1. Create the VM (on your computer)

```bash
beam vm new smartdrama --cpu 4 --memory 8192 --disk-size 100Gi --docker-enabled --no-desktop
beam vm ssh smartdrama
```

Use a new VM. The script refuses to install over another install's database.

## 2. Get the private repository onto the VM

On the VM, make a read-only deploy key and add the printed line in GitHub:
repository > Settings > Deploy keys > Add deploy key (leave write access off).

```bash
ssh-keygen -t ed25519 -N '' -f ~/.ssh/id_ed25519
cat ~/.ssh/id_ed25519.pub
git clone -b claude/funny-fermat-9rgpeq git@github.com:deangilmoreremix/OpenHiggsBolt.git
```

Check GitHub's host key fingerprint against GitHub's published list when ssh asks. After the branch is merged,
clone `main` instead. No GitHub access from the VM: run `beam vm sync smartdrama ./OpenHiggsBolt` on your
computer (needs rsync) and work in `/workspace`.

## 3. Install

```bash
cd OpenHiggsBolt/apps/smartdrama/deploy
bash beam-vm-install.sh
```

It asks for:

- the studio's public https address (`AID_PUBLIC_URL`), for example `https://smartdrama.smartvid.app`;
- `AID_CLERK_INSTANCES`, one line of JSON (format in [CLERK_SIGN_IN.md](CLERK_SIGN_IN.md); typing is hidden).
  Each instance's `origins` must list the address users open.

Press Enter to skip either. To set them later, edit `docker/.env`, then `bash beam-vm-install.sh restart`.
`AID_PUBLIC_URL` is only used to fill an empty "Resource access URL"; once filled, change it in the admin console.

Secrets are generated once into `docker/.env` (mode 600, copied to `/data/aid/config/docker.env`) and never
overwritten. **Keep a copy off the VM.** Extra SmartVideo-themed host names go in
`NEXT_PUBLIC_SMARTVID_HOSTS` in that file, then run `update`.

## 4. Admin console

The default `admin/admin123` is replaced before the backend first starts. The console listens on the VM's
loopback only. On your computer:

```bash
beam vm exec smartdrama -- cat /data/aid/config/initial-admin-password
beam vm port-forward smartdrama 8089
```

Open `http://localhost:8089`, sign in as `admin`, and change the password.

The admin **API** is still reachable through the public port (under `/aid/`), so keep that password strong.

## 5. Publish

```bash
beam vm expose smartdrama 80 --public
beam vm ports smartdrama
```

Do not expose 8089. Leave the VM without an idle `--ttl`, or it will sleep.

### smartdrama.smartvid.app and microdrama.go.smartvid.app

Beam gives each port its own `*.app.beam.cloud` address. **Its documentation describes no custom domains for
VMs**, and Clerk production sign-in does not work on the Beam address. Put one of these in front
(neither has been tested with this app):

**A. Cloudflare Tunnel** (the domain's DNS must be on Cloudflare). In Cloudflare Zero Trust create a tunnel,
add both public hostnames with service `http://localhost:80`, then on the VM:

```bash
curl -fLo /tmp/cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
dpkg -i /tmp/cloudflared.deb
cloudflared service install YOUR_TUNNEL_TOKEN
```

With a tunnel you do not need `beam vm expose` at all.

**B. A small server of your own running Caddy** (any DNS host). Point both names' A records at it. Caddyfile:

```
smartdrama.smartvid.app, microdrama.go.smartvid.app {
    reverse_proxy https://YOUR-BEAM-HOST.app.beam.cloud {
        header_up Host {upstream_hostport}
    }
}
```

Check sign-in, uploads, live progress and the director virtual camera (WebSocket) after either one.

## Sample media (optional)

```bash
bash beam-vm-install.sh sample-media
```

Downloads the publisher's sample pack (used with permission). Then set the admin storage `cdnDomain` as printed.

## Update

```bash
cd OpenHiggsBolt && git pull --ff-only
bash apps/smartdrama/deploy/beam-vm-install.sh backup
bash apps/smartdrama/deploy/beam-vm-install.sh update
```

The app is stopped only for the final swap. Changed `sql/zz-*.sql` files are re-applied, which can reset admin
edits to the seeded model lists. New `sql/v*.sql` upgrade files are **not** applied: run those by hand.
The previous build is kept in `/data/aid/app.previous`.

## Backup

```bash
bash beam-vm-install.sh backup
```

Writes the database, uploads and settings to `/data/aid/backups/<time>/`. It contains every secret. Copy it off
the VM (`beam vm rm` deletes the disk), for example from your computer:

```bash
beam vm exec smartdrama -- tar -C /data/aid -cf - backups > smartdrama-backups.tar
```
