---
name: Video Pages visual cue editor
area: studio
status: beta
added: 2026-12-16
pr: pending
route: Video Pages > My pages > open a page > select a section with a video > Interactive moments
code:
  - src/lib/landingPages/puck/cueEditorField.jsx
  - src/lib/landingPages/puck/cuePuckVideo.jsx
  - src/lib/landingPages/puck/slotFields.js
  - src/lib/landingPages/enhance/cueModel.js
  - src/lib/landingPages/enhance/interactive.js
  - src/lib/landingPages/__tests__/cueModel.test.js
  - src/lib/landingPages/__tests__/cueEditorField.test.jsx
  - scripts/e2e-video-pages/features-cue-editor.cjs
---

## What it does
Replaces the JSON text box for "Interactive moments" with a timeline editor inside the video section's own fields: a preview of the video, a strip with one bar per timed moment (button, hotspot, form, question, chapter, end screen), and the selected moment's own fields. You add, duplicate and delete moments, drag a bar to retime it, drag its edges to resize, click the strip to move the preview, and click the preview to place a hotspot. It writes the same JSON the player already reads, so older pages open unchanged. The original JSON box is kept under "Advanced (JSON)" and always shows the same data.

## Where in the app
Video Pages > My pages (or "Add to Video Page" from any studio) > open the page editor > click a section that has a video (for example the Hero) > the "Interactive moments" field in the side panel.

How to use it:
- Click the strip (or use the Playhead slider with the arrow keys) to choose a time, pick a type, press "Add at playhead".
- Select a bar to edit its text, link or anchor, start and end seconds. Hotspots also take a position (click the preview, or arrow keys on the preview, or type percentages).
- Keyboard: focus a bar, Arrow Left/Right moves it by 0.1 s, Shift+arrow by 1 s, Alt+arrow moves the end.
- A bar marked "!" will not show to visitors yet (for example a button with no safe link); the reason is written under the fields.
- Bad JSON typed in Advanced shows an error and switches the timeline off until it is fixed. Nothing is dropped silently.

## Depends on
- The existing cue model and validator in `src/lib/landingPages/enhance/interactive.js` (`sanitizeCues`, `sanitizeAction`, `MAX_CUES`); `cueModel.js` only adds editing helpers on top and asks the validator whether a moment would show.
- `@puckeditor/core` (loaded on demand, only to read the selected section's video link) and hls.js through `hlsSource.js` for an HLS preview.
- No new API, table or env variable. The saved value is still the `viewerCues` text on the section.

Limits: at most 24 moments, 80 characters of text, times rounded to 0.1 s and kept inside the video length when it is known. Branching clips and playlists are still JSON boxes (unchanged). The cue shape has no separate style property, so there is no style editor beyond the type and text.

## How to test
- Unit: `npx vitest run src/lib/landingPages/__tests__/cueModel.test.js src/lib/landingPages/__tests__/cueEditorField.test.jsx` (add, duplicate, move, resize, clamp to duration, overlap rows, serialise round trip, validator agreement, the field in jsdom).
- Browser (Chromium): `scripts/e2e-video-pages/features-cue-editor.cjs` against the stand-in backend (see `scripts/e2e-video-pages/README.md`; the fake Supabase port can be set with `FAKE_PORT`). It adds a cue, drags it, edits its text, saves, reopens the editor, then plays the published page and checks the button appears at the saved time.
