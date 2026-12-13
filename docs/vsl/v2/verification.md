# VSL v2 verification (Dec 13, 2026)

- `ffprobe` of `public/vsl/smartvideo-go-vsl.mp4`: duration 861.80 s, h264 1280x720 30 fps, aac mono 44.1 kHz. `src/data/vslChapters.json` `seconds` is 862.
- Chapter starts were checked against a speech transcript of the finished file (faster-whisper base.en):
  - 0, 41, 123, 177 are unchanged (before the first edit).
  - "Studio highlights" 350: unchanged ("Part one" is spoken at 327 s, as in the previous version).
  - "Recap and straight answers" 748: "So let's recap." is spoken at 748.5 s.
  - "What to do next" 834: "So here's where you stand." is spoken at 834.5 s.
- Joins: 8 of the 15 cut points sit in silence (about -91 dB for 0.2 s on both sides); the others are inside replaced picture-only sections. The cut near 10:10 (old Design Agent section) is next to speech and still needs a listen.
- Not verified: a full start-to-finish watch, and in-browser chapter seeking.
