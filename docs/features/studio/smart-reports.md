---
name: SmartReports
area: studio
status: beta
added: 2026-12-16
pr: deangilmoreremix/openhiggsbolt#0
route: Studio menu > Finish > Marketing & Outreach > SmartReports (/studio/smartreports)
code:
  - src/apps/smartreports/SmartReports.jsx
  - components/StandaloneShell.js
  - components/studioMenuGroups.js
  - middleware.js
  - apps/smartreports/UPSTREAM.md
  - apps/smartreports-brand/README.md
  - apps/smartreports-brand/gateway/gateway.mjs
  - apps/smartreports-brand/gateway/ssoToken.mjs
  - apps/smartreports-brand/gateway/keyPush.mjs
  - apps/smartreports-brand/theme/build-theme.mjs
  - apps/smartreports-brand/next.config.js
  - apps/smartreports-brand/beam/app.py
  - apps/smartreports-brand/free-audit/src/audit.mjs
  - apps/smartreports-brand/free-audit/src/safeFetch.mjs
  - apps/smartreports-brand/free-audit/src/routes.mjs
  - apps/smartreports-brand/free-audit/src/browser/worker.mjs
  - apps/smartreports-brand/free-audit/src/browser/proxy.mjs
  - apps/smartreports-brand/free-audit/src/checks/browser.mjs
  - apps/smartreports-brand/free-audit/src/checks/footprint.mjs
  - apps/smartreports-brand/free-audit/src/public/sources.mjs
  - apps/smartreports-brand/free-audit/src/summary.mjs
  - apps/smartreports-brand/free-audit/src/narrate.mjs
  - app/api/smartreports/session/route.ts
  - docs/SMARTREPORTS_DEPLOYMENT.md
  - apps/smartreports-brand/Dockerfile
  - apps/smartreports-brand/free-audit/src/export/docx.mjs
  - apps/smartreports-brand/free-audit/src/export/pptx.mjs
  - apps/smartreports-brand/free-audit/src/export/xlsx.mjs
  - apps/smartreports-brand/free-audit/src/annotate.mjs
  - apps/smartreports-brand/free-audit/src/checks/market.mjs
  - apps/smartreports-brand/free-audit/src/public/keyed.mjs
  - apps/smartreports-brand/free-audit/src/video-script.mjs
  - apps/smartreports-brand/free-audit/video/ReportVideo.jsx
  - apps/smartreports-brand/free-audit/video/main.jsx
  - apps/smartreports-brand/patches/per-person-openai.mjs
  - apps/smartreports-brand/patches/files/public-only-fetch.ts
  - apps/smartreports-brand/gateway/auditInput.mjs
  - src/lib/smartreports/handoff.ts
  - src/lib/smartsales/briefing.ts
  - src/apps/video-pages/LandingPagePicker.tsx
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/thumbnail-studio/ThumbnailStudio.tsx
  - src/shared/personalization/guided/SmartReportsAuditAction.tsx
  - apps/smartreports-brand/free-audit/src/handoff.mjs
  - apps/smartreports-brand/free-audit/src/ui/handoff.js
---

## What it does
Audits a local business from its name: Google Business Profile, reviews, competitors, website speed, tech stack and social presence in one report, with an optional AI-written summary. Reports download as PDF, DOCX, PPTX or XLSX.

It also includes a **free site audit** that needs no API keys: enter any business website (sidebar > Free site audit) and the pod reads its public pages and scores search visibility, social tags, security and the TLS certificate, email domain setup (SPF/DMARC), broken links, accessibility (axe-core), conversion, content and video, brand colours, images and logo, the tone of the reviews on the site, and local business details, with a ranked fix list, a printable report and a JSON download. It also reads keyless public data (the address on a map, nearby competitors, Wikidata and GLEIF records, recent news, public Bluesky and Mastodon profiles) and opens each report with an "In plain English" card: strengths, weaknesses, quick wins, the services the gaps point to and a proposal outline. If the person has saved their own OpenAI key in the API settings, that card also gets a short written paragraph made with their key; without one it still appears. Auditing a site again shows how much its first screen changed. A real browser in the pod also adds desktop and phone screenshots, Lighthouse speed scores, measured colour contrast and mobile layout checks; if the browser is unavailable that part is skipped and the report says so.

The free site audit also gives **Word, PowerPoint and Excel downloads**, **annotated first-screen screenshots** (numbered pins on small tap targets, tiny text, low contrast, sideways overflow and images without alt text), an **ROI estimate** card (runs in the browser, illustrative only) and a **Video report**: a 30 to 60 second MP4 (WebM fallback) of the audit that the person's own browser renders with Remotion's web renderer, so the pod does no rendering and stores nothing. An optional voiceover is made by the pod with the person's own OpenAI key (spoken text is built from the audit on the server, 10 per hour per person). Optional **market context** (YouTube channel, US Census ZIP data, GeoNames, FRED, BLS) appears only for the lookups whose key the operator set on the pod.

**New business audit and business profile.** The audit page starts from one form: the website (required) plus an optional business name, industry, area and radius, which steer the OpenStreetMap lookup for nearby competitors. A finished audit opens with a **Business profile** card so you can check what was collected before making reports: each row shows where it came from and whether it was found, looked for and not found, or could not be checked, and nothing is filled in from outside the audit. A **Cancel** button stops an audit that is waiting or running, a failed homepage is retried once, and asking again for the same address within a day shows your earlier audit with a button to run a fresh one. No API keys are needed. Operators can point the map lookups at their own servers with `NOMINATIM_URL`, `OVERPASS_URL` and `OSM_GAP_MS`.

**Site analysis, competitor comparison and video opportunities.** Every finding says when it was collected and where it was seen. Two cards join the audit: *Navigation, trust and structure* (menu, trust signals, a page for each service and for the town, how pages link together) and *Marketing opportunities* (ten kinds of video, each marked on the site, an opportunity or not applicable, with what was seen kept apart from the suggestion; newsletter signup; email records). When nearby competitors with a website are found on OpenStreetMap, up to three are read lightly (three pages, no browser) and compared on ten measures; anything that could not be measured shows as not measured, never as zero, and speed and mobile layout are not compared. A DNS lookup that fails or a link check that times out is reported as could not be checked, not as a fault. No API keys are needed.

**Marketing package** (a card on every finished audit) turns the audit's own findings into client-ready content with rules, with no key, no model and no outside service: a Word proposal (findings, SWOT, a 30, 60 and 90 day plan, three monthly packages with prices left for you to set, an illustrative ROI from numbers you can change), a 30-day content calendar and 10 blog ideas as CSV, video and sales scripts, an outreach email with three follow-ups plus re-engagement, nurture and booking emails, two picture cards, a brand kit, a QR code of the website and a standalone audit page. Each item is marked as a finding (measured on the public site) or a suggestion to review and edit. It invents no statistics and uses no private analytics, search rankings or revenue. Wording is rule-based, so treat it as a starting point. A **Listen** button reads the summary aloud with the browser's own speech.

**Market scan** (sidebar entry) takes a town, a kind of business and a radius and, with no keys, shows local competitors on a map, the areas that list none, businesses with no website, US demographics and purchasing power (Census), how crowded the industry is (County Business Patterns), industry wages and local unemployment (BLS), an opportunity score with reasons and a prospect CSV. The free audit also validates structured data, finds services and products, detects the platform and outdated libraries, flags duplicate content, blog freshness and video opportunities, grades security headers with the Mozilla Observatory, adds a business-identity card (GLEIF, Wikidata, SEC EDGAR), social activity for public Bluesky and Mastodon profiles and research links (Google Ads Transparency, Trends, Meta Ad Library), and reads a Search Console CSV export in the browser. Search Console, Analytics and YouTube Analytics are not connected directly (they need each client's Google sign-in).

The main audit's own AI narrative also uses the person's own OpenAI key: a build-time patch (`patches/per-person-openai.mjs`, applied to a copy of upstream in the Dockerfile, never to `apps/smartreports`) reads the key from a header the gateway adds from that person's in-memory key; with no key the narrative is skipped.

**Eight sections, market figures in the reports, free voice and brand kit.** A finished audit is grouped under eight headings (New business audit, Business overview, Competitors, Website and marketing findings, Marketing opportunities, Reports and downloads, Sales proposal, Audit history) with a sticky jump bar (one scrolling row on a phone). When you have run a Market scan for the same town and industry you typed on the audit, Report 2 and Report 4 carry a labelled, sourced section of its figures (competitor density, county saturation, area demographics, industry change, local unemployment); a figure the scan could not reach is shown as unavailable, and with no matching scan the reports say so. The Video report page has a **free browser voice** (no key): hear the script, speak it while the video plays, and download the script and SRT/WebVTT captions; the browser's speech cannot be recorded into the video file, so the file stays silent unless the OpenAI voiceover is added. **Brand kit** (in Reports and downloads) gives the logo, colours, fonts, words and pictures as the site shows them, as a web page and JSON, labelled as detected from the site.

## Next steps from an audit

A finished free audit has a "Use this audit" card. Create personalized video opens the video report page and Create outreach message jumps to Sales content, both inside the service. More actions appear only after this page answers the frame's hello with what it can open: **Practice sales pitch** (saves a SmartSales briefing with the audit's facts marked found or assumed, then opens SmartSales AI behind its own plan check), **Create personalized thumbnail** (opens the Thumbnail Studio designer with the business name, colour, logo and offer filled in, from a one-use session slot) **Personalize with this business** (opens the Personalization modal with no picture or video and its client form filled from the audit; you add the media, and the Smart Speech lines start from the website's own call to action and offer), **Start a Video Outreach campaign** (shown only when the website published a business email: adds the business to the Video Outreach campaign draft as a prospect and opens Video Outreach; nothing is sent, a campaign already generated is left alone, and if Video Outreach is open for editing in another tab nothing is added and the person is told, because that tab would overwrite it) and **Create video page** (opens Video Pages on Create from website with the https address in the box; nothing is read until the person presses Read my website). In Lead Finder's guided find-a-business step, a business with its own website has an **Audit website** link that opens `/studio/smartreports?website=&name=&place=`, which fills the new-audit form and starts nothing. The message between the frame and this page is text only, is accepted only from the frame's own window and origin, is capped in size and number, and is cleaned field by field; nothing is created, published or sent. Code: `src/lib/smartreports/handoff.ts`, the listener in `SmartReports.jsx`.

## Where in the app
Studio menu > Finish > Marketing & Outreach > SmartReports. Anyone can open the tab; people without SmartVideo full access see an Unlock button instead of the service.

## Depends on
- The vendored open-source service (`apps/smartreports`, AGPL-3.0, unmodified), hosted as **one Beam pod shared with smartvid.app** behind a Netlify proxy on its own subdomain (`smartreports.smartvid.app`). It needs a host with a persistent disk (SQLite), so it is not part of the Netlify build. Steps: `docs/SMARTREPORTS_DEPLOYMENT.md`.
- `SMARTREPORTS_URL` (https origin of the service; also allowed in the CSP `frame-src`) and `SMARTREPORTS_SSO_SECRET` (at least 32 characters, the same value as the Beam secret and as on smartvid.app) on this site. `app/api/smartreports/session` uses them to sign a 60-second token; the gateway in the pod verifies it. The pod holds no Clerk keys.
- Upstream's data-source keys (Google Places and others), set once in the service's Settings page. Its AI-written summary is different: in this deployment it uses the signed-in person's own OpenAI key (see above) and never a key set on the pod (`LLM_PROVIDER=openai` in the image); a key typed into the service's Settings is tested but not used for it. Everyone with access, on both sites, shares one audit history and one set of saved keys.

- The person's own OpenAI key (optional, free site audit only): this site's server reads it from their encrypted account record (`getOpenAiKeyForUser`) and passes it to the pod in `app/api/smartreports/session` over a signed, 60-second, single-use request (`gateway/keyPush.mjs`). It never goes to the browser, is held in the pod's memory only (12 hours) and is used only for that person's audits. No platform key, no fallback; a failed push never blocks the sign-in. No new setting: it is signed with a key derived from `SMARTREPORTS_SSO_SECRET`.
- Optional operator settings on the pod for the free audit and market scan: `SEC_EDGAR_CONTACT` (a name and email the SEC requires before SEC EDGAR is called), `YOUTUBE_API_KEY`, `CENSUS_API_KEY` (`CENSUS_ACS_YEAR`), `GEONAMES_USERNAME`, `FRED_API_KEY`, `BLS_API_KEY` (BLS also works without a key). `REMOTION_LICENSE_KEY` (default `free-license`) is the Remotion licence key for the video report; set it to the company licence key. `OPENAI_TTS_MODEL` picks the voiceover model.
- The free site audit (`apps/smartreports-brand/free-audit`) needs no keys and no extra settings; finished audits are kept 60 days in `/data/free-audits` on the pod's disk and each person sees only their own. `FREE_AUDIT=0` turns it off.

- Public addresses only: the gateway refuses a private, loopback, metadata or non-web address typed into New audit (`apps/smartreports-brand/gateway/auditInput.mjs`), and the build-time patch adds a public-only fetch to the service (`src/lib/public-only-fetch.ts` via `src/instrumentation.ts`, on every request and redirect hop). Known gap in the service: DNS rebinding (the free audit pins the address and has none). The gateway also answers a malformed request target with 400 and limits request bodies (10 MB; 64 KB for starting an audit).

## Look and feel
The service is restyled to this app's dark / lime scheme by a stylesheet the gateway injects into every page (`apps/smartreports-brand/theme`), so the vendored `apps/smartreports` is never edited. The buttons are filled lime (`#d9ff00`, dark text) in the service, in the free audit and in this tab's own Unlock button. Exported PDF / Word / PowerPoint / Excel reports of the main audit are not themed; they use the colors under the service's Settings > Report Branding (default: upstream's purple).

## Known limits
- The overall score is still calculated when most data sources are unavailable (a keyless audit scores about 71/100); the Audit Coverage section says what was actually checked.
- A few labels come from upstream's hosted edition ("Pro/Agency", "Uses 1 audit credit") and do not apply: there are no credits or plans here.

- The free site audit reads the pages a site serves without running them, and a real browser in the pod then adds screenshots, Lighthouse and colour contrast; sites that draw their content in the browser are covered by that second look, and if the browser is unavailable the report says so. It does not include Google reviews or private analytics. It refuses addresses that point to private or internal networks. The public data sources (map, records, news, social) are keyless but rate-limited and incomplete; one that is down is skipped and noted. Map data is © OpenStreetMap contributors.

- The video report needs WebCodecs in the person's browser (recent Chrome or Edge, Firefox 130+, Safari 26+); other browsers get a message and no video. Remotion is source-available under its own licence (see `THIRD_PARTY_NOTICES.md`), and its usage metering calls `www.remotion.pro` from the browser.

- The browser voice plays through the speakers only and cannot be mixed into the downloaded video. Online voices may send the words to the browser maker's speech service.
- Market figures in Reports 2 and 4 come from a Market scan run earlier for the same town and industry (matched by what was typed on the audit) and are as old as that scan. The brand kit is what the website shows, not a published brand guideline.

## Public data sources
- The market scan and the identity, social and security-grade cards use shared free public services (OpenStreetMap Nominatim and Overpass, US Census, BLS, Wikidata, GLEIF, GDELT, Bluesky, Mastodon, Mozilla Observatory). They are cached and spaced but have usage limits and are incomplete for small businesses; US figures apply only to US places. None were called from the sandbox, so the first live scan is the real test.

## How to test
- `npm run test:smartreports-gateway` (gateway, token and theme checks), `npm run test:smartreports-free-audit` (the free audit: fetch guard, checks against fixture sites, public-data sources, summary and narrator, job store and routes), `npm run verify:smartreports -- <upstream clone>` and `npx vitest run tests/smartreports`.
- With `SMARTREPORTS_URL` or the secret unset the tab says it is not set up; signed out it shows Unlock; as a buyer it frames the service's Audits page.

**Recommendations.** Every free audit now ends its summary with a Recommendations card built by fixed rules from the findings, with no model or key: strengths and weaknesses, where the business is ahead of or behind the competitors that were read, and the services to offer, strongest first. Each recommendation (website, search, video, social, content, reputation, email, brand) gives the action, the findings it rests on with the page or record and the time each was seen, and estimated impact, effort and priority. A 90-day plan spreads them over days 1 to 30, 31 to 60 and 61 to 90, each with a measure to watch. If a person's own OpenAI key or the operator's local model is available, it may add a written summary and short reasons; its answer is checked against the audit first, and a number, price, address or promise that is not in the audit gets the written part left out with a note.

**Six reports and downloads.** Every finished audit has a Reports and downloads card with six reports made from the one audit: the Comprehensive Business Audit, the Competitor Intelligence Report, the Website and Conversion Audit, the Marketing Opportunity Report, the 90-Day Marketing Action Plan and the Personalized Sales Proposal. Each opens as a web page (press Print / save as PDF for a PDF) and downloads as Word, PowerPoint and Excel, or all six come together as one package. Type your agency name, contact line, tagline and accent colour once and they go on every cover; they stay in your browser. Every statement is marked Verified (seen on the public site, with a numbered source and the day it was read), Recommendation (a suggestion) or Hypothetical (an illustration from numbers a person typed), and anything that could not be checked says so instead of being scored zero.

**Sales proposal and return illustration.** Every finished audit has a Sales proposal card. It starts from the services the audit recommended and every part is editable: rename a service, change what it covers and its deliverables, mark it one-time or monthly, type your own price, add custom services, and set the three package options Good, Better and Best, the timeline, the client's name and your notes. Prices start empty on purpose, and a package with an unpriced service says so instead of counting it as zero. Add the numbers for a return illustration (monthly visitors, current and target conversion rate, closing rate, average transaction value, gross margin and the marketing investment) and it shows additional leads and sales, hypothetical monthly and yearly revenue, gross contribution, break-even and illustrative return, with every assumption listed and each result labelled Hypothetical. Nothing is filled in for you. Save, and the proposal goes into Report 6 in Word, PowerPoint, Excel and the web page. The card also gives you discovery call questions, a pitch, an audit presentation script, objection handling, an outreach email, a follow-up email and a video script, made only from the audit's findings and your services, each with a Copy button and one text download.

**Competitor speed and phone layout.** The competitor comparison now includes page load time, data downloaded, requests and a phone layout score, measured the same way for the business and each competitor with one light browser pass per site (single load, so close figures are called level; not a Lighthouse score). A site that could not be measured shows "not measured" with the reason and is never scored as zero; with no browser configured the comparison says so.

**Agency logo.** Under Reports and downloads a person can choose a logo (PNG, JPEG or WebP, 300 KB at most). It is checked from its real bytes (SVG, GIF, animated pictures and files with anything attached are refused), re-encoded to a small clean PNG or JPEG with no metadata, and kept on the service for that person only until they remove it. It then appears on the cover of all six reports and the combined package in the web page, Word, PowerPoint and Excel files. Without a logo nothing changes.
