---
name: Advanced media viewer and viewing-only picture tools in the personalization modal
area: personalization
status: live
added: 2026-12-09
pr: deangilmoreremix/OpenHiggsBolt#327
route: Personalize a video > Step 2 (demo and template players), Step 4 (Preview and approve), result screen
code:
  - src/components/modals/MediaViewerEmbed.tsx
  - src/components/modals/EmbeddedMediaViewer.jsx
  - src/components/modals/PreviewMediaModal.jsx
  - src/shared/personalization/guided/StepChooseVideo.tsx
  - src/shared/personalization/guided/TemplateBrowser.tsx
  - src/shared/personalization/guided/StepPreviewApprove.tsx
  - src/shared/personalization/preview/PersonalizationPlayer.tsx
  - src/shared/personalization/preview/ViewerAdjustPanel.tsx
  - src/shared/personalization/preview/viewerMirror.tsx
---

## What it does
Wherever the personalization modal plays a finished or demo video (the selected demo card, a motion template preview, the talking-photo
result, the source and personalized result videos, and the video you get after "Render branded video"), it uses the advanced media viewer:
Improve Picture, Sound, Zoom & View, Captions from your own SRT/VTT file, bookmarks, Capture & Share (frame or GIF) and a mini-player.
Everything runs in the browser, so it uses no credits and makes no AI calls.

On Step 4 the live before/after preview (a Remotion composition, not a video file) gets an "Advanced" button that opens Improve picture
(presets, sliders, hold to compare) and Zoom & view (zoom, drag to pan, rotate, flip). These are viewing-only: a CSS filter and transform on the
preview, never saved and never put into the download. Side by side, the Before pane follows the After pane. The picture filter applies to the
whole preview, including text and logo.

The sound waveform (the ∿ button) loads the audio once and shows "Reading audio…" until it is ready. If the audio cannot be read
or the video host does not allow it, the waveform is hidden and a warning says so. Closing the viewer while it loads cancels that
load, so it can be turned on again. The same player is used by the Library viewer.

## Where in the app
Personalize a video. Step 2: select a demo card or "Use this template". Step 4: Advanced button on the preview player; after
"Render branded video" finishes, "Your finished video" appears under the render button.

## Depends on
The `wavesurfer.js` package (sound waveform) and `src/lib/playback/*`. No API endpoints, models or credits.

## How to test
Waveform: `src/components/modals/__tests__/PreviewMediaModal.waveform.test.js`; in the app, play a video with sound and press ∿.
Run `npx vitest run src/shared/personalization/preview/__tests__/playerViewerAdjust.test.tsx` and the `src/components/modals/__tests__` suite.
Manually: open `/personalization-demo?test=true`, reach Step 4, click Advanced, pick a picture preset and a zoom level.
