# SmartDrama: handoff for the next coding agent

## What was built

| What | Where |
| --- | --- |
| Standalone app (AID Studio, MIT): English, Clerk-only sign-in, per-user MuAPI key, studio model picker | `apps/smartdrama/` (Java backend, `frontend/web`, `frontend/admin`, `sql/`) |
| Beam VM install from this repository | `apps/smartdrama/deploy/beam-vm-install.sh`, `deploy/BEAM_VM.md` |
| Sign-in set-up | `deploy/CLERK_SIGN_IN.md` |
| Feature status, feature by feature | `PARITY.md` |
| The studio inside both apps (AI Micro Drama entry) | Web export `scripts/build-smartdrama-app.mjs` (OpenHiggsBolt, served at `/smartdrama-app`), framed by `components/SmartDramaStudio.jsx`; remix-new-editor proxies `/smartdrama-app` to go.smartvid.app |
| Built-in step-by-step studio and its gateway | OpenHiggsBolt `src/apps/microdrama/`, `apps/microdrama/` (`STUDIO_API.md`); remix `src/components/studios/MicroDramaStudio/` |

Naming: the built-in studio is "AI Micro Drama" in OpenHiggsBolt and "SmartDrama" in remix-new-editor. The standalone app is SmartDrama.

## Untested

- Nothing has run against the real MuAPI. Tests use a fake MuAPI and a fake Clerk.
- The Beam VM install, custom domains and real Clerk production sign-in.
- The built-in step-by-step flow against a deployed gateway.
- Everything marked "unverified" or "broken" in `PARITY.md`, including all admin console screens.

## Remaining steps

1. Install on a Beam VM: follow `deploy/BEAM_VM.md`.
2. Domains: `smartdrama.smartvid.app` and `microdrama.go.smartvid.app` (Cloudflare Tunnel or your own proxy, see BEAM_VM.md).
3. Clerk: set `AID_CLERK_INSTANCES` with both apps' instances and origins.
4. Test with a real MuAPI key, starting with one cheap item per feature. This spends credits.
5. smartvid.app `/signin` ignores `redirect_url`, so users are not sent back to the studio after signing in. Fix in remix-new-editor.
6. Set the menu env var on each Netlify site and redeploy, only after sign-in works.
7. Confirm the logo and branding with the owner.
8. Translate the remaining Chinese (database content such as asset categories and the price list; see `PARITY.md`).
9. Old gateway: the deployed Beam gateway only has `/jobs`. Redeploy `apps/microdrama/beam_app.py`; "Step by step" then appears by itself. Both apps hide it until `/projects` answers.

## Open review findings (from the pull request bots, not fixed)

- `apps/microdrama/gateway/actions.py`: a MuAPI submit whose response is lost is not recorded, so a retry can pay twice. Fix before redeploying the gateway.
- remix `MicroDramaStudio/studioAdapter.js`: a failed autosave does not mark the draft dirty.
- remix `MicroDramaStudio/project.js`: a late response can replace a newer project selection; polling has no retry limit.

The last two need the new gateway, so they are not reachable today. Read the pull requests for any later findings.
