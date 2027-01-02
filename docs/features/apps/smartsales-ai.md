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
  - src/lib/smartsalesNav.ts
  - src/lib/smartsales/briefing.ts
  - src/lib/smartsales/pitch.ts
  - src/lib/smartsales/teleprompterTransfer.ts
  - src/components/SmartSales/PracticeBriefingPanel.tsx
  - src/shared/personalization/guided/PracticeCallAction.tsx
  - src/shared/personalization/guided/VideoPracticeAction.tsx
  - apps/decroche/host/README.md
---

## What it does
Rehearse sales calls with AI customers and get scored coaching. Free Practice, Local AI, Academy, Library, Progress and Settings run in the browser with no API key. Advanced AI opens the hosted SmartSales AI workspace (Décroche, vendored in `apps/decroche`) in a frame, only after the customer clicks **Start Advanced AI**. Free for every signed-in SmartVideo customer: nothing to buy, no entitlement, and no separate sign-in.

## Where in the app
Studio menu > Finish > Marketing & Outreach > SmartSales AI (no badge: it is free), `/studio/smartsales`. Other studios deep-link with `/studio/smartsales?intent=practice&source=…` (see `src/lib/smartsalesLinks.js`); that opens the Advanced AI tab with the practice context ready, still waiting for the click.

## Depends on
- Env: `SMARTSALES_URL` (https origin of the pod; `NEXT_PUBLIC_SMARTSALES_URL` is the fallback), `SMARTSALES_SSO_SECRET` (>= 32 chars, same value as the Beam secret), `NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS`. `middleware.js` adds the pod origin to CSP `frame-src`.
- Endpoints: `POST /api/smartsales/session` (Clerk sign-in + verified email, no purchase; returns `{ url }` with a 60 s single-use HMAC token, `Cache-Control: no-store`; 401 / 403 / 503), `GET|POST|DELETE /api/smartsales/key`.
- Pod contract: `/api/host/sso/exchange`, `/api/host/reauth`, `/api/host/key` (see `apps/decroche/host/README.md`).

## Cost control (Beam)
Nothing contacts the pod before the click: no iframe, no `/health` probe, no prefetch or preconnect, no heartbeat, and the Settings tab only reads this app's own key status until **Check connection** is pressed. Each click (and each Retry) fetches a fresh token. The start shows progress (starting, waking the server up to about a minute, ready), times out after 90 s with Retry, and offers Fullscreen and **Back to free practice**, which destroys the frame.

## Security
- The token carries `aud`, `iss`, `sub` (the Clerk user id), `email`, `name`, `iat`, `exp` (60 s) and `jti`; it is never logged. The practice context is validated and length-capped again on the server.
- Frame messages: only `{type:'smartsales:reauth'}` and `{type:'smartsales:ready'}`, accepted only when `event.origin` is the pod origin and `event.source` is the frame's own window, at most 3 re-sign-ins a minute. No key or token ever travels over `postMessage` or a URL.
- Sign-out or switching customer remounts the studio (`key={userId}`), which destroys the frame. The pod's `POST /api/host/logout` checks for a same-origin request, so the studio calls it (with credentials) only when `NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS=1` says the pod answers CORS for this origin; otherwise it relies on the destroyed frame, 60 s tokens and the next customer's own sign-in replacing the pod session.
- Key connection: the customer's OpenAI key already lives (encrypted) in SmartVideo API settings. The explicit consent action **Use my SmartVideo OpenAI key for Advanced AI** makes the SERVER push it to the pod with a 5-minute `smartsales-key` token; the browser only sees masked status (connected, missing, invalid, replaced, removed, expired). Replace and Remove are in Settings.

## Verification status (2026-12-16)

SSO, tenant isolation, key push and the provider path are verified **locally** (locally signed tokens, the real pod, a controlled
OpenAI-compatible TLS server): see `apps/decroche/docs/SMARTSALES_VERIFICATION.md` section 6 and `apps/decroche/host/README.md`
"Local verification versus live verification". A live Clerk session and a real OpenAI request are **awaiting live verification**.
Clerk organizations are not mapped: one Clerk user is one workspace.

## How to test
`npx vitest run tests/smartsales`. Manually: open the studio signed in with any SmartVideo account, confirm the network tab shows no request to the pod until **Start Advanced AI** is clicked.

## Local AI in the production build
- **Runtime files**: `scripts/copy-smartsales-ort.mjs` (part of `prebuild`) copies the ONNX Runtime `.mjs`/`.wasm` into `public/smartsales-ort/<onnxruntime-web version>/` (git-ignored). `ortWasmPaths()` (`src/lib/smartsales/browserAI/workers.ts`) points the three model workers there in production; the version comes from `next.config.mjs` (`NEXT_PUBLIC_SMARTSALES_ORT_VERSION`). `netlify.toml` serves that folder with a one-year immutable cache (the version is in the path). No request goes to a CDN.
- **WebGPU**: a software adapter (SwiftShader, `isFallbackAdapter`) is declined: it ran a reply in about 2.4 minutes against about 7 s on WASM. If a real-looking WebGPU fails to start, the panel says so and offers the CPU (q8) download, which needs its own consent. Nothing ever switches to a paid provider.
- **Errors**: `browserAI/errors.ts` turns missing runtime files, network failures, out-of-memory and missing model files into plain sentences; practice continues with the scripted customer.
- **Speech**: no-speech shows a hint and stops after three silent rounds; network / speech-service outages switch to on-device Whisper when it is loaded; a microphone disconnected mid-recording keeps the take and shows a notice.
- **Test-only page**: `app/demos/e2e-smartsales` mounts the real page without Clerk for `e2e/smartsales-production.spec.ts` and `e2e/smartsales-speech.spec.ts`. It exists only in a build made with `SMARTSALES_E2E_HARNESS=1` (404 otherwise; `tests/smartsales/e2eHarnessGate.vitest.test.ts`). Run: `SMARTSALES_E2E_HARNESS=1 npx next build && npx playwright test -c playwright.smartsales-prod.config.ts`.

## Cross-studio workflows
Other studios hand a business to SmartSales AI for rehearsal. Every action is **practice only: no email, call, text or outreach is ever sent to the business**, and none of them starts a discovery request; they use what the studio already holds in memory. All are gated by the `smartsalesai` entitlement (`requireEntitlement`; without it the shared upgrade modal opens and nothing is saved or opened).
- **Practice Sales Call**: on each Lead Finder result row and saved lead, and on the found-business card once a Scrapling website profile or Asset Finder results exist (`PracticeCallAction`). Hidden until the card has a business name. Link: `/studio/smartsales?intent=practice&source=leadfinder|scrapling|assetfinder&businessId=…&businessName=…`.
- **Practice Selling This Video**: the preview/approve step of the personalization modal (`VideoPracticeAction`), `source=video`, with the saved client id as `businessId`, the saved project id as `videoId`, and the video's title in the briefing.
- **Briefing**: only identifiers travel in the URL. The facts go through one local slot (`smartsales.briefing.v1`, `src/lib/smartsales/briefing.ts`), validated and length-capped on read (12 facts of at most 200 characters). Each fact has `provenance: 'discovered' | 'assumed'`. The Free Practice briefing shows them under "Discovered from the business's website/listing" and "AI-generated assumption"; anything not explicitly `discovered` reads as an assumption. The studio uses the briefing only when its business name matches the link, so a stale one never leaks into another practice.
- **Generate Sales Pitch**: `src/lib/smartsales/pitch.ts`, local and deterministic (no network, no AI credits, no clock or randomness): opening, value statement, discovery questions, objection answers, close. Shown in the briefing panel, copyable. Claims about the business come only from discovered facts; industry-based guesses are listed as assumptions. Open it directly with `?intent=pitch`.
- **Practice Handling Objections**: opens Free Practice preloaded with the industry and the most relevant objection (`?intent=objections`, or the button / chips in the briefing). Relevance = the industry's own objection list, nudged by discovered facts.
- **Transfer Script to Teleprompter**: writes the pitch's spoken script into the existing Video Outreach recorder teleprompter store (`recorder-teleprompter`, keeping the customer's speed, font size and follow-voice) and into the approved-pitch slot, which Video Outreach's Script card offers as "Use pitch from SmartSales AI". Nothing is recorded or sent. Teleprompter text is capped at 6000 characters.
- Tests: `tests/smartsales/cross-studio.vitest.test.tsx`, `src/shared/personalization/__tests__/videoPracticeAction.test.tsx`, `src/shared/personalization/guided/__tests__/stepFindBusinessPractice.test.tsx`.

## Standalone app screens, preferences and video hand-offs
- **Advanced AI screen navigation**: a "Advanced AI screens" bar lists all 13 original hosted screens (home, prepare, library, new scenario and team and company settings for managers, calls, progress, offer, situations, scorecard, account, profile). Choosing one is the explicit start: it fetches one session token, then moves the same frame to that allowlisted pod path (`src/lib/smartsales/hostedRoutes.ts`; no other URL is ever loaded). Deep link: `/studio/smartsales?intent=hosted&view=<id>` opens the tab with that screen highlighted and still waits for the click; unknown views are ignored. Settings > Your Advanced AI workspace and the Progress dashboard link into the team, company (business profile), offer and account screens.
- **Hosted results in Progress**: **Load Advanced AI results** reads `GET {pod}/api/host/training-summary` with the customer's pod session (only after Advanced AI was opened; `middleware.js` adds the pod origin to CSP `connect-src`). A missing or ended session is reported, never shown as data.
- **My preferences** (Settings): preferred voice, default difficulty, speech mode (text or customer voice), animations (system, on, off). Stored per customer in IndexedDB (`src/lib/smartsales/preferences.ts`) and applied by Free Practice and the studio root.
- **Sales preparation to video creation** (briefing panel): **Use as video script** (Video / Personalizer spoken script), **Use as Video Pages copy** (applied to the Puck hero when a page is created, never overwriting without a click); after it is sent, **Open Video Pages** is a button that opens the Video Pages window on the spot (it is not a link to a page, because Video Pages has no page of its own), **Use as image text** (CopySuggestionsPanel chips), **Use as thumbnail prompt** (existing cross-studio hand-off to Thumbnail Studio), plus Transfer to Teleprompter and Video Outreach "Use pitch from SmartSales AI". Slots `smartsales.handoff.<kind>.v1` carry discovered facts and AI assumptions separately; nothing starts a new discovery search and nothing is sent to the business. Remotion video creation, Asset Finder and Scrapling have no separate hand-off: they consume the same briefing and the script/copy slots through the personalization modal.
- Tests: `tests/smartsales/hosted-routes`, `preferences-hosted-client`, `advanced-nav`, `handoffs`, `src/components/SmartSales/__tests__/appCompleteness.test.tsx`; browser run `scripts/smartsales-harness`.

## Help, images and demo (2026-12-21)

- **Hover help** covers every control: `src/components/SmartSales/smartSalesHelp.ts` (labels, label-shape patterns, structural rules) and `useSmartSalesHelp.ts`. Verified by a control audit in Chromium (0 gaps).
- **Images**: `public/thumbnails/heroes/smartsales.webp` and `public/studio-guides/shots/smartsales.jpg` are AI-generated, text-free photos.
- **Demo page**: `/demos/smartsales` (entry in `src/data/studioDemos.ts`, recording `public/demos/smartsales.mp4`, recorded by `scripts/e2e-demos/smartsales.cjs` against the test-only page). Its how-to content comes from `src/data/askKb/smartsales.json`, written from the upstream README.
