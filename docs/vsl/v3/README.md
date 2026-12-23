# VSL v3 (Dec 2026)

Rebuild of the v2.5 master (847.7 s) with no gaps, no replays, and b-roll that matches each narrated line.

## How it was made
- OpenMontage **Hybrid** pipeline (`pipeline_defs/hybrid.yaml`). Render runtime **HyperFrames**, chosen by the owner (Remotion is not installed). B-roll source: footage already in the master ($0, no MuAPI, no stock).
- `build_v3.py` stages: `prep`, `plan`, `render_a`, `render_c`, `anchor`, `assemble`. The final join uses OpenMontage's `video_stitch`.
- `broll-plan.json` maps every narrated line in the first act (0-177 s) and last act (733 s on) to named windows of clean app footage, cued to the spoken word. Footage is never replayed. Captions are limited to one phrase plus one tool label (Hybrid allows at most two overlay layers).
- Middle (about 177-731 s): every silence of 1.0 s or more is cut to about half a second (84 s removed in total, including the repeated result video). Fourteen dark flashes (page reloads in the recording) show stable footage from the same screen instead. The audio is built in one pass and cut only inside silences.

## The narration clock (read this before rebuilding)
`assets/audio/master_narration.wav` is **not** on the master video's clock. It runs 2.78 s longer and drifts steadily: +0.06 s at 20 s, +0.73 s at 177 s, +2.37 s at 731 s, +2.65 s at 830 s. Acts A and C are timed and cut on the wav (their transcript is wav time); the middle is cut on the video's own audio, because that is what its picture is synced to. So the three seams are placed by hand, each inside a pause on the right clock (`A_AUDIO_END`, `ANCHOR_END`, `C_HEAD_TRIM`, `WAV_END` in `build_v3.py`). The first build cut every seam at the wrong place: it clipped the last word of Act A, repeated "So let's recap." at the A/C join, and stopped before "on this page and let's get to work." Fixed and re-checked on the file.
- `REUSE_PARTS=1 python3 build_v3.py anchor` reuses video parts whose spec has not changed since the last build.

## Verification (on the shipped file, 764.6 s / 12:45, 45 MB)
- Pauses of 1.0 s or more: **1** (1.02 s); none of 1.3 s or more (the master had 11 over 1.3 s). Still picture of 2.5 s or more is down from about 250 s to a few short holds.
- All 45 narration cuts in the middle land in silence (loudest audio within 0.12 s of a cut: -60.8 dB). The three act seams were re-read as words and sound level: "...completely free." finishes before the Act A seam; "So let's recap." plays once; the video ends on "...let's get to work." with 0.4 s of silence.
- No repeated phrase: the only repeats are the script's own parallel lines ("it doesn't know the...", "right in your browser").
- Audio and video lengths agree to 0.04 s. OpenMontage `visual_qa` probe: 1280x720, h264/aac, validation passed.
- Every spoken line was read against its picture: see `line-review.md` (104 lines: 98 match, 6 weak, 0 wrong).

## Known leftovers
- Six lines have only loosely related b-roll (listed in `line-review.md`): "quietly costing you clients", "easy to replace", "personalize it for a business or post it to social", "pay MuAPI for what you make", "will your results look like the samples", "can I use a free generator".
- Three dark spans of 0.10-0.13 s (3-4 frames) at 52 s, 566 s and 655 s: a studio page repainting inside the recording, not a cut.
- Narration claims ("30+ studios", "142 templates") are unchanged and still need checking against `docs/vsl/v2/claims.md`.
- Still to do by the owner: watch it through once, and check go.smartvid.app serves the new file after deploy.
