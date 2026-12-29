# VO-09 gap B evidence: record the name yourself

All browser results are **SYNTHETIC**: headless Chromium, software rendering, fake camera and microphone (no real person), seeded sine tones standing in for Kokoro greetings (c4 660 Hz, fallback voice 770 Hz, stored fallback 330 Hz, Cathy 550 Hz, shared recording 440 Hz, blue 0x1030c0 picture), in-memory stand-ins for Supabase REST and Storage. Nothing here shows how it looks or sounds with a real person.

Run: `scripts/e2e-outreach/name-clips-vo09.cjs` (needs the stand-in studio build from `scripts/e2e-outreach/build.sh` and `serve.cjs`), result file `vo-09-name-rerecord.json` (38 passed, 0 failed). Screenshots are in `vo-09-name-rerecord/`.

Recorded clips (fake camera, 640x480 VP8/Opus WebM): Ann 2.2 s, Bob 3.1 s, Cara 2.7 s. Slot = longest clip rounded up = 3.2 s; the shared recording continues from 3.2 s.

What was measured on the five exported MP4s (ffprobe, ffmpeg frames and tones):
- All five are valid MP4 with video and audio and the same length, equal to the recording's length (nothing added).
- After the slot every export shows the shared recording (blue) and plays its 440 Hz sound.
- At the greeting position Ann, Bob and Cara show their own clip (the closest stored clip frame is their own); Dan and the no-name prospect show the shared recording.
- Clip prospects have no synthetic greeting tone under their clip; Dan hears his greeting; the no-name prospect hears a fallback greeting.
- Shortest clip (Ann, 2.2 s) inside the 3.2 s slot: at 3.05 s the frame is still the clip's last picture (a green fake-camera frame), not black and not the blue recording. So a short clip is held on its last frame until the slot ends.
- Re-record Bob only: Bob's second export shows the new clip; Ann's second export is unchanged.
- Cara's approved name changed to Cathy: the clip is marked stale, never reused; Cathy's export shows the shared recording and her own synthetic greeting (550 Hz).
- A 9.5 s take is refused and nothing is saved.

Build and tests: see the VO-09 section of `docs/video-outreach/IMPLEMENTATION.md`.
