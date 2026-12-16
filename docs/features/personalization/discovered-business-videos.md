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
---

## What it does
When a website publishes videos, the Videos tab lists them with a poster, what each one shows (product demonstration, service demonstration, promotional, facility, testimonial) and the page it came from. A video is matched to a product or service only when exactly one name fits, so a demonstration of one product is never offered for another.

Videos that are plain files (https, `.mp4`, `.webm`, `.mov`) can be previewed and brought in as the video's source footage. A person must tick that they have the right to use the clip first, and the choice is saved with the project. YouTube and Vimeo videos, and streaming formats, are shown as references only: there is a link to open them, but nothing is downloaded or placed in the video.

When a product or service is chosen, the page suggests that item's own demonstration. If it has none, it says so and offers the business's own footage, labelled as general. Each business in a bulk campaign gets the same suggestion in its plan (and in the exported plan sheet), worked out from the published details only, with no files downloaded.

The link a call to action points to also follows the chosen item: a product goes to its own purchase page, a service to its own booking page, and the business as a whole to its booking link.

## What it does not do
It does not bypass a site that does not allow its video to be copied; the person is told to download it and use Upload instead. It does not create any video or spend AI credits.

## Depends on
The existing discovery worker, the source-footage slot of the video preview, and the saved project. No new service.

Status: built and unit-tested (worker, field mapping, panel, import, persistence). Not yet verified in a real browser export or against the live worker.
