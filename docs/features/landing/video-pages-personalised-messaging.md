---
name: Video Pages - personalised headline, description and button text for a prospect
area: landing
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > My pages > a page > Personal links > Campaign preparation > Personalise the words
code:
  - src/lib/landingPages/enhance/personalize.js
  - src/lib/landingPages/templates.js
  - src/lib/landingPages/enhance/campaign.js
  - src/lib/landingPages/enhance/variants.js
  - src/lib/landingPages/enhance/publishing.js
  - app/p/[slug]/page.tsx
  - src/apps/video-pages/CampaignPanel.tsx
  - src/apps/video-pages/ContactsTab.tsx
  - src/apps/video-pages/PageEditor.tsx
  - src/lib/landingPages/__tests__/personalize.test.js
  - scripts/e2e-video-pages/features-personalise.cjs
---

## What it does
Writes each prospect's headline, description and button text on a personal link from details that are already saved: their first name, business, industry, an approved product or service, and your own business name. The suggested headline is "Hey Sarah, we created this video specifically for Sunshine Dental." Wording is filled by plain string substitution (no AI, no crawl, no new service). A detail that is not known becomes plain wording ("Hey there ... your business"); a variable never shows on a page.

- **Personalise the words** (Personal links > Campaign preparation): tick the box, edit the three lines if you like (`{{firstname}}`, `{{company}}`, `{{industry}}`, `{{product}}`, `{{sender}}`), then use **Preview as** to see the headline, description and button for each prospect, which details were not known, and where the button goes. The destination is your own booking or contact link and is never changed; only the words change.
- **Approve and save** stays the existing flow. Each prospect's words are stored with that prospect's link only, so your own page and its manual edits are untouched and the standard link still shows your words.
- **Editor preview**: the page editor has **Preview as** (a saved prospect) so names and businesses show as that prospect sees them before you share.
- **Public page**: every `{{variable}}` in any page text, the page title and the sharing card is filled or removed on the server for that visitor's own link only. The sharing card (title and description in link previews) never contains a prospect's details.

## Where in the app
Video Pages > My pages > open a page > Personal links; and the Preview as selector above the page editor.

## Depends on
No new service, key, table or migration. Uses the saved business profile, the existing personal-link variant storage (`landing_page_contacts.fields.variant`), and `/p/<id>?c=<contact>`.

## How to test
`node node_modules/vitest/vitest.mjs run src/lib/landingPages/__tests__/personalize.test.js` and `SPECS=personalise bash scripts/e2e-video-pages/run.sh` (stand-ins, not production).
