# Demonstration videos (stand-in data, not production)

Both recordings are real Chromium sessions (Playwright `recordVideo`, 1280x720, WebM) driven against a stand-in setup. Every frame carries a yellow "STAND-IN DATA, NOT PRODUCTION" label and a caption for the step. They show the screens working; they are **not** evidence of production behaviour, a real business, a real camera or a real email send. Status per feature stays in `docs/video-pages/FEATURE_MATRIX.md` and `docs/video-outreach/FEATURE_MATRIX.md`.

| File | Length | Size | Recorded by |
|---|---|---|---|
| `video-pages-demo.webm` | about 58 s | about 4.2 MB | `scripts/e2e-demos/video-pages.cjs` |
| `video-outreach-demo.webm` | about 61 s | about 4.1 MB | `scripts/e2e-demos/outreach.cjs` |

## video-pages-demo.webm

Shows, in order:
1. Create from website: typing an address (a made-up site, `example-bistro.test`) and the review screen. Facts and pictures start unticked and the screen says nothing is added until approved.
2. The page editor's Quality check listing suggestions for a shipped design.
3. A published page with an interactive video: chapters, a timed "Book a call" button, and an end screen when the clip finishes.
4. The lead form on a published page: a visitor types a name and an email and sends it; the page answers "Thanks!".

Stand-in labels: website discovery is answered by a fixed in-browser response (name "Example Bistro", a phone number, two pictures), not by the real discovery worker; the video library and page saving are mocked in the browser; Supabase is a small fake REST server (`scripts/e2e-video-pages/fake-supabase.cjs`) and Clerk uses dummy keys with signed-out cookies (the harness page mounts the studio without sign-in); the interactive video is a generated test-pattern clip, not a real video; the page designs carry the template's sample content (which is why the Quality check flags it). Not shown: a real site read, picture rights approval, publishing at a real link.

## video-outreach-demo.webm

Shows, in order (one session, desktop width):
1. Prospects with five made-up prospects: the "1 business may be in your lists twice" notice (Merge, Skip, Keep both; nothing is merged unless chosen) and the "Saved profile" chip on one prospect.
2. The Review card: approving single items, then "Approve everything that is there"; missing items stay marked.
3. Research all, then Website insights for a prospect: observations with source links, video ideas and copy-only drafts.
4. Thumbnail designer, Layouts tab: layouts drawn on a canvas from the stand-in logo, colours and pictures, a variations preview with quality verdicts, and "Check all 5 prospects".
5. Generate and share: campaign readiness, then a bulk run reaching "5 of 5 done" (script and message draft checks only; nothing is sent, published or paid).

Stand-in labels: prospects, businesses and domains are invented (`.example` addresses); the host page, signed-in user and saved profile are in-page test doubles (`scripts/e2e-outreach/harness.html`); the research service answers a fixed profile shaped like the worker's contract, not real worker output; Supabase answers (stats, uploads) are canned, so the Review card's "Synced to your account" line reflects that stand-in answer, not a real account sync (account sync is deployment-blocked until its migration is applied); the campaign video is a 3-second test pattern and the thumbnails are drawn from it; the campaign links and engagement numbers are made up. Not shown: face framing with a real camera, personal pages created in Video Pages, a real email client.

## Re-recording

- Video Pages: start the stack from `scripts/e2e-video-pages` (`seed.mjs`, `fake-supabase.cjs`, copy `harness-page.tsx` to `app/harness-e2e/page.tsx`, `next dev --port 3111` with the dummy keys listed in `run.sh`), run the script, then stop what you started and delete `app/harness-e2e`.
- Outreach: `bash scripts/e2e-outreach/build.sh` (set `OV_BUILD`), `OV_BUILD=... PORT=3222 node scripts/e2e-outreach/serve.cjs`, run the script, stop the server.
- Both need Playwright's Chromium; the trim step in `scripts/e2e-demos/lib.cjs` needs `ffmpeg`.

## More demos (stand-in data)

Each has a caption file next to it (same name, `.md`) and is under about 60 s and 8 MB. Recorded by `scripts/e2e-demos/vp-more.cjs` and `scripts/e2e-demos/outreach-more.cjs` (same stand-in setup as above).

| File | About |
|---|---|
| `vp-create-from-website.webm` | review before anything is added |
| `vp-personalized-isolation.webm` | three businesses, each sees only its own words |
| `vp-interactive-cues.webm` | chapters, timed button, seeking, end screen |
| `vp-lead-to-leads-tab.webm` | lead form to the Leads tab |
| `outreach-bulk-cancel-resume.webm` | bulk run, cancel, continue |
| `outreach-prospect-personal-page.webm` | prospect to draft personal page |
