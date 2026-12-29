# VSL numeric claims check against live production

Checked 2026-12-27 on https://go.smartvid.app, signed in as the QA test account. Read-only: nothing generated, no Run/Generate clicked, no email sent.

| Claim | Narrated | Live value | Verdict | Where I looked | Date |
|---|---|---|---|---|---|
| Camera bodies (Cinema Studio) | 6 | 6 (Modular 8K Digital, Full-Frame Cine Digital, Grand Format 70mm Film, Studio Digital S35, Classic 16mm Film, Premium Large Format Digital) | MATCH | /studio/cinema, camera settings popover | 2026-12-27 |
| Lenses (Cinema Studio) | 11 | 11 | MATCH | same popover, Lens list | 2026-12-27 |
| Lip-sync models | 16, 10 image-based | 16 total: 10 in Portrait Image mode, 6 in Video mode (Edit Studio card also says "Lip Sync, 16 MODELS") | MATCH | /studio/lipsync, model dropdown in both modes | 2026-12-27 |
| AI Influencer option groups | 20 | 20 (Face 10, Body 7, Style 3) | MATCH | /studio/ai-influencer, Face/Body/Style tabs | 2026-12-27 |
| VFX AI effects | 64 | 64 | MATCH | /studio/vfx-studio, tab "AI Effects 64" | 2026-12-27 |
| VFX camera moves | 47 | 47 (tab is labelled "Motion Controls 47") | MATCH | same | 2026-12-27 |
| VFX screen effects | 9 | 9 (tab "VFX 9") | MATCH | same | 2026-12-27 |
| Edit Studio tools | "14 purpose tools" | Not 14 anywhere. "All" shows 93 cards: 21 model-based tools (AI Image Generator ... Add Watermark), then app/style cards. Filters: Image 40, Video 52, Audio 1 | UNDERSTATES (no 14-card view exists; closest figure is 21 tools, or 93 cards) | /studio/edit | 2026-12-27 |
| AI Apps catalog | 38 | "Showing 39 of 39 applications" | UNDERSTATES (by 1) | /studio/apps | 2026-12-27 |
| Social platforms | 8 | 8: YouTube, Instagram, TikTok, Facebook, LinkedIn, Pinterest, Threads, X | MATCH (from the live production JS bundle's platform list, not the modal UI, see note) | live bundle loaded by /studio | 2026-12-27 |
| Studios | "30+" | 32 in the studio nav (Plan 4, Images 3, Video & Audio 11, Finish 10, Automate 4) | MATCH | /studio nav | 2026-12-27 |
| Templates | "over 140" | 151 | MATCH (understated but true) | not re-read today: carried from the 2026-12-26 reading in docs/vsl/v3/README.md (Personalize step 4, Browse all) | 2026-12-26 |

Notes
- Social publishing: the publish modal only opens on a finished asset, and the QA account has none, so I could not open it without generating. The 8 platforms are read from the deployed bundle (same list as `PLATFORM_ORDER` in `src/shared/api/socialPayloads.ts`). Treat as verified in code, not by eye.
- Templates: not re-opened today (needs the personalization flow).
- Narration says "motion control" within the lip sync sentence only loosely; the 16 figure is the Lip Sync studio's two modes, not Motion Control (Edit Studio lists Motion Controls as 8 models).

## Narration that is now false or understated

1. "AI apps. A catalog of 38 ready made apps." (about 582 s). Live shows 39. Understated by one; say "39" or "nearly 40".
2. "Edit studio. A shelf of 14 purpose tools." (about 479 s; the transcript text reads "14-1"). No 14 appears live: 93 cards, 21 model-based tools. Suggest "a shelf of over 20 purpose tools" (or "dozens of one-click tools").

Nothing narrated overstates a live value.
