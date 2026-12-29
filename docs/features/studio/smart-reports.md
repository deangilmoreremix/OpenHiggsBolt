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
  - app/api/smartreports/v1/[...path]/route.ts
  - apps/smartreports-brand/studio/index.js
  - apps/smartreports-brand/studio/core.js
  - apps/smartreports-brand/bff/bff.mjs
  - apps/smartreports-brand/gateway/serverAuth.mjs
  - docs/SMARTREPORTS_NATIVE_STUDIO.md
  - docs/SMARTREPORTS_BEAM_HANDOFF.md
  - docs/SMARTREPORTS_DEPLOYMENT.md
  - apps/smartreports-brand/Dockerfile
  - apps/smartreports-brand/free-audit/src/export/docx.mjs
  - apps/smartreports-brand/free-audit/src/export/pptx.mjs
  - apps/smartreports-brand/free-audit/src/export/xlsx.mjs
  - apps/smartreports-brand/free-audit/src/annotate.mjs
  - apps/smartreports-brand/free-audit/src/checks/market.mjs
  - apps/smartreports-brand/free-audit/src/public/keyed.mjs
  - apps/smartreports-brand/free-audit/src/video-script.mjs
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
SmartReports is a **native studio** drawn inside this app's own tab: no iframe, no separate address, and none of the upstream dashboard's sidebar, Audits, Settings or Scouts pages. It has two tabs, Free site audit and Market scan, and no Google Places key is needed. It audits a business from its website and reads public pages and records, nearby competitors, speed, phone layout and colour contrast into one report, with an optional AI-written summary. Reports download as web page, PDF, Word, PowerPoint or Excel.

It also includes a **free site audit** that needs no API keys: enter any business website (the Free site audit tab) and the reporting service reads its public pages and scores search visibility, social tags, security and the TLS certificate, email domain setup (SPF/DMARC), broken links, accessibility (axe-core), conversion, content and video, brand colours, images and logo, the tone of the reviews on the site, and local business details, with a ranked fix list, a printable report and a JSON download. It also reads keyless public data (the address on a map, nearby competitors, Wikidata and GLEIF records, recent news, public Bluesky and Mastodon profiles) and opens each report with an "In plain English" card: strengths, weaknesses, quick wins, the services the gaps point to and a proposal outline. If the person has saved their own OpenAI key in the API settings, that card also gets a short written paragraph made with their key; without one it still appears. Auditing a site again shows how much its first screen changed. A real browser in the pod also adds desktop and phone screenshots, Lighthouse speed scores, measured colour contrast and mobile layout checks; if the browser is unavailable that part is skipped and the report says so.

The free site audit also gives **Word, PowerPoint and Excel downloads**, **annotated first-screen screenshots** (numbered pins on small tap targets, tiny text, low contrast, sideways overflow and images without alt text), an **ROI estimate** card (runs in the browser, illustrative only) and a **Video report**: a 30 to 60 second MP4 (WebM fallback) of the audit that the person's own browser renders with Remotion's web renderer, so the pod does no rendering and stores nothing. An optional voiceover is made by the pod with the person's own OpenAI key (spoken text is built from the audit on the server, 10 per hour per person). Optional **market context** (YouTube channel, US Census ZIP data, GeoNames, FRED, BLS) appears only for the lookups whose key the operator set on the pod.

**New business audit and business profile.** The Free site audit tab starts from one form: the website (required) plus an optional business name, industry, area and radius, which steer the OpenStreetMap lookup for nearby competitors. A finished audit opens with a **Business profile** card so you can check what was collected before making reports: each row shows where it came from and whether it was found, looked for and not found, or could not be checked, and nothing is filled in from outside the audit. A **Cancel** button stops an audit that is waiting or running, a failed homepage is retried once, and asking again for the same address within a day shows your earlier audit with a button to run a fresh one. No API keys are needed. Operators can point the map lookups at their own servers with `NOMINATIM_URL`, `OVERPASS_URL` and `OSM_GAP_MS`.

**Site analysis, competitor comparison and video opportunities.** Every finding says when it was collected and where it was seen. Two cards join the audit: *Navigation, trust and structure* (menu, trust signals, a page for each service and for the town, how pages link together) and *Marketing opportunities* (ten kinds of video, each marked on the site, an opportunity or not applicable, with what was seen kept apart from the suggestion; newsletter signup; email records). When nearby competitors with a website are found on OpenStreetMap, up to three are read lightly (three pages, no browser) and compared on ten measures; anything that could not be measured shows as not measured, never as zero, and speed and mobile layout are not compared. A DNS lookup that fails or a link check that times out is reported as could not be checked, not as a fault. No API keys are needed.

**Marketing package** (a card on every finished audit) turns the audit's own findings into client-ready content with rules, with no key, no model and no outside service: a Word proposal (findings, SWOT, a 30, 60 and 90 day plan, three monthly packages with prices left for you to set, an illustrative ROI from numbers you can change), a 30-day content calendar and 10 blog ideas as CSV, video and sales scripts, an outreach email with three follow-ups plus re-engagement, nurture and booking emails, two picture cards, a brand kit, a QR code of the website and a standalone audit page. Each item is marked as a finding (measured on the public site) or a suggestion to review and edit. It invents no statistics and uses no private analytics, search rankings or revenue. Wording is rule-based, so treat it as a starting point. A **Listen** button reads the summary aloud with the browser's own speech.

**Market scan** (its own tab) takes a town, a kind of business and a radius and, with no keys, shows local competitors on a map, the areas that list none, businesses with no website, US demographics and purchasing power (Census), how crowded the industry is (County Business Patterns), industry wages and local unemployment (BLS), an opportunity score with reasons and a prospect CSV. The free audit also validates structured data, finds services and products, detects the platform and outdated libraries, flags duplicate content, blog freshness and video opportunities, grades security headers with the Mozilla Observatory, adds a business-identity card (GLEIF, Wikidata, SEC EDGAR), social activity for public Bluesky and Mastodon profiles and research links (Google Ads Transparency, Trends, Meta Ad Library), and reads a Search Console CSV export in the browser. Search Console, Analytics and YouTube Analytics are not connected directly (they need each client's Google sign-in).

The only AI key is the person's own OpenAI key (Settings > API keys); there is no platform key. Browser AI is switched off on this site for now (`ai: false`).

**Eight sections, market figures in the reports, free voice and brand kit.** A finished audit is grouped under eight headings (New business audit, Business overview, Competitors, Website and marketing findings, Marketing opportunities, Reports and downloads, Sales proposal, Audit history) with a sticky jump bar (one scrolling row on a phone). When you have run a Market scan for the same town and industry you typed on the audit, Report 2 and Report 4 carry a labelled, sourced section of its figures (competitor density, county saturation, area demographics, industry change, local unemployment); a figure the scan could not reach is shown as unavailable, and with no matching scan the reports say so. The Video report page has a **free browser voice** (no key): hear the script, speak it while the video plays, and download the script and SRT/WebVTT captions; the browser's speech cannot be recorded into the video file, so the file stays silent unless the OpenAI voiceover is added. **Brand kit** (in Reports and downloads) gives the logo, colours, fonts, words and pictures as the site shows them, as a web page and JSON, labelled as detected from the site.

## Next steps from an audit

A finished free audit has a "Use this audit" card. Create personalized video opens the video report page and Create outreach message jumps to Sales content, both inside the studio. The other actions are offered by this app (the studio's `actions` setting and `onAction` handler in `SmartReports.jsx`): **Practice sales pitch** (saves a SmartSales briefing with the audit's facts marked found or assumed, then opens SmartSales AI behind its own plan check), **Create personalized thumbnail** (opens the Thumbnail Studio designer with the business name, colour, logo and offer filled in, from a one-use session slot), **Personalize with this business** (opens the Personalization modal with no picture or video and its client form filled from the audit; you add the media), **Start a Video Outreach campaign** (shown only when the website published a business email: adds the business to the Video Outreach campaign draft as a prospect and opens Video Outreach; nothing is sent, a campaign already generated is left alone, and if Video Outreach is open for editing in another tab nothing is added and the person is told) and **Create video page** (opens Video Pages on Create from website with the https address in the box; nothing is read until the person presses Read my website). In Lead Finder's guided find-a-business step, a business with its own website has an **Audit website** link that opens `/studio/smartreports?website=&name=&place=`, which fills the new-audit form and starts nothing. The handoff is text only and cleaned field by field; nothing is created, published or sent. There is no message between a frame and this page any more. Code: `src/lib/smartreports/handoff.ts`, `SmartReports.jsx`.

## Where in the app
Studio menu > Finish > Marketing & Outreach > SmartReports. Anyone can open the tab; people without SmartVideo full access see an Unlock button instead of the studio.

## Depends on
- The studio modules (`apps/smartreports-brand/studio`) are bundled into this app's own build. Every call goes to this app's own route `/api/smartreports/v1/*` (`app/api/smartreports/v1/[...path]/route.ts`), which checks the Clerk session and the SMARTVIDEO_GO entitlement, signs the request with the person's id and sends it server to server to the Beam pod's `/_api/v1/*` (`apps/smartreports-brand/bff/bff.mjs`; the pod checks it in `gateway/serverAuth.mjs`). Architecture and wire contract: `docs/SMARTREPORTS_NATIVE_STUDIO.md`; pod hand-off: `docs/SMARTREPORTS_BEAM_HANDOFF.md`.
- One Beam pod shared with smartvid.app runs the reporting service (the free audit, Market scan, reports, exports, proposal, history, agency logo and voiceover, with a browser worker). It needs a persistent disk, so it is not part of the Netlify build. The upstream dashboard (`apps/smartreports`, AGPL-3.0) is retired from the customer path. Everything the pod keeps is owned by the signed person, so history and settings are never shared between people. Steps: `docs/SMARTREPORTS_DEPLOYMENT.md`.
- Environment: `SMARTREPORTS_URL` (https origin of the pod, read on the server only; once Phase 2 is done it no longer needs the CSP `frame-src`) and `SMARTREPORTS_SSO_SECRET` (at least 32 characters, the same value as the Beam secret and as on smartvid.app). The pod holds no Clerk keys.
- The person's own OpenAI key (optional): the route reads it on the server (`getOpenAiKeyForUser`, cached 30 seconds per person) and passes it to the pod as a signed header. The pod holds it in memory only and removes it at the next call made without it. It never goes to the browser. No platform key, no fallback. It is used for the written summary and the video voiceover.
- No Google Places key and no keys set in an upstream Settings page: the free audit needs none. Optional operator settings on the pod for the market scan: `SEC_EDGAR_CONTACT` (a name and email the SEC requires before SEC EDGAR is called), `YOUTUBE_API_KEY`, `CENSUS_API_KEY` (`CENSUS_ACS_YEAR`), `GEONAMES_USERNAME`, `FRED_API_KEY`, `BLS_API_KEY` (BLS also works without a key). `REMOTION_LICENSE_KEY` (default `free-license`) is the Remotion licence key for the video report; set it to the company licence key. `OPENAI_TTS_MODEL` picks the voiceover model. Map lookups can use `NOMINATIM_URL`, `OVERPASS_URL` and `OSM_GAP_MS`.
- Finished audits are kept 60 days in `/data/free-audits` on the pod's disk and each person sees only their own. `FREE_AUDIT=0` turns the audit off.
- Public addresses only: a private, loopback, metadata or non-web address typed into the audit form is refused (`apps/smartreports-brand/gateway/auditInput.mjs`), and the free audit's own fetch guard pins the address.
- Until Phase 2 (after both sites are verified and the owner approves) the old session route `app/api/smartreports/session/route.ts` and the pod's iframe and cookie routes still exist, and `middleware.js` still lists the SmartReports origin in `frame-src`. Nothing in the studio uses them.

## Look and feel
The studio is drawn in this app's own page with its dark / lime scheme and buttons filled lime (`#d9ff00`, dark text), the same as the Unlock button. Exported Word, PowerPoint and Excel files and the report pages use the agency name, colour and logo the person types under Reports and downloads.

## Known limits
- The overall score is still calculated when most data sources are unavailable (a keyless audit scores about 71/100); the Audit Coverage section says what was actually checked.
- The reporting service starts on demand and is shared by both sites, so the first action after a quiet period can take several seconds.

- The free audit reads the pages a site serves without running them, and a real browser in the pod then adds screenshots, Lighthouse and colour contrast; sites that draw their content in the browser are covered by that second look, and if the browser is unavailable the report says so. It does not include Google reviews or private analytics. It refuses addresses that point to private or internal networks. The public data sources (map, records, news, social) are keyless but rate-limited and incomplete; one that is down is skipped and noted. Map data is © OpenStreetMap contributors.

- The video report needs WebCodecs in the person's browser (recent Chrome or Edge, Firefox 130+, Safari 26+); other browsers get a message and no video. Remotion is source-available under its own licence (see `THIRD_PARTY_NOTICES.md`), and its usage metering calls `www.remotion.pro` from the browser.

- The browser voice plays through the speakers only and cannot be mixed into the downloaded video. Online voices may send the words to the browser maker's speech service.
- Market figures in Reports 2 and 4 come from a Market scan run earlier for the same town and industry (matched by what was typed on the audit) and are as old as that scan. The brand kit is what the website shows, not a published brand guideline.

## Public data sources
- The market scan and the identity, social and security-grade cards use shared free public services (OpenStreetMap Nominatim and Overpass, US Census, BLS, Wikidata, GLEIF, GDELT, Bluesky, Mastodon, Mozilla Observatory). They are cached and spaced but have usage limits and are incomplete for small businesses; US figures apply only to US places. The live public services have not been confirmed in production.

## How to test
- `npm run test:smartreports-gateway` (gateway and signed-request checks), `npm run test:smartreports-free-audit` (the free audit: fetch guard, checks against fixture sites, public-data sources, summary and narrator, job store and routes), `npm run verify:smartreports -- <upstream clone>` and `npx vitest run tests/smartreports`.
- With `SMARTREPORTS_URL` or the secret unset the tab says it is not set up; signed out it shows Unlock; as a buyer it shows the native studio on the Free site audit tab. The native studio, the signed request path, the hosted pod and a real sign-in have not been exercised in production.

**Recommendations.** Every free audit now ends its summary with a Recommendations card built by fixed rules from the findings, with no model or key: strengths and weaknesses, where the business is ahead of or behind the competitors that were read, and the services to offer, strongest first. Each recommendation (website, search, video, social, content, reputation, email, brand) gives the action, the findings it rests on with the page or record and the time each was seen, and estimated impact, effort and priority. A 90-day plan spreads them over days 1 to 30, 31 to 60 and 61 to 90, each with a measure to watch. If a person's own OpenAI key or the operator's local model is available, it may add a written summary and short reasons; its answer is checked against the audit first, and a number, price, address or promise that is not in the audit gets the written part left out with a note.

**Six reports and downloads.** Every finished audit has a Reports and downloads card with six reports made from the one audit: the Comprehensive Business Audit, the Competitor Intelligence Report, the Website and Conversion Audit, the Marketing Opportunity Report, the 90-Day Marketing Action Plan and the Personalized Sales Proposal. Each opens as a web page (press Print / save as PDF for a PDF) and downloads as Word, PowerPoint and Excel, or all six come together as one package. Type your agency name, contact line, tagline and accent colour once and they go on every cover; they stay in your browser. Every statement is marked Verified (seen on the public site, with a numbered source and the day it was read), Recommendation (a suggestion) or Hypothetical (an illustration from numbers a person typed), and anything that could not be checked says so instead of being scored zero.

**Sales proposal and return illustration.** Every finished audit has a Sales proposal card. It starts from the services the audit recommended and every part is editable: rename a service, change what it covers and its deliverables, mark it one-time or monthly, type your own price, add custom services, and set the three package options Good, Better and Best, the timeline, the client's name and your notes. Prices start empty on purpose, and a package with an unpriced service says so instead of counting it as zero. Add the numbers for a return illustration (monthly visitors, current and target conversion rate, closing rate, average transaction value, gross margin and the marketing investment) and it shows additional leads and sales, hypothetical monthly and yearly revenue, gross contribution, break-even and illustrative return, with every assumption listed and each result labelled Hypothetical. Nothing is filled in for you. Save, and the proposal goes into Report 6 in Word, PowerPoint, Excel and the web page. The card also gives you discovery call questions, a pitch, an audit presentation script, objection handling, an outreach email, a follow-up email and a video script, made only from the audit's findings and your services, each with a Copy button and one text download.

**Competitor speed and phone layout.** The competitor comparison now includes page load time, data downloaded, requests and a phone layout score, measured the same way for the business and each competitor with one light browser pass per site (single load, so close figures are called level; not a Lighthouse score). A site that could not be measured shows "not measured" with the reason and is never scored as zero; with no browser configured the comparison says so.

**Agency logo.** Under Reports and downloads a person can choose a logo (PNG, JPEG or WebP, 300 KB at most). It is checked from its real bytes (SVG, GIF, animated pictures and files with anything attached are refused), re-encoded to a small clean PNG or JPEG with no metadata, and kept on the service for that person only until they remove it. It then appears on the cover of all six reports and the combined package in the web page, Word, PowerPoint and Excel files. Without a logo nothing changes.
