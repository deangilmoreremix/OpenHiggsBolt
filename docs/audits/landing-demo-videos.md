# Landing demo video audit (go.smartvid.app)

Report only. No components, data or assets were changed. Scope: the repo's landing components (`components/landing/LandingPage.js` and `SmartVideoShowcase.tsx`), with the live page checked on 2026-12-02.

## Summary

- **No file-level duplicates.** No two videos share a URL, filename, size or ETag, on the live page or in the repo catalogs.
- **The repeats you see are the same clip reused across sections.** 36 clips appear in two sections (table below). In addition, every MiniMax, Seedance 2.5, Seedance 1 and Prompt Feed clip appears again in the "All demos" gallery (123 slots).
- **Logo coverage is poor.** See "Logo frame review" below: about a third of CDN niche clips carry a visible watermark, and so do many Seedance and Prompt Feed clips. The landing components never read the `branding` field.
- **Live and repo differ.** The deployed page currently serves only the 32 personalized reels, 31 studio demos, the tour, hero and before/after (67 videos, all distinct, all HTTP 200). The showcase sections are in the repo but not in that deployed build.
- **Personalized reels (32) are clean.** Their source clips are gated to `branding: none` by `video/personalized-gallery/scripts/fetch-sources.mjs`.
- **Studio demos (31), tour and hero** have never had a logo review.

Logo verdicts come from `src/data/templateVideoLibrary.js` (`mmxLegacy:` for MiniMax, `sd25:` for Seedance 2.5). Seedance 1, Prompt Feed and the 363 CDN niche clips have no verdict. Counts were produced by a one-off script that parses the `src/data/*Demos.ts` files.

## Catalog sizes

| Catalog | Clips |
|---|---|
| mmx | 30 |
| sd25 | 50 |
| sd1 | 14 |
| pf | 29 |
| niche rows (total) | 400 |

## Logo status per section

| Section | Slots | No logo | Has logo | Unreviewed |
|---|---|---|---|---|
| Made with SmartVideo reel | 6 | 1 | 4 | 1 |
| UGC showcase | 4 | 0 | 4 | 0 |
| Interactive studio | 1 | 1 | 0 | 0 |
| Niche: ecommerce | 30 | 0 | 5 | 25 |
| Niche: restaurants-food | 30 | 0 | 2 | 28 |
| Niche: real-estate | 10 | 1 | 0 | 9 |
| Niche: beauty | 30 | 0 | 0 | 30 |
| Niche: wellness-fitness | 30 | 1 | 2 | 27 |
| Niche: education | 30 | 2 | 4 | 24 |
| Niche: technology | 30 | 0 | 1 | 29 |
| Niche: finance | 30 | 0 | 0 | 30 |
| Niche: entertainment-media | 30 | 0 | 0 | 30 |
| Niche: automotive | 30 | 0 | 1 | 29 |
| Niche: travel-hospitality | 30 | 0 | 0 | 30 |
| Niche: sports-outdoors | 30 | 0 | 0 | 30 |
| Niche: general-business | 30 | 0 | 0 | 30 |
| Niche: viral-trending | 30 | 0 | 0 | 30 |
| Gallery: Seedance 2.5 | 50 | 24 | 26 | 0 |
| Reel: Seedance 1 | 14 | 0 | 0 | 14 |
| Gallery: Prompt Feed | 29 | 0 | 0 | 29 |
| Gallery: All demos | 123 | 31 | 47 | 45 |

## Clips shown in more than one section (excluding the "All demos" gallery)

| Clip | Sections | Logo |
|---|---|---|
| luxury-perfume-commercial | Made with SmartVideo reel; Niche: ecommerce | logo |
| luxury-skincare-storyboard-commercial | Made with SmartVideo reel; Niche: ecommerce | logo |
| strawberry-drink-transformation-commercial | Made with SmartVideo reel; Niche: wellness-fitness | none |
| emerald-bio-serum-product-film | Made with SmartVideo reel; Niche: ecommerce | logo |
| black-and-gold-perfume-commercial | Made with SmartVideo reel; Niche: ecommerce | logo |
| ramen-bowl-ugc-taste-test | UGC showcase; Niche: restaurants-food | logo |
| gourmet-burger-ugc-taste-test | UGC showcase; Niche: restaurants-food | logo |
| blackberry-vanilla-soda-ugc-vlog | UGC showcase; Niche: ecommerce | logo |
| 1507-15-second-hyper-realistic-cinematic-luxury-jewelry-commercia | Niche: ecommerce; Gallery: Prompt Feed | unreviewed |
| 1521-luxury-diamond-ring-commercial-storyboard | Niche: ecommerce; Gallery: Prompt Feed | unreviewed |
| 2477-30-second-vertical-ai-ugc-product-commercial-for-premium-cof | Niche: ecommerce; Gallery: Prompt Feed | unreviewed |
| 3304-ultra-realistic-ugc-luxury-fashion-review-of-cap-and-shoes-i | Niche: ecommerce; Gallery: Prompt Feed | unreviewed |
| 2777-pov-river-to-campfire-trout-cooking-sequence-30s-video | Niche: restaurants-food; Gallery: Prompt Feed | unreviewed |
| 3030-surreal-tokyo-dessert-animation | Niche: restaurants-food; Gallery: Prompt Feed | unreviewed |
| 3310-handheld-selfie-vlog-eating-oden-in-hotel-room | Niche: restaurants-food; Gallery: Prompt Feed | unreviewed |
| create-a-30-second-ultra-realistic-documentary-home-video-of-620321 | Niche: real-estate; Gallery: Seedance 2.5 | none |
| 1530-cinematic-vertical-beauty-vlog-for-skincare-product | Niche: beauty; Gallery: Prompt Feed | unreviewed |
| 3275-glow-up-time | Niche: beauty; Gallery: Prompt Feed | unreviewed |
| 2082-tresemm-luxury-haircare-commercial | Niche: beauty; Gallery: Prompt Feed | unreviewed |
| amazonian-warrior-animal-transformation | Niche: wellness-fitness; Gallery: Seedance 2.5 | logo |
| a-30-second-cinematic-parkour-commercial-about-focus-movement-and-513060 | Niche: wellness-fitness; Gallery: Seedance 2.5 | logo |
| 3227-neo-seoul-overdrive-30-second-mecha-transformation | Niche: wellness-fitness; Gallery: Prompt Feed | unreviewed |
| is-an-official-platform-for-it-brings-cinema-gra-031982 | Niche: education; Gallery: Seedance 2.5 | logo |
| tried-fitting-50-cuts-into-30-seconds-with-822773 | Niche: education; Gallery: Seedance 2.5 | logo |
| product-commercial-study-309837 | Niche: education; Gallery: Seedance 2.5 | logo |
| cinematic-story-study-501840 | Niche: education; Gallery: Seedance 2.5 | none |
| another-experiment-with-a-30-second-cinematic-in-256736 | Niche: education; Gallery: Seedance 2.5 | logo |
| product-commercial-study-662980 | Niche: education; Gallery: Seedance 2.5 | none |
| surrealistic-documentary-style | Niche: education; Reel: Seedance 1 | unreviewed |
| hollywood-professional-racing-movie-style | Niche: finance; Reel: Seedance 1 | unreviewed |
| 2904-30-second-ultra-realistic-cinematic-horror-comedy-ad-for-phi | Niche: entertainment-media; Gallery: Prompt Feed | unreviewed |
| faceless-riders-highway-chase | Niche: automotive; Gallery: Seedance 2.5 | logo |
| 3155-young-traveler-hikes-through-lush-mountain-forest-to-hidden- | Niche: travel-hospitality; Gallery: Prompt Feed | unreviewed |
| figure-1-vs-figure-2-martial-arts-tournament | Niche: sports-outdoors; Reel: Seedance 1 | unreviewed |
| muji-brand-promotional-video | Niche: general-business; Reel: Seedance 1 | unreviewed |
| 1523-handheld-16mm-gym-vlog-pov-of-chase-in-an-evening-gym | Niche: viral-trending; Gallery: Prompt Feed | unreviewed |

(36 clips.) Every MiniMax/Seedance/Prompt Feed clip also appears once more in "Gallery: All demos".

## Same title, different clip

- "try it now on": try-it-now-on-088591 (sd25), try-it-now-on-656068 (sd25), try-it-now-on-336575 (sd25)
- "seedance 2.5 in": seedance-2-5-in-451524 (sd25), seedance-2-5-in-696981 (sd25)

## No-logo clips available (verified)

- mmx: 7 of 30
- sd25: 24 of 50

## Other duplicate notes

- Registry only (`templateVideoLibrary.js`): `giant-koi-park-incident`, `luxury-perfume-commercial`, `modern-warfare-fps-gameplay`, `radio-operator-evacuation-bridge` each appear under both `mmx25:` and `mmxLegacy:`; all four are flagged logo.
- Studio cards `caption-studio`/`clipping`, `personalization`/`lipsync` and `social-publishing`/`video` share a destination page but have distinct videos.
- Placeholder files, not on the landing page: 10 byte-identical files in `public/media/personalization-templates/` and 14 nine-byte "Not Found" files in `public/media/seedance-prompts/videos/`.

## Recommended follow-ups (not done)

1. Review logos for Seedance 1 (14), Prompt Feed (29), the 363 CDN niche clips, the 31 studio demos and the hero, then record verdicts in `scripts/template-video-branding.json`. That file and `scripts/generate-template-video-library.mjs` are referenced but missing from the repo, so they need to be recovered first.
2. Filter landing components to `branding: none` and drop "All demos" duplicates (or make it exclude clips already shown above it).
3. Source more no-logo clips: the Made-with reel, UGC and Niche: ecommerce / restaurants-food / beauty rows have almost none verified.
4. Frame-level visual duplicate check across files was not run.

## Visual duplicate check (frame hashing)

Method: 3 frames per clip (10%, 50%, 90%), 64px difference hash, pairs flagged when 2 of 3 frames were within 6 bits. 189 local clips checked: `public/demos` (32), `public/landing` (hero, before/after and 32 personalized reels) and `public/media/{minimax-h3,seedance-25,seedance-1,promptfeed}` (123). Placeholder stubs under 20 KB were skipped.

- **No visual duplicates** among the personalized reels, hero, or any of the 123 MiniMax / Seedance 2.5 / Seedance 1 / Prompt Feed clips.
- **Studio demos look alike but are not duplicates.** 32 pairs matched, all among the `public/demos` studio walkthroughs. They share an identical template: a tilted app-screen intro, the same "Describe what you want" layout, and a "SmartVideo GO" end card. Middle frames differ only by studio name and prompt (e.g. image vs video vs marketing vs vibe-motion). This is probably what reads as duplicates in the Studio Demos section. Fix would be a design change (vary the template or show distinct footage), not removing files.
- The tour video was not compared.
- Not done: logo/watermark frame review of the unreviewed clips (Seedance 1, Prompt Feed, 363 CDN niche clips, studio demos, hero). The studio demos end on the product's own "SmartVideo GO" card.
- The deployed page's files were not downloaded; local files were assumed to match the deployed ones.

## Logo frame review (visual)

Reviewed by eye from extracted frames (5/50/95% per clip, with the final frame for end cards), 2026-12-02. Verdicts: **none** = no third-party mark seen, **logo** = visible watermark, platform badge, broadcast graphic, or brand end card, **unsure** = small or ambiguous mark. Own "SmartVideo GO" branding is not counted. Burned-in subtitles and in-scene signage are not counted. Small marks can still be missed at contact-sheet size, so treat "none" as "none seen", and re-check before relying on it.

### Summary

| Group | Clips | None | Logo | Unsure |
|---|---|---|---|---|
| Seedance 1 | 14 | 9 | 3 | 2 |
| Prompt Feed | 29 | 18 | 8 | 3 |
| CDN niche clips | 363 | 221 | 128 | 14 |
| Hero, before/after, tour | 3 | 3 | 0 | 0 |
| Unlabelled MiniMax | 2 | 0 | 2 | 0 |

Roughly one in three CDN clips carries a visible mark. Watermarks seen: Yapper (most), Pollo.ai, YouArt, 即梦AI / Dreamina, 豆包AI生成, AI生成 badges, Sora, ElevenLabs, Kimi, KIRI Engine, CapCut, Claude end card, bilibili, Renoise.ai, ESPN and other broadcast graphics.

### CDN niche rows

| Row | CDN clips | No logo | Logo | Unsure |
|---|---|---|---|---|
| ecommerce | 21 | 9 | 8 | 4 |
| restaurants-food | 25 | 13 | 11 | 1 |
| real-estate | 9 | 5 | 4 | 0 |
| beauty | 27 | 12 | 15 | 0 |
| wellness-fitness | 26 | 14 | 12 | 0 |
| education | 23 | 16 | 6 | 1 |
| technology | 29 | 20 | 8 | 1 |
| finance | 29 | 24 | 5 | 0 |
| entertainment-media | 29 | 16 | 11 | 2 |
| automotive | 29 | 21 | 8 | 0 |
| travel-hospitality | 29 | 18 | 9 | 2 |
| sports-outdoors | 29 | 12 | 16 | 1 |
| general-business | 29 | 16 | 12 | 1 |
| viral-trending | 29 | 25 | 3 | 1 |

Method for the CDN clips: all 363 were downloaded; a static-corner detector flagged 102 (about 85 of them real marks, the rest false positives on static slides and stills), then the final frame of the other 261 was checked by eye. The detector alone caught only about half of the known-logo Seedance 2.5 clips, which is why the end-frame pass was added. Per-clip CDN verdicts: ids are the clip's position in the URL-sorted list of the 363 `cdn.seedance2prompt.com` URLs in `nicheDemos.generated.ts`; the list is not committed.

### Seedance 1 (local)

- Logo: `figure-1-vs-figure-2-martial-arts-tournament` (AI生成 badge), `nezha-and-ao-bing-ice-fire-clash-space-time-folding` (AI生成 + 即梦AI), `tournament-of-power` (faint "AI generated").
- Unsure (creator brand text in the content): `motion-graphics` ("Vicky Cinema"), `perfume-mg-animation-style` ("VICKY CHEN").
- None: the other 9.

### Prompt Feed (local)

- Logo: `1521` and `2477` (WaveSpeed), `3304` (Pollo.ai), `2984` (MiniMax / Hailuo AI), `2082` (Tresemmé end card), `3052` (KitKat end card), `2904` (Philosophy end card), `2291` (small corner mark).
- Unsure: `1507` (Rivelezione end text), `2777` and `2781` (tiny corner icon).
- None: the other 18.

### Other

- Logo (baked-in third-party branding): MiniMax `1980s-open-source-family-comedy` (MiniMax H3 on shirts and title) and `yellow-sunglasses-in-a-black-studio` (Pollo.ai).
- None: hero, before/after slider (shows a "YOUR BRAND HERE" placeholder), and the tour. The 31 studio demos share the tour template and end on the product's own "SmartVideo GO" card; only 4 were viewed.

### What this means

- Only about 60% of the CDN clips and about 60% of the reviewed local clips are mark-free. Rows with the highest share of marked clips: sports-outdoors (16 of 29), beauty (15 of 27), general-business and wellness-fitness (12 each).
- No landing component filters by `branding`, so these clips currently show with their watermarks.
- Next step (not done): record these verdicts in the branding labels file, then filter or replace marked clips.

## Filter applied (landing page)

Logo and unsure clips are now filtered from the landing page via `src/data/landingBranding.ts`. UGC showcase and the Made-with reel are exempt and show a "Has logo" badge and a "Personalize this clip" button instead (it opens the normal personalization flow; it does not remove the logo). Resulting counts: Seedance 2.5 gallery 50 to 24, Prompt Feed 29 to 18, Seedance 1 14 to 9, MiniMax 30 to 7, All demos 123 to 58, and niche rows (all clips) ecommerce 9, restaurants-food 15, real-estate 6, beauty 14, wellness-fitness 16, education 19, technology 20, finance 25, entertainment-media 16, automotive 21, travel-hospitality 19, sports-outdoors 12, general-business 17, viral-trending 26. Short rows: ecommerce, real-estate and sports-outdoors have the fewest clean clips and are the first to refill with new no-logo clips.

## Cross-section de-duplication

`src/data/landingSections.ts` (`buildLandingSections`) walks the sections in page order (Made-with, UGC, niche rows, Seedance 2.5, Seedance 1, Prompt Feed, All demos) and shows each clip once, in the first section that has it. Clips that are the same footage under different files (11 groups found by frame hashing, listed in `DUPLICATE_GROUPS` in `src/data/landingBranding.ts`) count as one clip. Logo filtering runs first, so a clean copy of a footage group survives.

Counts after both steps: niche rows ecommerce 8, restaurants-food 15, real-estate 6, beauty 14, wellness-fitness 15, education 18, technology 18, finance 25, entertainment-media 16, automotive 20, travel-hospitality 19, sports-outdoors 12, general-business 17, viral-trending 25; Seedance 2.5 21; Seedance 1 6; Prompt Feed 10. "All demos" would hold only 5 leftover clips, so it is hidden (threshold `MIN_ALL_DEMOS` = 6).

## Not done (follow-ups)

- **Unsure clips (19)** are still treated as logo clips (dropped), not re-reviewed at full size. Reviewing them would add back clean ones.
- **Refill thin rows** (ecommerce, real-estate, sports-outdoors; Seedance 1 and Prompt Feed galleries) needs new no-logo clips; generating them costs MuAPI credit and was skipped.
- **Paid before/after for logo removal** (`video-watermark-remover`, `REMOVE_BRANDING_CREDITS` is unset) was not run.
- **Housekeeping:** `package-lock.json` is stale (the repo uses pnpm), and `scripts/generate-template-video-library.mjs` and `scripts/template-video-branding.json` are missing from the repo. Not changed.
