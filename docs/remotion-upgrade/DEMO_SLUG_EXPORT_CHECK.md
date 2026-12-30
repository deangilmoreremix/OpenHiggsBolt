# `/demo/[slug]` browser export: "pending after 400 s" and Turbopack dev

Harness: same as `STUDIO_BROWSER_CHECK.md` (real Chromium via Playwright, `next dev` webpack on `localhost`, bypass flags + cookie, dummy `pk_live_` Clerk keys, every non-local request aborted, `www.remotion.pro` answered `{}`, no AI request made: `ai: []` in every run). Page: `/demo/luxury-perfume-commercial`, "Personalize This Demo", research/discover calls stubbed locally. Script and results: `evidence/slug59/` (`journey.mjs`, `harness-lib.mjs`, `results.json`).

## Problem 1: what the 400 s "pending" was

The demo's own clip on that page is NOT the repo file `public/media/minimax-h3/videos/luxury-perfume-commercial.webm`. The page resolves it to a hosted URL: `https://bzxohkrxcwodllketcpz.supabase.co/storage/v1/object/public/demo-template-videos/clips/mmxLegacy/luxury-perfume-commercial.webm` (the `<video>` on the page has `error.code 4` and shows "Preview unavailable" in the test, because that host is aborted). The export renders from that URL.

Same page, same steps, only the answer to that one URL changed (Playwright route on the hosted URL; the local repo file, 1.5 MB VP9 720p, was served with range support):

| source clip request | result |
|---|---|
| served locally | export finished in 40 s (`finished-video` shown). The export path itself is fine. |
| aborted (what the earlier run did) | the UI showed "We couldn't read this video in your browser. Try a different demo or upload your own." about 2 s after clicking Render. It was NOT pending. The earlier poll most likely looked for a progress bar / finished video / `role=alert` and missed this message, which was a plain `<p>` with no alert role (my first poll did exactly that: nothing seen for 201 s while the message was on the page). |
| never answered (hanging request) | no progress ("Preparing your branded video…") for about 28 s, then the raw Remotion text (`A delayRender() "Extracting frame at time 0 from https://…" was called but not cleared after 28000ms … Retries left: 1` plus a call stack, or just the label `Extracting frame at time 0 from https://…`) shown to the customer, with no retry button. |

So: the "pending, no error" is a test artefact (aborted network + a poll that did not see a plain-text error). The product defects that are real and ours: a source that hangs produced a stack trace instead of a sentence, the error had no `role=alert`, no retry, and nothing stopped a render that goes quiet for good.

## Fix (kept in the existing architecture)

- `src/shared/personalization/webExport.ts`: `createStallWatch` / `RENDER_STALL_MS = 60_000`. Every progress report restarts the clock; 60 s of silence aborts the render and returns `{ ok:false, reason:'render-failed', error: RENDER_STALLED_MESSAGE }` ("The render stopped because it made no progress for about a minute… try again"). The result is raced against the stall, so a renderer that ignores the abort cannot hold the customer or the "one render at a time" slot. The second (library animations) pass is covered too. `friendlyRenderError` now turns Remotion's frame-wait timeout (text with `delayRender()` or the bare `Extracting frame at time …` label) into "This video took too long to load in your browser, so the render was stopped. Check your connection and try again, or choose a different video."
- `guided/StepPreviewApprove.tsx`: the render error is `role="alert"` (`data-testid="render-error"`) and has a "Try again" button (`render-retry`) that runs the same handler as "Render branded video".
- Tests: `__tests__/webExport.stall.test.ts` (no progress for 60 s stops it even when the renderer never settles and ignores the abort; steady progress is never stopped), `__tests__/webExport.friendlyError.test.ts` (two new cases).
- Browser, hanging source after the fix: at 28 s the page shows the plain sentence plus "Try again" (`role=alert`).

Not verified in the browser: the 60 s watchdog itself (in this scenario Remotion's own 28 s wait fires first; the watchdog is covered by the unit tests only), and a click on "Try again".

## Problem 2: `npm run dev` (Turbopack) cannot resolve `@/components/NotificationProvider`

`next.config.mjs` `turbopack.resolveAlias` has `'@/components/*': ['./components/*', './src/components/*', './src/shared/components/*']` (and the same shape for `'@/components'`, `'@/types'`, `'@/types/*'`). Turbopack (Next 15.5.15) uses only the FIRST array entry of an alias: the error reads `Import map: aliased to relative './components/NotificationProvider'`. `components/` has no `NotificationProvider`; it is `src/components/NotificationProvider.jsx`, so the later entries are never tried. Reproduced in a minimal scratch Next app with the same alias block (500, same message); a variant with `./src/components/*` first resolved the src file but then failed for a file that exists only in `./components` (`RootOnly`), which confirms "first entry only, no fall-through".

Smallest safe fix (not applied; `next.config.mjs` affects production builds): delete the `'@/components'`, `'@/components/*'`, `'@/types'`, `'@/types/*'` entries (and `'@'`) from `turbopack.resolveAlias`. `tsconfig.json` already lists the same fall-through arrays under `paths`, and Turbopack honours `paths` fall-through: in the scratch app, no alias at all, and an `@` alias only, both returned 200 for imports that live in `src/components` and in `components`. Keep `onnxruntime-node`, `@/api*`, `@/stores*` (single entry, unaffected). Not tried on the real repo with Turbopack.
