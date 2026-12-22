# VSL v3 (Dec 2026)

Rebuild of the v2.5 master (847.7 s) with no gaps, no replays, and b-roll that matches each narrated line.

## How it was made
- OpenMontage **Hybrid** pipeline (`pipeline_defs/hybrid.yaml`). Render runtime **HyperFrames**, chosen by the owner (Remotion is not installed). B-roll source: footage already in the master ($0, no MuAPI, no stock).
- `build_v3.py` stages: `prep`, `plan`, `render_a`, `render_c`, `anchor`, `assemble`. The final join uses OpenMontage's `video_stitch`.
- `broll-plan.json` maps every narrated line in the first act (0-177 s) and last act (733 s on) to named windows of clean app footage, cued to the spoken word. Footage is never replayed. Captions are limited to one phrase plus one tool label (Hybrid allows at most two overlay layers).
- Middle (177-733 s): every silence of 1.0 s or more is cut to about half a second (84 s removed in total, including the repeated result video). Six near-black stretches under narration show same-studio footage instead.

## Verification
- `silencedetect` -40 dB / 1.3 s on the final: **0** gaps (master: 11).
- OpenMontage `visual_qa` probe: 1280x720, h264/aac, yuv420p, validation passed. `audio_levels` across 11 points: -16.7 to -22.1 dB; the act joins are within 2 dB.
- Contact sheets reviewed for replays, caption collisions and off-topic b-roll.
- Length about 763.6 s (12:44), 45 MB.

## Known leftovers
- AI Clipping still shows the "FREE. RIGHT NOW." text card from the original recording (needs a re-record, about $0.25 on MuAPI, not approved).
- Narration claims ("30+ studios", "142 templates") are unchanged and still need checking against `docs/vsl/v2/claims.md`.
- Three near-black frames of 0.33 s remain at 186 s, 359 s and 571 s.
- Still to do by the owner: listen to the joins at 177 s and 674 s, and watch it through on go.smartvid.app after deploy.
