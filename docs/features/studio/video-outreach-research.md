---
name: Video Outreach prospect research
area: studio
status: beta
added: 2026-12-09
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Outreach > Prospects > Research
code:
  - apps/video-outreach/src/components/outreach/ResearchPanel.js
  - apps/video-outreach/src/lib/outreach/research/runner.js
  - apps/video-outreach/src/lib/outreach/research/client.js
  - apps/video-outreach/src/lib/outreach/research/state.js
  - apps/video-outreach/src/lib/outreach/research/store.js
  - apps/video-outreach/src/lib/outreach/research/categories.js
  - apps/video-outreach/src/lib/outreach/research/selectedItem.js
  - apps/video-outreach/src/lib/outreach/research/personalize.js
  - apps/video-outreach/src/lib/outreach/research/approvedVars.js
  - apps/video-outreach/src/components/outreach/ApprovedVarsCard.js
  - apps/video-outreach/src/components/outreach/ReviewPanel.js
  - apps/video-outreach/src/lib/outreach/review/trail.js
  - apps/video-outreach/src/lib/outreach/prospectPage.js
  - src/lib/landingPages/enhance/variants.js
  - docs/video-outreach/FEATURE_MATRIX.md
---

## What it does
Reads each prospect's website and shows what was found with the page it came from. You approve what is used in the script, message, thumbnail and landing-page link. Nothing is sent or paid for automatically.

### Controls on the research card
- **How deep:** Quick scan, Deep scan or Complete profile. Quick scans are free; deeper scans read more pages.
- **Refresh selected:** reads the selected prospects' websites again. It always asks the discovery service to bypass its stored result (`cacheReuse: false`), so changed prices and offers are seen.
- **Look again at only some kinds (scope):** tick any of the twelve content kinds (products, services, offers, testimonials, logos, people, contact and social links, headlines and messaging, calls to action and others, the same list as the personalization modal) and press Look again. Only those kinds are replaced in the stored profile; the rest, and everything you approved, typed or rejected, is kept. Repeating Look again with the same kinds also reads the site again.
- **Scoped scans never claim more depth than they read.** A scoped scan does not raise the stored profile's depth (a Quick profile followed by a products-only Complete scan is still Quick, so a later full Complete request reads the whole site). What each scoped scan covered is kept in the stored entry (`scans`: kinds and depth). A first-ever scoped scan is marked partial and never answers a full request.
- **Chosen item and script variables:** pick one product, service or offer per prospect (`selectedItem.js`) and use it in the script through the item variables.
- **Resume, Retry failed, Stop:** a scan interrupted by a reload or lost connection can be resumed; the chosen kinds and the refresh intent are saved on the prospect's research record (`scope`, `refresh`), so Resume merges only those kinds into the earlier profile and records the changes the same way a direct run does.

- **Details for pages and messages (approved variables):** nine details per prospect, each used only after you approve it or type it: price, headline, call-to-action text, booking link, purchase link, phone, email, address and brand colour (`approvedVars.js`, `ApprovedVarsCard.js`). Each approved value keeps the page it was read from and when (a typed one says so). Tokens: `{{price}}`, `{{headline}}`, `{{ctaText}}`, `{{bookingLink}}`, `{{purchaseLink}}`, `{{businessPhone}}`, `{{businessEmail}}`, `{{businessAddress}}`, `{{brandColor}}`. A missing or unapproved one drops its sentence in a script and shows the `[add: ...]` gap in the message pack's "Approved business details" item; a researched price older than a day is not used. Approvals live in `approved.vars`, so a new scan of the same website keeps them (a value the new scan no longer shows is flagged, not removed).
- **Personal page variant:** an approved price, business headline, button text, booking and purchase links, brand colour and contact details go into that prospect's page variant (`prospectPage.js` re-checks them, `variants.js sanitizeVariant` checks them again on the server). Links must be https with no secret in the address; the phone and email are validated before the `tel:` / `mailto:` links are built; the colour must be `#rrggbb`; text has its HTML removed and a length cap. A fact that is not approved is simply absent from the variant. The chosen product's own price and links stay in scripts (VO-05). On the public page the approved price shows on the hero's label when the sender left that label empty, otherwise as a "Price: ..." line in the hero's bullet list (the sender's label and bullets are kept); an expired researched price (older than a day), an unapproved price, another prospect's link and the generic link show none.
- **Approval history:** the Review card shows, per prospect, a compact "Approval history": when each item and each approved detail was approved, rejected or taken back, which research revision it was against, the note and where the value came from (at most 10 entries per item, kept with the existing review record; no new storage).
- **Profiles kept on this device, and "Needs research again":** the browser keeps one public profile per business, up to 500 businesses (the largest campaign tier) within 2,500,000 UTF-8 bytes (`research/store.js`). When it is full, businesses this campaign does not use are dropped first, then the oldest; the business just read is always kept. A prospect whose finished record has no stored profile any more (dropped, cleared, storage blocked) is shown as **Needs research again** instead of Done (`data-outreach-research-status="needs-research"`), is counted once in the dashboard line, and its Details panel has a **Research again** button that opens the normal plan and Start. What you approved or typed is kept. Safety plan item: "Business profiles kept on this device".

## Where in the app
Video Outreach > Prospects step > Research card.

## Depends on
`POST/GET /api/personalization/discover-assets` and `POST /api/personalization/discover-assets/cancel` (shared discovery), `POST /api/outreach/site-shot` (page capture), env names `BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`.

## How to test
`npx vitest run tests/outreach/research` (this work's test files, see docs/video-outreach/IMPLEMENTATION.md). Live deployment and the 100-site benchmark are not yet verified: see docs/video-outreach/BENCHMARK.md.
