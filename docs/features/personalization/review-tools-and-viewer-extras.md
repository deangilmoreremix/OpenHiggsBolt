---
name: Review tools in the personalization modal (frame tools, capture and GIF, one-click fixes, placeholder gate, caption translation, smart checks, speak-this-script, free photo editor)
area: personalization
status: beta
added: 2026-12-16
pr: not opened yet (branch claude/focused-dirac-7mj9ta)
route: Personalize a video > Step 1 (photo check), Step 2 (video check, follow the subject), Step 3 (free content), Step 4 (Preview and approve), Advanced Editing
code:
  - src/shared/personalization/preview/PersonalizationPlayer.tsx
  - src/shared/personalization/preview/FocusBackdrop.tsx
  - src/shared/personalization/preview/webStill.ts
  - src/shared/personalization/intelligence/sileroVad.ts
  - src/shared/personalization/guided/SpokenPersonalizationPanel.tsx
  - src/shared/personalization/guided/useMixSpeech.ts
  - src/shared/personalization/guided/DubFromMix.tsx
  - src/shared/personalization/guided/LipSyncFromMix.tsx
  - src/shared/personalization/image-editor/ImageEditorModal.tsx
  - src/components/photo-editor/index.js
  - src/lib/freeImageEdit/index.js
  - src/shared/personalization/preview/PersonalizationComposition.tsx
  - src/shared/personalization/guided/FixCenter.tsx
  - src/shared/personalization/guided/SafeZoneOverlay.tsx
  - src/shared/personalization/guided/SmartTools.tsx
  - src/shared/personalization/guided/StepPreviewApprove.tsx
  - src/shared/personalization/guided/OverlayEditor.tsx
  - src/shared/personalization/guided/CaptionsPanel.tsx
  - src/shared/personalization/captions/captionTranslate.ts
  - src/shared/personalization/intelligence/tokenGate.ts
---

## What it does
Free, in-browser tools for checking and fixing a personalized video before it is approved. Nothing here calls an AI provider or uses credits.

- **Frame tools (Step 4 preview).** A "Frame tools" button next to the viewer's "Advanced" button opens a strip: step one frame back or forward, jump to the
  first or last frame, set the start and end of a section and loop just that section. Keys `,` and `.` step a frame, `k` or space plays and pauses, `j` and `l`
  skip ten seconds, `m` mutes, and the keyboard's media keys work. The same strip has **Capture frame** (saves the finished frame, with overlays, logo and
  captions, as a PNG), **Copy frame**, **Make GIF** (2 seconds from the frame you are on, with Cancel), **Pop out** (a small floating window, only where the browser
  offers it) and **Mini player** (the video shrinks into a draggable corner window while you keep working). The frame is drawn by the same in-browser renderer the
  download uses, so nothing is uploaded. A video that has animations from the animation library on it is refused with a plain message instead of being saved
  without them. Looking around (zoom, picture changes) is viewing-only: nothing is saved or exported.
- **Speak this script (Step 3, free content).** Sends the script, with your edits, to the spoken-line box under "Spoken personalization". Nothing is spoken or
  generated until you press Preview speech there (the free local voice asks before its one-time download).
- **Dubbing and lip sync use the speech as it plays.** When a voiceover is already in the audio mix, the lip-sync and dubbing panels prepare that speech with its
  start, trim and length; otherwise they use the speech just previewed. Each paid step still shows its cost first and waits for Start.
- **Speech check on pauses (Advanced Editing).** "Check pauses for speech" runs a small speech-detection model (Silero, MIT, about 2 MB) on this device so pauses
  that have speech in them drop off the list. It asks before its one-time download and can only remove pauses, never add them.
- **Send to social publishing (final checks).** Hands a finished video to the existing publishing flow; it stays off until the final checks pass.
- **Free Photo Editor (image editor).** A "SmartVideo GO Free Editor" button opens the free on-device editor (layers, masks, effects, remove objects, PSD and TIFF
  import). Its result comes back as a new version of the image, so undo, compare and Apply work as usual. Runs in the browser; no credits.
- **One-click fixes (Step 4 and Advanced Editing).** Lists what can be fixed on the video (text placement, a cropped subject, loudness, clipping) and applies
  the safe ones together, with an undo. "Fix cropping" makes the crop follow the subject; the renderer now draws that crop in both the preview and the export.
- **Raw placeholder gate (Step 4).** Approval and export wait while the video text still holds an unfilled placeholder such as `{{firstname}}`, and the page says
  which one.
- **Caption translation (Captions panel).** Translates captions to another language while every caption keeps its original timing, and keeps the original so
  you can switch back. It uses the browser's own translator when there is one, otherwise the free on-device model, which asks before its one-time download.
- **Smart checks.** Photo check (Step 1), video check and follow-the-subject (Step 2), free content ideas (Step 3), final checks (Step 4), and transcript, voice
  clarity, face zone, protected zones and safe-zone guides (Advanced Editing).

## Checked how (and what was not)
- Automated tests: frame tools 6, capture and GIF 4, still renderer 8, pop-out 6, mini player 3, fixes 11, placeholder gate 2, caption translation 11, speak-script
  2, speech-in-the-mix panels 23 plus 1, speech check 3 plus 2, publishing handoff 2, free editor result 6 and the copied editor's own 432 tests, smart tools 9
  files, subject crop renderer 3 (clip time with trim and speed, crop follows the track, crop moves with the frame). Type check and `next build` pass.
- Real browser (headless Chromium, fixture business and a generated test video, `scripts/check-modal-browser.mts`, 39 checks, 0 page errors): the fixes, final
  checks, video check, follow-the-subject and free-content panels render where they are mounted, the Frame tools strip opens, Next frame moves exactly one frame
  and Jump to first frame goes to frame 1. Screenshot: `docs/personalization/evidence/modal-browser/04c-frame-tools.png`.
- Real browser, viewer tools (same script, 47 checks, 0 page errors): Capture frame downloads a real PNG whose pixels include the overlays (19,152 of 129,600
  pixels differ from the same moment with the overlay layers hidden), Make GIF downloads a real animated GIF (about 280 KB), Mini player turns the stage into a
  fixed corner window and Restore puts it back, and Pop out is offered exactly when the browser supports floating windows. Screenshots:
  `docs/personalization/evidence/modal-browser/04g-captured-with-overlays.png`, `04f-mini-player.png`, and the GIF `04e-preview.gif`.
- Real export (`scripts/check-personalized-export.mjs`, record `evidence/personalized-export.json`): a 9:16 export from a 4:3 clip with the crop anchored left
  and right differs by 76 of 255 grey levels at the same instant, and an export with a moving crop matches the left anchor early and the right anchor late.
  This is a fixture business with a generated clip, not a customer export.
- Real browser, Free Photo Editor (same script, 54 checks, 0 page errors): a found photo's menu offers "Edit with AI", the image editor offers "SmartVideo GO Free
  Editor", the free editor opens as a dialog labelled "Photo editor" with 18 tools and the photo as a layer, its Close button (after the discard question) closes it,
  and closing the image editor returns to the found content. The photo comes from the harness's stand-in for the image download route (a generated gradient),
  not a real website picture. Screenshot: `docs/personalization/evidence/modal-browser/04h-free-photo-editor.png`.
- Not checked: caption translation in a real browser (it needs captions on a video), applying an edited photo from the free editor back onto the video in a real
  browser, a real customer video, the live app, or any deployed worker.

## Not included
- Drawing animation-library overlays onto a single captured frame (they need the studio's own renderer, which SmartVideo GO does not run on a frame). Capture and
  GIF are refused for such a video; the downloaded video has them.
- The Smart Speech pop-up window of SmartVideo AI: "Speak this script" here goes to the spoken-line box and the free local voice instead.
- Nothing here was checked against a customer's real video, the live app, or a deployed worker.

## Limits
- Crop following needs the subject to have been followed first (Step 2 or Advanced Editing); otherwise the fixes list says it was not checked.
- The safe-zone guides are estimates: the platforms do not publish exact sizes.
