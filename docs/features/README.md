# Feature Registry

One page per feature, kept in the same PR that ships it. Copy `_TEMPLATE.md` into `docs/features/<area>/<feature>.md`,
fill it in, then run `node scripts/build-feature-index.mjs` to refresh this table.
Use `--check` in CI or before committing to catch bad status values and dead code paths.
`added` is the date of the first commit that added the page's main file (a guide, not a release date). `TBD` marks anything not yet verified.

<!-- generated: do not edit below this line -->

| Feature | Area | Status | Where in app | Added | Details |
|---|---|---|---|---|---|
| Academy | academy-reseller | live | /academy | 2026-08-14 | [page](academy-reseller/academy.md) |
| Reseller Academy | academy-reseller | live | /academy/reseller (apps at /academy/reseller/apps/<id>, launch at /academy/reseller/launch) | 2026-10-11 | [page](academy-reseller/reseller-academy.md) |
| Reseller Deployment Center | academy-reseller | live | /reseller/deployment | 2026-10-11 | [page](academy-reseller/reseller-deployment.md) |
| CutAI | apps | beta | apps/cutai | 2026-06-24 | [page](apps/cutai-app.md) |
| Studio Package | apps | live | packages/studio | 2026-06-08 | [page](apps/studio-package.md) |
| Workflow Builder package | apps | live | packages/workflow-builder (shown in /studio/workflows) | 2026-11-05 | [page](apps/workflow-builder.md) |
| Asset Editor | brand-studio | live | /asset/[id]/edit | 2026-10-09 | [page](brand-studio/asset-editor.md) |
| Brand DNA | brand-studio | live | /brand/[id] | 2026-10-09 | [page](brand-studio/brand-dna.md) |
| Brand Studio | brand-studio | live | /brand-studio | 2026-10-09 | [page](brand-studio/brand-studio-home.md) |
| Campaign | brand-studio | live | /campaign/[id] | 2026-10-09 | [page](brand-studio/campaign-detail.md) |
| New Campaign | brand-studio | live | /brand/[id]/campaigns/new | 2026-10-09 | [page](brand-studio/campaign-create.md) |
| Photo Studio | brand-studio | live | /photo-studio | 2026-10-09 | [page](brand-studio/photo-studio.md) |
| Asset Finder Background Removal | personalization | live | Personalization modal > discovered assets | 2026-11-12 | [page](personalization/asset-finder-bg-removal.md) |
| Business Finder | personalization | live | Personalization modal > Find business | 2026-10-13 | [page](personalization/business-finder.md) |
| Export All Shapes and Outreach Draft | personalization | live | Personalization modal > Preview/Export | 2026-11-15 | [page](personalization/all-shapes-export.md) |
| Finder Insights | personalization | live | Personalization modal > Find business | 2026-11-15 | [page](personalization/finder-insights.md) |
| Finder Profile Enrichment | personalization | live | Personalization modal > selected business / client profile | 2026-11-14 | [page](personalization/finder-profile-enrichment.md) |
| Found Data in the Video | personalization | live | Personalization modal > Personalize / Preview | 2026-11-15 | [page](personalization/found-data-to-video.md) |
| Free Demo (Find My Brand) | personalization | live | /demo | 2026-10-13 | [page](personalization/find-my-brand-demo.md) |
| Personalization Image Editor | personalization | live | Personalization modal > image editing | 2026-09-21 | [page](personalization/personalization-image-editor.md) |
| Personalization Modal | personalization | live | Personalize action in studios; /personalization-demo; /demo/[slug] | 2026-09-02 | [page](personalization/personalization-modal.md) |
| Personalization Projects (Resume) | personalization | live | Personalization modal > resume banner | 2026-10-28 | [page](personalization/personalization-projects.md) |
| Access and Entitlements | platform | live | Gates studios, API routes and upgrade prompts | 2026-09-03 | [page](platform/access-entitlements.md) |
| Account | platform | live | /account | 2026-07-11 | [page](platform/account-page.md) |
| API Rate Limiting | platform | live | API routes | 2026-08-11 | [page](platform/rate-limit.md) |
| Asset Library | platform | live | Asset library button in studios | 2026-11-06 | [page](platform/asset-library.md) |
| Bring Your Own API Keys | platform | live | First-login key popup; Settings | 2026-06-08 | [page](platform/api-keys.md) |
| Clerk Sign-in and User Sync | platform | live | /sign-in, /sign-up, Clerk webhook | 2026-07-09 | [page](platform/clerk-user-sync.md) |
| Enhance with AI | platform | live | Result area of image and video studios | 2026-08-13 | [page](platform/ai-assistant.md) |
| Help Assistant (Ask SmartVideo) | platform | live | Floating help in studios and Brand Studio | 2026-11-11 | [page](platform/help-assistant.md) |
| Landing Page | platform | live | / | 2026-06-08 | [page](platform/landing-page.md) |
| Model Registries and Parameter Controls | platform | live | Model pickers in Image and Video studios | 2026-09-10 | [page](platform/model-registries.md) |
| MuAPI Client and Upload Proxy | platform | live | Used by every generation studio | 2026-06-21 | [page](platform/muapi-client.md) |
| Stripe Checkout and Purchase Webhooks | platform | live | Checkout from the Apps studio and reseller pages | 2026-09-03 | [page](platform/stripe-billing.md) |
| Agents | studio | live | /studio/agents (agent pages at /agents/<id>) | 2026-06-07 | [page](studio/agents.md) |
| AI Clipping | studio | live | /studio/clipping | 2026-06-08 | [page](studio/clipping.md) |
| AI Influencer Studio | studio | live | /studio/ai-influencer | 2026-07-09 | [page](studio/ai-influencer.md) |
| Audio Studio | studio | live | /studio/audio (alias slug music-studio) | 2026-06-08 | [page](studio/audio.md) |
| Body Swap (Recast) | studio | live | /studio/recast | 2026-07-06 | [page](studio/recast.md) |
| Cinema Studio | studio | live | /studio/cinema | 2026-06-08 | [page](studio/cinema.md) |
| Design Agent AI | studio | live | /studio/design-agent | 2026-06-20 | [page](studio/design-agent.md) |
| Edit Studio | studio | live | /studio/edit | 2026-11-03 | [page](studio/edit.md) |
| GO-Viral | studio | live | /studio/go-ai-viral (/go-ai-viral redirects here) | 2026-08-20 | [page](studio/go-ai-viral.md) |
| Image Studio | studio | live | /studio/image | 2026-06-08 | [page](studio/image.md) |
| Layers Studio | studio | live | /studio/layers | 2026-09-02 | [page](studio/layers.md) |
| Lip Sync | studio | live | /studio/lipsync | 2026-06-08 | [page](studio/lipsync.md) |
| Marketing Studio | studio | live | /studio/marketing | 2026-06-08 | [page](studio/marketing.md) |
| Motion Control | studio | live | /studio/motion-control | 2026-10-19 | [page](studio/motion-control.md) |
| Motion Director | studio | live | /studio/motion-director (aliases motion-studio, motion-director) | 2026-10-25 | [page](studio/motion-director.md) |
| SmartVideo GO AI Apps | studio | live | /studio/apps | 2026-06-07 | [page](studio/apps.md) |
| Social Publishing | studio | live | Publish modal inside studios (the /studio/social-publishing link opens Image Studio) | 2026-08-13 | [page](studio/social-publishing.md) |
| Storyboard | studio | live | /studio/storyboard | 2026-06-06 | [page](studio/storyboard.md) |
| Thumbnail Studio | studio | live | /studio/thumbnail-studio | 2026-06-06 | [page](studio/thumbnail-studio.md) |
| VFX Studio | studio | live | /studio/vfx-studio (/vfx redirects here) | 2026-06-08 | [page](studio/vfx-studio.md) |
| Vibe Motion | studio | live | /studio/vibe-motion | 2026-06-08 | [page](studio/vibe-motion.md) |
| Video Studio | studio | live | /studio/video | 2026-06-08 | [page](studio/video.md) |
| Workflows | studio | live | /studio/workflows (editor at /workflow/<id>) | 2026-06-07 | [page](studio/workflows.md) |
| Zack D Studio | studio | live | /studio/zackd | 2026-11-05 | [page](studio/zackd.md) |
