---
name: Personalized thumbnails
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: Thumbnail Studio > Design free; Studio result > Publish > Thumbnail > Design > Personalize; Video Outreach > Thumbnails
code:
  - components/social-publishing/thumbnail/designer/personalized
  - src/apps/thumbnail-studio/ThumbnailStudio.tsx
  - src/shared/personalization/localAI/mediapipeTelemetry.ts
  - components/social-publishing/thumbnail/designer/PersonalizePanel.tsx
  - components/social-publishing/thumbnail/designer/ExportPanel.tsx
  - components/social-publishing/thumbnail/designer/groupOps.ts
  - components/social-publishing/thumbnail/designer/personalized/exportMp4.ts
  - components/social-publishing/thumbnail/designer/personalized/motionRegistry.ts
  - apps/video-outreach/src/lib/outreach/thumbnail.js
  - apps/video-outreach/src/lib/outreach/thumb/uploadedFont.js
  - components/social-publishing/thumbnail/designer/personalized/brandFont.ts
  - src/lib/outreach/gifEncode.js
---

## What it does
Turns one video into a personalized thumbnail per contact, rendered in the browser (Canvas, the existing GIF encoder and a worker). Thirty data-driven templates cover website, greeting, industry, before/after, offer, QR and animated looks. Missing details (logo, screenshot, name) are left off; nothing is invented and no `{{token}}` is ever drawn. A design-quality score (not a click-rate prediction) lists readability, contrast and safe-area problems.

## Where in the app
- Thumbnail Designer (Publish > Thumbnail > Design): Personalize, Video frames, Play button, Checks and Export tabs, plus Saved designs. A new design opens on Personalize, which has two views: 1. Choose a layout (search, categories, suggestions and all 30 templates in a scrolling box) and 2. Contact details (the fields and pictures). Reopening a saved design opens on Layers.
- Thumbnail Studio: a **Design free** tab opens the same designer. A finished design is added to Mine as a private picture (model shown as `free-designer`); nothing is sent to the community gallery and no AI model is called. If the browser's storage is full the picture stays for the session instead of failing the save.
- Video Outreach: look picker, A/B looks, bulk "make the missing", retry failed, zip download, GIF and still for email.

- Tooltips: a small "?" beside the Personalize fields, picture uploads, Size and shape, the GIF controls, Video frames and Design quality explains each control in plain words (hover, keyboard focus or tap; Escape closes; read by screen readers). The wording lives in one file, `components/social-publishing/thumbnail/designer/personalized/tips.ts`.

## How the personalization works
One video, many contacts. Contact data is read through the existing `tokenSchema` resolver. Each of the 30 templates lists its wordings from most to least personal and uses the first whose fields are all present, so a missing name gives a general line, never a blank or a `{{token}}`. A picture slot (screenshot, presenter, logo, photo, contact photo, before/after, QR) is drawn only when a picture exists; the brand colour tints the template's own palette and supplies the accent when it reads well, and text colour follows luminance. Each template has its own composition (`personalized/looks.ts`: browser, laptop and phone mockups, whiteboard, coupon, listing card, story ring, QR card and more) built from shared shapes, and the display fonts (Anton, DM Serif Display, Caveat, Permanent Marker; licences in `public/thumbnail-fonts/LICENSES.txt`) are bundled and loaded with the FontFace API, so preview and export draw the same letters. The same renderer draws the preview, the Layers editor and the export. Suggestions are simple rules by industry and available pictures, not AI.

## Depends on
No paid service for rendering. Website screenshots, discovery, storage and delivery keep their existing costs. Saved designs and export history are stored in the browser (IndexedDB), not on the server. When the Personalization Modal opens Social Publishing, the business it holds (name, offer, button text, website, logo and product or service pictures) is passed to the designer, whose Personalize tab starts from it and loads those pictures. Pictures that cannot be loaded are named in an error and nothing is substituted.

## How to test
Open the designer, pick a template on Personalize, type a name, export a still and a GIF. In Video Outreach, add contacts, choose a video and make thumbnails; the copied email snippet links the still to the contact's landing page.

Tests note: the drawing tests (`personalized.test.ts`, `framePick.test.ts`, `exportGif.test.ts`, `imageLayerLook.test.ts`, `qrFontPlay.test.ts`) render real pixels with `@napi-rs/canvas`, which is not a declared dependency because the lockfiles cannot be regenerated without the linked workspace packages. They run only where it is installed (`npm i --no-save @napi-rs/canvas`) and are skipped otherwise.

## Template designs and the quality checker (ported from remix-new-editor)

The distinct template compositions, the new shape options (gradient, shadow, radius, starburst, picture focus), pills that size to their text, and the contrast checker that judges text against the card or panel under it were ported to this repository's designer and to the bundled Video Outreach app. The port type-checks and its designer tests pass here. The real-browser renders of all 30 templates, the exported PNG/JPEG/WebP/GIF files and the 6/10/100/1,000-contact runs were measured on remix-new-editor with the same engine code; they were not repeated on a running OpenHiggsBolt instance.


## Local-only background removal and face finding

The free cut-out and the face finder load MediaPipe in the browser. MediaPipe's engine tries to send a small usage-log request (a protobuf POST with no picture) to `odml.pa.googleapis.com`; `src/shared/personalization/localAI/mediapipeTelemetry.ts` answers that one host with an empty reply before MediaPipe loads, so a cut-out or face search makes no request outside the app. Every other request, the model and the runtime included, is untouched. It was measured in remix-new-editor with a real browser (background removed from a real portrait, zero outside requests); this repository has the same helper and a unit test (`localAI/__tests__/mediapipeTelemetry.test.ts`) but no browser run of its own yet.

## Your own brand font (uploaded)

Both the free designer (Personalize > Brand font) and Video Outreach (thumbnail designer > Edit Styles > Brand font) take a font file you may use. The shared engine (`personalized/brandFont.ts`, one copy synced to the Outreach bundle by `npm run check:outreach-engine`) checks it before use: a WOFF, WOFF2, TTF or OTF name, at most 3 MB, the first bytes really are a font, and the "I confirm I have the right to use this font file" tick is set. A file that fails any check, or that the browser cannot parse, is refused with a visible message and the default font is kept. It is registered with `FontFace` in this browser only; nothing is uploaded.

- **Preview equals export.** Before a preview, a download, a bulk run or a GIF/still export draws, the font is waited for (`document.fonts.load`; `waitForBrandFonts` in the free designer, `ensureBrandFont` in Outreach). Only a font that is confirmed drawable is used, so the picture is the same in all of them.
- **Persistence.** The free designer saves the font with a saved design (data URL) and registers it again on reopen. Outreach keeps only `{ family, name }` in the campaign (`email.thumb.brandFont`); the file is kept in this browser's IndexedDB, so another computer needs the file again.
- **Fallback is never silent.** In the free designer a notice shows when a design names a brand font this page does not have, and an export reports it. In Outreach the designer's status line, and the result line after a bulk run, say the font could not be loaded or is not on this device and that the default font (Inter) was used.
- **Not covered.** The picture layouts of Outreach's Layouts tab keep their own bundled open fonts; the font is not attached to a saved prospect profile; only Chromium was tested.
- **Checks.** `tests/outreach/thumb-uploaded-font.vitest.test.ts`, `components/social-publishing/thumbnail/designer/personalized/__tests__/brandFontChecks.test.ts` and `brandFontPersist.test.ts`; the Chromium spec `scripts/e2e-outreach/thumbnails.cjs` (brand font section) proves a custom font changes the drawn pixels, a download matches the preview, a bulk run keeps the font, a damaged file is refused, and a missing file shows the fallback notice.

## Editor and export additions (ported from remix-new-editor)

- **Canvas editing:** drag a box round several layers to select them (Shift adds, Ctrl or Cmd toggles, Escape clears), then group, ungroup, rename a group, move, scale, turn, duplicate, lock, hide and reorder it as one. Space or the Hand button moves the view, Ctrl and the wheel zooms about the pointer, Reset view returns to Fit. Layers also copy and paste, and tick boxes align, spread or delete several layers. Code: `groupOps.ts`, `layerOps.ts`, `DesignerStage.tsx`, `ThumbnailDesigner.tsx`.
- **Compare saved versions:** tick two saved versions to see them side by side with a plain list of what changed; restoring one saves it as the newest revision, so history is never overwritten. Code: `SavedDesignsPanel.tsx`, `personalized/projectDiff.ts`.
- **MP4 preview:** the Export panel's **Make MP4** button encodes a real H.264 MP4 of the animation in the browser (through the app's existing `mediabunny` dependency, loaded only when the button is pressed). It plays once; the GIF loops. If the browser cannot encode H.264 the button says so. Code: `personalized/exportMp4.ts`.
- **Movement choices:** the Movement box lists only effects that change the design (play button, presenter, website, greeting fade, headline pop, text drifting, bouncing badge). Code: `personalized/motionRegistry.ts`, `personalized/compile.ts`.
- **Branding and annotations:** co-branded thumbnails (`personalized/branding.ts`, `coLogoUrl`) and screenshot annotations (`personalized/annotations.ts`) are in the data layer and tests; their panels are not wired into this repository's Personalize panel yet.

## Bulk, found pictures, asset library and website facts (wired in the designer)

- **Bulk tab** (`BulkPanel.tsx`): paste or upload a contact list (or load the Video Outreach draft contacts), match columns, make one picture per contact in the browser, retry failures, download a zip with `manifest.csv`, and pick an unfinished batch back up after a reload (IndexedDB). A finished picture is kept only while the data it was made from is unchanged: changing a column mapping, the wording, layout, size, format or a contact's values drops the affected pictures (and their saved copies) so the next Generate redraws exactly those and keeps the rest.
- **Before and after pictures:** Personalize > Contact details has "Before picture" and "After picture" uploads, used by layouts 4 and 22.
- **Bulk column names:** capitals, spaces and underscores are ignored when headers are matched, so `businessName`, `Business Name` and `business_name` all match.
- **Found pictures** (`WebsitePictures.tsx`, Personalize > Contact details): Quick or Deep search of the business website with the existing discovery client, approve or hide each picture, crop it, and place it as logo, screenshot, presenter, contact or business photo. Approvals are kept per business; a picture placed for one business is held back from another (`personalized/assetScope.ts`), and a picture still loading when the business changes is discarded instead of being given to the new business.
- **Asset library picker**: the customer's own library (the asset library plus the account's finished pictures, read through the same `listLibraryMedia` the Video Pages picker uses; `libraryPictures.ts`) is listed under "From your asset library". It does not record which business a picture is for, so it is only ever offered, never applied on its own, and the person chooses the slot. No new service or table.
- **Website facts to fields**: the deep read's headline, offer, city and brand colour (and a review, only after the person ticks that they may use it) go into the Headline, Offer, City and brand colour fields. A field the person typed is not replaced until they press "Replace mine"; facts are cleared if the design moves to another business; nothing is invented. The Personalization Modal's brand block (name, headline, offer, button text, website, brand colour, place, logo, pictures) seeds the same fields.
- **GIF cover**: "Use as animated cover" hands back the design the GIF was made from, not a later edit.

Verification: all of the above is covered by unit tests under `components/social-publishing/thumbnail/designer/__tests__` (jsdom, network and discovery stubbed). Browser: see the notes at the end of this page for what was run in a real Chromium; the live Scrapling deep-read worker and the signed-in library were not reachable, so the deep read and the library list are **unverified live** (tested against fixtures only). The cloud saved-designs client is not part of this repository's port.

Checked in a real Chromium against this repository's designer mounted on its own (not inside the full Next.js app): marquee select, group, move by exactly the drag, Ctrl+wheel zoom, compare and restore, and an H.264 MP4 (600x338, 3 s, 36 frames) read back with ffprobe.

## Video Outreach bundle parity (`npm run check:outreach-engine`)

The Video Outreach bundle (`apps/video-outreach/src/features/personalization/components/social-publishing/thumbnail/designer/`) carries its own copy of the designer engine and panels. `scripts/outreach-engine-parity.mjs` classifies every `.ts`/`.tsx` file in both the host `designer/` and `designer/personalized/` folders (tests aside) and fails on any unclassified file:

- **Shared** (76 files, including `model.ts`, `render.ts`, `exportImage.ts`, `designerAssets.ts`, `pictureTools.ts`, the panels the bundle mounts and all of `personalized/`): byte-identical to the host after mechanical rewrites only (import aliases to `@ohb/...`, plain-JS import paths, and the lime/cyan colour swap, because the bundle source is lime and `vite.config.mjs` recolours it). `--sync` rewrites them from the host.
- **Adapters** (`ThumbnailDesigner.tsx`, `EditRegionPanel.tsx`, `personalized/emailHtml.ts`, `exportMedia.ts`, `qr.ts`): the bundle file must equal the host file plus a reviewed patch in `scripts/outreach-engine-adapters/`, so a host change near an adapter hunk fails the check instead of drifting. The reasons are in the script.
- **Bundle-only** (`personalized/cloudClient.ts`) and **host-only** (`safeUrl.ts`, a test) files are listed with their reason. `src/shared/.../loadImageBlob.ts` is vendored byte-identically into the bundle.
- The 30 template ids must be unique and identical in order, and match `remix-new-editor` when `REMIX_NEW_EDITOR` is set.

Verified: the parity check passes, `npm run build:video-outreach` completes, the 449 host designer tests pass, and the bundle's own `ThumbnailDesigner` (built by Vite from the bundle files, outside the full studio page) in Chromium applied a template for a contact, exported a 1280x720 PNG and a 600x338 animated GIF. Not verified: the designer opened from inside the running Video Outreach studio page (it needs a signed-in session and a saved video).

## Verification status (what is and is not proven)

| Level | What it covers | State |
|---|---|---|
| Implemented | Designer, 30 layouts, branding modes, My Templates, pictures from the website search and the asset library, Deep-read facts to fields, Bulk with reload recovery, GIF and still export, Video Pages animated cover, Video Outreach bundle copy | Done |
| Browser verified | Real Chromium against the real designer in a harness (network stubbed): exports (PNG, JPEG, WebP, 600x338 GIF decoded), Bulk (cancel, retry, resume after reload), custom template in Bulk, library and deep-read pictures, business scoping, the Video Pages dialog with stand-in storage; the Video Outreach bundle's own designer from the built bundle code | Done |
| Unit tested only | The Bulk stale-result invalidation, the GIF snapshot hand-back and the pending-picture business-scope race | Done |
| Signed-in verified | Customer library contents, live Deep read, the Personalization Modal and Video Outreach screens in the running app | Not verified |
| Production verified | go.smartvid.app | Not verified |
| Externally blocked | `next build` compiles everything except `/app/agents/*`, which needs the `ai-agent` package from the `Open-Poe-AI` git submodule (a different repository this environment cannot fetch; the deploy clones it). Live Scrapling, Firefox and Safari downloads | Blocked |
