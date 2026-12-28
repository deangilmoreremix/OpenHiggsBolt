# Video Outreach browser checks

Real Chromium (Playwright) against the **built** studio (`apps/video-outreach`), the way `src/apps/video-outreach/VideoOutreachStudio.tsx` embeds it:
an iframe inside a host page. `bash scripts/e2e-outreach/run.sh` builds, serves and runs everything.

| Spec | Covers (desktop 1440x900 and phone 390x844) |
|---|---|
| `prospects.cjs` | Duplicate-business notice (keep / merge / skip), saved-profile chips (fresh, stale, device-local), Review card (approve, take back, missing item asks why, approve all, reload), research of a saved site without a new read, Research detail with the Website insights card |
| `insights.cjs` | Follow-up copy button, Engagement card, Readiness card, bulk run buttons (Start, Continue, Cancel, Retry failed, Add the next stage, resume after reload), Personal pages card and page visit events |
| `thumbnails.cjs` | Thumbnail designer Layouts tab (settings, variations preview drawn on a canvas, check all, zip) and the Personalize tool |
| `vo05.cjs` | VO-05: choose the product or service a video is about (details, source page, reload), look again at only the ticked kinds (only those kinds are requested, approvals, the chosen item and rejected pictures kept, a new price shown as a change), the chosen item's script, and what the page request carries. The research service is a stand-in shaped from the worker's schema, not worker output |
| `recorder.cjs` | Face-framing checkbox in the recorder modal, with Chromium's fake camera |
| `recorder-recovery.cjs` | A take cut off by a reload is offered back in the recorder and recovered: playable, about the recorded length, not offered twice. Fake camera and microphone; not a real browser crash |
| `recorder-denoise.cjs` | "Reduce background noise" (RNNoise) in recorder Settings: three real takes (off, on, off) from Chromium's fake microphone playing a synthetic noisy voice, loudness of each recording measured, fall-back messages when the worklet is blocked or WebAssembly is missing (desktop, one phone check) |

## What is a stand-in (nothing here is production)

- **Host page** (`harness.html`): the signed-in user, the saved business profiles (`__ovSavedBusinesses`), the Video Pages hook (`__ovCreatePersonalPage`, returns draft pages, never publishes) and page visit events (`__ovPageInteractions`). The real versions are in `src/lib/outreach/personalPageHost.ts` and `profileContext.ts`.
- **Network** (`lib.cjs`): every request that is not `127.0.0.1` is answered in the browser or aborted. Supabase is `https://sb.standin.test` (the build is made with that URL; storage uploads, the stats rpc and the onboarding rows are answered with canned data). The research service answers a fixed profile (shape from `tests/outreach/research/fixtures.ts`). Website pictures are one small PNG. The campaign video is a 3 s test pattern (`assets/`, made by `make-assets.sh`).
- **Camera**: Chromium's fake device (a test pattern, not a person).

## Not covered

A real camera or a real face for face framing, a finished recording uploaded, real Supabase (RLS, storage CORS, the account sync of Review approvals), the real research service, real Video Pages page creation and the published page, a real email client for the thumbnails.
