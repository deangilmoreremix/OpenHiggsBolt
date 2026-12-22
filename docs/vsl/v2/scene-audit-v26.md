# VSL v2.6 / v2.7: narration against screen, every line

Method: all 149 narration lines (transcript with timestamps) were checked against the frame at the middle of each line, then the doubtful ones against frames every 2 seconds. The audio of v2.7 is byte-identical to v2.5/v2.6.

## Matches
- Hook, problem, reveal, recap, doors: generated b-roll or cards that say what the line says (see `broll-brief.md`).
- Personalization walkthrough (steps 1 to 4): the real modal on screen throughout. The "142 templates" line is on screen too: the modal's Video Templates panel reads "142 templates, 10 categories". (An earlier note in this repo said the number had no source; the app UI is the source.)
- Image, Video, Audio, Cinema, Thumbnail, Lip Sync, Motion Control, Body Swap, AI Influencer, VFX, AI Clipping, Layers, Color grade, Edit, SmartDownloader (fetch, queue, transcript, exports), Photo Studio, GO Viral, Workflows results, Recipes, Muapi Studio tab, AI Apps, Video Pages, Social destinations, Video Outreach, SmartWarmupAI: the studio named in the line is on screen.

## Fixed in v2.7 (no new MuAPI spend)
- 29.0 to 33.0 s "this is the real software running on your screen": was a text card, now the real studio menu (Body Swap, VFX tabs).
- 150.3 to 156.0 s "pulls in their logo, colors, photos": was a chrome Apple logo, now the real Find business assets result (logos and photos pulled from the site).
- 161.8 to 165.3 s "new clients in, branded content out": was an unrelated sky-gradient image, now the real branded before/after preview.
- Black gaps while the narration continued (about 1.5 s at 438.7, 1.5 s at 476.9, 1.3 s at 496.0, 4.6 s at 641.3, and three short ones at 618 to 630 s): filled with a held frame of the neighbouring real scene.

## Still wrong or weak (not fixed)
- 427 to 434 s "keep talking to the picture, describe a change like a darker cityscape and apply it": the screen holds the finished gamer thumbnail for 8 s. No edit is shown. Needs a real image edit recorded in the studio (MuAPI edit, about $0.03) or the line cut.
- 622 to 637 s "open a template like Product Launch Kit": the recorded template is Product Photoshoot and Video. The line needs re-voicing.
- 697 to 711 s "review everything in one place, then press publish": the recording stops at Destinations; no review step is shown.
- 659 to 664 s "AI apps, a catalog of 38": the screen still shows the Muapi Studio tab generating for about 5 s before the AI Apps catalog appears.
- 755 to 770 s "what you saw is the real software with sample results": most results are now real MuAPI output; the sentence and the cards "REAL SOFTWARE. SAMPLE RESULTS." / "SAMPLES SHOW HOW IT WORKS" are read aloud, so they stay until the line is re-voiced.
- 447 to 454 s "switch to video mode, add new audio and resync": the Lip Sync studio is shown in portrait mode.
- Layers panel still shows the built-in "Wild Beauty" sample card (about 534 to 541 s); the Video Pages design has template placeholder copy.
- Two 0.3 s black blips remain at 187 s and 416 s (transitions).
- Not in the video at all: Personalize modal Simple and Advanced recast and Smart Speech; SmartDownloader AI tabs (need an OpenAI key in a new session).
