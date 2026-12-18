# VSL v2: capture plan (scope: replace mocked generations only, $5 cap)

Scope change from the owner: do not redo the whole video. Keep Acts 1-4, 6, 7 and every Act 5 clip that shows no generated result (clipping UI, edit tool shelf, caption looks, workflow canvas, social publishing screens, outreach, warmup, apps catalog). Only the Act 5 clips whose result comes from the mocked MuAPI routes in `docs/vsl/deep-dive/recording/lib.js` get re-recorded with real output. Vibe Motion lines (S05_*) are removed, since the studio is retired.

Hard cap: **$5.00 total on MuAPI**. Ledger in `docs/vsl/v2/spend.md`, updated after every run with the price the app showed beforehand. Stop at $4.50 and keep $0.50 in reserve.

## Real re-records (cheapest model that makes the point, one generation each)
| Studio clip | Real generation | Est. | Notes |
|---|---|---|---|
| Image S01_01/02 | 1 text-to-image, 1 draw-to-edit on that result | $0.10 | cheapest image model |
| Audio S03_01/02 | 1 sound effect or short music, 1 short speech line | $0.30 | speech line doubles as the lip sync audio |
| Thumbnail S17_01/02 | 1 thumbnail + 1 refine | $0.15 | image model |
| AI Influencer S12_02 | 1 character image | $0.10 | |
| Cinema S08_01/02 | 1 still shot | $0.10 | |
| Layers S13_01/02 | decomposition on the Image Studio result | $0.10 | only if paid |
| Video S02_01/02 | 1 short, lowest-resolution text-to-video; edit step shown but not run | $1.50 | biggest cost; price read first |
| Lip Sync S07_01 | 1 short clip from the audio result and the character image | $1.00 | cheapest lip-sync model |
| Marketing S09, Zack D S16, VFX S11, Motion Control S06, Body Swap S10 | **not generated** | $0 | UI-only clips are kept and any "result ready" frame is cut, or the clip is dropped; narration trimmed to match |
| Storyboard, Brand Studio, Design Agent, Motion Director | **not generated** unless money is left; cut result frames the same way | $0 | |
| Reserve | | $1.65 | retries, one extra if budget remains |

Estimated planned spend about $3.35 plus reserve. Actual prices are read from the estimate-cost endpoint before each run; any run above its line needs a re-split here first. Runs whose price is only known after submission have no reliable pre-submit bound and are excluded from the plan. The one such run, Recast, was run anyway on a catalog price and cost $2.842 against the $1.50 approved (see `spend.md`).

## Method
1. Sign in with the QA account (AGENTS.md), put a real MuAPI key in the account via the sandbox's authenticated api.muapi.ai connection, remove it when done (`DELETE /api/auth/muapi-key`).
2. `docs/vsl/deep-dive/recording/lib.real.js` replaces the mock library: it does not register `lib.js`'s mock generation handler or its `/api/api/v1` stubs, so generation and result requests reach MuAPI through the local authenticated proxy (the app's `/api/v1` route), with a model-bound single-use cost guard in front of every generation POST. Run only the chosen sections with `ONLY=<n>` and `REC=1`.
3. Keep waiting time on tape, then cut it with the same `assemble.py` jump-cut approach, never faking the result.
4. Download each real output into `docs/vsl/v2/outputs/` (not committed if large).
5. Re-time the replaced clips to the existing narration where lines stay; trim narration for dropped sections.
6. Splice into the existing master, update `vslChapters.json` times, re-encode 720p.

## OpenMontage
Used for the splice and re-render only: the existing master and the new real clips go in as user-supplied footage, its Screen Demo compose/edit stages assemble the changed Act 5 and the unchanged acts pass through untouched.

## Result (Dec 13, v2 shipped on this branch)
- Master rebuilt by ffmpeg segment concat (OpenMontage's own compose was not used for the final render): 986 s to 862 s.
- Replaced with real output: Image, Video, Audio, Cinema, Thumbnail (UI recording + existing history thumbnail), Lip Sync (2 history clips), Motion Control, VFX (history clips), Body Swap (real recast demo), AI Influencer.
- Cut: image sketch, video edit demo, Marketing, Vibe Motion, Zack D, Storyboard render, Motion Director, Brand Studio, Design Agent plan/assets. 12 history clips used as b-roll.
- Still unchanged and not re-verified: Parts 3 to 6 (some results there remain sample content), the "30+ studios", "200 models" and "142 templates" lines in the narration (audit says 28 studios).
