# Beam Service Inventory

**Workspace**: `c5880882-d0df-4abf-99df-d2febbc5d8a0` (context: `default`, workspace name: `6004c5`)  
**Last Updated**: 2026-12-22  
**Repository**: https://github.com/deangilmoreremix/OpenHiggsBolt  
**Branch**: `smartagentsdr-work` (commit: `d3a759d69`)

---

## Service Inventory

### 1. openchatcut (SmartChat) — ACTIVE v8

| Property | Value |
|----------|-------|
| **Service Name** | openchatcut |
| **Display Name** | SmartChat |
| **Owning Repository** | OpenHiggsBolt |
| **Branch** | smartagentsdr-work |
| **Source Directory** | `apps/openchatcut` |
| **Deployment Entry Point** | `apps/openchatcut/Dockerfile.beam` |
| **Deployment Type** | Container (Dockerfile) |
| **Public Port** | 5199 |
| **Internal Port** | 5198 (Vite preview) |
| **Endpoint Configuration** | socat TCP-LISTEN:5199 → TCP:127.0.0.1:5198 |
| **Current Deployment Version** | v8 (ACTIVE) |
| **Deployment ID** | e941fc8f-984a-4154-8e97-595acff31bc4 |
| **Stub ID** | 510fa2be-a13a-43ec-9f0a-b510de9bcbc6 |
| **Persistent Disk** | openchatcut-data (10Gi, /home/node/.openchatcut) |
| **Required Secret Names** | OPENCHATCUT_TRUSTED_HOST_SUFFIX (env var, not Beam secret) |
| **CPU** | 2 cores |
| **Memory** | 4 GiB |
| **Min Replicas** | 1 |
| **Max Replicas** | 1 |
| **Idle Timeout** | 300 seconds (keep-warm) |
| **Scale-to-Zero** | false (always-on) |
| **Consuming Application** | OpenHiggsBolt (SmartChat tab in Finish > Edit) |
| **Shared Between Apps** | No (OpenHiggsBolt only; remix-new-editor would need separate) |
| **Deployment Status** | VERIFIED — Vite preview server healthy, socat relay working |
| **Verification Status** | VERIFIED |

**Notes**: Fixed Vite dev server → Vite preview server in `apps/openchatcut/docker/beam-entrypoint.sh`. Requires `NEXT_PUBLIC_SMARTCHAT_URL` set in Netlify env for iframe embedding.

---

### 2. smartvideo-smartsales-ai (SmartReports) — ACTIVE v8

| Property | Value |
|----------|-------|
| **Service Name** | smartvideo-smartsales-ai |
| **Display Name** | SmartReports |
| **Owning Repository** | OpenHiggsBolt (vendored from upstream) |
| **Branch** | Unknown (external vendored) |
| **Source Directory** | Not in mainline (external vendored) |
| **Deployment Entry Point** | External (FrankenPHP/Caddy) |
| **Deployment Type** | Container (Dockerfile) |
| **Public Port** | 8080 |
| **Internal Port** | 8080 |
| **Endpoint Configuration** | FrankenPHP + Caddy |
| **Current Deployment Version** | v8 (ACTIVE) |
| **Deployment ID** | d90695d8-4838-4923-9b37-fc50b1418764 |
| **Stub ID** | 7c4eb0db-6332-49d2-bf20-fea40ccda393 |
| **Persistent Disk** | smartvideo-smartsales-ai-data (10Gi, /data) |
| **Required Secret Names** | Unknown (external) |
| **CPU** | 2 cores |
| **Memory** | 4 GiB |
| **Min Replicas** | 1 |
| **Max Replicas** | 1 |
| **Idle Timeout** | N/A |
| **Scale-to-Zero** | false |
| **Consuming Application** | OpenHiggsBolt (SmartReports feature) |
| **Shared Between Apps** | No |
| **Deployment Status** | RUNNING — Needs manual onboarding |
| **Verification Status** | PENDING — Onboarding required |

**Notes**: Requires manual onboarding at `https://7c4eb0db-6332-49d2-bf20-fea40ccda393-8080.app.beam.cloud` (FrankenPHP/Caddy, Symfony/Doctrine).

---

### 3. decroche — ACTIVE v8

| Property | Value |
|----------|-------|
| **Service Name** | decroche |
| **Display Name** | decroche |
| **Owning Repository** | OpenHiggsBolt (worktree: chatcut-add-on) |
| **Branch** | beam/frontend-optimization |
| **Source Directory** | `.kilo/worktrees/chatcut-add-on/apps/decroche` |
| **Deployment Entry Point** | `apps/decroche/beam.yaml` |
| **Deployment Type** | Pod (Beam Pod) |
| **Public Port** | Unknown (from beam.yaml) |
| **Internal Port** | Unknown |
| **Endpoint Configuration** | Pod deployment |
| **Current Deployment Version** | v8 (ACTIVE) |
| **Deployment ID** | cc252783-1ab1-44b8-87df-8612f7e99b47 |
| **Stub ID** | 4615ad4d-34fc-4e29-b7f2-3ac685299f42 |
| **Persistent Disk** | decroche-data (10Gi, /var/decroche) |
| **Required Secret Names** | Unknown (beam.yaml) |
| **CPU** | Unknown |
| **Memory** | Unknown |
| **Min Replicas** | Unknown |
| **Max Replicas** | Unknown |
| **Idle Timeout** | Unknown |
| **Scale-to-Zero** | Unknown |
| **Consuming Application** | Unknown |
| **Shared Between Apps** | Unknown |
| **Deployment Status** | ACTIVE — Not verified |
| **Verification Status** | UNVERIFIED |

**Notes**: Source only in worktree `.kilo/worktrees/chatcut-add-on/`, not mainline. Configuration in `beam.yaml`.

---

### 4. agentsdr (SmartAgentSDR) — NO DEPLOYMENT (Disk Exists)

| Property | Value |
|----------|-------|
| **Service Name** | agentsdr |
| **Display Name** | SmartAgentSDR |
| **Owning Repository** | OpenHiggsBolt |
| **Branch** | smartagentsdr-work |
| **Source Directory** | `apps/agentsdr` |
| **Deployment Entry Point** | `apps/agentsdr/beam/app.py` (Pod) |
| **Deployment Type** | Pod (Beam Pod) |
| **Public Port** | 3000 |
| **Internal Port** | 3000 (Next.js), 15432 (PostgreSQL) |
| **Endpoint Configuration** | Pod with PostgreSQL 16 on durable disk |
| **Current Deployment Version** | None (no active deployment) |
| **Persistent Disk** | agentsdr-data (20Gi, /data) |
| **Required Secret Names** | BETTER_AUTH_SECRET, INTEGRATION_CREDENTIALS_KEY, UNSUBSCRIBE_SECRET, SMARTAGENTSDR_SSO_SECRET, SMARTAGENTSDR_OPERATOR_EMAILS |
| **CPU** | 2 cores |
| **Memory** | 4 GiB |
| **Min Replicas** | 0 |
| **Max Replicas** | 1 |
| **Idle Timeout** | 1800 seconds |
| **Scale-to-Zero** | true |
| **Consuming Application** | OpenHiggsBolt (SmartAgentSDR tab) |
| **Shared Between Apps** | No (OpenHiggsBolt only) |
| **Deployment Status** | MISSING — Disk exists, no deployment |
| **Verification Status** | NOT DEPLOYED |

**Notes**: Deploy with `beam deploy apps/agentsdr/beam/app.py:pod`. Requires 5 Beam secrets.

---

### 5. smartvid-downloader (Smartvid Downloader) — NO DEPLOYMENT (Disk Exists)

| Property | Value |
|----------|-------|
| **Service Name** | smartvid-downloader |
| **Display Name** | Smartvid Downloader |
| **Owning Repository** | OpenHiggsBolt |
| **Branch** | smartagentsdr-work |
| **Source Directory** | `apps/smartvid` |
| **Deployment Entry Point** | `apps/smartvid/Dockerfile.beam` |
| **Deployment Type** | Container (Dockerfile) |
| **Public Port** | 3000 |
| **Internal Port** | 3100 (API), 3000 (Web) |
| **Endpoint Configuration** | Single container: API + Web, socat not needed |
| **Current Deployment Version** | None (no active deployment) |
| **Persistent Disk** | smartvid-data (10Gi, /data) |
| **Required Secret Names** | VIDBEE_GATE_TOKEN (Beam secret), SMARTVID_GATE_TOKEN (app env) |
| **CPU** | 2 cores |
| **Memory** | 4 GiB |
| **Min Replicas** | 0 |
| **Max Replicas** | 1 |
| **Idle Timeout** | 300 seconds |
| **Scale-to-Zero** | true |
| **Consuming Application** | OpenHiggsBolt (Media Hub → Smartvid Downloader tab) |
| **Shared Between Apps** | Yes (also used by remix-new-editor with VIDBEE_* naming) |
| **Deployment Status** | MISSING — Disk exists, no deployment |
| **Verification Status** | NOT DEPLOYED |

**Notes**: Deploy from `apps/smartvid` with `beam deploy --dockerfile Dockerfile.beam --name smartvid-downloader ...`. URL changes on every deploy.

---

### 6. opengrab-worker — NO DEPLOYMENT (Disk Exists)

| Property | Value |
|----------|-------|
| **Service Name** | opengrab-worker |
| **Display Name** | OpenGrab Media Downloader Worker |
| **Owning Repository** | remix-new-editor (services/opengrab-worker) |
| **Branch** | Unknown |
| **Source Directory** | Not in OpenHiggsBolt mainline (worktree: scrapling-upgrade) |
| **Deployment Entry Point** | `services/opengrab-worker/beam_app.py` (worktree only) |
| **Deployment Type** | Container (Beam) |
| **Public Port** | Unknown |
| **Internal Port** | Unknown |
| **Endpoint Configuration** | Registered in `public.service_endpoints` via deploy script |
| **Current Deployment Version** | None |
| **Persistent Disk** | opengrab-data (10Gi, /data) |
| **Required Secret Names** | MEDIA_WORKER_SECRET, MEDIA_APP_ID |
| **CPU** | Unknown |
| **Memory** | Unknown |
| **Min Replicas** | Unknown |
| **Max Replicas** | Unknown |
| **Idle Timeout** | Unknown |
| **Scale-to-Zero** | Unknown |
| **Consuming Application** | OpenHiggsBolt (Media Hub → OpenGrab mode) |
| **Shared Between Apps** | Yes (used by both OpenHiggsBolt and remix-new-editor) |
| **Deployment Status** | MISSING — Disk exists, no deployment, no mainline entrypoint |
| **Verification Status** | NOT DEPLOYED |

**Notes**: App code registers endpoint in `public.service_endpoints` via missing `scripts/beam-deploy-registered.mjs`. OpenHiggsBolt uses `MEDIA_DOWNLOADER=opengrab` flag.

---

### 7. smartchat-go — STOPPED (All Versions Inactive)

| Property | Value |
|----------|-------|
| **Service Name** | smartchat-go |
| **Display Name** | SmartChat GO |
| **Owning Repository** | Unknown (external) |
| **Branch** | Unknown |
| **Source Directory** | Not in OpenHiggsBolt |
| **Deployment Status** | ALL STOPPED — Was running Vite dev server (broken) |
| **Notes** | All 3 versions stopped. Vite dev server failed in production. |

---

### 8. smartchat-remix — STOPPED (All Versions Inactive)

| Property | Value |
|----------|-------|
| **Service Name** | smartchat-remix |
| **Display Name** | SmartChat Remix |
| **Owning Repository** | Unknown (external) |
| **Branch** | Unknown |
| **Source Directory** | Not in OpenHiggsBolt |
| **Deployment Status** | ALL STOPPED — Was running Vite dev server (broken) |
| **Notes** | All 4 versions stopped. Vite dev server failed in production. |

---

### 9. director — NO DEPLOYMENT (Disks Exist)

| Property | Value |
|----------|-------|
| **Service Name** | director |
| **Display Name** | Director |
| **Persistent Disks** | director-data (5Gi, /data), director-db-data-c37l2ahu (5Gi, /var/lib/postgresql/data) |
| **Deployment Status** | NO DEPLOYMENT — Disks exist, no active deployment |
| **Verification Status** | NOT DEPLOYED |

---

### 10. smartwarmupai — NO DEPLOYMENT (Disk Exists)

| Property | Value |
|----------|-------|
| **Service Name** | smartwarmupai |
| **Persistent Disk** | smartwarmupai-data (20Gi, /data) |
| **Deployment Status** | NO DEPLOYMENT — Disk exists |
| **Verification Status** | NOT DEPLOYED |

---

### 11. postmill — NO EVIDENCE

| Property | Value |
|----------|-------|
| **Service Name** | postmill |
| **Deployment Status** | NO EVIDENCE — No deployment, no disk, no source found |
| **Verification Status** | UNKNOWN |

---

### 12. smartvideo-personalization-discovery — NO EVIDENCE

| Property | Value |
|----------|-------|
| **Service Name** | smartvideo-personalization-discovery |
| **Deployment Status** | NO EVIDENCE — No deployment found |
| **Verification Status** | UNKNOWN |

---

## Summary Table

| Service | Status | Deployment | Disk | Verified |
|---------|--------|------------|------|----------|
| openchatcut (SmartChat) | ACTIVE v8 | ✅ | ✅ | ✅ VERIFIED |
| smartvideo-smartsales-ai (SmartReports) | ACTIVE v8 | ✅ | ✅ | ⚠️ PENDING (onboarding) |
| decroche | ACTIVE v8 | ✅ | ✅ | ❓ UNVERIFIED |
| agentsdr (SmartAgentSDR) | MISSING | ❌ | ✅ (disk) | ❌ NOT DEPLOYED |
| smartvid-downloader | MISSING | ❌ | ✅ (disk) | ❌ NOT DEPLOYED |
| opengrab-worker | MISSING | ❌ | ✅ (disk) | ❌ NOT DEPLOYED |
| smartchat-go | STOPPED | ❌ | ✅ (disk) | ❌ BROKEN |
| smartchat-remix | STOPPED | ❌ | ✅ (disk) | ❌ BROKEN |
| director | MISSING | ❌ | ✅ (disks) | ❌ NOT DEPLOYED |
| smartwarmupai | MISSING | ❌ | ✅ (disk) | ❌ NOT DEPLOYED |
| postmill | UNKNOWN | ❌ | ❌ | ❓ UNKNOWN |
| smartvideo-personalization-discovery | UNKNOWN | ❌ | ❌ | ❓ UNKNOWN |

---

## Verification Status Definitions

- **VERIFIED**: Deployment running, health checks pass, serving traffic correctly
- **PENDING**: Deployment running but requires manual action (onboarding, config)
- **UNVERIFIED**: Deployment exists but not validated
- **NOT DEPLOYED**: Disk exists but no active deployment
- **BROKEN**: Deployment exists but fundamentally broken (wrong entrypoint, crashes)
- **UNKNOWN**: No evidence found