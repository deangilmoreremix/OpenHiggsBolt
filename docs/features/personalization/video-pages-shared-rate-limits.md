---
name: Video Pages - shared rate limits and no browser lead events (Task 07 fixes)
area: personalization
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Published page (visitor events, heat samples, lead form, recorded reply, A/B arm); no screen of its own
code:
  - src/lib/landingPages/server/http.ts
  - app/api/landing-pages/[id]/events/route.ts
  - app/api/landing-pages/[id]/heat/route.ts
  - app/api/landing-pages/[id]/lead/route.ts
  - app/api/landing-pages/[id]/response/route.ts
  - app/api/landing-pages/[id]/arm/route.ts
  - apps/video-outreach/src/lib/landingPages/client.js
  - docs/video-pages/pending-migrations/20261228010000_landing_page_hardening.sql
---

## What it does
The public Video Page routes (visitor events, heat samples, the lead form, recorded replies and the A/B arm lookup) now share one request limit across all server instances, through the production database function `rate_limit_check` (the same one remix-new-editor uses). Same numbers as before; the visitor's address is hashed before it is stored. If the database function cannot be reached, the old per-instance limit applies instead, so a database problem never blocks visitors. A browser can no longer send a `lead` event at all: lead counts come only from the server after the form is stored.

## Where in the app
Nothing to click. A visitor who sends too many requests gets the usual "Rate limit exceeded" answer (429).

## Depends on
Production function `public.rate_limit_check(p_scope, p_key, p_limit, p_window_seconds)` (already deployed; no migration). The stronger database rules are prepared, not applied: `docs/video-pages/pending-migrations/` (owner approval needed).

## How to test
`npx vitest run src/lib/landingPages/__tests__/sharedRateLimit.test.ts src/lib/landingPages/__tests__/noAnonLeadEvent.test.ts`; browser: `scripts/e2e-video-pages/features-t07-security.cjs` (event flood answers 429).
