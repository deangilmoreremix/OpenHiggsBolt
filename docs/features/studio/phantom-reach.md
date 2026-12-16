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
  - apps/phantomreach-brand/Dockerfile
---

## What it does
Audits a local business from its name: Google Business Profile, reviews, competitors, website speed, tech stack and social presence in one report, with an optional AI-written summary. Reports download as PDF, DOCX, PPTX or XLSX.

## Where in the app
Studio menu > Finish > Marketing & Outreach > Phantom Reach. Anyone can open the tab; people without SmartVideo full access see an Unlock button instead of the service.

## Depends on
- The vendored PhantomReach service (`apps/phantomreach`, AGPL-3.0, unmodified) running on its own subdomain: `NEXT_PUBLIC_PHANTOMREACH_URL`. It needs a host with a persistent disk (SQLite), so it is not part of the Netlify build.
- The access gateway in front of it (`apps/phantomreach-brand/gateway`), configured with this site's Clerk keys and `HOST_ORIGINS`, so only signed-in buyers reach it.
- Upstream's own data-source and AI keys, set in the service's Settings page or its environment.

## How to test
- `npm run test:phantomreach-gateway` (gateway tests) and `npm run verify:phantomreach -- <upstream clone>`.
- With `NEXT_PUBLIC_PHANTOMREACH_URL` unset the tab says it is not set up; signed out it shows Unlock; as a buyer it frames the service's Audits page.
