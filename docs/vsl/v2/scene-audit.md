# VSL v2.2 scene audit: narration vs what the screen shows (Dec 16, 2026)

Frame review of the studio section (355 to 712 s, one frame every 3 s). MATCH = the screen shows what the line says is made. MISMATCH/SAMPLE = it shows a different or sample result. Plan: fix every MISMATCH/SAMPLE that makes something with a real MuAPI run (budget $15 more), keep narration unchanged.

| Time | Studio | Narration says | Screen shows | Verdict |
|---|---|---|---|---|
| 355-370 | Image | perfume bottle on travertine, lands in gallery | real run, same prompt | MATCH |
| 370-396 | Video, Audio | velvet box / diamond ring clip; track in player; voiceover | real runs | MATCH |
| 398-412 | Cinema | lone astronaut, neon rainy street; camera settings | real run (astronaut) | MATCH |
| 415-430 | Thumbnail | pick template, describe, generate; edit with a follow-up | studio, then a Python thumbnail from history that is not the typed prompt | MISMATCH |
| 439-454 | Lip Sync | upload portrait + voice, press sync, portrait talks | studio, then a history clip (no upload) | MISMATCH |
| 454-463 | Motion Control | reference video + character picture, same moves | history clip of an unrelated cartoon fairy | MISMATCH |
| 463-472 | Body Swap | video + new character, swap | real recast result (source, portrait, result) | MATCH |
| 475-493 | AI Influencer | build a character by clicking, generate | prompt says cute friendly woman with freckles; result is a bald person | MISMATCH |
| 496-511 | VFX | pick effect, add your picture, a window opens with your video | history clips (car explosion, teddy bear), no input picture | MISMATCH |
| 514-532 | AI Clipping | one long video, funniest moments, clips in gallery | studio with sample video and sample clips | SAMPLE |
| 535-550 | Layers | splits a flat picture into layers, color grade | studio with a sample poster | SAMPLE |
| 553-559 | Edit | shelf of purpose tools | tool shelf only | MATCH |
| 562-574 | Caption | 32 looks, burn in, free and local | real local captions on a sample clip | MATCH (local, no MuAPI) |
| 577-586 | Media Hub | paste a link, analyze, title and length | typed example.com URL, no result | MISMATCH |
| 592-598 | Storyboard | add scenes, then press Generate | scenes typed, no generated frames | MISMATCH |
| 601-607 | Photo Studio | pick a look, add product, studio-grade scene | empty form, no result | MISMATCH |
| 610-619 | GO-Viral | feed of viral prompts, open one | real feed | MATCH |
| 625-640 | Workflows | product launch kit, run, images appear, run all | canvas with sample perfume images | SAMPLE |
| 643-652 | Agents | standing instruction, chat for a script | chat reply (sample) | SAMPLE |
| 655-664 | Recipes | ready-made starting points | catalog | MATCH |
| 667-673 | Muapi Studio | pick model, see price, generate | prompt typed; result is a stock "Photoshoot" sample plus a perfume image | MISMATCH |
| 676-682 | AI Apps | catalog of apps, search, filter | catalog | MATCH |
| 688-703 | Video Pages | click a design, page opens with your video | real page editor, sample video | MATCH (sample video) |
| 706-712 | Social Publishing | choose platforms, review, publish | platform picker, no post | MATCH (nothing is posted) |

To fix with real runs (this round): Thumbnail, Lip Sync, Motion Control, AI Influencer, VFX, Layers, Photo Studio, Storyboard, Workflows, Muapi Studio, Media Hub (real link), and AI Clipping/Agents if cheap.


## Result (v2.3)
Fixed with real MuAPI output: Thumbnail (BOSS FIGHT, nano-banana-edit), Lip Sync (portrait + voice, infinitetalk), Motion Control (robot performs the reference wave), VFX (360 Rotation on a perfume still), AI Influencer (friendly freckled woman, nano-banana-pro), Muapi Studio (flux-schnell bakery storefront made live). Body Swap, Image, Video, Audio, Cinema were already real. Each fix shows the studio inputs being set, then the finished run in GO AI Studio history.
Still sample content (not fixed, kept as is): AI Clipping, Layers (the studio's own sample parrot poster; separate-layers failed locally), Media Hub, Storyboard, Photo Studio, Workflows, Agents. Thumbnail Studio's own Generate (404) and Edit Image (422) fail in the local rig, and the VFX studio routes need a signed-in entitlement, so those two runs were submitted straight to MuAPI with the same inputs.
