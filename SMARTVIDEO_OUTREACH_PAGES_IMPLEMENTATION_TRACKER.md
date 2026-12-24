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
| Openverse and Wikimedia search | implemented, unit-tested | Provider tabs appear when the stock browser opens for images without a fixed provider list (`stock-media-providers.vitest.test.ts`). The studio's own picker is fixed to Pexels, so these tabs are not reachable from it today |
| Scheduled publish and expiry saved in the database, form funnel and A/B events | implemented, unit-tested | Migrations `20261216090000` and `20261216110000` are **not applied** by this work |
| Recover a recording that was cut off | browser-verified | `recorder-recovery.cjs`: a 24 s take was cut off by a page reload, offered back, recovered, playable, about the recorded length, not offered twice. Fake camera and microphone; not a real browser crash |

## 2. Not done, and why

| Item | Reason |
|---|---|
| Real microphone and camera runs, real speech noise quality | Needs real hardware; this container has fake devices only |
| Kokoro and local-writer inference | Models are downloaded from the network at first use; not run. The writer was written for Transformers.js 4.3.1, this repo pins 3.8.1; no incompatible call found by reading, not run |
| Firefox, Safari, Android, iPhone | Only Chromium was available |
| Live Supabase, live Beam, smartvid.app signed-in checks | Not applied or deployed from here. The Scrapling worker is not to be deployed without your say |
| Eye-contact correction, in-browser lip-sync | No verified model |
| Freesound in the Outreach studio | Its terms could not be read from here |
| A 100-contact run through the real services | The browser suite covers bulk runs with stand-in services (`bulk.cjs`); a 300-contact run was done earlier in remix-new-editor (see its own docs; not re-checked here) |
| Openverse and Wikimedia in the studio's picker | A design choice, not a defect: the picker's attribution flow was built around Pexels. Needs an owner decision |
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
