# VSL v2.6 / v2.7: narration against screen, every line

Method: all 149 narration lines (transcript with timestamps) were checked against the frame at the middle of each line, then the doubtful ones against frames every 2 seconds. The audio of v2.7 is byte-identical to v2.5/v2.6.

## Matches
- Hook, problem, reveal, recap, doors: generated b-roll or cards that say what the line says (see `broll-brief.md`).
- Personalization walkthrough (steps 1 to 4): the real modal on screen throughout. The "142 templates" line is on screen too: the modal's Video Templates panel reads "142 templates, 10 categories". (An earlier note in this repo said the number had no source; the app UI is the source.)
- Image, Video, Audio, Cinema, Thumbnail, Lip Sync, Motion Control, Body Swap, AI Influencer, VFX, AI Clipping, Layers, Color grade, Edit, SmartDownloader (fetch, queue, transcript, exports), Photo Studio, GO Viral, Workflows results, Recipes, Muapi Studio tab, AI Apps, Video Pages, Social destinations, Video Outreach, SmartWarmupAI: the studio named in the line is on screen.

## Fixed in v2.7 (existing real footage, no spend)
- 29.0 to 33.0 s "this is the real software running on your screen": was a text card, now the real studio menu (Body Swap, VFX tabs).
- 150.3 to 156.0 s "pulls in their logo, colors, photos": was a chrome Apple logo, now the real Find business assets result (logos and photos pulled from the site).
- 161.8 to 165.3 s "new clients in, branded content out": was an unrelated sky-gradient image, now the real branded before/after preview.
- Black gaps while the narration continued (about 1.5 s at 438.7, 1.5 s at 476.9, 1.3 s at 496.0, 4.6 s at 641.3, and three short ones at 618 to 630 s): filled with a held frame of the neighbouring real scene.

## Fixed in v2.8 (one new real run, $0.03; three lines re-voiced)
- 426.6 to 434.0 s "describe a change like a darker cityscape and apply it": was a static finished thumbnail. Now recorded for real in GO AI Studio: nano-banana-edit, the Boss Fight image as the source, prompt "Make the background a darker neon cityscape at night", Generate, and the edited result. Recorder: `docs/vsl/deep-dive/recording/edit.real.js`. (The studio's default edit model, bytedance-seededit-v3, answered "Model not found" and was not charged.)
- 622 to 628 s: "Product Launch Kit" re-voiced as "Product Photoshoot and Video" (the template that is shown).
- 703.8 to 706.3 s: "review everything in one place" re-voiced as "Pick your destinations, then press publish" (the Destinations step is what is shown).
- 758.9 to 764.4 s: "real software with sample results" re-voiced as "real software and real runs"; the card "REAL SOFTWARE. SAMPLE RESULTS." now reads "REAL SOFTWARE. REAL RUNS.". Voice: Kokoro am_michael, same as the rest.
- Correction to the v2.7 list: the AI Apps scene is not late. The Muapi tab is on screen while the narration says "see the estimated price and generate", and AI Apps appears as the narration says "AI apps".

## Fixed in v2.9 (one new b-roll clip, $0.18; a second take, $0.18, not used)
- 88.1 to 92.15 s "generic output, the same glossy look everyone else gets": the kept fantasy-throne clip (a floating throne over lava, pillarboxed with blurred sides) did not read as generic business output. Replaced with a generated glossy, stock-style product ad (a bottle on a pastel gradient with lens flares). Audio unchanged. The "GENERIC" cards before and after it are untouched.
- Open: the generated bottle shows a garbled brand name, which AI video models cannot spell; it is small and moves, but a viewer could notice it.

## Still wrong or weak (not fixed)
- 447 to 454 s "switch to video mode, add new audio and resync": the Lip Sync studio is shown in portrait mode.
- The Layers panel still shows the built-in "Wild Beauty" sample card (about 534 to 541 s); the Video Pages design has template placeholder copy.
- The closing card "SAMPLES SHOW HOW IT WORKS. NO PROMISES." stays; the narration over it says the demos show how the tools work.
- Two 0.3 s black blips remain at 187 s and 416 s (transitions).
- Not in the video at all: Personalize modal Simple and Advanced recast and Smart Speech; SmartDownloader AI tabs (need an OpenAI key in a new session).
- Note on the rig: the local app only starts in webpack mode (Turbopack ignores the `src/` fallback of the `@/*` alias for `@/components/NotificationProvider`) and needed `pnpm install` for the new `leaflet` dependency.
