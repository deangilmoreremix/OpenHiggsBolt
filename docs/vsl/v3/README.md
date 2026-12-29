# VSL v3 (Dec 2026)

Rebuild of the v2.5 master (847.7 s) with no gaps, no replays, and b-roll that matches each narrated line.

## How it was made
- OpenMontage **Hybrid** pipeline (`pipeline_defs/hybrid.yaml`). Render runtime **HyperFrames**, chosen by the owner (Remotion is not installed). B-roll source: footage already in the master ($0, no stock), plus real in-app recordings (`docs/vsl/v3/extra-broll/`, $0) and four generated MuAPI clips for 98.7 to 114.3 s (see the 2026-12-28 update at the end; $0.60). The committed `public/vsl/smartvideo-go-vsl.mp4` includes them.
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
- Narration claims, checked 2026-12-26:
  - **"30+ studios": holds, confirmed live twice.** The live studio menu on go.smartvid.app lists **32** (Plan 4, Images 3, Video & Audio 11, Finish 10, Automate 4), the same as `components/studioMenuGroups.js` on `main`. The landing page itself says "30+ Studios". The December audit counted 28 because the menu has since gained AI Micro Drama, SmartChat, SmartReports and SmartSales. The signed-in studio bar lists the same 32. The on-screen counter in the recording reads "/ 33", one more than the live menu lists.
  - **"over 200 models": supported** by the live landing copy ("200+ models", "230+"). Per-studio model counts were not re-read.
  - **"142 templates": out of date.** Read live on 2026-12-26 in the signed-in app (Personalize, step 4, Browse all): the template browser says **"All 151 templates"** (146 designs plus 5 layouts), and the step-4 button reads "Browse all 146 designs". The narration ("a design library with 142 templates") and the "142 TEMPLATES" text in the recorded footage (about 5:50 in the old cut) were true of the build recorded in December and now understate the library by 9. Fixing it means re-voicing one sentence and re-recording one scene, or leaving it (the claim understates rather than overstates).
  - **Not checked:** 6 camera bodies and 11 lenses, 16 motion-control models (10 image-based), 20 groups of character options, 64 effects / 47 camera moves / 9 screen effects, 14 edit tools, 38 ready-made apps, 8 social platforms.
- Still to do by the owner: watch it through once, and check go.smartvid.app serves the new file after deploy.

## Update 2026-12-27: re-voiced template line, timing fix, Recipes blank page
- Narration now reads "There's a design library with **over 140** templates." (Kokoro `am_michael`, same loudness and gap). True of the 142 in the recorded build and the 151 live. The on-screen "142 TEMPLATES" label and the app's own "142" in the footage are unchanged.
- Timing: the master's audio carries ~0.36% more samples per picture second than its picture. The earlier v3 file hid a ~1.7 s mismatch by squeezing audio timestamps at ~96 overlaps. The anchor narration is now tempo-matched piece by piece (max x1.0108), so audio and picture agree without overlaps.
- Recipes (about 563-567 s): a 4.4 s blank page under narration is replaced by a held clean Recipes grid; three Recipes b-roll clips now start at 646.0 s of the master.
- Result: 764.6 s, 22,938 frames, 48,596,553 bytes. Dark app screens remain in SmartDownloader (38 s, 71 s, 493-509 s, 545 s): loading/empty UI states, not recording failures.
- The per-line review (`line-review.md`) predates this update and used decode positions that sat up to 1.65 s off the picture after the anchor. It is superseded; a corrected re-review covered lines 33-92 and found weak: 36, 39, 42, 48, 49 (narration announces a studio a few seconds before the picture reaches it), plus the previously listed weak lines.

## Update 2026-12-27 (b-roll pass): four weak anchor lines fixed
Picture-only holds of the footage each line describes, replacing wrong start screens and flashes (narration untouched; narration length still 470.133 s, no overlaps):
- "Need a voice over? Pick a speech model..." now shows the Minimax Speech form (was the music player).
- "Marketing studio..." holds the Marketing Studio card (was a Nano Banana start screen).
- "Lip sync..." holds the Lip Sync Studio (was a white flash and Nano Banana start screens; checked frame by frame 371-378 s).
- "VFX studio..." holds AI VFX Studio (was the AI Influencer result, flashes and a start screen).
Still weak (no footage shows them; not changed): "easy to replace", "quietly costing you clients", "personalize it for a business or post it to social", "pay MuAPI for what you make" (widening the MuAPI window made it worse and was reverted), "Smart warm up AI", "a blank box", "the dozen bills". File: 764.6 s, 22,938 frames, 48,759,472 bytes.

## Checks closed 2026-12-27
- SmartDownloader title line (about 487-489 s): resolved. Prompted runs of two Whisper models, on both the shipped file and the source master, read "Part four. Plan and brand. SmartDownloader."; the unprompted "Part 4" / "Br-" readings are Whisper formatting. About 85-90% confidence; matches `script.md` F4_01 and `v2/verification.md`.
- Dark stretches (38.5, 71.4, 352.7, 493.1, 500.3, 506.1, 544.7, 740.6 s): inspected frame by frame. Seven are legitimate UI (download dialog, "Fetching video info..." spinner, filled forms, sparse transcript list). The Workflows stretch at 544.7-548.6 s shows the filled form with an empty results panel while the narration says "Describe your product. Pick a style and press run workflow"; the images appear at about 550 s as narrated. A sub agent suggested pulling the result frames forward; I did not, because showing results before "press run workflow" would contradict the words. Not patched.
- The narration at about 350 s says "Marketing Studio" while the highlighted tab is Thumbnail Studio. That is how the original recording was made; not changed.
- Per-line review regenerated by a sub agent (`line-review.md`): 88 match, 4 weak (97-106 s, 107-114 s, 679-689 s, 761-764 s), 0 wrong. It is a sampled thumbnail review and more lenient than my own earlier read.

## Update 2026-12-27 (numbers): two more sentences re-voiced
From the live check (`claims-check.md`): AI apps are 39 live (narration said 38) and Edit Studio has 21+ tools (narration said 14). Re-voiced in the same Kokoro `am_michael` voice, same splice method as the templates line (`FIXES` in `build_v3.py`, `tts_fixes.mjs`):
- "A shelf of **over 20** purpose tools." (about 479-482 s)
- "A catalog of **nearly 40** ready made apps." (about 583-586 s)
Verified on the shipped file by re-transcription (small.en: "a shelf of over 20 purpose tools", "a catalog of nearly 40 ready-made apps"). Picture stream MD5 identical to the previous build; 764.6 s, 22,938 frames, 48,751,201 bytes. The on-screen footage was recorded earlier and is unchanged.

## Update 2026-12-27 (free b-roll): real app recordings over three weak lines
Recorded on production with the QA account, nothing generated, nothing saved (`extra-broll/`, placed by `EXTRA` in `build_v3.py`):
- 107-114 s "more tabs, more late nights, more Sunday night rendering": the studio bar and hops between Image, AI Influencer, Video and Cinema studios. Shows many tabs; it does not show a render queue (SmartDownloader could not connect, so there was no queue to film).
- 683-689 s "Generation runs on your own MUAPI key": the "Enter your Muapi.ai key" dialog with the empty key field. It does not show a price estimate (no studio shows one without a key).
- 761-764 s "Click the button on this page": the landing page with the cursor on "Personalize a Business". That button is below the first screen, so the clip scrolls to it.
Not used: a SmartAgentSDR lead list for 97-106 s ("three clients, five, ten"). It was the locked preview with sample people, and the recording had to hide the unlock pop-up. That line stays weak.
Picture changed only in those three spans; audio and length unchanged (764.6 s, 22,938 frames, 48,179,647 bytes). The recording agent opened SmartReports/SmartAgentSDR and clicked Skip in the Video Outreach wizard, so the QA account may hold session records; no key or business was saved.
Pre-deploy checks (chapter data, faststart, loudness -17.7 LUFS, poster) pass; production still serves an older file (39,966,955 bytes) until this branch is merged and deployed.

## Update 2026-12-27 (review-fix rebuild)

- Rebuilt the opening act with the two b-roll cue words fixed (`voices`, `publishing`), close cues kept (`ads`/`posts` 0.36 s apart), and one-frame picture intervals kept, so the picture total (470.233 s) now equals the narration total. The renderer is pinned to `hyperframes@0.10.79`, and the build stops if a re-voiced narration file is missing.
- Checked on the new file: social publishing now starts at about 12.93 s ("posts"), the audio studio at about 132.2 s ("voices") and social publishing at about 135.0 s ("publishing"). The three re-voiced lines ("over 140 templates", "over 20 purpose tools", "nearly 40 ready made apps") re-transcribe correctly.
- Length 764.6 s, 22,938 frames, audio 764.632 s, one silence of 1.0 s or longer. The act joins at 177.57 s and about 647.8 s are inside silence (-64 dB and -91 dB).
- The recap chip (shown as 10:48, 648 s) moved from 647 s to 648 s so it sits in the pause before "So let's recap." (647.55 to 648.16 s). The other chips are unchanged; "What to do next" is still 12:13 (733 s).

## Update 2026-12-28 (MuAPI price b-roll)

- "Generation runs on your own MuAPI key, so you pay MuAPI for what you make" (about 683 to 689 s) now shows a real in-app Academy lesson table: `muapi /sync-lipsync` at about $0.50 per clip against HeyGen/Synthesia at $30-$200 a month, and "pay per call, no subscription lock-in". It replaces the key dialog. It is lesson copy, not a live price quote: the studios hide estimates until a MuAPI key is saved. Only the recap section changed; the first 640 s of picture are identical to the previous build. Length, audio and seams are unchanged (764.6 s, 22,938 frames, seams in silence at -64 dB and -91 dB).
- Still weak, left as is because no real footage shows them: "three clients, five, ten" (97 to 106 s; the only populated list is a sandbox CRM with unrelated deal values) and "more tabs, more late nights" (107 to 114 s; the only queue is outreach campaigns, not a render queue, so the studio hopping stays).

## Update 2026-12-28 (generated b-roll for 97 to 114 s)

- The two lines with no matching app footage now show four generated clips (MuAPI `seedance-pro-t2v-fast`, 720p, 5 s each, no on-screen text requested; files `docs/vsl/v3/extra-broll/gen_a.mp4` to `gen_d.mp4`):
  - 98.7 to 103.9 s, "you become easy to replace": an exhausted editor at a desk, phone buzzing with client notifications.
  - 103.9 to 109.1 s, "three clients, five, ten ... more clients should mean more money": a phone with message notifications stacking up.
  - 109.1 to 111.3 s, "more tabs": a laptop crammed with browser windows (the weakest shot, kept short; it shows a few windows, not dozens).
  - 111.3 to 114.3 s, "more late nights, more Sunday night rendering": a 2 a.m. desk with a progress bar, a clock and the editor rubbing his face.
- These are illustrative generated scenes, not app footage. Cost: 4 x $0.15 = $0.60 (quoted by MuAPI before running; balance $19.21 to $18.61), logged as runs 35 to 38 in `docs/vsl/v2/spend.md`, which now totals $11.00 against the original $5 cap.
- Only the picture between 98.7 and 114.3 s changed. Outside it the opening act matches the previous build at 43 to 48 dB PSNR (re-render encoder noise), the rest is identical, and the audio is byte-identical. Length 764.6 s, 22,938 frames, one silence of 1.0 s or longer, seams in silence at -64 dB and -91 dB.

## Update 2026-12-28 (tool labels kept inside their shot)

- A review found that two very short opening-act shots ("video pages", 0.36 s at 12.52 s, and "images", 0.42 s at 130.8 s) got a tool label that outlasted the shot: "VIDEO PAGES" overlapped "SOCIAL PUBLISHING" in the same position for 0.14 s, and "IMAGES" overlapped the next label for 0.08 s. Five more labels ran 0.01 to 0.13 s past their shot.
- `write_act` now clamps every label to its own shot and leaves it out when the shot is under 0.45 s, so those two labels are gone and the rest end with their shot. Act A was re-rendered and the file re-assembled.
- Checked on the new file: audio byte-identical to the previous build; picture identical outside the opening act and within encoder noise inside it (52 to 61 dB PSNR); 764.6 s, 22,938 frames, one silence of 1.0 s or longer.

## Update 2026-12-28 (better "more tabs" shot)

- The 109.05 to 111.30 s shot for "more tabs" was the weakest generated clip (a laptop with only a few windows). It was regenerated once (run 39, MuAPI `seedance-pro-t2v-fast`, 720p, 5 s, $0.15, approved by the owner) as a monitor buried under dozens of overlapping browser windows with a crowded tab bar. `docs/vsl/v3/extra-broll/gen_c.mp4` is the new clip. The generated screen text is not readable.
- Spend: $0.75 for five generated clips in total (balance $19.21 to $18.46); `docs/vsl/v2/spend.md` now totals $11.15.
- Checked on the new file: audio byte-identical to the previous build; picture unchanged outside the opening act and within encoder noise inside it (about 61 dB PSNR); 764.6 s, 22,938 frames, one silence of 1.0 s or longer. Frames at 108.8 to 111.6 s show the phone, then the new monitor shot from 109.3 to 111.3 s, then the 2 a.m. desk.

## Update 2026-12-29 (the last weak b-roll lines)

Four lines that still had loosely related footage now have footage that shows them, all from material already in the project (no new generation, $0):

- **"...not a blank box" / "that starts from a blank box, one tool at a time" (about 729 to 733 s):** the empty Image Studio canvas ("Start creating with Nano Banana", master frame at 50.2 s with a slow push-in, `extra-broll/blank_canvas.mp4`).
- **"Then personalize it for a business" (about 421 to 423 s):** a hold of the Personalize wizard with a business found (master 205 s).
- **"...or post it to social" (about 423 to 424 s):** a hold of the Publish to social destinations screen (master 703 s).
- **"Keep the dozen tools, the dozen bills and the tab chaos" (about 738 to 742 s):** the generated tab-chaos shot (`gen_c.mp4`).

Left as is: "Smart warm up AI" shows the warm-up screen about half a second after the words start.

Checked on the shipped file: audio byte-identical to the previous build; 764.6 s and 22,938 frames; one silence of 1.0 s or longer; picture identical to the previous build outside 417.7 to 432 s (the two holds, plus a barely visible zoom difference on the VFX hold after them), 721 to 744 s and 746 to 752 s (recap b-roll and its labels). Scene changes at 420.9 s (personalize) and 422.7 s (social) sit on the words "personalize" and "post".

Two timing lessons for future edits: the narration clock of `master_narration.wav` runs ahead of the picture clock in the middle section, so picture patches must be placed from frames, not from the transcript; and the recap act starts at about 647.2 s, not 648 s.
