---
name: Terms, Privacy and Support pages
area: landing
status: beta
added: 2026-12-26
pr: deangilmoreremix/OpenHiggsBolt (not yet opened)
route: /terms, /privacy, /support (public, no sign-in; linked from the landing page footer, the studio guides footer and the SmartSocial pages)
code:
  - src/legal/legalPages.js
  - src/legal/renderLegal.js
  - app/terms/page.jsx
  - app/privacy/page.jsx
  - app/support/page.jsx
  - src/smartsocial/renderSmartSocial.js
  - docs/legal/OHB_LEGAL_REVIEW.md
---

## What it does
Three public pages for SmartVideo GO AI (go.smartvid.app): the Terms of Service, the Privacy Policy and a Support page with the support address. The application name is SmartVideo GO AI; "OpenHiggsBolt" is only the repository name and does not appear on these pages. They are drafts adapted from the sibling app's pages and must be reviewed by a lawyer (see docs/legal/OHB_LEGAL_REVIEW.md).

## Where in the app
- go.smartvid.app/terms, /privacy and /support.
- Footer links on the landing page and on the public studio guides; "Terms", "Privacy" and "Support" links on /smartsocial/ and /smartsocial-demo/ (set by `SMARTSOCIAL_HOST`).

## Depends on
- Copy: `src/legal/legalPages.js` (single source). HTML and metadata: `src/legal/renderLegal.js`, styled with the studio guides CSS.
- No env vars, no database, no network calls.

## How to test
- `npx vitest run tests/legal-pages.vitest.test.tsx`
- Open /terms, /privacy, /support signed out. Screenshots: docs/features/evidence/legal-pages/.
