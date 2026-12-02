# Landing demo video audit (go.smartvid.app)

Report only. No components, data or assets were changed. Scope: the repo's landing components (`components/landing/LandingPage.js` and `SmartVideoShowcase.tsx`), with the live page checked on 2026-12-02.

## Summary

- **No file-level duplicates.** No two videos share a URL, filename, size or ETag, on the live page or in the repo catalogs.
- **The repeats you see are the same clip reused across sections.** 36 clips appear in two sections (table below). In addition, every MiniMax, Seedance 2.5, Seedance 1 and Prompt Feed clip appears again in the "All demos" gallery (123 slots).
- **Logo coverage is poor.** The landing components never read the `branding` field. Only 31 of the 123 library clips are verified no-logo, 47 are flagged as having a logo, and 45 plus all 363 CDN niche clips have never been reviewed.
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
