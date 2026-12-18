---
name: SmartWarmupAI feature pages
area: studio
status: live
added: 2026-12-09
pr: deangilmoreremix/OpenHiggsBolt#323
route: /email-warmup (hub), /email-warmup/<feature>; SmartWarmupAI studio > Features
code:
  - scripts/build-warmup-pages.mjs
  - scripts/warmup-pages/data.mjs
  - scripts/warmup-pages/depth.mjs
  - scripts/warmup-pages/render.mjs
  - components/SmartWarmupAIStudio.jsx
  - public/email-warmup/img/overview.webp
  - tests/warmup-pages.vitest.test.js
---

## What it does
A public hub plus 17 marketing pages for SmartWarmupAI: 12 product pages (Warmup, Mailboxes, Campaigns, Inbox, Lead finder, CRM, Automations, Sending engine, Analytics, Deliverability, Integrations, API & webhooks) and 5 use-case pages (Founders, Agencies, Sales teams, Recruiters, Fundraising). Each page has the short hero, steps and FAQ plus 3 to 5 in-depth sections (written in our own words from the Help guides, with no prices) kept in `scripts/warmup-pages/depth.mjs`. Every page shows dark-mode dashboard screenshots and a header row that links to every page and to the SmartWarmupAI studio. Each page also embeds the 2:17 captioned studio tour video (hosted, loaded only when played). The hub also links the Learn articles in the Help site.

## Where in the app
Public URLs `/email-warmup/` and `/email-warmup/<slug>/`. In the studio, the **Features** link at the right end of the Dashboard / Help tab bar opens the hub.

## Depends on
- `scripts/build-warmup-pages.mjs`, run from `prebuild`, writes the HTML into `public/email-warmup/` (gitignored, like `public/smartwarmupai-app`). The screenshots in `public/email-warmup/img/` are committed.
- `next.config.mjs` rewrites `/email-warmup` and `/email-warmup/:slug` to the generated `index.html` files.
- The Learn links point into the Help site built by `pnpm run build:smartwarmupai-help` (`/smartwarmupai-help/learn/...`).
- `SITE_URL` sets the canonical origin (default `https://go.smartvid.app`).

## How to test
`node scripts/build-warmup-pages.mjs`, then `pnpm exec vitest run tests/warmup-pages.vitest.test.js`. Open `/email-warmup/` and any feature page; the **Open studio** button should go to `/studio/smartwarmupai`.
