# B-roll shortlist (existing completed clips only)

Source: GO AI Studio history (MuAPI) after OpenMontage `source_media_review` on 193 distinct live videos, then CLIP ranking of each clip against each narration line, then a visual check. No new generations.

| Window | Narration | Now | Clip # | Note |
|---|---|---|---|---|
| 0-5 s | "Stop scrolling" (hook) | NOW: text card | 117 | Business owner (baker) at the counter. New: fills the opening. |
| 8-14 s | "A local business owner needs content" | 109 | 109 | Keep. |
| 17 s | "making all of it from one place, starting from their real website" | NOW: text card "ONE PLACE. NOT A BLANK BOX." | 138 | Optional: laptop browsing. Keep the card if you prefer the words on screen. |
| 44-47 s | "You land a client, great. Now the scramble starts." | NOW: woman at editing monitor | 130 | Handshake. Better match. |
| 47-56 s | "One tool for images, another for video, music, voice..." | NOW: 111 (receipts + laptop) | 125 | Many windows open. |
| 57-64 s | "A dozen tools, a dozen logins, a dozen bills" | NOW: phone and hand | 111 | Receipts and bills on the desk. Better match. |
| 64-67 s | "Tabs everywhere." | NOW: papers | 138 | Laptop with many tabs. |
| 71-74 s | "You export, you upload, you export again." | NOW: windows | 127 | Progress bar. Better match. |
| 78-84 s | "restaurant is family run" / "realtor only works one neighborhood" | 113 then 114 | 113 / 114 | Keep both. |
| 88-94 s | "generic output, the same glossy look" | 131 | 131 | Keep. |
| 97-101 s | "your client can feel it" | 115 | 115 | Keep. |
| 104-108 s | "three clients, five clients, ten" | NOW: laptop with graph | 136 | Stressed at a desk with several screens. |
| 109-114 s | "more late nights, more Sunday night rendering" | NOW: progress bar (127) | 139 | Tired, working late. 127 moves to the export line. |
| 118-121 s | "a bag of tools" | 118 | 118 | Keep. |
| 970-975 s | "a client with a website that needs help" | 123 | 123 | Keep (shop owner with phone, OPEN sign). |

## Clips (history request id prefix, model, prompt)

- #109 `adb4315f` seedance-lite-t2v 5.2s 1280x704: A small shop owner stands behind the counter of a cozy bakery, laptop open next to a phone, looking stressed and pressed for time, warm natural light, handheld 
- #111 `84176d9e` seedance-lite-t2v 5.2s 1280x704: Overhead top-down shot of a messy desk: an open laptop showing dozens of overlapping browser windows, scattered paper receipts and bills piling up, a coffee mug
- #113 `d27e93e2` seedance-lite-t2v 5.2s 1280x704: Inside a busy family-run restaurant kitchen, a mother and son cooking side by side and plating pasta, warm light, handheld, realistic, no text
- #114 `12abe7fe` seedance-lite-t2v 5.2s 1280x704: A real estate agent standing in front of a suburban house holding house keys, smiling at the camera, neighborhood street behind, golden hour, realistic, no text
- #115 `2014a7d8` seedance-lite-t2v 5.2s 1280x704: A business client sits at a cafe table looking at a phone, frowns slightly with a skeptical expression, then sets the phone face down and looks away, realistic,
- #117 `9e36e989` seedance-lite-t2v 5.2s 1280x704: A bakery owner photographs a tray of fresh croissants with her phone for a social media post, then glances worried at the clock on the wall, realistic, warm lig
- #118 `ced1ae9c` seedance-lite-t2v 5.2s 1280x704: Slow motion: a canvas tool bag is tipped over and tools spill out across a workshop floor, then a hand sweeps them away, clean bright background, realistic, no 
- #123 `528ef49c` seedance-lite-t2v 5.2s 1280x704: A shop owner stands at her shop counter looking at a dated, plain website on her phone and frowns thoughtfully, realistic, natural light, no text
- #125 `f042638d` seedance-lite-t2v 5.2s 1280x704: A person drags and drops many files on a laptop screen, windows piling up on top of each other, looks lost and confused, realistic, over-the-shoulder shot, no r
- #127 `c47402bc` seedance-lite-t2v 5.2s 1280x704: Close-up of a laptop screen with a slow progress bar stuck near the end, a person's tired eyes reflecting the light, realistic, night, no readable text
- #130 `331e3d6c` seedance-lite-t2v 5.2s 1280x704: Generic stock-style business promo montage feel: a smiling team in a bright modern office shaking hands, shiny gradient background, sparkles and lens flare, glo
- #131 `77c090db` seedance-lite-t2v 5.2s 1280x704: A generic glossy corporate promo video: a shiny cosmetic bottle with a completely plain blank surface, no label, rotating slowly on a pastel pink and mint gradi
- #136 `790d1af5` seedance-pro-t2v-fast 5.2s 1280x704: Cinematic medium shot, a tired freelance video editor at a cluttered desk at dusk, laptop open, phone buzzing nonstop with glowing client notifications piling u
- #138 `6c1b01ec` seedance-pro-t2v-fast 5.2s 1280x704: Over-the-shoulder shot of a person at a laptop whose screen is crammed with dozens of browser tabs and overlapping windows, scrolling through them frantically, 
- #139 `20c35950` seedance-pro-t2v-fast 5.2s 1280x704: A dark home office at 2 a.m., a desk lit only by a monitor showing a slow progress bar filling, several empty coffee cups, an exhausted editor rubbing their eye

## Limits
- CLIP is a rough ranker. Every choice above was also checked by eye.
- 489 live images were not reviewed.
- Clips are 5 s each, so a window longer than 5 s repeats or cuts to a second clip.
- Portrait or square clips (for example #48) need the blurred side fill used elsewhere.

## Outcome (v3.7)

A duplicate check (image hash of every candidate against one frame per second of v3.6) found that most of the shortlisted clips were already in the video: #117 (at 14 s), #120 (377 s), #125 (71 s), #111 (49 s), #127 (112 s), #131, #109, #113, #114, #115, #118, #123. So only three swaps went in:

| Window | Now | New clip | Why |
|---|---|---|---|
| 0-3.6 s | text card only | #147 person scrolling a phone, words kept on screen, dissolves into the card | "Stop scrolling". Only the first 3.6 s is used: later in the clip a VEO3 logo appears on the phone. |
| 44.0-48.2 s | woman at an editing monitor | #130 handshake | "You land a client, great". |
| 102.7-106.7 s | laptop with a stock chart | #139 tired man at a late-night desk | "three clients, five clients, ten". #136 was tried first and rejected: its face rendered with what looks like a black eye. |

Dropped: 17 s, 47-56 s, 57-64 s, 64-67 s and 71-74 s (the proposed clip is already used elsewhere, or the current shot fits), and 109-114 s (the on-screen "Rendering" bar already matches "Sunday night rendering").

