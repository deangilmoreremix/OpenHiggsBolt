# Port of the remix-new-editor slices (PR 579) to OpenHiggsBolt

Source: `remix-new-editor` branch `claude/integration-slices`. Target: this repository. Each row says what happened on this branch,
checked against the code here first. Nothing was deployed and no live database was changed; migration files are not applied.

| Slice | Result here | Where |
|---|---|---|
| RNNoise noise removal | Ported. Recorder switch off by default; Edit > Audio strength and before/after; finishing pass. wasm is `public/media/models/rnnoise/` (under `media` so it cannot clash with a page slug) | `lib/outreach/rnnoise.js`, `rnnoiseEngine.js`, `lib/recorder/rnnoise.worklet.js`, `rnnoiseStream.js` |
| Recorder and background controls | Ported (frame rate, presenter window, video background, softness, shadow, brightness, position, compare). Built-in backgrounds were already present | `lib/recorder/*`, `components/modals/RecorderModal.jsx` |
| Editing tools | Ported: split, reorder, delete part, join, freeze frame, speed, bass/treble, frame stepping | `lib/outreach/finishFilters.js`, `editTools.js`, `EditorTools.js` |
| Free local voiceovers | Ported on the existing Kokoro engine | `lib/outreach/localVoiceover.js`, `LocalVoicePanel.js` |
| Local writer + facts check | Ported (SmolLM2). Written for transformers 4.3.1; this repo pins 3.8.1 | `lib/outreach/localWriter.js`, `localLlm.js`, `src/lib/localInferenceClient.js`, `src/lib/localModels.js` |
| Campaign tiers, review, approved-only export | Ported | `lib/outreach/campaignReview.js`, `CampaignReviewPanel.js` |
| Engagement report, thumbnail clicks | Ported. Click recording on a public watch page is not, because this repo has no watch page | `EngagementReport.js`, `lib/editor/publish/publishClient.js` |
| Research sync | Not ported: this repo already syncs approvals (`lib/outreach/review/*`, `20261211090000_outreach_reviews.sql`) | n/a |
| Openverse and Wikimedia Commons | Ported (Netlify proxies `openverse.mjs`, `wikimedia.mjs`). Freesound not added: terms | `lib/openMediaApi.js` |
| Interactive layer, multi-step forms | Already present here (`enhance/interactive.js`, `puck/interactiveLayer.jsx`, `enhance/formRules.js`) | n/a |
| Server version history, autosave, QR | Already present here (`landing_page_drafts`, `landing_page_versions`) | n/a |
| Video response requests | Ported: `VideoResponse` Puck component, owner routes, replies panel, `video_reply` scoring, `supabase/functions/video-response` | `puck/videoResponse.jsx`, `server/videoReplies.js` |
| Scheduled publish and expiry | App side already present; ported the `lead-capture` window check and `server/scheduleColumns.js` | `supabase/functions/lead-capture`, `server/` |
| Lead scoring, abandonment, A/B tests | Already present in this repo's own form | n/a |

## Migrations to apply (in order; all idempotent, down SQL in each header)

These objects already exist in the shared Supabase project, so applying them there is a no-op. Apply them before deploying the edge functions.

1. `20261216010000_outreach_engagement_thumbnail_clicks.sql`
2. `20261216090000_landing_page_schedule_expiry.sql`
3. `20261216100000_page_form_funnel_ab_events.sql`
4. `20261216120000_page_video_responses.sql` (needs the private `page-video-responses` bucket, which exists live)

## Not verified

- No real browser, microphone, camera or FFmpeg run; nothing on smartvid.app; no Deno run of the edge functions.
- `vite build` of the studio failed in the sandbox on an unresolved `mediainfo.js` import in `metadataExtractor.js` (not touched by the port).
- `phonemizer` (used by the Kokoro voice) embeds eSpeak NG, GPL-3.0 upstream: confirm before shipping.
- Two tests fail on a clean `main` as well: `serverPublish` "reserved words" (`public/white-label` is not a reserved slug) and `byok-enforcement`.
