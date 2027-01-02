# VSL v3.8: what the full watch-through found, and what v3.8 fixes

Three reviewers each watched one video start to finish through OpenMontage's tools (frame sampler every 2 s, scene detector, transcriber, narration beside every contact sheet): main's 12:44 video, v3.6 and v3.7. v3.6 and v3.7 are the same video except three b-roll clips, so their findings overlap. The reports are the reviewers' own reading of frames every 2 s, so every item below was re-checked against full-size frames before anything was changed.

## Fixed in v3.8 (`public/vsl/smartvideo-go-vsl-v3.8.mp4`)

| Finding | What v3.8 does |
|---|---|
| Account balance and credit amounts visible: `$1000` header pill (12:22 to 12:33, 13:09 to 13:29, 14:08 to 14:29), `BALANCE $25.124` row (8:37 to 8:44), `BALANCE $19.21` row (11:19 to 11:33), `$18.42` label (14:17 to 14:30), a half-blurred `$1…` (7:57 to 8:06) | Blurred in every window. After the encode I scanned the whole file for the clear pill and row (three header layouts, two row layouts): 0 frames still match, against 165, 25 and 46 in v3.7. |
| Pure white frame at 9:07, white page-load flashes at 2:57 to 2:58 (1.2 s), 8:10 and 8:48 | Each flash is held on the first real frame after it. |
| `&amp;` shown on screen at 2:30 and 3:30 ("Slip &amp; Fall") | Covered and drawn as "&". |
| Audio stops mid-sentence ("Click the", 16:24) | Only "Click the button on this page." is re-voiced (Kokoro, same voice), the end card holds 1.4 s longer. Audio outside the two re-voiced lines (6:27 and 16:24) is unchanged from v3.7. |
| "A different business, a different logo, different footage" (6:27 to 6:31) over the same Kreindler plane clip as 6:02 to 6:12 | Re-voiced (same Kokoro voice) as "Each one gets its own logo, its own pictures and its own details." The picture no longer contradicts the line. A real second-business recording was tried first (smartvid.app as the site, production, QA account) and dropped: the scan found 1 logo and 1 photo (Quick) or screenshots of the app with red error text (Deep), and the page text said "60 studios". |
| AAC peak reached +0.1 dBFS at 163 s (the loudest point in the file, inherited from v3.6 and v3.7) | 3 dB dip over 0.3 s. Sample peak now -1.3 dBFS, true peak -1.0 dBFS; loudness unchanged at -17.3 LUFS. |
| No caption track on the go.smartvid.app player | English captions (331 cues from OpenMontage `subtitle_gen`, `smartvideo-go-vsl-v3.8.vtt`) load in the player's captions menu, off by default. Generated from this exact audio, product names corrected by hand, not proofread line by line. |
| Cinema Studio never showed the astronaut result (7:35 to 7:37): the scene jumped from the prompt to the camera picker | A real Cinema result from the run made for this video (astronaut in a neon rainy street, with the studio's own "Generation complete" toast) is shown from 7:35.6 to 7:37.4. Balance pill covered. |
| Lip Sync showed only a still portrait (8:16 to 8:19) under "your portrait talks" | The real `sync-lipsync` result from the account's history, playing with its controls, replaces it for 2.8 s. It is shown in the GO AI Studio gallery, not the Lip Sync Studio page. Balance label covered. |
| Lower third "142 TEMPLATES" at 5:33, then "151 TEMPLATES" two seconds later (two recordings from different app builds) | Reads "140+ TEMPLATES" until the 151 footage starts, which is true for both. The 142 chip inside the first recording remains. |
| "Smartwarmupai" lower third (14:18 to 14:29) | Re-drawn as "SmartWarmupAI". |
| Passenger Injury Lawyers output (6:00 to 6:39) shows the firm's real phone number 800.331.2782 and Emirates livery on the A380 clip; end card (6:40 to 6:42) shows 8559997970, the firm's web address and handle | Phone number, livery lettering and the whole end-card contact block are blurred. The firm's name and the words "Free Consultation" stay. |
| AI Influencer result arrives (8:58 to 9:00): a 0.24 s flash of a "Loken's Bakery" history thumbnail before the woman's portrait | The flash frames are held on the portrait result, so the scene goes straight from the character builder to the generated portrait (real `nano-banana-pro` run). |
| Full Body Recast source player (4:10 to 4:27) showed a black frame | Re-recorded in a browser build that plays the demo clip; the source player now shows the real footage playing. The Live Preview panel to its right still shows a dark frame. |
| Personalize Step 3 (4:37 to 4:50) under "their logo, their pictures, their details dropped right in" showed Logo "Add an image" and Headline "Nothing to show" | Re-recorded with a business name, a logo and a product photo uploaded in Advanced Editing and the headline and tagline typed in: the screen now shows "Your pictures in the video" with both pictures in the video and the details filled in. The fictional business is "Koaio Paris"; the logo is a simple one drawn for this recording and the photo is a repo example. No website scan, no credits. |
| Video Pages scene (13:34 to 13:51) showed template copy, recorded in the local app with a sample clip, and ended on two seconds of AI Clipping footage (13:49 to 13:51) | Re-recorded on production with the QA account in desktop Chrome: a real generated clip pasted by link, a design clicked, the page opens with that clip in it, a headline edited ("Meet your new spokesperson"), "Save as my page", then the "Page saved" dialog with the draft link and the Publish and copy link button (zoomed in). The stray AI Clipping frames are gone. The page was a draft only: nothing was published, and both drafts made while recording were deleted from the QA account afterwards. The link on screen no longer works. The other sections of the page are still the design's own sample copy. |
| Handshake b-roll at 0:44: merged hands, sparkle overlay | Replaced by a new MuAPI clip (freelance editor smiles at a phone, then looks overwhelmed). |
| Late-night b-roll at 1:42: warped wall clock, garbled monitor text, floating lamp glare | Replaced by a new MuAPI clip (tired man, head in hands, dark plain wall). |

New MuAPI spend: $0.72 for four 5 s clips, two used (rows 69 to 72 of `spend.md`).

## Not fixed: needs a new recording or a decision from the owner

- **Template count:** the lower third is neutral ("140+") until the 151 footage, but the chip inside the earlier recording still says 142 and the modal's "Browse all 137 designs" button is a different count. The live number has not been read from production in this pass.
- **Real firm on screen:** the firm's name, the website address typed into the form and small form-field text are still visible; phone numbers, livery and the end-card contact block are now blurred in the output video only. A fully fictional demo needs a public site to read and a re-recording.
- **Dead or weak scenes:** Full Body Recast Live Preview panel still dark (4:10 to 4:27); BOSS FIGHT thumbnail used three times; the same body-swap result at 4:28 and 8:44; AI Clipping source is the "FREE. RIGHT NOW." slate; about 90 s of text-only cards; Layers sample card; sample data in Video Outreach and SmartWarmupAI.
- **Third-party names and logos on screen:** Windows 11 wallpaper with Edge and Chrome, Apple logo on a laptop, "FREE OPUS CLIP ALTERNATIVE" card, Blender open-movie titles and a YouTube link in the downloader, YouTube and social logos in publishing, "Zack D Studio" tab. Owner's call.
- **"YOUR OWN MUAPI KEY" card (15:00 to 15:10):** says MuAPI. The reviewers saw "MuAPI Studio" and "Media Hub" nowhere in v3.6 or v3.7; main's video does use them (below).

## Main's own 12:44 video (`public/vsl/smartvideo-go-vsl.mp4`, another session's build)

Not touched; it has no editable source in this session. Its reviewer found 27 items (6 must fix): narration "Moo API Studio" (9:33) and "Moo API key" (11:19) with a "Muapi Studio" title at 11:28, balances up to `$1000`, the Kreindler contact details, Thumbnail Studio shown under "Marketing studio", and a bruise-like AI artifact in the 1:42 b-roll. The full list is in the scratchpad report and is not in the repo.

## OpenMontage review of v3.8
`docs/vsl/v2/openmontage-final-review-v38.json` (valid `final_review` artifact). Status is still **revise**, for one reason: the open screen-content items above. The render runtime was ffmpeg where the approved brief said Remotion; the owner approved ffmpeg and the `render_runtime_selection` decision is logged (`docs/vsl/v2/openmontage/decision_log.json`). Probe, frames, audio, captions and b-roll checks pass. The pipeline artifacts (`edit_decisions`, `decision_log`, `render_report`, `publish_log`) are in `docs/vsl/v2/openmontage/`; the publish stage is held at its human-approval gate.

## How v3.8 was checked
- Silences of 1.5 s or more: 0. Black frames: 0. Length 986.4 s, 45.5 MB.
- Frames checked at every changed window; the balance fix was also re-scanned over the full file. Third rebuild: untouched windows measure 50 to 58 dB PSNR against the previous v3.8, the audio stream is byte-identical, silences of 1.5 s or more: 0, black frames: 0, true peak -1.0 dBFS.
- Not done: a fresh full watch of v3.8 by the reviewers, listening at the cut joins, testing the chapter chips in a browser.
