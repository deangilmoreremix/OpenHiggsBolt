---
name: SmartSales AI (studio)
area: apps
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt
route: Studio > Finish > Marketing & Outreach > SmartSales AI (/studio/smartsales)
code:
  - src/apps/smartsales/SmartSales.tsx
  - src/apps/smartsales/SmartSalesSettings.tsx
  - src/components/SmartSales/SmartSalesPage.tsx
  - src/components/SmartSales/ModeSelector.tsx
  - src/components/SmartSales/AdvancedAI.tsx
  - src/components/SmartSales/BeamOptimizer.tsx
  - app/api/smartsales/session/route.ts
  - app/api/smartsales/key/route.ts
  - src/lib/smartsalesToken.ts
  - src/lib/smartsalesServer.ts
  - src/lib/smartsalesKeySync.ts
  - src/lib/smartsalesKeyClient.ts
  - src/lib/smartsalesContext.ts
  - src/lib/smartsalesMessages.ts
  - src/lib/smartsalesLinks.js
  - src/lib/smartsalesHandoff.js
  - apps/decroche/host/README.md
---

## What it does
Rehearse sales calls with AI customers and get scored coaching. Free Practice, Local AI, Academy, Library, Progress and Settings run in the browser with no API key. Advanced AI opens the hosted SmartSales AI workspace (Décroche, vendored in `apps/decroche`) in a frame, only after the customer clicks **Start Advanced AI**. Sold as its own add-on (entitlement `smartsalesai`; the super user passes).

## Where in the app
Studio menu > Finish > Marketing & Outreach > SmartSales AI (badge Add-on), `/studio/smartsales`. Other studios deep-link with `/studio/smartsales?intent=practice&source=…` (see `src/lib/smartsalesLinks.js`); that opens the Advanced AI tab with the practice context ready, still waiting for the click.

## Depends on
- Env: `SMARTSALES_URL` (https origin of the pod; `NEXT_PUBLIC_SMARTSALES_URL` is the fallback), `SMARTSALES_SSO_SECRET` (>= 32 chars, same value as the Beam secret), optional `NEXT_PUBLIC_SMART_SALES_AI_CHECKOUT_URL`, `NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS`. `middleware.js` adds the pod origin to CSP `frame-src`.
- Endpoints: `POST /api/smartsales/session` (Clerk + `smartsalesai` + verified email; returns `{ url }` with a 60 s single-use HMAC token, `Cache-Control: no-store`; 401 / 403 / 503), `GET|POST|DELETE /api/smartsales/key`.
- Pod contract: `/api/host/sso/exchange`, `/api/host/reauth`, `/api/host/key` (see `apps/decroche/host/README.md`).

## Cost control (Beam)
Nothing contacts the pod before the click: no iframe, no `/health` probe, no prefetch or preconnect, no heartbeat, and the Settings tab only reads this app's own key status until **Check connection** is pressed. Each click (and each Retry) fetches a fresh token. The start shows progress (starting, waking the server up to about a minute, ready), times out after 90 s with Retry, and offers Fullscreen and **Back to free practice**, which destroys the frame.

## Security
- The token carries `aud`, `iss`, `sub` (the Clerk user id), `email`, `name`, `iat`, `exp` (60 s) and `jti`; it is never logged. The practice context is validated and length-capped again on the server.
- Frame messages: only `{type:'smartsales:reauth'}` and `{type:'smartsales:ready'}`, accepted only when `event.origin` is the pod origin and `event.source` is the frame's own window, at most 3 re-sign-ins a minute. No key or token ever travels over `postMessage` or a URL.
- Sign-out or switching customer remounts the studio (`key={userId}`), which destroys the frame. The pod's `POST /api/host/logout` checks for a same-origin request, so the studio calls it (with credentials) only when `NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS=1` says the pod answers CORS for this origin; otherwise it relies on the destroyed frame, 60 s tokens and the next customer's own sign-in replacing the pod session.
- Key connection: the customer's OpenAI key already lives (encrypted) in SmartVideo API settings. The explicit consent action **Use my SmartVideo OpenAI key for Advanced AI** makes the SERVER push it to the pod with a 5-minute `smartsales-key` token; the browser only sees masked status (connected, missing, invalid, replaced, removed, expired). Replace and Remove are in Settings.

## How to test
`npx vitest run tests/smartsales`. Manually: open the studio signed in with `smartsalesai`, confirm the network tab shows no request to the pod until **Start Advanced AI** is clicked.
