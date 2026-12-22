# Beam Deployment Status — OpenHiggsBolt (Workspace: c5880882-d0df-4abf-99df-d2febbc5d8a0)

**Date**: 2026-12-22  
**Beam Context**: default  
**Workspace**: 6004c5  

---

## ✅ ACTIVE Deployments

| Service | Version | Stub ID | URL | Status |
|---------|---------|---------|-----|--------|
| **openchatcut (SmartChat)** | v8 | `510fa2be-a13a-43ec-9f0a-b510de9bcbc6` | `https://510fa2be-a13a-43ec-9f0a-b510de9bcbc6-5199.app.beam.cloud` | ✅ RUNNING — Vite preview server healthy |
| **smartvideo-smartsales-ai (SmartReports)** | v8 | `7c4eb0db-6332-49d2-bf20-fea40ccda393` | `https://7c4eb0db-6332-49d2-bf20-fea40ccda393-8080.app.beam.cloud` | ✅ RUNNING — Needs manual onboarding |

---

## 🔧 SmartChat (openchatcut) — FIXED

**Problem**: Upstream `docker/entrypoint.sh` ran Vite **dev server** (`vite`), causing "Failed to load url /@fs/src/main.tsx" in production containers.

**Fix Applied**: Updated `apps/openchatcut/docker/beam-entrypoint.sh` to run **Vite preview server**:
```bash
npx vite preview --config config/vite.config.ts --port 5198 --host 0.0.0.0
```
Socat bridges public port 5199 → internal 5198.

**Health Check**: Vite preview server ready:
- `Local: http://localhost:5198/`
- `Network: http://192.168.1.56:5198/`

---

## 🌐 Required Netlify Environment Variable

**Set this in Netlify Dashboard → Site Settings → Environment Variables:**

```bash
NEXT_PUBLIC_SMARTCHAT_URL=https://510fa2be-a13a-43ec-9f0a-b510de9bcbc6-5199.app.beam.cloud
```

**Why**: The SmartChat tab (Finish > Edit) frames the editor from this URL. The CSP `frame-src` in `middleware.js` uses `NEXT_PUBLIC_SMARTCHAT_URL` (fallback to `SMARTAGENTSDR_URL` pattern). Without it, the tab shows "SmartChat is not available yet".

**Security Note**: This is a `NEXT_PUBLIC_*` variable so it reaches the browser, which is required for iframe embedding. The actual Beam deployment is gated by `OPENCHATCUT_TRUSTED_HOST_SUFFIX=.app.beam.cloud` and the upstream editor auth checks Host/Origin.

---

## 📋 SmartReports (smartvideo-smartsales-ai) — Needs Manual Onboarding

**URL**: `https://7c4eb0db-6332-49d2-bf20-fea40ccda393-8080.app.beam.cloud`

**Stack**: FrankenPHP 8.5.12 + Caddy on port 8080 (Symfony/Doctrine)

**Onboarding Steps** (must be done manually in browser):
1. Open the URL above in browser
2. Complete the onboarding wizard:
   - Database setup (Doctrine migrations auto-run)
   - Create admin user
   - Configure app settings
   - Add API keys (if required)
3. The app is "Installed. Open the instance in a browser: the onboarding sets it up step by step."

---

## 🧹 Cleanup Done

| Removed | Reason |
|---------|--------|
| openchatcut v7 (inactive) | Old broken deployment with Vite dev server |
| openchatcut v6 (inactive) | Old broken deployment with Vite dev server |
| openchatcut v5 (inactive) | Original broken deployment |
| smartchat-go v1-v3 (all) | All broken (Vite dev server failures) |
| smartchat-remix v1-v3 (all) | All broken (Vite dev server failures) |

---

## 📁 Files Modified

1. **`apps/openchatcut/docker/beam-entrypoint.sh`** — Changed from `vite` (dev) to `vite preview` (production)
2. **`middleware.js`** — Added `SMARTCHAT_FRAME` CSP support for `NEXT_PUBLIC_SMARTCHAT_URL`
3. **`.env.example`** — Added `NEXT_PUBLIC_SMARTCHAT_URL=` documentation

---

## ✅ Verification Checklist

- [x] openchatcut v8 ACTIVE, Vite preview server healthy
- [x] smartvideo-smartsales-ai v8 ACTIVE, container running
- [x] CSP `frame-src` includes `SMARTCHAT_FRAME` for SmartChat iframe
- [x] Old broken deployments cleaned up
- [ ] **NEXT_PUBLIC_SMARTCHAT_URL set in Netlify** (manual step)
- [ ] **SmartReports onboarding completed in browser** (manual step)

---

## 🔗 Quick Links

| Service | URL |
|---------|-----|
| SmartChat Editor | https://510fa2be-a13a-43ec-9f0a-b510de9bcbc6-5199.app.beam.cloud |
| SmartReports Onboarding | https://7c4eb0db-6332-49d2-bf20-fea40ccda393-8080.app.beam.cloud |
| Netlify Env Vars | https://app.netlify.com/sites/<your-site>/settings/env |