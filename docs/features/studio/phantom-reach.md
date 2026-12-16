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
  - apps/phantomreach-brand/gateway/keyPush.mjs
  - apps/phantomreach-brand/theme/build-theme.mjs
  - apps/phantomreach-brand/next.config.js
  - apps/phantomreach-brand/beam/app.py
  - apps/phantomreach-brand/free-audit/src/audit.mjs
  - apps/phantomreach-brand/free-audit/src/safeFetch.mjs
  - apps/phantomreach-brand/free-audit/src/routes.mjs
  - apps/phantomreach-brand/free-audit/src/browser/worker.mjs
  - apps/phantomreach-brand/free-audit/src/browser/proxy.mjs
  - apps/phantomreach-brand/free-audit/src/checks/browser.mjs
  - apps/phantomreach-brand/free-audit/src/checks/footprint.mjs
  - apps/phantomreach-brand/free-audit/src/public/sources.mjs
  - apps/phantomreach-brand/free-audit/src/summary.mjs
  - apps/phantomreach-brand/free-audit/src/narrate.mjs
  - app/api/phantomreach/session/route.ts
  - docs/PHANTOMREACH_DEPLOYMENT.md
  - apps/phantomreach-brand/Dockerfile
  - apps/phantomreach-brand/free-audit/src/export/docx.mjs
  - apps/phantomreach-brand/free-audit/src/export/pptx.mjs
  - apps/phantomreach-brand/free-audit/src/export/xlsx.mjs
  - apps/phantomreach-brand/free-audit/src/annotate.mjs
  - apps/phantomreach-brand/free-audit/src/checks/market.mjs
  - apps/phantomreach-brand/free-audit/src/public/keyed.mjs
  - apps/phantomreach-brand/free-audit/src/video-script.mjs
  - apps/phantomreach-brand/free-audit/video/ReportVideo.jsx
  - apps/phantomreach-brand/free-audit/video/main.jsx
  - apps/phantomreach-brand/patches/per-person-openai.mjs
  - apps/phantomreach-brand/patches/files/public-only-fetch.ts
  - apps/phantomreach-brand/gateway/auditInput.mjs
---

## What it does
Audits a local business from its name: Google Business Profile, reviews, competitors, website speed, tech stack and social presence in one report, with an optional AI-written summary. Reports download as PDF, DOCX, PPTX or XLSX.

It also includes a **free site audit** that needs no API keys: enter any business website (sidebar > Free site audit) and the pod reads its public pages and scores search visibility, social tags, security and the TLS certificate, email domain setup (SPF/DMARC), broken links, accessibility (axe-core), conversion, content and video, brand colours, images and logo, the tone of the reviews on the site, and local business details, with a ranked fix list, a printable report and a JSON download. It also reads keyless public data (the address on a map, nearby competitors, Wikidata and GLEIF records, recent news, public Bluesky and Mastodon profiles) and opens each report with an "In plain English" card: strengths, weaknesses, quick wins, the services the gaps point to and a proposal outline. If the person has saved their own OpenAI key in the API settings, that card also gets a short written paragraph made with their key; without one it still appears. Auditing a site again shows how much its first screen changed. A real browser in the pod also adds desktop and phone screenshots, Lighthouse speed scores, measured colour contrast and mobile layout checks; if the browser is unavailable that part is skipped and the report says so.

The free site audit also gives **Word, PowerPoint and Excel downloads**, **annotated first-screen screenshots** (numbered pins on small tap targets, tiny text, low contrast, sideways overflow and images without alt text), an **ROI estimate** card (runs in the browser, illustrative only) and a **Video report**: a 30 to 60 second MP4 (WebM fallback) of the audit that the person's own browser renders with Remotion's web renderer, so the pod does no rendering and stores nothing. An optional voiceover is made by the pod with the person's own OpenAI key (spoken text is built from the audit on the server, 10 per hour per person). Optional **market context** (YouTube channel, US Census ZIP data, GeoNames, FRED, BLS) appears only for the lookups whose key the operator set on the pod.

The main audit's own AI narrative also uses the person's own OpenAI key: a build-time patch (`patches/per-person-openai.mjs`, applied to a copy of upstream in the Dockerfile, never to `apps/phantomreach`) reads the key from a header the gateway adds from that person's in-memory key; with no key the narrative is skipped.

## Where in the app
Studio menu > Finish > Marketing & Outreach > Phantom Reach. Anyone can open the tab; people without SmartVideo full access see an Unlock button instead of the service.

## Depends on
- The vendored PhantomReach service (`apps/phantomreach`, AGPL-3.0, unmodified), hosted as **one Beam pod shared with smartvid.app** behind a Netlify proxy on its own subdomain (`phantomreach.smartvid.app`). It needs a host with a persistent disk (SQLite), so it is not part of the Netlify build. Steps: `docs/PHANTOMREACH_DEPLOYMENT.md`.
- `PHANTOMREACH_URL` (https origin of the service; also allowed in the CSP `frame-src`) and `PHANTOMREACH_SSO_SECRET` (at least 32 characters, the same value as the Beam secret and as on smartvid.app) on this site. `app/api/phantomreach/session` uses them to sign a 60-second token; the gateway in the pod verifies it. The pod holds no Clerk keys.
- Upstream's data-source keys (Google Places and others), set once in the service's Settings page. Its AI-written summary is different: in this deployment it uses the signed-in person's own OpenAI key (see above) and never a key set on the pod (`LLM_PROVIDER=openai` in the image); a key typed into the service's Settings is tested but not used for it. Everyone with access, on both sites, shares one audit history and one set of saved keys.

- The person's own OpenAI key (optional, free site audit only): this site's server reads it from their encrypted account record (`getOpenAiKeyForUser`) and passes it to the pod in `app/api/phantomreach/session` over a signed, 60-second, single-use request (`gateway/keyPush.mjs`). It never goes to the browser, is held in the pod's memory only (12 hours) and is used only for that person's audits. No platform key, no fallback; a failed push never blocks the sign-in. No new setting: it is signed with a key derived from `PHANTOMREACH_SSO_SECRET`.
- Optional operator keys on the pod for the free audit's market context: `YOUTUBE_API_KEY`, `CENSUS_API_KEY` (`CENSUS_ACS_YEAR`), `GEONAMES_USERNAME`, `FRED_API_KEY`, `BLS_API_KEY` (BLS also works without a key). `REMOTION_LICENSE_KEY` (default `free-license`) is the Remotion licence key for the video report; set it to the company licence key. `OPENAI_TTS_MODEL` picks the voiceover model.
- The free site audit (`apps/phantomreach-brand/free-audit`) needs no keys and no extra settings; finished audits are kept 60 days in `/data/free-audits` on the pod's disk and each person sees only their own. `FREE_AUDIT=0` turns it off.

- Public addresses only: the gateway refuses a private, loopback, metadata or non-web address typed into New audit (`apps/phantomreach-brand/gateway/auditInput.mjs`), and the build-time patch adds a public-only fetch to the service (`src/lib/public-only-fetch.ts` via `src/instrumentation.ts`, on every request and redirect hop). Known gap in the service: DNS rebinding (the free audit pins the address and has none). The gateway also answers a malformed request target with 400 and limits request bodies (10 MB; 64 KB for starting an audit).

## Look and feel
The service is restyled to this app's dark / lime scheme by a stylesheet the gateway injects into every page (`apps/phantomreach-brand/theme`), so the vendored `apps/phantomreach` is never edited. The buttons are filled lime (`#d9ff00`, dark text) in the service, in the free audit and in this tab's own Unlock button. Exported PDF / Word / PowerPoint / Excel reports of the main audit are not themed; they use the colors under the service's Settings > Report Branding (default: upstream's purple).

## Known limits
- The overall score is still calculated when most data sources are unavailable (a keyless audit scores about 71/100); the Audit Coverage section says what was actually checked.
- A few labels come from upstream's hosted edition ("Pro/Agency", "Uses 1 audit credit") and do not apply: there are no credits or plans here.

- The free site audit reads the pages a site serves without running them, and a real browser in the pod then adds screenshots, Lighthouse and colour contrast; sites that draw their content in the browser are covered by that second look, and if the browser is unavailable the report says so. It does not include Google reviews or private analytics. It refuses addresses that point to private or internal networks. The public data sources (map, records, news, social) are keyless but rate-limited and incomplete; one that is down is skipped and noted. Map data is © OpenStreetMap contributors.

- The video report needs WebCodecs in the person's browser (recent Chrome or Edge, Firefox 130+, Safari 26+); other browsers get a message and no video. Remotion is source-available under its own licence (see `THIRD_PARTY_NOTICES.md`), and its usage metering calls `www.remotion.pro` from the browser.

## How to test
- `npm run test:phantomreach-gateway` (gateway, token and theme checks), `npm run test:phantomreach-free-audit` (the free audit: fetch guard, checks against fixture sites, public-data sources, summary and narrator, job store and routes), `npm run verify:phantomreach -- <upstream clone>` and `npx vitest run tests/phantomreach`.
- With `PHANTOMREACH_URL` or the secret unset the tab says it is not set up; signed out it shows Unlock; as a buyer it frames the service's Audits page.
