# VSL v2 verification (Dec 13, 2026)

- `ffprobe` of `public/vsl/smartvideo-go-vsl.mp4`: duration 861.73 s (after the studio-scene fix below), h264 1280x720 30 fps, aac mono 44.1 kHz. `src/data/vslChapters.json` `seconds` is 862.
- Chapter starts were checked against a speech transcript of the finished file (faster-whisper base.en):
  - 0, 41, 123, 177 are unchanged (before the first edit).
  - "Studio highlights" 350: unchanged ("Part one" is spoken at 327 s, as in the previous version).
  - "Recap and straight answers" 748: "So let's recap." is spoken at 748.5 s.
  - "What to do next" 834: "So here's where you stand." is spoken at 834.5 s.
- Joins: 8 of the 15 cut points sit in silence (about -91 dB for 0.2 s on both sides); the others are inside replaced picture-only sections. The cut near 10:10 (old Design Agent section) is next to speech and still needs a listen.
- Not verified: a full start-to-finish watch, and in-browser chapter seeking.

## Studio-scene fix (Dec 16, 2026)

A frame review of the whole video (one frame every 8 s, then every 2 to 4 s through the studio section) found scenes that showed only a full-screen clip, not the app: the thumbnail result, the Lip Sync outputs, the recast demo, and the Motion Control and VFX clips.

- Fixed: each of those scenes now opens its studio (Lip Sync, Motion Control, Body Swap, VFX Studio) and then shows the finished run inside GO AI Studio's history, with its model name and COMPLETED status. Recorded with `history.real.js` and `studios_open.real.js` against the local app; no generation, no spend.
- The segments were joined with OpenMontage's `video_stitch` tool (concat demuxer, cut transitions); the b-roll overlay and final encode used ffmpeg. The narration audio is unchanged.
- Checked again by frame sampling over the studio section: no blank frames, and every scene from the Thumbnail Studio to the VFX clips shows the app, except 4 s of the recast side-by-side (source clip, portrait, result), which is full screen.
- Still full screen, not the app: the Acts 1 to 3 cards and b-roll, the personalized video playing at the end of Act 4 (about 5:04 to 5:44), the recast side-by-side, and the cards at the end.
- Open question: the Motion Control and VFX clips come from history records whose output files sit on a different host (`webassets/videomodels/...` for the balloon effect), so they may be platform example clips, not the account's own generations. The AI Influencer result shown is a smiling bald character; it is not confirmed to be the friendly re-run in `spend.md` row 12.
