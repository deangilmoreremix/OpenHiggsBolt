# Video recording guide

How to record a video inside Video Outreach (camera, screen, screen plus camera, or voice only). Every statement below was checked against the source files listed at the end. Where something is partial or unverified, it says so.

**Status:** implemented. Real-browser checks were run in Chromium only, against stand-in services (a fake camera, not a person). Nothing was verified on production, in Firefox or in Safari (`docs/smartvideo/SMARTVIDEO_OUTREACH_PAGES_IMPLEMENTATION_TRACKER.md`, `docs/outreach/KNOWN_LIMITATIONS.md`).

## What it does

The recorder is a full-screen window with four modes: **Screen**, **Camera**, **Screen + Camera** (your face in a bubble over the screen) and **Audio** (voice only). Recording happens in your browser with `getUserMedia`, `getDisplayMedia` and `MediaRecorder`. The take is written to the browser's private file storage (OPFS) while it records, or to memory when OPFS is unavailable. It is uploaded only after you press "Use this take".

## Where in the app

- Studio tab bar > Video Outreach (`/studio/video-outreach`) > the editor's left column: **Camera**, **Screen**, **Both** buttons. The same recorder opens from the campaign steps and from the recording guidelines.
- The same recorder in Audio mode is used by "Record a voice sample" (voice step).
- A second, larger recorder ("Open the Full Recorder (captions, scenes, B-roll)") is a link under the upload box. It is a port of Remotion Recorder. This guide covers the first recorder; the Full Recorder was not re-read in detail for this guide.

Video Outreach is sold separately. Without the purchase you see a read-only sample, and the record buttons open the "Unlock Video Outreach" prompt (`docs/features/studio/video-outreach.md`).

## Steps

1. Open Video Outreach and press Camera, Screen or Both (or switch the mode tabs at the top of the recorder).
2. Choose the camera, the microphone and the camera quality (1080p, 720p or 480p; screen takes use the screen's own size). Say something and watch the level meter. "Test my microphone" records a 4-second clip you can play back.
3. Optional settings in the side panel:
   - Microphone switches: noise suppression, echo cancellation, automatic volume (all on by default), "Even out my voice" (off by default), "Include computer sound" (screen modes; you must tick "Share tab audio" in the browser's share picker).
   - Teleprompter: your script over the preview, never recorded. Speed 60 to 260 words per minute, text size 14 to 48, script up to 6,000 characters. "Follow my voice" scrolls by what you say instead of by speed. A script made on the Script card is loaded here, and edits come back.
   - Camera effects: background blur, three built-in backgrounds (office, studio, gradient) or your own image, touch-up, mirror, and "Face framing". These are recorded into the video.
   - Countdown: off, 3 or 5 seconds.
4. Press the red record button. Space pauses and resumes, Esc stops. In screen modes you can draw on the screen (pen, arrow, box); marks fade after a few seconds and are recorded. In Screen + Camera you can press Spotlight to make the camera bubble big, and again to shrink it.
5. After you stop, review the take. You can trim the start and end, Download it, Retake, or press **Use this take**. The take is uploaded and becomes the campaign's original video (an upload and a "select a video you made" option also exist).

## Limits

- Teleprompter script: 6,000 characters. Camera effects and face framing add processing on your device.
- The recorder stops a source as soon as any of its tracks ends (for example you click "Stop sharing" in the browser).
- Upload goes straight to the shared `uploads` storage bucket with a 60-second timeout and automatic retries. This upload path does not apply the 50 MB video limit that other upload paths in the app use, and the bucket's own size limit was not checked, so very long takes may fail to upload (not tested).
- Recording needs an `https` page (or localhost).
- Editing and sending a video are covered in `VIDEO_CREATION_GUIDE.md`.

## Browser support

From `capabilities.js` (feature detection, no user-agent sniffing; the same list appears in the editor under "What this browser can do") and `docs/smartvideo/BROWSER_COMPATIBILITY_MATRIX.md`:

| Capability | Needed for | Notes |
|---|---|---|
| getUserMedia + MediaRecorder | Camera, Audio | Asks for permission when you start. Blocked-camera and busy-camera messages are shown. |
| getDisplayMedia | Screen, Screen + Camera | Mostly desktop browsers, not most phones. |
| Document Picture-in-Picture | "Float controls" and the floating script window | Chromium browsers only; the buttons are hidden elsewhere. |
| OPFS | Saving the take while recording | Falls back to memory. |
| WebAssembly | Background effects, face framing (MediaPipe) | Listed in the capability check. What the recorder does when it is missing was not tested. |
| Screen Wake Lock | Keeps the screen awake | No-op where unsupported. |

- **Tested:** Chromium (Playwright, a fake camera). The recorder spec reports 24/24 against the stand-in host.
- **Not tested:** Firefox, Safari. Expectation only (not a test result): Safari records MP4 and may not support everything above.
- Recording format: MP4 (H.264/AAC) when the browser supports it, otherwise WebM (VP8/Opus). Audio-only takes use Opus in WebM, or MP4 audio as a fallback.
- "Capture with my browser" (website screenshots in the Prospects step, not a video recording) needs Chrome or Edge tab sharing.

## Free APIs and AI credits

- **No AI credit is used by recording.** Camera, screen, microphone, effects, teleprompter and trimming run on your device.
- Background blur, virtual backgrounds and face framing use MediaPipe's selfie segmenter, a model file hosted with the app. Face framing crops using the person mask. **Unverified:** the crop was only maths-tested with synthetic masks and with a fake camera pattern, not with a real face. If no mask is available the picture is left uncropped.
- "Follow my voice" runs speech recognition in your browser (Moonshine through Transformers.js), downloaded on first use. Nothing is sent to a speech service.
- Storage and bandwidth for the uploaded take use the app's Supabase storage.

## Source

`apps/video-outreach/src/components/modals/RecorderModal.jsx`, `apps/video-outreach/src/components/OutreachStudio.js` (`openRecorder`, `openFullRecorder`, `addVideo`, `uploadToStorage`), `apps/video-outreach/src/lib/recorder/` (`startRecorder.js`, `streams.js`, `codec.js`, `fileStorage.js`, `session.js`, `audio.js`, `teleprompter.js`, `voiceFollow.js`, `effects.js`, `faceFrame.js`, `countdown.js`, `permissions.js`, `monitorWindow.js`, `annotate.js`, `composeBoth.jsx`, `wakeLock.js`), `apps/video-outreach/src/lib/outreach/capabilities.js`, `apps/video-outreach/src/lib/outreach/browserCapture.js`, `apps/video-outreach/src/lib/hybrid-supabase.js` (`uploadFileToStorage`), `docs/smartvideo/BROWSER_COMPATIBILITY_MATRIX.md`, `docs/smartvideo/LOCAL_AI_MODEL_INVENTORY.md`, `docs/outreach/KNOWN_LIMITATIONS.md`, `docs/features/studio/video-outreach.md`.
