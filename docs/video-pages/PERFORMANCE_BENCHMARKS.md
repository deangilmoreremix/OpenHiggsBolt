# Video Pages performance benchmarks (local stand-in measurements)

**Every number here is a LOCAL STAND-IN MEASUREMENT. None is a production number.** Measured in a 4-CPU, 15.7 GB Linux sandbox (Node 22.23.5, Chromium 158.0.8127.88) with the app served by `next start` of a production build of `origin/main` (commit `083b6d914`, built in a clean copy so other uncommitted work could not affect it), a stand-in Supabase (`scripts/e2e-video-pages/fake-supabase.cjs`, in memory), Clerk with dummy keys, and media generated for the test (served by Playwright routes from local files, no CDN, no real network). Nothing was run against production, a real database, real customers, Beam or a real CDN. Real latency, auth, database policies and CDN behaviour are NOT included.

Raw results: `docs/video-pages/browser-results/perf-public-page.json`, `perf-editor.json`, `perf-bulk.json`, `perf-image-savings.json`. Scripts: `scripts/perf/browser-bench.cjs`, `bulk-bench.cjs`, `image-savings.cjs` (plus the loader helpers `jsx-loader.mjs`, `jsx-register.mjs`). The older synthetic, no-network bookkeeping benchmark is `docs/outreach/BULK_BENCHMARK.md` (unchanged).

## 1. Published page (video + gallery + lead form)

Test page `PerfPage0001` (generated, not a real customer page): Hero with a 12 s 854x480 VP8 clip (1.36 MB) and a lead form, four text blocks, a 12-picture gallery (1600x1067 noisy JPEG, quality 92, 6.11 MB in total, deliberately a heavy case), a second Hero with another 1.36 MB clip and a poster far down the page. Five cold runs per profile (new browser context each time), median (min to max).

| | Desktop 1280x800, no throttling | Phone 390x844, 4x CPU slowdown |
|---|---|---|
| Time to first byte | 23 ms (18 to 27) | 20 ms (20 to 26) |
| First contentful paint | 284 ms (264 to 428) | 460 ms (312 to 856) |
| Largest contentful paint | 284 ms (264 to 428) | 1028 ms (996 to 1124) |
| Load event | 438 ms (411 to 553) | 1119 ms (955 to 1276) |
| Cumulative layout shift | 0 | 0 |
| Interaction to Next Paint (play, type, submit) | 24 ms (16 to 32) | 40 ms (40 to 48) |
| Long-task time during the visit | 77 ms | 491 ms |
| Lead form: first click to "Thanks" | 213 ms | 248 ms |
| Bytes received before scrolling | 10.88 MB, 48 requests | 5.24 MB, 37 requests |
| Bytes received after scrolling the whole page | 12.24 MB, 51 requests | 12.24 MB, 54 requests |

Bytes by type at load on desktop (first run): script 1.99 MB in 16 requests, style 0.80 MB in 13, image 6.58 MB in 13, media 1.38 MB in 2, font 97 KB in 2, document 42 KB. After scrolling and playing the hero video the phone profile totals 12.55 MB, the desktop profile 12.24 MB (video bytes counted as served to the browser).

Lazy behaviour observed:
- The first video loads with `preload=metadata`; the far video has `preload=none` and its poster and made 0 requests until scrolled near (the first request fires then, 1.36 MB).
- Gallery pictures: the first is `loading=eager`, the rest `lazy`. On the phone (page 10,593 px tall) only 1 of 12 gallery pictures was loaded before scrolling (0.93 MB of images versus 6.58 MB after scrolling). On desktop (page 4,794 px tall) all 12 were already requested before any scroll because the gallery sits within the browser's lazy-load margin below the first screen.
- Second load in the same context: 286 ms median load, LCP 204 ms. The byte counts in that profile are not reduced because the harness counts response sizes as served, so it says nothing about cache savings.

Findings and caveats:
- The gallery pictures are used at the URL given; the public page does not resize or re-encode them and has no `srcset` in the markup observed. With real photos of this weight the images are the page's weight, not the scripts.
- The stand-in has no `/heat` route: the heat tracker's requests answer 500 (stand-in gap, not an app measurement). The page itself recorded no errors in any run.
- Phone numbers use CPU throttling only; the network is not throttled (media come from local routes), so they are not a 4G measurement.

## 2. Editor (studio) open and first interaction

Studio mounted by a harness page without sign-in; the page API and media library are in-browser routes serving one page row. The measured part is browser work only. Five runs, median:

| Step | Median (min to max) |
|---|---|
| Studio page load event | 208 ms (160 to 362) |
| Page list visible | 781 ms (717 to 1452) |
| Click a page to the editor's title field | 395 ms (373 to 413) |
| Click a page to the preview frame ready | 460 ms (451 to 479) |
| First edit (type in title) to Save enabled | 52 ms (50 to 56) |
| INP during the session | 64 ms (64 to 88) |
| Transferred / JS in the studio route | 6.8 MB / 5.9 MB, 48 requests |

NOT measured (recorded as failed in the raw file): "click a block to see its fields" (`clickBlockToFieldsMs` is null) and "Save round trip" (about 15.1 s, which is the script's own wait timeout, not a save time). The selectors for those two steps did not match; ignore those two fields.

## 3. Image optimization savings (sharp, local)

Re-encoding the generated gallery pictures and one real repo picture (`public/banner.png`); `test-assets/sample-person.png` could not be read (skipped). Totals over the 5 images: 2,074,992 bytes original, 629,846 bytes as WebP q80 at a 1200 px maximum width: **69.6% smaller**. Per generated picture (about 465 to 536 KB): WebP q80 same size about 180 to 238 KB, AVIF q50 about 83 to 111 KB, mozjpeg q80 about 256 to 310 KB, WebP q80 at 800 px about 80 to 99 KB. The noisy test pictures compress differently from real photos, so treat the percentages as indicative. The app's own in-browser photo preparation (`node scripts/check-image-prep.mjs`) passed all its checks in this run; its compression check reported a photo going from 1,054,137 to 84,531 bytes and a logo keeping transparency as WebP (10,107 to 4,178 bytes).

## 4. Bulk campaigns (real modules, stand-in backend)

Method and limits (`scripts/perf/bulk-bench.cjs`): each scenario runs in its own Node process; the stand-in answers over HTTP with 30 ms of simulated latency added per request; the machine is a small sandbox.
- **Outreach**: the real `createBulkDriver`, `makeBulkWorker` and `createPageMaker` with the app's defaults (chunks of 10, 3 at a time, 250 ms pause between chunks, up to 3 attempts), making a draft personal page per prospect with script and message checks. The host function (`window.__ovCreatePersonalPage` in the app) is replaced by two stand-in writes per prospect (contact insert, variant update) over HTTP. The Next API route, Clerk auth and the research/thumbnail steps are not in the loop (thumbnails off).
- **Video Pages**: the real batch state functions of `src/lib/landingPages/enhance/campaign.js` and `prepareVariants`; the loop mirrors `CampaignPanel` (add contacts in chunks of 5, then save each variant with `allSettled`) with direct stand-in writes. The React panel is not mounted. `MAX_BATCH` is 200, so a request for 250 or 500 contacts is cut to 200 (shown below).

| Businesses | Outreach: wall time | done / failed | peak RSS / heap | saved run | Video Pages: wall time | contacts added / variants saved | peak RSS |
|---|---|---|---|---|---|---|---|
| 30 | 2.6 s | 30 / 0 | 134 / 28 MB | 3 KB | 0.47 s | 30 / 30 | 94 MB |
| 100 | 9.2 s | 100 / 0 | 142 / 38 MB | 9.7 KB | 1.4 s | 100 / 100 | 98 MB |
| 250 | 23.7 s | 250 / 0 | 156 / 49 MB | 24 KB | 2.95 s | 200 (cap) / 200 | 99 MB |
| 500 | 46.8 s | 500 / 0 | 168 / 65 MB | 48 KB | 2.8 s | 200 (cap) / 200 | 100 MB |

Outreach time grows linearly (about 94 ms per prospect, 2 stand-in requests each). Concurrency does not speed up page making: `createPageMaker` queues the host calls one after another by design (so two prospects never create two master pages), so the 3 lanes wait on one chain. With a real page service the per-prospect time will be that service's time, not 94 ms.

Cancel and resume at 100 (cancel after about 40% done):
- Outreach: cancel took 244 ms to settle; state `cancelled` with 40 done, 60 cancelled, 0 failed; Continue finished the other 60 in 5.3 s; 100 done, 201 host calls (1 master page + 2 per prospect), so finished prospects were not redone.
- Video Pages: cancel settled in 34 ms with 45 contacts added and 55 cancelled; Resume added the other 55 in 0.38 s; 100 contacts and 100 variants saved.

Reload recovery at 100 (the process was killed with SIGKILL once 35 records had reached the stand-in, then a new process read the saved run):
- Outreach: saved run showed 30 done, 10 running, 60 queued, flagged interrupted with Continue available; recovery finished in 6.1 s with 100 done. **One duplicate stand-in record resulted** (101 contacts for 100 prospects): the prospect whose page was being made at the kill had its contact written before the draft remembered it, so Continue made it again. Cause: the page link is remembered on the draft after the host returns; a kill between those points loses it. This is a real, small at-least-once gap (up to the in-flight prospect), found by measurement; a real service would need an idempotency key on the personal page call to close it.
- Video Pages: recovery finished in 0.52 s for the add step plus 0.69 s for the variants; 100 contacts and 100 variants, no duplicates. The stand-in uses fixed ids that overwrite, so this does NOT prove the real route avoids duplicates; the panel's own reconcile step (refresh the list first) is what does that in the app and is not exercised here.

Injected failures at 100 (every 9th stand-in request answered an error):
- Outreach: first pass 89 done, 11 failed; Retry failed finished 10 of them (0.9 s), leaving 1 failed after one retry (a further injected error), 99 done.
- Video Pages: the add step needed a retry (0.09 s) and ended 100 added; variant saving ended 99 saved, 1 failed after one retry.

## What this does not tell you

Real end-to-end campaign time (real research, thumbnails, video, page and email services), real network latency, real database load or rate limits, production CDN behaviour, and real-device phone performance are all unmeasured.
