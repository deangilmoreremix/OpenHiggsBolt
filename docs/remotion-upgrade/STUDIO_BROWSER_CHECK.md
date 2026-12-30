# Studio browser check (pages that mount `src/shared/personalization`)

Real Chromium (Playwright, `chromium-1243`), Next dev server (webpack, `next dev -H localhost`), port 5572. Evidence: `docs/remotion-upgrade/evidence/studios57/`.

## How the pages were reached (no committed source touched for auth)

- Existing local mechanism only (`docs/e2e-auth-bypass.md`): `E2E_TEST_AUTH_BYPASS=true`, `E2E_DEMO_STUDIO_BYPASS=true`, `NEXT_PUBLIC_E2E_DEMO_ACCESS=true`, cookie `__e2e_auth_bypass=1`, loopback host.
- `/demo`, `/demo/[slug]`, `/academy`, `/social` are not in the bypass list, so Clerk middleware runs. Dummy `pk_live_`/`sk_live_` placeholder keys (no real instance) let the public pages answer 200 for a signed-out visitor; `pk_test_` keys redirect to a Clerk handshake that the sandbox cannot reach. `-H localhost` (not `127.0.0.1`) is needed so Clerk's rewrite proxies to itself.
- Inside the Playwright session every non-localhost request was aborted (Clerk, Supabase, fonts, MuAPI, Stripe, Beam, OpenAI ...); `www.remotion.pro` usage pings were answered with `{}`. No credentials entered. The only paid/AI-shaped URLs seen were blocked ones (Clerk JS, remotion.pro usage point). No `/api/personalization/personalize|generate|recast|image-*` request was made; project persistence calls (`/api/personalization/project`, `saved-searches`, `lead-feedback`, `business-profiles`) returned 401/500 locally (no Supabase env) and are harmless.
- Photo Studio / Brand Studio only enable their Personalize button once a generated photo / brand screenshot exists, so two store responses were mocked in the browser session (`/api/brand-studio/store?kind=photoshoot`, `/api/brand?id=`) to return a local repo image. Nothing generated.

## Results

| page | reachable | modal opens | new features seen | export OK | notes |
|---|---|---|---|---|---|
| `/personalization-demo?test=true` | yes (bypass) | yes (auto) | all (see below) | yes: H.264 1920x1080 5 s + opus | headline fits on one line, matches export frame |
| `/academy` | yes (dummy keys) | yes (Personalize button) | all | yes after fix below: H.264 1920x1080 | image source |
| `/photo-studio` | yes (bypass) | yes (mocked history row) | all | yes: H.264 1080x1080 | image source |
| `/brand/[id]` | yes (bypass, mocked `/api/brand`) | yes (mocked brand screenshot) | all | yes: VP9 1920x1080 (browser picked WebM encoder, file named .mp4) | image source |
| `/demo/[slug]` (luxury-perfume-commercial) | yes (dummy keys) | yes ("Personalize This Demo") | all (Advanced) and Step 4 (bar, 4:3/21:9 buttons) | NOT verified: render still pending after 400 s | cause not determined; same render path passes on `/personalization-demo` |
| `/demo` | yes (dummy keys) | yes | no: anonymous free discovery, no source video; the Overlays tab says "On-video overlays are available for video and image demos" | n/a | by design (free Find My Brand) |
| `/social` | no: BLOCKED | no | n/a | n/a | needs a signed-in Clerk user and a server-issued Postmill URL; the modal is opened by the Postmill iframe, not by this page. Screenshot of the gate: `social-gate-blocked.png` ("Opening Social...") |

"All" = Advanced Editing, Overlays tab: Shapes and graphics panel with Bar chart (`shape-chart-controls`), Badge (`shape-badge-controls`), a shape with `shape-mask-target`; typography (`text-typography`: Font weight select, Italic, Paragraph spacing slider), `match-widths` in the arrange tools; export settings (`export-settings`, `export-transparent`, `export-format-webm|gif|webp`) in the Advanced render panel (present in the DOM; not visible under the "Output & engine" tab, only the Overlays tab bottom). Step 4 (Simple): layout quality bar with score, "Apply all safe corrections" and "Fix all", expandable panel; after approval the extra shapes row (`extra-format-4x3`, `extra-format-21x9`) and "Export all 4 shapes". Counts are from DOM test ids; every panel was also screenshotted.

Long headline: business name "Kreindler & Kreindler Personal Injury Attorneys LLP" stays on one line, same left and right extent in the Step 4 preview and in the exported frame (`academy-step4-preview.png` vs `academy-export-frame.png`; `personalization-demo-export-frame.png`).

## Imports

All of these pages import `@/shared/personalization` (= `src/shared/personalization`). Nothing under `app/` or `src/` imports the older partial copy in `apps/video-outreach` for the modal; the only import of `apps/video-outreach` is `src/lib/smartsales/teleprompterTransfer.ts` (a teleprompter storage helper). Other mounts outside `app/`: `components/PersonalizeVideoAction.js`, `components/StandaloneShell.js`, `components/LatestCreationPersonalize.jsx`, `components/landing/*` (landing page). Not individually opened here.

## Defect found and fixed (ours)

Image-source hand-offs (Academy, Photo Studio, Brand Studio): Step 2 auto-selects the still as the "preview video", `buildPreviewInput` fed it to `<Video>`, so "Render branded video" failed in the web renderer (`UnsupportedInputFormatError`) and the UI hung with no message while the preview fell back to the poster. Fix in `src/shared/personalization/guided/buildPreviewInput.ts` (a still source is not `videoUrl`; recast video still is) with tests in `guided/__tests__/buildPreviewInputBusiness.test.ts`. Verified in the browser on `/academy`: before = no file after 400 s, after = 689 KB H.264 in 7 s.

## Dev-mode compile findings

- Turbopack (`npm run dev`) fails on every page: root layout cannot resolve `@/components/NotificationProvider` (file is `src/components/NotificationProvider.jsx`; the `resolveAlias` array for `@/components/*` does not fall through to `src/components`). Webpack dev (`next dev` without `--turbopack`) compiles it. This is in our config, not the missing `ai-agent` package; not changed here.
- No page needed `ai-agent` to compile in webpack dev for the personalization pages checked. `/demo/[slug]` logs a warning for `import.meta` in `src/libs/viralMediaResolver.ts` (warning only).
- The dev server restarts itself under memory pressure ("approaching the used memory threshold"); first visit to a page triggers a reload, so runs were done warm.

## Not verified

`/social` modal (blocked); `/demo/[slug]` export (timed out); transparent WebM, GIF and WebP exports and the 4:3 / 21:9 extra-shape exports were seen as controls only, not rendered; chart/badge/mask shapes were drawn in the preview but not decoded from an export; production build (`next build`) not available here; landing page and studio-side Personalize triggers not opened.
