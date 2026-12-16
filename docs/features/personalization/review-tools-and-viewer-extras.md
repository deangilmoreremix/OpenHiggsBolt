---
name: Review tools in the personalization modal (frame tools, one-click fixes, placeholder gate, caption translation, smart checks)
area: personalization
status: beta
added: 2026-12-16
pr: not opened yet (branch claude/focused-dirac-7mj9ta)
route: Personalize a video > Step 1 (photo check), Step 2 (video check, follow the subject), Step 3 (free content), Step 4 (Preview and approve), Advanced Editing
code:
  - src/shared/personalization/preview/PersonalizationPlayer.tsx
  - src/shared/personalization/preview/FocusBackdrop.tsx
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
  skip ten seconds, `m` mutes, and the keyboard's media keys work. It is viewing-only: nothing is saved or exported.
- **One-click fixes (Step 4 and Advanced Editing).** Lists what can be fixed on the video (text placement, a cropped subject, loudness, clipping) and applies
  the safe ones together, with an undo. "Fix cropping" makes the crop follow the subject; the renderer now draws that crop in both the preview and the export.
- **Raw placeholder gate (Step 4).** Approval and export wait while the video text still holds an unfilled placeholder such as `{{firstname}}`, and the page says
  which one.
- **Caption translation (Captions panel).** Translates captions to another language while every caption keeps its original timing, and keeps the original so
  you can switch back. It uses the browser's own translator when there is one, otherwise the free on-device model, which asks before its one-time download.
- **Smart checks.** Photo check (Step 1), video check and follow-the-subject (Step 2), free content ideas (Step 3), final checks (Step 4), and transcript, voice
  clarity, face zone, protected zones and safe-zone guides (Advanced Editing).

## Checked how (and what was not)
- Automated tests: frame tools 6, fixes 11, placeholder gate 2, caption translation 11, smart tools 9 files, subject crop renderer 3 (clip time with trim and
  speed, crop follows the track, crop moves with the frame).
- Real browser (headless Chromium, fixture business and a generated test video, `scripts/check-modal-browser.mts`, 39 checks, 0 page errors): the fixes, final
  checks, video check, follow-the-subject and free-content panels render where they are mounted, the Frame tools strip opens, Next frame moves exactly one frame
  and Jump to first frame goes to frame 1. Screenshot: `docs/personalization/evidence/modal-browser/04c-frame-tools.png`.
- Real export (`scripts/check-personalized-export.mjs`, record `evidence/personalized-export.json`): a 9:16 export from a 4:3 clip with the crop anchored left
  and right differs by 76 of 255 grey levels at the same instant, and an export with a moving crop matches the left anchor early and the right anchor late.
  This is a fixture business with a generated clip, not a customer export.
- Not checked: caption translation in a real browser (it needs captions on a video), a real customer video, the live app, or any deployed worker.

## Not included
These exist in SmartVideo AI but need code that SmartVideo GO AI does not have, so they are not here: "Speak this script" from the final checks, "Send to social
publishing", and the speech check that stops spoken parts of a video from being listed as pauses (pauses come from loudness only). The viewer's Capture frame, GIF
and pop-out are also not here: they need a still-frame renderer in the video outreach editor, which this work does not change.

## Limits
- Crop following needs the subject to have been followed first (Step 2 or Advanced Editing); otherwise the fixes list says it was not checked.
- The safe-zone guides are estimates: the platforms do not publish exact sizes.
