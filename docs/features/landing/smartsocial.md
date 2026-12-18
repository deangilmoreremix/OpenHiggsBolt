---
name: SmartSocial (public pages and Social preview)
area: landing
status: beta
added: 2026-12-17
pr: deangilmoreremix/OpenHiggsBolt#443
route: /smartsocial (public), /smartsocial-demo (public), /social (preview for visitors, workspace for buyers once the service exists)
code:
  - app/smartsocial/page.js
  - app/smartsocial-demo/page.tsx
  - app/social/page.tsx
  - src/smartsocial/renderSmartSocial.js
  - src/smartsocial/SmartSocialDemo.tsx
  - components/social/SocialPreview.tsx
  - src/lib/postmill/sessionClient.ts
  - netlify/functions/postmill-session.mjs
  - public/favicon.svg
---

## What it does
SmartSocial is SmartVideo's social planner (calendar, composer, designer, video editor, Bulk Create and an approval step), built on the open-source Postmill project (AGPL-3.0). `/smartsocial` is the public marketing page, `/smartsocial-demo` is a public click-through demo on made-up sample data (nothing is sent, saved or posted), and `/social` is the workspace page. Visitors who are signed out or have not bought full access see a locked preview made of real screenshots; every click opens the upgrade prompt. The site now also uses a purple play-tile favicon.

## Where in the app
Not linked from any menu or the landing navigation yet. The pages are reachable by URL and are listed in the sitemap (`/smartsocial/`, `/smartsocial-demo/`).

## Depends on
- No Postmill service is deployed. Until `POSTMILL_URL` and `POSTMILL_SSO_PRIVATE_KEY` (and `CLERK_SECRET_KEY`) are set, `/.netlify/functions/postmill-session` answers 503 `not_configured` and a signed-in buyer sees "Social is not set up on this site yet."
- Approvals (`/api/postmill/approvals`) and the render bridge token (`/api/postmill/bridge-token`) need a Clerk session and their own signing keys; unset they answer 401/503 and sign nothing. Nothing publishes or schedules by itself.
- `NEXT_PUBLIC_POSTMILL_APPROVAL_FLOW=1` (default off) switches the existing Social Publish modal to the approval step.

## How to test
`npx vitest run tests/social-page-locked.vitest.test.tsx tests/smartsocial-page.vitest.test.ts tests/smartsocial-demo.vitest.test.tsx tests/favicon.vitest.test.ts`; then open `/smartsocial`, `/smartsocial-demo` (four tabs) and `/social` signed out. Evidence: docs/postmill/evidence/release/.
