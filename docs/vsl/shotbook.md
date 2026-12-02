# SmartVideo GO VSL — shotbook (draft 1)

Maps each script act to existing footage. All paths are relative to the repo root. Clip lengths are from `ffprobe`. Rule: UI claims are shown with real studio footage; support graphics (title cards, lower-thirds, stat cards) use tokens from `video/studio-demos/src/tokens.ts` (bg `#07090c`, text `#f4f7fa`, cyan `#22d3ee`, violet `#a855f7`, Inter-class font `public/fonts/personalization-sans-latin.woff2`).

| Act | Beat (narration cue) | Source-led or support-led | Visual | On-screen text | Audio |
|---|---|---|---|---|---|
| 1 Hook | "Your next client is a taxidermist..." | Support | Kinetic type cards on dark bg; quick cuts of 5 tool-window silhouettes (designed, no real third-party UIs) | "NEW CLIENT. 5 TOOLS. 3 HOURS." | Hype bed, impact SFX on cuts (`video/studio-demos/public/sfx/`) |
| 1 Hook | "That is SmartVideo GO" | Source | `public/brand/logo-header.mp4`, then `public/landing/hero-converge.mp4` | Logo, "Not mockups. The actual studios." | Whoosh, music lift |
| 2 Problem | Re-explaining the brand in every tool | Support | Animated "drift" card: one logo/colors set degrading across 5 panels | "Every handoff = brand drift" | Low tension bed |
| 2 Problem | Generic AI output | Support | Grid of identical-looking generic frames vs. a branded frame (use `public/landing/personalized/*.jpg` as the branded side) | "Blank prompt = generic output" | Sting |
| 3 Loop | Six-step loop | Support + source | Six-node diagram, each node lights as narrated; cut to `public/demos/personalization.mp4` (50s) for steps 1–3 | "Website → Assets → Edit → Personalize → GO AI Viral → Studios → Publish" | Rising bed |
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
| 6 Studios recap | Stack of studio names | Support | Stack card, one row per studio (names from `FEATURES`), checkmarks animating in; then `public/demos/tour.mp4` excerpt for "every demo is the real studio" | "All 20+ studios" | Rising bed |
| 4B Walkthrough | Keystone Realty (sample business) | Source | `public/landing/personalized/keystone-realty.mp4` + `.jpg`; `public/demos/cinema.mp4`, `public/demos/video.mp4`, `public/demos/audio.mp4` re-cut | "SAMPLE BUSINESS — not a customer" | Calmer, premium bed |
| 7 Close | Objections | Support | Q&A text cards; real clip behind each (`tour.mp4` excerpts for "Are those demos real?") | Questions as headings | |
| 7 Close | CTA | Support | Logo + generic button end card pointing at the landing-page button (no price, no offer text) | "Click the button on this page" | Final hit, music resolve |

## Gaps and risks

- **Video Outreach** (live 2026-12-02, `docs/features/studio/video-outreach.md`) has no clip in `public/demos/`. Not used in this draft; optional new capture later.
- No real customer proof exists. All "client" examples are labeled sample businesses.
- No third-party tool UIs: the "5 tools" bit uses generic designed silhouettes, not other companies' branding.
- `public/demos/*.mp4` were rendered by the product's own pipeline (`video/studio-demos`), so brand tokens match the app. Check audio tracks on these clips before reuse; mute them under the VSL music.
- Total footage available covers about 14 minutes of runtime, so some holds need slow zooms or repeats; confirm pacing at the scene-plan gate.
- Offer and price live on the landing page and are not in the video.
- Voiceover will be OpenMontage's free local voice (Piper); beat timing is re-synced to the generated audio length.
