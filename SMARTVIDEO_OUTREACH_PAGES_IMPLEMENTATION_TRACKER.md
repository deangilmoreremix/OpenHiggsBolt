# SmartVideo Outreach and Video Pages: implementation tracker

Status words used here, strongest last: **implemented** (code exists), **integrated** (reachable from the studio's interface), **build-verified** (the production build includes it), **browser-verified** (exercised in real Chromium against stand-in data), **runtime-verified** (run on real hardware or live services). A row is only as strong as the evidence named in it. Nothing in this file is runtime-verified unless it says so.

Written for the VO-02 integration (OpenHiggsBolt PR 468). Facts about remix-new-editor come from its merged PRs and were not re-checked against its current `develop` while writing this.

## 1. What VO-02 delivered in OpenHiggsBolt

| Area | Status | Evidence |
|---|---|---|
| Three port branches combined with the MediaInfo build fix | build-verified | `npm run build:video-outreach` passes; wasm, worklets and workers are in the output |
| One noise switch with a strength slider (live), offline noise removal for Finish | browser-verified | `scripts/e2e-outreach/recorder-denoise.cjs`: noise floor 52.9 dB lower, voice level unchanged, fake microphone |
| Clip split, reorder, join, freeze frame, speed, bass, treble, frame stepping | integrated, browser-reachable | Edit tool shows each control (hand probe in the built studio). Not exported and played back on a real take |
| Local writer, Kokoro voiceovers | integrated, build-verified | Controls present in the studio; worker bundles built. **No model was run** |
| Campaign tiers and review, engagement report | browser-verified | `insights.cjs`, `prospects.cjs`, `bulk.cjs` |
| Openverse and Wikimedia search | integrated (storyboard image picker), unit-tested | `browsePexelsImages` now offers Pexels, Openverse and Wikimedia; video stays Pexels-only. A pick that needs a credit and has none is refused; the credit line, creator, source link and licence are saved with the frame (`stock-image-picker.vitest.test.ts`). The storyboard studio is the only caller. **Not opened in a browser** |
| Scheduled publish and expiry saved in the database, form funnel and A/B events | implemented, unit-tested | Migrations `20261216090000` and `20261216110000` are **not applied** by this work |
| Recover a recording that was cut off | browser-verified | `recorder-recovery.cjs`: a 24 s take was cut off by a page reload, offered back, recovered, playable, about the recorded length, not offered twice. Fake camera and microphone; not a real browser crash |

## 2. Not done, and why

| Item | Reason |
|---|---|
| Real microphone and camera runs, real speech noise quality | Needs real hardware; this container has fake devices only |
| Kokoro inference; the local writer in a browser | Transformers.js: the writer's API calls all exist in the pinned 3.8.1. Its exact generation call was run in Node (SmolLM2 360M, q4, CPU): 40 tokens in 1.15 s, sensible reply. The browser wasm and WebGPU backends, the `q4f16` file, the model cache and Kokoro were read, not run. Check that the Kokoro worker's `node_modules/kokoro-js/node_modules/...` import path resolves at runtime (it builds) |
| Firefox, Safari, Android, iPhone | Only Chromium is installed, and the proxy refuses the Playwright download hosts (`cdn.playwright.dev`, `playwright.azureedge.net`). Needs those hosts allowed or a Firefox/WebKit build supplied, then the seven non-recorder specs can be run |
| Live Supabase, live Beam, smartvid.app signed-in checks | Not applied or deployed from here. The Scrapling worker is not to be deployed without your say |
| Eye-contact correction | No open model is both commercially licensed and proven in a browser. LivePortrait (MIT) targets a server GPU and uses non-commercial InsightFace models; NVIDIA Maxine Eye Contact is a server-GPU commercial option (terms not read). Needs a decision to treat it as a paid server feature |
| In-browser lip-sync | None qualifies: Wav2Lip is non-commercial; MuseTalk 1.5 (MIT code, weights stated commercial, HDTF to be confirmed in writing) and LatentSync (Apache-2.0 code, OpenRAIL++ weights) are server-GPU only. Licences were read from repo and card pages, not reviewed legally |
| Freesound in the Outreach studio | Read from freesound.org (summarised by a fetch tool, not legal advice): the API is free only for non-commercial use, commercial terms are negotiated case by case, and the licence "may be withdrawn at any time". Needs an agreement with Freesound, including for sounds baked into exported output. If agreed: filter to CC0 and CC-BY, store id, name, uploader, page URL and licence, previews for browsing only, 60 requests/min and 2000/day |
| A 100-contact run through the real services | The browser suite covers bulk runs with stand-in services (`bulk.cjs`); a 300-contact run was done earlier in remix-new-editor (see its own docs; not re-checked here) |
| `tsc` error in `src/apps/motion-director/__tests__/mediaPersistence.test.ts` | Present on `main`; this branch does not touch it |

## 3. Parity between the two repositories

| Item | remix-new-editor | OpenHiggsBolt |
|---|---|---|
| Voiceovers, local writer, campaign tiers and review, engagement report, editing tools, recorder controls | Merged earlier (PR 579 and follow-ups) | In PR 468, not merged |
| Visitor video replies | Its own VideoResponse stack, with an edge function, table and private bucket applied to the live project | The existing `VideoReply` block and its bucket; the parallel stack was deliberately not ported |
| Live noise removal | Not re-checked | Existing `reduceNoise` engine plus the strength slider |
| MediaInfo wasm shipped through Vite (`?url`, `locateFile`) | Same defect confirmed in its production build (no wasm emitted); fix in PR 613 (not merged), rebuilt bundle now emits the wasm | Done |
| Recover a cut-off recording | Not ported | Done in this PR |
| Studio dependencies | One install | The studio has its own `package.json` and lockfile; `build:video-outreach` installs it |

## 4. Licences

The record of third-party licences is `THIRD_PARTY_NOTICES.md`. Points that need an owner:

- **eSpeak NG** (inside the phonemizer used by Kokoro): GPL-3.0 upstream. The owner has confirmed SmartVideo holds the licence; the document is not in the repository.
- **Remotion**: source-available, not open source; commercial use needs the company licence it describes. Not checked here.
- **axe-core** (MPL-2.0) and **sharp / libvips** (LGPL-3.0-or-later): used unmodified.
- **Kokoro 82M** and **SmolLM2 360M**: Apache-2.0 per their model cards, which were not re-read for this file.

## 5. Cost

Everything above runs in the browser except what already used Beam or Supabase. The journal for cut-off recordings writes each 10 s piece to the visitor's own IndexedDB and deletes it when the take ends normally; it uses no network and no paid service.

## 6. VO-05: shared Scrapling discovery into Outreach and Video Pages

Branch `feat/vo-05-integration` (not merged, no PR, nothing deployed). Full audit: `docs/video-outreach/evidence/vo-05-integration-audit.md`. The Python worker is on `feat/vo-05-worker` and is not touched here.

| Area | Status | Evidence |
|---|---|---|
| Chosen product / service drives `{{productDescription}}`, `{{productPrice}}`, `{{productLink}}`, `{{serviceDescription}}`, `{{servicePrice}}`, `{{bookingLink}}` (VO-I01) | implemented, integrated, build-verified, **browser-verified against a stand-in** | `tests/outreach/research/selectedItem.vitest.test.ts` (12), `vo05panel.vitest.test.ts` (6), `scripts/e2e-outreach/vo05.cjs` 38/38 in Chromium (desktop and phone), `docs/outreach/browser-results/vo05.json` |
| Look again at only the ticked kinds, approvals kept (VO-I02) | same | `categories.vitest.test.ts` (8), `vo05.cjs` |
| Outreach profile keeps what the worker publishes (VO-I03) | implemented, unit-tested against a **contract fixture** | `beamAdapter.vitest.test.ts` (9); fixture written from `schemas.py`, not worker output |
| Finished jobs are not re-read from the worker; Outreach polls `/status`; Stop reads as stop (VO-I04) | implemented, unit-tested | `tests/discover-assets-no-wake.vitest.test.ts` (4; fails without the fix) |
| Chosen item's description to the prospect's page variant (VO-I05) | implemented, browser-verified against the stand-in host (the request it receives) | `vo05.cjs`; the real Video Pages editor was not opened |
| Personalization Modal | audited, unchanged | see audit |
| Live Beam, Supabase, go.smartvid.app / smartvid.app, scale-to-zero measurement | **not run** | needs the worker deployment and credentials |
