# Personalized image guide

How pictures are found, prepared, edited and personalized in the Personalization window ("Personalized Images and Videos", opened from the studios and from Video Outreach). Checked against the source files listed at the end. This guide describes only what the code does; where a path was not read it says so.

**Status:** implemented in code; **not production-verified** and not exercised by this pass. Local (on-device) steps have unit tests per the feature pages; the AI steps need the visitor's own OpenAI key and were not run against OpenAI in this pass. Several feature pages in `docs/features/personalization/` say "built and unit-tested, not live-verified", and that applies here.

## What it does

1. **Finds pictures on a business website** through the shared discovery route (see `WEBSITE_TO_PAGE_GUIDE.md` and `BEAM_COST_OPTIMIZATION.md`), sorts them by category (person, logo, product, service, completed work, storefront, office, branded vehicle, team and more), and lets the user keep, reject or replace each one.
2. **Prepares pictures on the device, free:** crop to the video's shape, background removal, copy detection, size and quality report, format conversion and shrinking to a file-size budget. Nothing is uploaded and no credit is used for these.
3. **Edits pictures with AI** through the Image Editor (about 69 operation ids: remove or replace background, relight, enhance, remove object, product studio shots, logo cleanup, vertical/horizontal/square prep and more) using the user's OpenAI key.
4. **Personalizes an image with AI** (keep the design but swap the person or face, or recreate it) through the generation router.
5. **Adds free stock** from Pexels, Openverse and Wikimedia Commons, with licence filtering and a saved credit line.

## Where in the app

- Personalization window > **Find your business** (found photos, crop, background removal, "same photo" notes, optional photo check) > **For this video** (pick the photo for each part of the video) > Personalize / preview.
- Any upload zone > **Free stock** (source tabs: Pexels, Openverse, Wikimedia Commons).
- Open a found photo full screen for Crop (`Crop to 9:16`, 16:9, 1:1 or 4:5, whichever shape the chosen video has) and Restore Original.
- Image Editor window for AI edits (opened from an asset).
- Video Outreach opens the same window through `window.__ovOpenPersonalization` (`src/lib/outreach/hostModals.ts`). That bridge only passes plain, validated data (https links, clipped text); it carries no keys.

## Steps

1. Enter the business website. Pictures are found by the shared discovery service. Anonymous or signed-in callers can search; the photo library features need a signed-in user.
2. Review found photos. The window marks a later copy of the same photo ("Same photo as another one" for byte-identical files, "Looks like another photo" for resized or recompressed ones). It compares on the device with a SHA-256 and a 9x8 grayscale difference hash (two hashes within 5 of 64 bits count as the same). A look-alike only counts when the shapes are nearly equal and neither is a flat color.
3. Optional: **Photo check** runs a small CLIP model in the browser over up to 40 photos and suggests a different category where it disagrees with the website's context. It asks before a one-time download of about 90 MB, changes nothing until you press Change, and the real model was not run in the build environment (feature page).
4. Crop, remove a background, or open the Image Editor as needed.
5. For AI edits or personalization, add your OpenAI key (Settings). Without it the AI routes answer `OPENAI_KEY_REQUIRED` (401) and personalization throws "Add your OpenAI key to personalize images with AI."
6. Choose the mode for an image generation (below), generate, and review the result before using it.
7. Edited pictures can be stored with a durable link (see Limits).

## Image personalization modes

`ImagePersonalizationMode` in `types.ts`: `keep_design`, `replace_face`, `replace_person`, `recreate`, `complete`.

- `keep_design`, `replace_face`, `replace_person`: the router edits the source image (`editImage`) with `inputFidelity: 'high'`. With a reference image of a person it sends a prompt that puts that person into the first image (face only for `replace_face`), keeping the first image's design, layout and text.
- Any other mode (`recreate`, `complete`): a new image is generated from the prompt (`generateImage`).
- Sizes come from the aspect ratio: 1:1 1024x1024, 16:9 1792x1024, 9:16 1024x1792, 4:3 1216x832, 3:4 832x1216; anything else falls back to 1024x1024.
- The model is the first of the advanced model, the chosen model or the source's model, else the default `gpt-image-2-edit` (`modelCapabilityResolver.ts`). Image generation uses the visitor's OpenAI key; the MuAPI key is never sent to OpenAI. Video generation (not part of this guide) uses MuAPI.
- Prompt wording can be rewritten from the business details by `promptPersonalizer.ts`, which uses the app's OpenAI chat call (and falls back to filling the prompt from the client's details if that call fails).

## Image Editor routes (all server routes need a signed-in user)

| Route | What it does | Limits read in code |
|---|---|---|
| `/api/personalization/image-edit` | OpenAI image edit with optional mask | PNG, JPEG or WebP source up to 50 MB; mask PNG with alpha up to 4 MB; prompt up to 32,000 chars; 12 requests per minute per user; allowed models are the four `gpt-image-2.5/2.6` flare and sunburst ids; transparent output needs PNG or WebP |
| `/api/personalization/image-smart-edit` | Responses-API orchestrated edit or generate with up to 6 reference images, optional streaming | 10 per minute per user; 120 s max duration; orchestrator model from `SMARTVIDEO_RESPONSES_MODEL` (default `gpt-6-astra`) |
| `/api/personalization/image-analyze` | Vision analysis of up to 8 images (category, preserve list, suggested operations) | 12 per minute per user; vision model from `SMARTVIDEO_VISION_MODEL`, allowed `gpt-6-astra`, `gpt-4o`, `gpt-4o-mini`, the route throws at load if the value is not one of them |
| `/api/personalization/download-image` | Same-origin download of up to 20 website image URLs (SSRF-checked) so the browser can read cross-origin pictures | 30 requests per minute (in-memory counter) |
| `/api/personalization/persist-edited-asset` | Stores an edited image in the `personalization-assets` bucket under the caller's own Clerk prefix | PNG, JPEG or WebP, 4.5 MB max (Netlify body limit) |

The default image model name in the router (`gpt-image-2-edit`) is not in the `image-edit` route's allow-list; the two paths take different model ids. The editor sends one of the allow-listed ids; the generation router passes the id it resolved. Whether the default id works at OpenAI was not tested.

## On-device preparation (free)

- **Background removal:** BG0 (`@bg0/browser`, BiRefNet) loaded on first use, run in a Web Worker (WebGPU, else WebAssembly), strictly one image at a time, 'fast' quality unless overridden, up to 40 MB input; result is a transparent PNG that never leaves the device. A WASM run can take about ten seconds per image per the file's own note. Failure codes are friendly (unsupported image, too large, decode failed, model load failed, out of memory, cancelled).
- **Crop:** centred crop to the video's aspect, longest side capped at 2048 px, original kept so Restore Original and later re-crops start from the untouched file. No way to move the crop yet.
- **Report and conversion** (`imagePrep.ts`): size, shape (landscape, portrait, square within 5 percent), quality tier from the smaller side (under 400 px low, under 720 ok, under 1080 good, else high), real transparency check by reading pixels (not by file type), conversion to PNG/JPEG/WebP, and shrinking to a byte budget.
- **Transparency check** (`alphaVerification.ts`): decodes pixels and counts alpha under 255; a checkerboard or white background is not treated as proof.

## Free stock

Pexels (existing) plus Openverse and Wikimedia Commons (new in PR 401). Only public domain, CC0, CC BY and CC BY-SA are shown; NonCommercial, NoDerivatives, unknown licence, non-free and adult content are filtered out. Each pick saves a credit line, licence and source link (in the browser tab and passed to the caller). Openverse was checked against the live API; Wikimedia Commons answered 429 to the test container, so only fixtures ran. Freesound is not added (see the licence matrix).

## Limits and known gaps

- **Uploads and links:** an upload goes through the MuAPI adapter, but the original bytes are first written to durable storage and the durable URL is what is persisted; the MuAPI URL is temporary (one hour) and is re-created from the durable original when needed (`assetUploadService.ts` header).
- **Persisting edits:** 4.5 MB per image through `persist-edited-asset`; a larger edit is not stored by that route.
- **Per-instance rate limits:** the `download-image` and discovery counters are in-memory per serverless instance; the `rateLimit()` helper used by the AI routes was not read, so whether it is shared across instances is unverified.
- **Browser support:** background removal and the photo check need WebAssembly (WebGPU optional) and enough memory; where a Worker cannot start, removal runs on the main thread and can freeze the page for about ten seconds. Only Chromium has been used for any browser checking in this repository; Firefox and Safari were not tested.
- **Photo check model, AI edit quality and the Wikimedia path were not run live** (see Status).
- Credits: AI edits and image generation use the visitor's own OpenAI key and are billed by OpenAI to that key; the app does not meter them here. No credit is used for on-device steps.

## Skipped in this guide

`PersonalizationModal.tsx` (5,585 lines) and `DemoPersonalizeProvider.tsx` (large) were not read in full; only the result-handling call site of `runGeneration` was located. The Image Editor UI (`ImageEditorModal.tsx`, `MaskEditor.tsx`), the registry's per-operation prompts (`imageEditRegistry.ts`, beyond the operation-id list), `postProcessor.ts`, `ai/` (assistant tools), bulk photo preparation (`bulkPrep.ts`) and the Video Outreach thumbnail designer (see `PERSONALIZED_THUMBNAIL_GUIDE.md`) were not read for this guide.

## Source

`src/shared/personalization/generationRouter.ts`, `modelCapabilityResolver.ts` (lines 40 to 175), `promptPersonalizer.ts` (head), `imagePrep.ts`, `alphaVerification.ts` (head), `cropAsset.ts` (head), `backgroundRemoval/backgroundRemovalClient.ts` (head and key lines), `assetUploadService.ts` (header), `image-editor/imageEditRegistry.ts` (type lists), `image-editor/imageEditSupport.ts`, `types.ts` (mode types), `app/api/personalization/image-edit/route.ts`, `image-smart-edit/route.ts`, `image-analyze/route.ts`, `download-image/route.ts`, `persist-edited-asset/route.ts` (heads and limits), `src/lib/outreach/hostModals.ts` (head), `docs/features/personalization/photo-check.md`, `scene-photo-picker.md`, `crop-to-video-shape.md`, `similar-photo-detection.md`, `open-stock-openverse-wikimedia.md`, `docs/smartvideo/FREE_API_LICENSE_MATRIX.md` (referenced, not re-read).
