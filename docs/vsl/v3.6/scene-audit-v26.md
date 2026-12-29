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

## Fixed in v3.0 (silence and navigation pass; no MuAPI spend)
- **Silent stretches:** a silence scan of the whole soundtrack found 8 gaps of 2 s or more in the personalization walkthrough, the longest 23.8 s, where the finished personalized video played with no voice. Six short lines were added in the same Kokoro am_michael voice (236.8 s browsing and filtering demos, 260.8 s quick adjustments and recommended designs, 277.9 s preview, 297 s design library, 311.4 s the finished result, 328.4 to 351.4 s what the result is and how the next one is made). Each line only describes what is on screen. The longest silence left is 2.14 s; the ordinary 1.1 s pauses between lines stay.
- **Wrong studio on screen:** a scan for the Image Studio start page found it flashing during Thumbnail (417 s), Lip Sync (440 s), Motion Control (455 s) and FX Studio (497 s). Each flash now holds the correct studio's own frame.
- **Lip Sync "switch to video mode" (448 to 452 s):** now shows a real recording of the studio switching from Portrait Image to Video mode (`docs/vsl/deep-dive/recording/lipvideo.real.js`, no generation).
- **Black blips:** the two 0.3 s black frames at 187 s and 416.6 s are covered. A leftover "Marketing Studio" lower third (415.6 to 416.4 s, from a cut scene) is hidden under a held Cinema frame.
- Open: the silences at 184 to 186 s and 206 to 208 s (about 2 s each) while the modal and the asset images load; the portrait result appears about 3 s after the narration says "your portrait talks".

## Full pass on v3.0 and fixes in v3.1 (one new b-roll clip, $0.18)
A fresh transcript of the finished v3.0 audio (121 segments) was compared with a frame from every segment, plus the ending in detail. Fixed:
- **Spoken name:** "called Crangler" (188 s) now says "Kreindler" (spelled "Krinedler" for the voice so it comes out KRINE-dler), matching the on-screen "Kreindler & Kreindler LLP".
- **Wrong studio named:** the audio at 417 s literally said "Marketing studio" over the Thumbnail Studio screen (the same recognizer reads a Kokoro "Thumbnail studio" correctly). Re-voiced "Thumbnail studio."
- **Approve and render (291 to 296.6 s):** the narration said "approve it, then render" while the template library was on screen; the real Approve and Create panel (from 305 s) is now shown there.
- **Part 4 card:** "Part four, plan and brand" is spoken at 562.8 s but the card appeared at 597 s. The card now shows at 562.65 s, and Photo Studio holds through the old card window.
- **Closing card:** "SAMPLES SHOW HOW IT WORKS. NO PROMISES." now reads "DEMOS SHOW HOW IT WORKS." to match the narration.
- **Lip Sync:** the portrait result now appears when the narration says "your portrait talks" (about 445 s), then the studio switches to Video mode.
- **Generic b-roll bottle:** regenerated without a label, so there is no garbled brand text.
- **Layers:** the studio's built-in "Seedream Wild Beauty" sample preview card is blurred (535.6 to 544.5 s); the real perfume result stays visible.

## v3.2: new Edit Studio tour and the GO AI Studio name
- **Edit Studio:** the old scene said "a shelf of fourteen one purpose tools" and showed only the first rows. It is replaced by a real tour of the current app (recorded locally, no generation, no spend): the 21 tools, the Image, Video and Audio filter chips, the 72 apps in 7 groups (Enhance and Style, Games and Characters, Ads and Products, Face and Identity, Video Editing, Trending, Professional), and the AI Stylist app page with its style presets. New narration in the same voice, a new lower third ("21 tools and 72 apps"). The scene grew from 10 s to 42 s, so every later time moved by 32.05 s (recap chip 765 s, call to action 852 s, length 880 s).
- **GO AI Studio:** the narration said "the Muapi studio tab". It now says "GO AI Studio", matching the app's menu and page title. The studio's address, `/studio/muapi-studio`, is unchanged on purpose; only the label is "GO AI Studio". The "your own MuAPI key" line stays because MuAPI is the billing provider, not a studio.

## Still wrong or weak (not fixed)
- The Video Pages scene (about 675 to 692 s) shows the studio's own template page copy.
- The Layers sample preview card is blurred, not removed; the studio always shows it.
- The closing card "SAMPLES SHOW HOW IT WORKS. NO PROMISES." stays; the narration over it says the demos show how the tools work.
- Not in the video at all: Personalize modal Simple and Advanced recast and Smart Speech; SmartDownloader AI tabs (need an OpenAI key in a new session).
- Note on the rig: the local app only starts in webpack mode (Turbopack ignores the `src/` fallback of the `@/*` alias for `@/components/NotificationProvider`) and needed `pnpm install` for the new `leaflet` dependency.
