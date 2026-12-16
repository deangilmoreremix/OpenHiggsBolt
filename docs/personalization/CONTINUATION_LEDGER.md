# Continuation ledger — master implementation assignment

Status words: NOT_IMPLEMENTED, PARTIALLY_IMPLEMENTED, IMPLEMENTED_NOT_CONNECTED, CONNECTED_NOT_VERIFIED, VERIFIED_WORKING, BLOCKED_EXTERNAL_DEPENDENCY.
Nothing below is VERIFIED_WORKING unless a command in this repo reproduces it. Environment: headless Chromium + ffmpeg in a sandbox with no live Beam worker, no real accounts, and no way to run `next build` for OpenHiggsBolt (the repo does not install here: `packages/Open-Poe-AI` is an uninitialised submodule).

## Milestone 1 — core broken workflows
| Item | Status | Evidence / next step |
|---|---|---|
| Preview vs export text alignment | VERIFIED_WORKING for the 19 cases tested; the reported misalignment was NOT reproduced | `node scripts/check-text-parity.mjs` renders the real Remotion Player and the real web export (`exportPersonalizedVideo`) and compares the position of every near-white text line. Cases: default, long business name, long headline, long URL, accented text, Arabic, Oswald, Cinzel, 9:16, 1:1, 4:5, every layout, rotated, scaled, moved to centre and to the right edge. Worst difference 4 px (9:16); the rest 1 px. Frames and `parity.json` are in `docs/personalization/evidence/text-parity/`. NOT covered: captions, Remotion design scenes, keyframed layers, RTL wrapping inside narrow boxes, real customer projects. If the customer sees misaligned text it is in one of those, or in the design itself (a left-column layout) rather than preview/export drift. Ask for one failing project to reproduce. |
| Notification provider build break | CONNECTED_NOT_VERIFIED (on branch `notifications-reland-safe`, not merged) | Root cause found: the reverted system (#395) lived on `notification-integration-v2`, whose `src/lib/supabase.ts` called `getBrowserClient()` at import time, so every server render threw when `NEXT_PUBLIC_SUPABASE_*` was unset. `main` already has the lazy client (92d7b3e3). The branch merges v2 onto current main (clean) and adds `src/lib/notifications/__tests__/ssrSafe.test.js` (fails against the old eager client, passes on the lazy one). 21 notification tests pass. NOT verified: a real `next build` / Netlify SSR, because OHB does not install here. Open a PR and read the deploy preview before merging; it mounts a provider in `app/layout.js`, which is exactly what took production down once. |
| Video Pages modal "Pages" button | NOT_REPRODUCED | Every relative import in `VideoPagesButton.js`, `pickerModal.js`, `landingPageAction.js`, `OutreachStudio.js`, `LandingPagesStudio.js` resolves to a real file, and `openLandingPagePicker` / `toPickerVideo` / `recentItems` are exported. A runtime failure needs the live app (Clerk session, Puck chunk load). Next: run the studio in a browser with a session and capture the console error on click. |
| Personalized image / thumbnail template loading | NOT_REPRODUCED | Same reason. No template-loading code was changed. |

## Milestones 2–10 — not started in this session
Lead Finder, asset finder, bulk campaigns, speech, dubbing, lip-sync, Video Pages/Puck, studio integrations, Beam changes and cross-repo parity were already built in earlier rounds (see `COMPLETION_TRACKER.json`, 431 requirements, 415 `behavior_tested`, 10 `browser_verified`, 4 `export_verified`, 2 `unverified`) and are unchanged by this session. Requirements new to this assignment that have no tracker row and no work yet: Remotion canonical layout model audit beyond the parity check, caption preview/export parity, speech-to-scene matching (Florence-2/CLIP), screen/webcam recording, website screenshot/scroll videos, translation quality validation for Arabic/Chinese/Japanese, Maigret social-profile discovery, analytics/engagement events, MuAPI/BYOK cost gating review. Each needs its own implement-and-verify pass.

## External gates (unchanged)
Beam redeploy of worker 2026.12.21 (live worker is still the old build); live `/discover` runs and the 100-business campaign (need the worker secret and compute approval); two real accounts for cross-device/cross-account approval checks; live dubbing/lip-sync provider runs (spend credits); a real `next build` for OpenHiggsBolt (Netlify preview).

## Next unfinished requirement
1. Open a PR for `notifications-reland-safe` and read its Netlify preview.
2. Reproduce the Pages-button and template-loading reports in the running app.
3. Extend `check-text-parity.mjs` to captions and design scenes.
