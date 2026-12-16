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
