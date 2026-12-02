# SmartVideo GO VSL — shotbook (draft 1)

Maps each script act to existing footage. All paths are relative to the repo root. Clip lengths are from `ffprobe`. Rule: UI claims are shown with real studio footage; support graphics (title cards, lower-thirds, stat cards) use tokens from `video/studio-demos/src/tokens.ts` (bg `#07090c`, text `#f4f7fa`, cyan `#22d3ee`, violet `#a855f7`, Inter-class font `public/fonts/personalization-sans-latin.woff2`).

| Act | Beat (narration cue) | Source-led or support-led | Visual | On-screen text | Audio |
|---|---|---|---|---|---|
| 1 Hook | "Stop scrolling... replaces six tools" | Support | Hard-cut kinetic type; fast montage of studio clips from `public/demos/` (image, video, motion-director, social-publishing) as a teaser | "6 TOOLS. 1 PLACE." | Hype bed, impact SFX on cuts (`video/studio-demos/public/sfx/`) |
| 1 Hook | "At the end, I'll show you how to get it, for good" | Source | `public/brand/logo-header.mp4`, then `public/landing/hero-converge.mp4` | Logo, "Not mockups. The actual studios." | Whoosh, music lift |
| 2 Problem | Re-explaining the brand in every tool | Support | Animated "drift" card: one logo/colors set degrading across 5 panels | "Every handoff = brand drift" | Low tension bed |
| 2 Problem | Generic AI output | Support | Grid of identical-looking generic frames vs. a branded frame (use `public/landing/personalized/*.jpg` as the branded side) | "Blank prompt = generic output" | Sting |
| 3 Reveal | Six-step loop | Support + source | Six-node diagram, each node lights as narrated; cut to `public/demos/personalization.mp4` (50s) for steps 1–3 | "Website → Assets → Edit → Personalize → GO AI Viral → Studios → Publish" | Rising bed |
| 4 Studios | Image Studio | Source | `public/demos/image.mp4` (28s) | "74+ models · 14 refs · Inpainting" | Whoosh between studios |
| 4 Studios | Video Studio | Source | `public/demos/video.mp4` (29s) | "230+ models · Motion control" | |
| 4 Studios | Audio Studio | Source | `public/demos/audio.mp4` (33s) | "Suno · Minimax · ElevenLabs · MMAudio" | |
| 4 Studios | Lip Sync | Source | `public/demos/lipsync.mp4` (29s) | "14 models" | |
| 4 Studios | Cinema Studio | Source | `public/demos/cinema.mp4` (28s) | "Bodies · lenses · apertures" | |
| 4 Studios | Storyboard | Source | `public/demos/storyboard.mp4` (42s) | "Scenes · characters · camera control" | |
| 4 Studios | Marketing Studio | Source | `public/demos/marketing.mp4` (31s) | "Avatars · templates · product images" | |
| 4 Studios | AI Clipping | Source | `public/demos/clipping.mp4` (22s) | "Highlights + timing markers" | |
| 4 Studios | Vibe Motion | Source | `public/demos/vibe-motion.mp4` (28s) | "Kinetic type · charts · logo reveals" | |
| 4 Studios | Motion Director | Source | `public/demos/motion-director.mp4` (46s) | "150 shot recipes · MP4 export" | Strongest beat: music peak |
| 4 Studios | Workflow Studio | Source | `public/demos/workflows.mp4` (41s) | "Build once. Run per client." | |
| 4 Studios | Agents / Design Agent | Source | `public/demos/agents.mp4` (40s), `public/demos/design-agent.mp4` (33s) | "33 templates" | |
| 4 Studios | Thumbnail Studio | Source | `public/demos/thumbnail-studio.mp4` (33s) | "CTR engine · presets · gallery" | |
| 4 Studios | AI Influencer | Source | `public/demos/ai-influencer.mp4` (27s) | "Consistent characters" | |
| 4 Studios | VFX / Body Swap | Source | `public/demos/vfx-studio.mp4` (32s), `public/demos/recast.mp4` (30s) | "Levitate · 360 Orbit · Recast" | |
| 4B Walkthrough | Early Bird Coffee (sample business) | Source | `public/landing/personalized/early-bird-coffee.mp4` + `.jpg`; `public/demos/personalization.mp4`; `public/demos/go-ai-viral.mp4` (40s); `public/demos/caption-studio.mp4` (49s) | "SAMPLE BUSINESS — not a customer" (persistent lower-third) | Steady build |
| 5 Personalize + publish | Branded render, captions, pages, publishing | Source | `public/landing/before-after-personalize.mp4`; `public/demos/video-pages.mp4` (50s); `public/demos/social-publishing.mp4` (49s) | "8 platforms" with platform names | |
| 5 Personalize + publish | "Send them a video with their name on it" | Source | 6–8 quick cuts from `public/landing/personalized/` (keystone-realty, brightsmile-dental, bloom-room-florist, etc.) | "SAMPLE BUSINESSES" | Beat-synced cuts |
| 4B Walkthrough | Keystone Realty (sample business) | Source | `public/landing/personalized/keystone-realty.mp4` + `.jpg`; `public/demos/cinema.mp4`, `public/demos/video.mp4`, `public/demos/audio.mp4` re-cut | "SAMPLE BUSINESS — not a customer" | Calmer, premium bed |
| 6 Offer | "So what do you actually get? Everything." | Support + source | Stack card, one row per studio (names from `FEATURES`) slamming in on beat, with 1s clip flashes from `public/demos/<studio>.mp4` behind each row; ends on the full list | "EVERYTHING. NOT A TRIAL." | Rising bed, hit per row |
| 6 Offer | "One plan... lifetime... pay once" | Support | Single Pro card: "Pro · Lifetime", checkmarks | `PRICING` in `landingData.js` | Music drops to near-silence |
| 6 Offer | `[PRICE]` $299 | Support | Price reveal card (can be cut or swapped for "see the price on this page") | "$299 · one time" | Big impact SFX, music returns |
| 6 Offer | The math | Support | Blank two-column card: "What you pay monthly now × 12" vs "$299 once"; no invented competitor prices | | Tick SFX |
| 7 Objections | Q&A | Support | Text cards; `public/demos/tour.mp4` excerpt behind "Are those demos real?" | Questions as headings | |
| 7b Why now | "I'll get to it next month" | Support | Calendar-flip motion graphic; cut to `public/demos/social-publishing.mp4` and `public/landing/before-after-personalize.mp4` | "Every week you wait..." | Tension bed |
| 8 Close | "Door number one / door number two" then CTA | Support | Split-screen: cluttered tool collage vs. one clean studio shot (`public/demos/tour.mp4`); end card: logo + button graphic pointing at the landing-page button | "Click the button on this page" | Final hit, music resolve |

## Gaps and risks

- **Video Outreach** (live 2026-12-02, `docs/features/studio/video-outreach.md`) has no clip in `public/demos/`. Not used in this draft; optional new capture later.
- No real customer proof exists. All "client" examples are labeled sample businesses.
- No third-party tool UIs: the "5 tools" bit uses generic designed silhouettes, not other companies' branding.
- `public/demos/*.mp4` were rendered by the product's own pipeline (`video/studio-demos`), so brand tokens match the app. Check audio tracks on these clips before reuse; mute them under the VSL music.
- Total footage available covers about 14 minutes of runtime, so some holds need slow zooms or repeats; confirm pacing at the scene-plan gate.
- The offer is sold in the video (Act 6). The `[PRICE]` beat is tagged so it can be cut if the landing page carries the price.
- Voiceover will be OpenMontage's free local voice (Piper); beat timing is re-synced to the generated audio length.
