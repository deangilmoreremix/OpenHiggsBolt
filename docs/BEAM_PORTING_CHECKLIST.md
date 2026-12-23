# Beam Porting Checklist — remix-new-editor

**Target Repository**: https://github.com/deangilmoreremix/remix-new-editor  
**Source Repository**: OpenHiggsBolt (this repo)  
**Date**: 2026-12-22  
**Beam Workspace**: `c5880882-d0df-4abf-99df-d2febbc5d8a0` (context: `default`, workspace: `6004c5`)

---

## Purpose

This checklist documents what must be ported from OpenHiggsBolt's Beam infrastructure to `remix-new-editor` so both applications can share Beam services **without creating duplicate deployments**. The goal is a single Beam workspace serving both frontends.

---

## 1. Shared Beam Infrastructure (Port Once)

| Component | Source Location | Port To | Status |
|-----------|-----------------|---------|--------|
| **Beam workspace config** | `scripts/deploy-beam.sh` (service definitions) | `scripts/deploy-beam.sh` | ✅ Ready |
| **Endpoint registration** | `scripts/beam-deploy-registered.mjs` | `scripts/beam-deploy-registered.mjs` | ✅ Ready |
| **Cost policy validation** | `scripts/deploy-beam.sh validate` | `scripts/deploy-beam.sh validate` | ✅ Ready |
| **Audit script** | `scripts/beam-audit-all.sh` | `scripts/beam-audit-all.sh` | ✅ Ready |
| **Cost report** | `scripts/beam-cost-report.sh` | `scripts/beam-cost-report.sh` | ✅ Ready |
| **Status report** | `scripts/beam-status-all.sh` | `scripts/beam-status-all.sh` | ✅ Ready |
| **Rollback helper** | `scripts/beam-rollback.sh` | `scripts/beam-rollback.sh` | ✅ Ready |
| **Idle verification** | `scripts/beam-verify-idle.sh` | `scripts/beam-verify-idle.sh` | ✅ Ready |

**Action**: Copy the above scripts to `remix-new-editor/scripts/`. No modifications needed — they use the Beam CLI which is workspace-agnostic.

---

## 2. Shared Services (Deploy Once, Use from Both)

These services are deployed in the shared Beam workspace. **Do not deploy a second copy** in remix-new-editor.

| Service | Beam Name | OpenHiggsBolt Config | remix-new-editor Integration |
|---------|-----------|----------------------|------------------------------|
| **opengrab-worker** | `opengrab-worker` | Not in mainline (worktree only) | ✅ Primary consumer — uses `MEDIA_DOWNLOADER=opengrab` |
| **smartvid-downloader** | `smartvid-downloader` | `apps/smartvid` (as `VIDBEE_*` in remix) | ✅ Uses `VIDBEE_GATE_TOKEN` / `VIDBEE_WEB_URL` |
| **smartvideo-smartsales-ai** | `smartvideo-smartsales-ai` | External (vendored) | ✅ SmartReports |
| **smartchat-go** | `smartchat-go` | External | ⚠️ Stopped (Vite dev server broken) |
| **smartchat-remix** | `smartchat-remix` | External | ⚠️ Stopped (Vite dev server broken) |
| **decroche** | `decroche` | Worktree only | Unknown |
| **smartvideo-smartsales-ai** | `smartvideo-smartsales-ai` | External | SmartReports |

**Action**: In remix-new-editor, only configure environment variables to point to the shared Beam endpoints. **Do not run `beam deploy`** for these services.

---

## 3. Application-Specific Services (Deploy Per App)

These services must be deployed separately for each app because they use app-specific databases, authentication, and domains.

| Service | OpenHiggsBolt Config | remix-new-editor Config | Notes |
|---------|----------------------|-------------------------|-------|
| **agentsdr (SmartAgentSDR)** | `apps/agentsdr/beam/app.py:pod` | Separate deployment | Separate databases, separate Clerk app |
| **smartvid-downloader** | `apps/smartvid/Dockerfile.beam` (as `SMARTVID_*`) | Same image, `VIDBEE_*` env vars | Shared image, different env vars |
| **openchatcut (SmartChat)** | `apps/openchatcut/Dockerfile.beam` | Same image, different origin | Separate deployments per app |
| **director** | Not deployed | Not deployed | Disks exist |
| **smartwarmupai** | Not deployed | Not deployed | Disk exists |

---

## 4. Environment Variable Contracts

### Shared Services (One set of Beam secrets, both apps read)

| Variable | Location | OpenHiggsBolt | remix-new-editor |
|----------|----------|---------------|------------------|
| `MEDIA_WORKER_SECRET` | Beam secret + app server | ✅ | ✅ |
| `MEDIA_APP_ID` | App server | `ohb` | `remix` |
| `VIDBEE_GATE_TOKEN` | Beam secret + app server | ❌ | ✅ |
| `SMARTVID_GATE_TOKEN` | Beam secret + app server | ✅ | ❌ |
| `SMARTVID_WEB_URL` | App server | ✅ | ✅ |
| `VIDBEE_WEB_URL` | App server | ❌ | ✅ |
| `VIDBEE_PER_USER` | App server | ❌ | ✅ |
| `SMARTVID_PER_USER` | App server | ✅ | ❌ |

### Application-Specific (Each app deploys its own)

| Variable | OpenHiggsBolt | remix-new-editor |
|----------|---------------|------------------|
| `SMARTAGENTSDR_URL` / `NEXT_PUBLIC_AGENTSDR_URL` | Own deployment | Own deployment |
| `SMARTAGENTSDR_SSO_SECRET` | Own Beam secret | Own Beam secret |
| `NEXT_PUBLIC_SMARTCHAT_URL` | Own deployment | Own deployment |
| `SMARTCHAT_URL` / `NEXT_PUBLIC_SMARTCHAT_URL` | Own deployment | Own deployment |
| `SMARTVID_WEB_URL` | Own deployment | Own deployment |
| `VIDBEE_WEB_URL` | ❌ | Own deployment |

---

## 5. Authentication & Entitlement Differences

| Feature | OpenHiggsBolt | remix-new-editor |
|---------|---------------|------------------|
| **Clerk App** | `smartvid.app` / `go.smartvid.app` | Separate Clerk app |
| **Entitlements** | `smart_agent_sdr`, `video_outreach` | `video_outreach`, `smartchat`, `smartreports` |
| **SSO Secret** | `SMARTAGENTSDR_SSO_SECRET` (Beam secret) | Separate secret per app |
| **Gate Secret** | `SMARTVID_GATE_TOKEN` (Beam) | `VIDBEE_GATE_TOKEN` (Beam) |

---

## 6. Repository-Specific Paths

| OpenHiggsBolt Path | remix-new-editor Path | Notes |
|--------------------|-----------------------|-------|
| `apps/agentsdr` | `apps/agentsdr` | Same structure |
| `apps/smartvid` | `apps/vidbee` | Different name (`smartvid` vs `vidbee`) |
| `apps/openchatcut` | `apps/openchatcut` | Same |
| `scripts/deploy-beam.sh` | `scripts/deploy-beam.sh` | Shared |
| `scripts/beam-deploy-registered.mjs` | `scripts/beam-deploy-registered.mjs` | Shared |
| `apps/agentsdr/beam/app.py` | `apps/agentsdr/beam/app.py` | Same |
| `apps/smartvid/Dockerfile.beam` | `apps/vidbee/Dockerfile.beam` | Different app name |

---

## 7. Tenant Isolation Requirements

| Requirement | Implementation |
|-------------|----------------|
| **Database isolation** | Each app deploys its own `agentsdr` pod with its own PostgreSQL disk |
| **Beam secrets** | Shared services use same secrets; app-specific services use separate secrets |
| **Clerk organizations** | Separate Clerk apps per frontend |
| **Entitlement mapping** | Separate `STRIPE_PRODUCT_MAP` per app |
| **CSP frame-src** | Each app's `middleware.js` allows only its own Beam origins |

---

## 8. BYOK (Bring Your Own Key) Isolation

| Service | OpenHiggsBolt | remix-new-editor |
|---------|---------------|------------------|
| **Smartvid Downloader** | Visitor enters own OpenAI key in app | Visitor enters own OpenAI key in app |
| **SmartAgentSDR** | Customer's OpenRouter key | Customer's OpenRouter key |
| **SmartChat** | Customer's API keys | Customer's API keys |

**Isolation**: Each customer's keys are stored encrypted per-app (different `INTEGRATION_CREDENTIALS_KEY` per app). No cross-app key leakage.

---

## 9. Porting Steps (Order Matters)

1. **Copy shared scripts** to `remix-new-editor/scripts/`:
   - `scripts/deploy-beam.sh`
   - `scripts/beam-deploy-registered.mjs`
   - `scripts/beam-audit-all.sh`
   - `scripts/beam-cost-report.sh`
   - `scripts/beam-status-all.sh`
   - `scripts/beam-rollback.sh`
   - `scripts/beam-verify-idle.sh`

2. **Update `.env.example`** in remix-new-editor with remix-specific variables (use `VIDBEE_*` prefix for Smartvid, `NEXT_PUBLIC_SMARTCHAT_URL` for SmartChat).

3. **Deploy app-specific services** in remix-new-editor's context:
   - `beam deploy apps/agentsdr/beam/app.py:pod` (SmartAgentSDR)
   - `beam deploy apps/vidbee/Dockerfile.beam --name smartvid-downloader ...` (Smartvid)

4. **Configure remix-new-editor environment variables** in Netlify/Vercel:
   - Point to shared Beam endpoints (opengrab, smartvid, smartreports)
   - Set app-specific Beam URLs for agentsdr, openchatcut

4. **Update `middleware.js`** CSP `frame-src` to allow remix's own Beam origins.

5. **Run `beam-audit-all.sh`** in remix-new-editor to verify.

---

## 10. What NOT To Do

| ❌ Do Not Do | Reason |
|--------------|--------|
| Deploy `opengrab-worker` in remix-new-editor | Already deployed in shared workspace |
| Deploy `smartvid-downloader` with same name | URL would conflict; use same deployment |
| Copy `VIDBEE_GATE_TOKEN` to OpenHiggsBolt | Each app uses its own gate secret |
| Share `SMARTAGENTSDR_SSO_SECRET` | Each app needs its own SSO secret |
| Use same Clerk app | Separate auth domains |
| Share `SMARTAGENTSDR_SSO_SECRET` | Each app needs its own SSO secret |
| Deploy duplicate `smartvideo-smartsales-ai` | Already running in shared workspace |

---

## 11. Verification After Porting

Run these in remix-new-editor after porting:

```bash
# 1. Verify scripts work
./scripts/beam-audit-all.sh
./scripts/beam-cost-report.sh
./scripts/beam-status-all.sh

# 2. Validate deploy config
./scripts/deploy-beam.sh validate

# 3. Check shared services are reachable
curl -I https://<opengrab-stub>-3000.app.beam.cloud/health
curl -I https://<smartvid-stub>-3000.app.beam.cloud/health
curl -I https://<smartreports-stub>-8080.app.beam.cloud/health

# 4. Deploy remix-specific services
./scripts/deploy-beam.sh deploy agentsdr --apply
./scripts/deploy-beam.sh deploy smartvid-downloader --apply
./scripts/deploy-beam.sh deploy openchatcut --apply

# 5. Register endpoints
node scripts/beam-deploy-registered.mjs opengrab-worker <deployment-id>
node scripts/beam-deploy-registered.mjs smartvid-downloader <deployment-id>
node scripts/beam-deploy-registered.mjs agentsdr <deployment-id>
node scripts/beam-deploy-registered.mjs openchatcut <deployment-id>
```

---

## 12. Blockers / Open Questions

| # | Question | Status |
|---|----------|--------|
| 1 | Does remix-new-editor need its own `smartvideo-smartsales-ai`? | ❓ If yes, deploy separate; if no, share |
| 2 | Should `smartchat-go` / `smartchat-remix` be revived? | ❓ Currently stopped (Vite dev server broken) |
| 3 | Does remix-new-editor need its own `director`? | ❓ If not, share |
| 4 | Beam workspace limits on deployments/disks? | ❓ Check Beam limits |
| 5 | Remix-specific `director` disk needed? | ❓ |

---

## Summary: What Gets Duplicated vs Shared

| Category | Shared (1 deployment) | Per-App (2 deployments) |
|----------|----------------------|-------------------------|
| **opengrab-worker** | ✅ | ❌ |
| **smartvid-downloader** | ✅ (same image, diff env) | ❌ |
| **smartvideo-smartsales-ai** | ✅ | ❌ |
| **smartchat-go/remix** | ⚠️ Stopped | ⚠️ Stopped |
| **decroche** | ✅ | ❌ |
| **agentsdr** | ❌ | ✅ |
| **openchatcut** | ❌ | ✅ |
| **director** | ❓ | ❓ |
| **smartwarmupai** | ❓ | ❓ |

**Bottom line**: Only `agentsdr` and `openchatcut` need per-app deployments. Everything else is shared infrastructure.