# Personalized thumbnail guide

How to make one thumbnail (animated GIF or still picture) per prospect for emails, in Video Outreach and in the free thumbnail designer. Checked against the source files at the end.

**Status:** implemented and drawn in the browser. The Outreach layouts and bulk rendering are "runtime-verified against stand-in data" (real Chromium, stand-in profile and one small test picture; `docs/outreach/browser-results/thumbnails.json`, 86/86 checks, which include the brand font upload checks, and a bulk run at 1, 10, 30 and 100 prospects recorded in the tracker). Not production-verified. The 6, 10, 100 and 1,000 contact runs and all 30 template renders were measured on the sister repository (remix-new-editor) with the same engine, not repeated on a running OpenHiggsBolt instance (`docs/features/personalization/personalized-thumbnails.md`).

## What it does

- **Thirty template looks** (website browser mockup, greeting, industry, before/after, offer, QR card, profile card, animated looks and others) in eight categories: Website, Greeting, Industry, Brand, Offer, Customer, Social, Animated. A look lists its wordings from most to least personal and uses the first one whose fields are all present. A missing name gives a general line; no `{{token}}` is ever drawn and nothing is invented. A picture slot (screenshot, presenter, logo, photo, QR) is drawn only if a picture exists.
- **Output:** a GIF (the Outreach default is 3 seconds at 12 frames a second, 600 by 338 pixels, remade with fewer frames then fewer colours when it is over 1.5 MB), or a still. In the free designer the email preset is 600 by 338, 3 seconds, 8 frames a second, 2 MB, plus a JPEG of the first frame for email programs that do not play GIFs.
- A **design quality check** (readability, contrast, safe area). It is a rule-based check, not a click-rate prediction.
- **A/B looks:** a second look can be set; prospects are split between the two by a fixed rule based on their id.

## Where in the app

1. **Video Outreach** (`/studio/video-outreach`): the editor's "Thumbnail for your emails" tool opens the thumbnail designer; its **Layouts** tab holds the picture layouts. Generate in step 5 also makes every prospect's thumbnail.
2. **Thumbnail Studio** > the **Design free** tab (same designer, no AI model). A finished design is added to Mine as a private picture.
3. **Social publishing** thumbnail designer: Personalize, Video frames, Play button, Checks and Export tabs.

## Steps (Video Outreach)

1. Record or choose the campaign video and import prospects (`VIDEO_CREATION_GUIDE.md`).
2. Open "Thumbnail for your emails". Choose GIF or still, where in the video the preview starts, the logo (each prospect's own logo found on their website, one logo for all, or none), the play button style and colour, and the thumbnail text, for example "Hi {{firstname}}, this is for you".
3. Optional, **off by default**: switch on picture layouts in the Layouts tab. Brand fonts in the Layouts tab are matched by name to a bundled open font and labelled "similar to"; a business's own font is never fetched from its website.
4. Optional, **your own font file**: in **Edit Styles > Brand font**, tick "I confirm I have the right to use this font file", then upload a WOFF, WOFF2, TTF or OTF file (up to 3 MB; it must really be a font, not just named like one). It is read in your browser only and is used for the words on the classic look and on all 30 template looks, in the preview, the download and the bulk run alike (the picture waits for the font to load before it is drawn). The campaign keeps only the font's name; the file is kept in this browser's storage, so on another computer or after clearing site data you upload it again. If the font cannot be loaded, or its file is not on this device, a visible line says so and the default font (Inter) is used. The picture layouts of the Layouts tab keep their own open fonts. The free designer (Personalize > Brand font, same tick and checks) saves the font inside a saved design, so a design reopens with it.
5. Generate the campaign (thumbnails are made as part of it), or use the bulk actions: make the missing ones, retry failed ones, stop a running bulk run.
6. Download a zip of all pictures (a GIF plus, for GIFs, a still for Outlook, named by prospect) or copy the email snippet, which links the picture to the prospect's page.

## Limits

- Pictures are uploaded to the app's storage after drawing; nothing is sent by email for you.
- Per-thumbnail time is not measured. The 30-style quality check has no accessibility or colour-contrast audit beyond its own rules.
- Layouts are off unless switched on. Branch pictures tied to branches and a saved segment tag are not built. An uploaded font is not attached to a prospect's saved business profile (there is no upload to the server by design: fonts are licensed), and it does not apply to the Layouts tab's picture layouts.
- Logos come from capturing each prospect's website; a prospect with no working website gets no logo.
- Saved designs and export history in the free designer live in your browser (IndexedDB), not on the server.
- The GIF size limit exists because email programs struggle with large GIFs.

## Browser support

- Drawing uses Canvas. Bulk rendering uses a Web Worker with OffscreenCanvas when the browser has `Worker`, `OffscreenCanvas`, `createImageBitmap` and `convertToBlob`; otherwise it draws on the main thread one prospect at a time so the page stays responsive.
- Tested: Chromium only. Not tested: Firefox, Safari.

## Free APIs and AI credits

- **No AI credit and no paid service for drawing.** Canvas, a GIF encoder (gifenc), qrcode and bundled open fonts run in your browser.
- Website screenshots and logos come from the shared research service, which has its own cost.
- MediaPipe (browser-side) is used for background removal and face finding; its usage-log request to a Google host is answered locally so nothing leaves the app (measured on remix-new-editor, not rerun here).
- Storage and delivery of the uploaded pictures use the app's Supabase storage.

## Source

`apps/video-outreach/src/lib/outreach/thumbnail.js`, `apps/video-outreach/src/lib/outreach/thumb/` (`uploadedFont.js` for the uploaded font, `bulk.js`, `bulk.worker.js`, `layouts.js`, `fonts.js`, `quality.js`, `variants.js`, `render.js`), `apps/video-outreach/src/components/outreach/ThumbnailDesigner.js`, `ThumbnailLayoutsPane.js`, `apps/video-outreach/src/components/OutreachStudio.js` (`makeThumbnails`, zip download), `components/social-publishing/thumbnail/designer/personalized/` (`brandFont.ts` for uploaded fonts; `templates.ts` has 30 entries; `gifPlan.ts`, `exportMedia.ts`), `components/social-publishing/thumbnail/designer/ExportPanel.tsx`, `src/apps/thumbnail-studio/ThumbnailStudio.tsx`, `docs/features/personalization/personalized-thumbnails.md`, `docs/features/studio/video-outreach-thumbnails-and-video-text.md`, `docs/outreach/KNOWN_LIMITATIONS.md`.
