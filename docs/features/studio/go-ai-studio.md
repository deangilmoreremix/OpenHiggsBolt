---
name: GO AI Studio
area: studio
status: live
added: 2026-12-09
pr: deangilmoreremix/openhiggsbolt#0
route: Studio menu > Automate > GO AI Studio (/studio/go-ai-studio)
code:
  - src/apps/go-ai-studio/GoAiStudio.tsx
  - src/apps/go-ai-studio/GoAiStudioPanel.jsx
  - src/apps/go-ai-studio/ModeRail.tsx
  - src/apps/go-ai-studio/ModelSelector.tsx
  - src/apps/go-ai-studio/DynamicModelForm.tsx
  - src/apps/go-ai-studio/SmartFieldRenderer.tsx
  - src/apps/go-ai-studio/GenerationsPanel.tsx
  - src/apps/go-ai-studio/goAiStudio.css
  - src/apps/go-ai-studio/svStudio/muapiClient.ts
  - src/apps/go-ai-studio/svStudio/modelRegistry.ts
  - src/apps/go-ai-studio/svStudio/generationGateway.ts
  - src/apps/go-ai-studio/svStudio/schemaNormalizer.ts
  - components/StandaloneShell.js
  - components/studioMenuGroups.js
  - app/api/v1/[...slug]/route.ts
  - components/VideoPageStep.tsx
  - tests/muapi-studio-tab.vitest.test.ts
---

## What it does
A model-first studio for any model in the MuAPI catalog. A mode rail on the left (Image, Video, Audio, Avatar, 3D, Tools) filters the catalog, a model picker chooses the model, and a form built from that model's own input schema shows its settings (prompt, reference files, duration, aspect ratio, seed and so on) with a cost estimate. A prompt bar at the bottom starts the run, the account balance is shown in the header, and every run appears in a generations panel that can be filtered by type, searched, opened full size, retried, and reused. Finished pictures and videos have an "Add to Video Page" button.

The address is `/studio/go-ai-studio`; the old `/studio/muapi-studio` redirects to it. The internal tab id stays `muapi-studio`.

## Where in the app
Studio menu > Automate > GO AI Studio. With no MuAPI key saved it shows "Connect your MuAPI key" and an "Add API key" button that opens the app's own key window. If MuAPI refuses the saved key, a banner offers "Update key".

## How it works
- **Key and network.** The signed-in user's own MuAPI key is sent as `x-api-key` to this app's same-origin `/api/v1` proxy (`app/api/v1/[...slug]/route.ts`), which applies the `SMARTVIDEO_GO` entitlement and forwards to MuAPI. Nothing talks to MuAPI directly and the key is not stored by the studio.
- **Catalog.** `GET /api/v1/models` is the model list. A model is shown when it is enabled, not "coming soon", and its `group_of` maps to a mode (image and photo-pack to Image; video, video-tools, video-edit and ai-effects to Video; music and audio to Audio; avatar to Avatar; 3d to 3D; ai-tools and image-tools to Tools). Other groups (text, utility, training and so on) are not listed.
- **Schema.** The form for a model is built from `GET /api/v1/models/<name>` (`input_schema.schemas.input_data.properties`, in `x-order-properties` order, with `required_fields`). Image, video and audio inputs get upload or URL pickers; local files are uploaded with `POST /api/v1/upload_file` just before submitting. A local file up to 4.5 MB (`MAX_LOCAL_UPLOAD_BYTES` in `svStudio/muapiClient.ts`) goes in one multipart request, because the host buffers a function request at about 6 MB. A bigger file takes three steps in `MuapiClient.uploadLarge`: `POST /api/v1/upload_file?durable=sign` returns a one-shot token for one path in the signed-in user's own storage folder, the browser writes the file there with `uploadToSignedUrl`, and `POST ?durable=resolve` re-uploads that stored copy to MuAPI and returns the hosted URL, so only an asset id crosses the function boundary. The sign step needs a real session (a signed-out call gets `SIGN_IN_REQUIRED`, and the shared demo folder is never written), builds the path from the session and never from the request, and runs the same type, blocked-type and size checks as the multipart path; `resolve` re-checks the stored size. The ceiling is the upload contract's: 50 MB for video, 10 MB for pictures, audio and other files. A file over it is refused at pick time and in `upload()` (413), and a link can always be pasted instead.
- **Cost.** `POST /api/v1/models/<name>/estimate-cost` (debounced); if it fails the catalog price is used. Prices and the balance are in USD.
- **Generate.** The request goes to `POST /api/v1/<endpoint_url>`, then `GET /api/v1/predictions/<id>/result` is polled (2 s growing to 6 s, waits for Retry-After on a 429, up to 15 minutes).
- **History.** Past runs come from `GET /api/v1/history` (with "Load more history"); runs still in progress are polled until done. Removing a card only hides it in this browser (the proxy does not forward deleting generated files).
- **Not included.** MuAPI's media library, deleting generated files, and the Text and More areas of the MuAPI catalog.

## Depends on
- Proxy endpoints listed above (`/api/v1/models`, `/api/v1/models/<name>`, `/estimate-cost`, `/api/v1/<endpoint_url>`, `/api/v1/predictions/<id>/result`, `/api/v1/history`, `/api/v1/account/balance`, `/api/v1/upload_file`).
- The user's MuAPI key (Settings) and an account with the `SMARTVIDEO_GO` entitlement.
- `components/VideoPageStep.tsx` and the Video Pages picker for "Add to Video Page".
- localStorage key `go-ai-studio:hidden:v1:<account tag>` (ids of cards the user removed).

## How to test
- Unit tests: `npx vitest run src/apps/go-ai-studio components/__tests__/VideoPageCoverage.test.tsx tests/muapi-studio-tab.vitest.test.ts`. They use mocked requests only.
- Manual (needs a MuAPI key and balance): open `/studio/go-ai-studio`, switch modes, pick a model, check the cost estimate and balance, generate, and confirm the card, the full-size viewer and "Add to Video Page". Generating spends the account's balance, so use a test account.
