---
name: Phantom Reach
area: studio
status: beta
added: 2026-12-16
pr: deangilmoreremix/openhiggsbolt#0
route: Studio menu > Finish > Marketing & Outreach > Phantom Reach (/studio/phantomreach)
code:
  - src/apps/phantomreach/PhantomReach.jsx
  - components/StandaloneShell.js
  - components/studioMenuGroups.js
  - middleware.js
  - apps/phantomreach/UPSTREAM.md
  - apps/phantomreach-brand/README.md
  - apps/phantomreach-brand/gateway/gateway.mjs
  - apps/phantomreach-brand/gateway/ssoToken.mjs
  - apps/phantomreach-brand/theme/build-theme.mjs
  - apps/phantomreach-brand/next.config.js
  - apps/phantomreach-brand/beam/app.py
  - app/api/phantomreach/session/route.ts
  - docs/PHANTOMREACH_DEPLOYMENT.md
  - apps/phantomreach-brand/Dockerfile
---

## What it does
Audits a local business from its name: Google Business Profile, reviews, competitors, website speed, tech stack and social presence in one report, with an optional AI-written summary. Reports download as PDF, DOCX, PPTX or XLSX.

## Where in the app
Studio menu > Finish > Marketing & Outreach > Phantom Reach. Anyone can open the tab; people without SmartVideo full access see an Unlock button instead of the service.

## Depends on
- The vendored PhantomReach service (`apps/phantomreach`, AGPL-3.0, unmodified), hosted as **one Beam pod shared with smartvid.app** behind a Netlify proxy on its own subdomain (`phantomreach.smartvid.app`). It needs a host with a persistent disk (SQLite), so it is not part of the Netlify build. Steps: `docs/PHANTOMREACH_DEPLOYMENT.md`.
- `PHANTOMREACH_URL` (https origin of the service; also allowed in the CSP `frame-src`) and `PHANTOMREACH_SSO_SECRET` (at least 32 characters, the same value as the Beam secret and as on smartvid.app) on this site. `app/api/phantomreach/session` uses them to sign a 60-second token; the gateway in the pod verifies it. The pod holds no Clerk keys.
- Upstream's own data-source and AI keys, set once in the service's Settings page. Everyone with access, on both sites, shares one audit history and one set of saved keys.

## Look and feel
The service is restyled to this app's dark / lime scheme by a stylesheet the gateway injects into every page (`apps/phantomreach-brand/theme`), so the vendored `apps/phantomreach` is never edited. Exported PDF / Word / PowerPoint / Excel reports are not themed; they use the colors under the service's Settings > Report Branding (default: upstream's purple).

## Known limits
- The overall score is still calculated when most data sources are unavailable (a keyless audit scores about 71/100); the Audit Coverage section says what was actually checked.
- A few labels come from upstream's hosted edition ("Pro/Agency", "Uses 1 audit credit") and do not apply: there are no credits or plans here.

## How to test
- `npm run test:phantomreach-gateway` (gateway, token and theme checks), `npm run verify:phantomreach -- <upstream clone>` and `npx vitest run tests/phantomreach`.
- With `PHANTOMREACH_URL` or the secret unset the tab says it is not set up; signed out it shows Unlock; as a buyer it frames the service's Audits page.
