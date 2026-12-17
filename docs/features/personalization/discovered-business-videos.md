---
name: Business videos found on the website
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Find your business > Videos tab
code:
  - services/scrapling-worker/video_items.py
  - src/shared/personalization/discoveredVideos.ts
  - src/shared/personalization/videoImport.ts
  - src/shared/personalization/guided/DiscoveredVideosPanel.tsx
  - src/shared/personalization/bulkPlans.ts
  - src/shared/personalization/preview/clipLayers.ts
  - src/shared/personalization/preview/ClipLayers.tsx
  - src/shared/personalization/guided/ClipsPanel.tsx
---

## What it does
When a website publishes videos, the Videos tab lists them with a poster, what each one shows (product demonstration, service demonstration, promotional, facility, testimonial) and the page it came from. A video is matched to a product or service only when exactly one name fits, so a demonstration of one product is never offered for another.

Videos that are plain files (https, `.mp4`, `.webm`, `.mov`) can be previewed and brought in as the video's source footage. A person must tick that they have the right to use the clip first, and the choice is saved with the project. YouTube and Vimeo videos, and streaming formats, are shown as references only: there is a link to open them, but nothing is downloaded or placed in the video.

When a product or service is chosen, the page suggests that item's own demonstration. If it has none, it says so and offers the business's own footage, labelled as general. Each business in a bulk campaign gets the same suggestion in its plan (and in the exported plan sheet), worked out from the published details only, with no files downloaded.

The link a call to action points to also follows the chosen item: a product goes to its own purchase page, a service to its own booking page, and the business as a whole to its booking link.

## Footage inside the video
A brought-in clip no longer has to replace the whole source video. Each playable video has three more buttons, enabled after the same rights tick: **Add as picture-in-picture** (a small inset in a corner), **Add as window** (a framed window in the middle) and **Add as cut-in** (full-frame footage that replaces the picture for a few seconds, behind the logo, photo and words). A video can hold up to six clips.

The "Footage in your video" list (shown once a clip exists) has plain controls for each one: how it is shown, its corner, its size, when it appears, how long it stays, where in the clip it starts, and its sound (off by default). Remove takes it out. Settings are saved with the project; the file itself is not, so after a reload the list says "Bring it in again" and brings it back from the website address in one press.

An inset floats over the photos, logo and words, and a cut-in sits behind them. The preview and the exported file stack them the same way, because the export draws by drawing order and the preview by z-index: the composition draws cut-ins before the layers (with no z-index of their own) and insets after them (with a z-index above every layer). `scripts/check-preview-vs-export.mts` compares the browser preview with the exported frame at the same instant and caught a cut-in that came out darker in the export than in the preview; after the fix, four frames (no clips, an inset, a cut-in, a product showcase) differ by under 2.1 grey levels on average and by at most 0.02% of pixels. Clips fade in and out over six frames, and a clip is never longer than its own file or the video.

There is also a **Background footage** filter (workshop, premises and other business footage), and after a clip comes in the page asks the browser's Media Capabilities API whether it can decode that size smoothly. It only says something when the answer is no or "may play unevenly in the preview"; the exported file is not affected.

## What it does not do
It does not bypass a site that does not allow its video to be copied; the person is told to download it and use Upload instead. It does not create any video or spend AI credits.

## Depends on
The existing discovery worker, the source-footage slot of the video preview, and the saved project. No new service.

Status: built and unit-tested (worker, field mapping, panel, import, persistence, clip placement and controls). Footage placement is export-verified: `scripts/check-footage-export.mts` exports real MP4 files in headless Chromium with a picture-in-picture, a window, a cut-in and two clips at once, and reads the frames back (evidence in `docs/personalization/evidence/footage/`; flat-colour fixture clips, component level, not a customer's export). Not yet verified against the live worker.
