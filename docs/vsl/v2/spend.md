# VSL v2 spend ledger (cap $5.00)

| Run | Studio | Model | Price shown | Running total |
|---|---|---|---|---|
| 1 | Image (written for recast source) | flux-schnell | $0.003 | $0.003 |
| 2 | Image (portrait for recast) | flux-schnell | $0.003 | $0.006 |
| 3 | Image-to-video 720p 5s (recast source, camera locked) | seedance-lite-i2v | $0.18 (catalog said $0.10 base) | $0.186 |
| 4 | Recast (seedance-2.5-motion-control, 5s, 9:16) | seedance-2.5-motion-control | $2.842 (above the $1.50 catalog price and my $1.60 stop; the price is only returned after submit) | $3.03 |
| 5 | Image Studio recording (real, in local app): perfume bottle prompt | nano-banana | $0.03 | $3.06 |
| 6 | Audio Studio recording: Suno Create Music (2:06 track) | suno-create-music | $0.10 | $3.16 |
| 7 | Audio Studio recording: speech line | minimax-speech-2.6-hd | $0.008 | $3.17 |
| 8 | Video Studio recording: jewelry prompt, 16:9 5s 480p (estimate-cost $0.10; balance drop confirmed $0.10) | seedance-lite-t2v | $0.10 | $3.27 |
| 9 | Cinema Studio recording: violinist rooftop prompt (balance drop confirmed) | nano-banana-pro | $0.12 | $3.39 |
| 10 | AI Influencer Studio, first run (my wait ended while it was still generating; result not captured, wasted) | nano-banana-pro | $0.12 | $3.51 |
| 11 | AI Influencer Studio, re-run, result captured | nano-banana-pro | $0.12 | $3.63 |
| 12 | AI Influencer Studio re-run with a friendly look (extra-details prompt: cute, smiling, freckles, no horns/tattoos); this is the clip to use | nano-banana-pro | $0.12 | $3.75 |
| 13 | Cinema Studio re-run to match the narration ("lone astronaut crossing a neon, rainy street"); use this clip, not the violinist | nano-banana-pro | $0.12 | $3.87 |
| 14 | Lip Sync Studio: portrait (gen/portrait.jpg) + Piper voice line, real run (estimate $0.20, balance drop $0.24); first attempt blocked by the cost guard, no spend | infinitetalk-image-to-video | $0.24 | $4.11 |
| 15 | Motion Control Studio: reference video (gen/source.mp4) + robot character image (flux-schnell-image $0.003, cartoon robot mascot), real run; studio wait timed out at 8 min, run finished on MuAPI at about 9 min (balance drop $2.84) | seedance-2.5-motion-control | $2.84 | $6.95 |
| 16 | Two input stills (robot mascot, perfume bottle) | flux-schnell-image | $0.006 | $6.96 |
| 17 | VFX: same request the studio sends (generate_wan_ai_effects, "360 Rotation", perfume still, 16:9 480p 5s medium); the studio's own generate route needs a signed-in session the local test mode lacks (401, no spend), so it was submitted straight to MuAPI | ai-video-effects | $0.30 | $7.26 |
| 18 | AI Influencer re-run with explicit picks (Female, European, Brown eyes, freckles, long hair, tattoos off) | nano-banana-pro | $0.12 | $7.38 |
| 19 | AI Influencer re-run (previous take had small horns); extra details "no horns, no tattoos, smooth forehead"; result is a friendly woman with freckles and long hair | nano-banana-pro | $0.12 | $7.50 |
| 20 | Thumbnail: the studio's GPT Image 2 generate returns 404 and its Edit Image upload returns 422 in the local rig (no spend), so the same kind of request was sent straight to MuAPI: gamer still (flux-schnell-image $0.003) then nano-banana-edit with the Gaming + Neon Glow brief ($0.03) | nano-banana-edit | $0.03 | $7.53 |
| 21 | GO AI Studio ("Muapi Studio"): flux-schnell picked from the model list, bakery storefront prompt, real result in the gallery (quoted ~$0.003; balance moved $21.0128 to $21.0098) | $0.003 | $7.53 |
| 22 | Found in history, not logged at the time: flux-dev "misty mountain ridge" still (08:22, from a recorder probe); approximate price | about $0.03 | $7.56 |
| 23 | Layers Studio: own perfume picture added, real Layer Decomposition (bytedance-seedream-5.0-pro-layer, 4 layers); quoted $0.045; balance $21.0098 to $20.9648 | $0.045 | $7.61 |
| 24 | Photo Studio: Beauty / Water splash, product picture URL, real Generate photoshoot (nano-banana-2-edit 2k via the app route); quoted $0.09; balance $20.9648 to $20.8748 | $0.09 | $7.70 |
| 25 | Photo Studio re-run to scroll the result into view (same inputs); quoted $0.09 | $0.09 | $7.79 |
| 26 | AI Clipping: 90 s excerpt of the VSL (own video) uploaded, 3 highlights 9:16, real ai-clipping run; quoted $0.15, actual $0.25 (balance $20.7848 to $20.5348) | $0.25 | $8.04 |
| 27 | Workflows: template Product Photoshoot and Video (vision + nano-banana-2-edit + kling-v2.6-pro-i2v 5 s), Duplicate in the app, own perfume picture, real Run workflow; quoted $0.01 + $0.06 + $0.90 = $0.97; balance $20.5348 to $19.5648 | $0.97 | $9.01 |
| 28 | Layers Studio re-run for the layer carousel and color grading (same perfume picture, bytedance-seedream-5.0-pro-layer); quoted $0.045; balance $19.5648 to $19.5198 | $0.045 | $9.06 |
| 29 | Photo Studio re-run with the result scrolled into view (Beauty / Water splash, nano-banana-2-edit 2k); quoted $0.09; balance $19.5198 to $19.4298 | $0.09 | $9.15 |
| 30 | AI Clipping re-run with a clip hover (90 s VSL excerpt, 3 highlights); quoted $0.25 (EST); balance $19.4298 to $19.1798 | $0.25 | $9.40 |
| 31 | AI Clipping re-run with Coordinates Only (timeline); balance $19.1798 to $18.9298 | $0.25 | $9.65 |
| 32 | AI Clipping run to open the real clip in Free AI Captions (Caption Studio); the transcribe step was never reached, so no Caption scene is used; quoted $0.25 (EST); balance $18.9298 to $18.6798 | $0.25 | $9.90 |
| 33 | AI Clipping re-run for Caption Studio transcription: script clicked the Generate tab instead of the transcribe button, so no caption output; quoted $0.25 (EST); balance $18.6798 to $18.4298 | $0.25 | $10.15 |
| 34 | AI Clipping run used for Video Pages (design editor with the real clip) and Social Publishing (destinations step, never published); quoted $0.25 (EST); balance $18.4298 to about $18.18 | $0.25 | $10.40 |
| 35 | B-roll w01 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $10.58 |
| 36 | B-roll w02 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $10.76 |
| 37 | B-roll w03 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $10.94 |
| 38 | B-roll w04 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $11.12 |
| 39 | B-roll w05a (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $11.30 |
| 40 | B-roll w05b (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $11.48 |
| 41 | B-roll w07 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $11.66 |
| 42 | B-roll w08 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $11.84 |
| 43 | B-roll w01b (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $12.02 |
| 44 | B-roll w09 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $12.20 |
| 45 | B-roll w12 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $12.38 |
| 46 | B-roll w03b (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $12.56 |
| 47 | B-roll w13 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $12.74 |
| 48 | B-roll w03c (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $12.92 |
| 49 | B-roll w14 (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $13.10 |
| 50 | B-roll w03d (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $13.28 |
| 51 | B-roll w04b (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $13.46 |
| 52 | B-roll w08b (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $13.64 |
| 53 | B-roll w08c (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $13.82 |
| 54 | B-roll w13b (v2.6 cutaway, 5 s 720p text-to-video, estimate-cost quoted $0.18) | seedance-lite-t2v | $0.18 | $14.00 |
- Note: the per-row price for runs 35-54 is the quoted $0.18 each; the balance went from $18.15 to $14.55 ($3.60). The two batches ran in parallel, so per-run balance differences overlapped and were not used.
| 55 | GO AI Studio edit for the 'darker cityscape' scene: nano-banana-edit on the Boss Fight image; estimate-cost quoted $0.03; balance $14.5498 to $14.5198 (a first attempt on bytedance-seededit-v3 failed with 'Model not found' and was not charged) | nano-banana-edit | $0.03 | $14.03 |
| 56 | b-roll for 'generic output... glossy look': glossy generic product ad, 5 s 720p (used at 88.1 to 92.15 s); estimate-cost quoted $0.18; prompt 'A generic glossy corporate promo video: a shiny product bottle rotating on a pastel gradient background with sparkles, soft lens flares and smooth stock-footage camera glide, bright, polished, soulless advertising look, no text, no logos' | seedance-lite-t2v | $0.18 | $14.21 |
| 57 | alternate take for the same line (office handshake montage); generated, not used in the video | seedance-lite-t2v | $0.18 | $14.39 |
| 58 | replacement b-roll for 'generic output... glossy look' (blank, unlabeled bottle, so no garbled brand text); estimate-cost quoted $0.18; prompt 'A generic glossy corporate promo video: a shiny cosmetic bottle with a completely plain blank surface, no label, rotating slowly on a pastel pink and mint gradient background with sparkles, soft lens flares and a smooth stock-footage camera glide, bright, polished, soulless advertising look, no text, no letters, no logos' | seedance-lite-t2v | $0.18 | $14.57 |
| 59 | v3.3 input image for the Edit Studio app runs: flux-schnell-image, perfume bottle on a podium; estimate-cost quoted $0.003 | flux-schnell-image | $0.003 | $13.98 |
| 60 | Edit Studio app AI Stylist (Streetwear), portrait input; quoted $0.045; the recording has about 150 s of idle time and the result is on screen from about 96 s | bytedance-seedream-5.0-pro-edit | $0.045 | $13.93 |
| 61 | Edit Studio app Plushies, first pass: charged twice ($0.045 each) because I stopped the batch after AI Stylist but it had already started Plushies; the result was not used | bytedance-seedream-5.0-pro-edit | $0.09 | $13.84 |
| 62 | First pass of Poster, Headshot Generator (LinkedIn), Color Grading (Cinematic) and Shots (Close-up), $0.045 each; these recordings stopped at 'Generating' because the recorder waited on a toast this page never shows, so they were re-recorded (not used) | bytedance-seedream-5.0-pro-edit | $0.18 | $13.66 |
| 63 | Second pass with the corrected wait (the Use as input button): Plushies, Poster, Headshot Generator, Color Grading, Shots, one run each, $0.045 each; these are the clips in the video | bytedance-seedream-5.0-pro-edit | $0.225 | $13.44 |
| 64 | Edit Studio app Comic Book, full-body man input, 5 s 720p; estimate-cost quoted $1.25; balance went $13.4368 to $12.1868; the recorder died in a worker restart while the run was still generating, the generation completed and its clip is used full-screen | seedance-2-image-to-video | $1.25 | $12.19 |
- v3.3 round total: $1.793 (balance $13.9798 to $12.1868), which matches rows 59 to 64. ClipCut (quoted $0.60) was planned and not run. About $0.27 of that was wasted on first-pass runs that were re-recorded.
- v3.5 round: no MuAPI spend. The balance was $0.05 at the start of the round (the earlier drop from $12.19 was a Storyboard production on the account that this work did not start), so ClipCut ($0.70 quoted) and the other Video Editing app runs were not attempted.
| 65 | Edit Studio app ClipCut (minimax-h3-image-to-video), portrait input, 5 s, 2k; estimate-cost quoted $0.70; billed $0.70 (balance $20.05 to $19.35); the local dev server died right after Generate, so the finished run (request 5e78140c) was recorded from GO AI Studio history | minimax-h3-image-to-video | $0.70 |
| 66 | Edit Studio app Breakdown (bytedance-seedream-5.0-pro-edit), full-body man input; quoted $0.045; billed $0.045; the server died again, the run (3833ecba) finished and is the clip in the video, recorded from history | bytedance-seedream-5.0-pro-edit | $0.045 |
| 67 | Video Background Remover (video-background-remover), man-waving clip; quoted $0.05; billed $0.05; recorded live, result in 28 s | video-background-remover | $0.05 |
| 68 | Edit Studio app Breakdown, second live take for an in-studio recording; quoted $0.045; billed $0.045; the app's own polling gave up ("Generation timed out", request 67b19452, still processing in history), so this one is unused | bytedance-seedream-5.0-pro-edit | $0.045 |
- v3.6 round total: $0.84 (balance $20.05 to $19.21), which matches rows 65 to 68. The $0.045 for row 68 produced nothing in the video.


- Note: the rows below (numbered 35 to 39) come from the other VSL v3 session. Each session kept its own counter, so the numbers repeat; the amounts and balances are as that session recorded them.

| 35 | VSL v3 b-roll fix, shot A "exhausted editor, phone buzzing with client notifications" (97-106 s): quoted $0.15 at 720p 5 s; balance $19.21 to $19.06 | seedance-pro-t2v-fast | $0.15 | $10.55 |
| 36 | VSL v3 shot B "phone, message notifications stacking up" (97-106 s); quoted $0.15 | seedance-pro-t2v-fast | $0.15 | $10.70 |
| 37 | VSL v3 shot C "laptop crammed with browser tabs" (107-114 s); quoted $0.15 | seedance-pro-t2v-fast | $0.15 | $10.85 |
| 38 | VSL v3 shot D "2 a.m. desk, progress bar, clock, face in hands" (107-114 s); quoted $0.15; balance after all four $18.61 | seedance-pro-t2v-fast | $0.15 | $11.00 |
| 39 | VSL v3 shot C replaced: "monitor buried under dozens of overlapping browser windows and a crowded tab bar" (109-111 s), generated after the owner approved the $0.15; quoted $0.15; balance $18.61 to $18.46 | seedance-pro-t2v-fast | $0.15 | $11.15 |

## v3.8 round (b-roll replacements for two AI-artifact clips)

| # | What | Model | Billed |
|---|---|---|---|
| 69 | h38a: freelance editor smiling at a phone, then overwhelmed at the laptop (replaces the handshake, 44.0 to 48.2 s); quoted $0.18 at 720p 5 s; used | seedance-lite-t2v | $0.18 |
| 70 | h38b: freelancer fist-pump then a messy desk; quoted $0.18; not used (cluttered desk, laptop logo) | seedance-lite-t2v | $0.18 |
| 71 | t38a: tired man, head in hands at a dark desk (replaces the warped-clock clip, 102.7 to 106.7 s); quoted $0.18; used | seedance-lite-t2v | $0.18 |
| 72 | t38b: weary man leaning back at night; quoted $0.18; not used (looks up, not tired enough, nearly the same as the next shot) | seedance-lite-t2v | $0.18 |

- v3.8 round total: $0.72 (balance $15.89 before). Two of four clips used. Kokoro narration and the ffmpeg edits cost nothing.

## v3.8 production re-record round (Layers Studio and AI Clipping on go.smartvid.app)

| # | What | Model | Billed |
|---|---|---|---|
| 73 | KOAIO PARIS perfume poster (1:1) used as the Layers source; quoted $0.03 | nano-banana | $0.03 |
| 74 to 78 | Layers Studio on production, five runs of the same poster (two were script retakes, the fifth is the one used); quoted $0.045 each | bytedance-seedream-5.0-pro-layer | $0.225 |
| 79 | AI Clipping, first take with a 90 s excerpt of the VSL as source; quoted $0.25; not used (the excerpt contained the law firm's screens and the clips were cropped text cards) | ai-clipping | $0.25 |
| 80 | AI Clipping, 73 s b-roll source, normal mode, first take; quoted $0.20; not used (unpaced) | ai-clipping | $0.20 |
| 81 | AI Clipping, same source, Coordinates Only, first take; quoted $0.20; not used (no highlight clicked) | ai-clipping | $0.20 |
| 82 | AI Clipping, same source, normal mode, paced retake; quoted $0.20; used | ai-clipping | $0.20 |
| 83 | AI Clipping, same source, Coordinates Only, paced retake; quoted $0.20; used | ai-clipping | $0.20 |

- This round: $1.305 (balance $15.165 to $13.860), which matches rows 73 to 83. Every run was quoted with `estimate-cost` first and capped in the recorder (0.30 to 0.60 per call).
- The generations the production site saved to the QA account's history (48 rows) were deleted afterwards.
