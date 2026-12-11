# Feature Registry

One page per feature, kept in the same PR that ships it. Copy `_TEMPLATE.md` into `docs/features/<area>/<feature>.md`,
fill it in, then run `node scripts/build-feature-index.mjs` to refresh this table.
Use `--check` in CI or before committing to catch bad status values and dead code paths.
`added` is the date of the first commit that added the page's main file (a guide, not a release date). `TBD` marks anything not yet verified.

<!-- generated: do not edit below this line -->

| Feature | Area | Status | Where in app | Added | Details |
|---|---|---|---|---|---|
| Animated header logo | landing | beta | Landing page (/) > top bar, left | 2026-11-30 | [page](landing/header-animated-logo.md) |
| Demo card personalize sidebar | landing | beta | / (demo cards) and any page that renders DemoMediaCard | 2026-12-03 | [page](landing/demo-card-personalize-sidebar.md) |
| Cyber Week offer (banner, pricing, exit pop-up) | landing | beta | / (banner at the top, #pricing, and a pop-up when the visitor is about to leave) | 2026-12-03 | [page](landing/cyber-week-offer.md) |
| Faster /demo, /personalization-demo and /academy | landing | live | /demo, /personalization-demo, /academy (Studio Reference tab) | 2026-12-09 | [page](landing/public-pages-speed.md) |
| How to create page | landing | beta | /how-to-create (public; linked from the landing nav and the Deep dives section) | 2026-12-03 | [page](landing/how-to-create-page.md) |
| Landing demo carousels (reel, libraries, industry rows) | landing | live | Landing page (go.smartvid.app) > Made with SmartVideo GO AI, demo libraries, industry rows | 2026-11-14 | [page](landing/landing-demo-carousels.md) |
| Landing hero: GO AI Viral deep dive and purple video frames | landing | beta | / (landing page hero) | 2026-12-03 | [page](landing/hero-viral-deep-dive-and-purple-frames.md) |
| Landing motion polish and load speed (hero background loop, entrances, phone glow, pricing card, cursor, hiding header, lazy studio and modal) | landing | live | Landing page (go.smartvid.app) > hero background, industry rows, Seedance reel, testimonials, FAQ, pricing, final CTA, footer, header | 2026-12-02 | [page](landing/landing-motion-polish.md) |
| Landing page studio demos | landing | beta | / (component kept, no longer shown on the landing page; the "Demos" nav link now goes to #deep-dives) | 2026-11-30 | [page](landing/studio-demos-section.md) |
| Landing smooth scrolling, scroll effects and in-page jumps | landing | live | Landing page (go.smartvid.app) > nav links, IndustryNav, "Watch More", #section links | 2026-10-29 | [page](landing/landing-motion-and-jumps.md) |
| Landing workflow story | landing | live | /#workflow | 2026-12-02 | [page](landing/workflow-story.md) |
| Made free in your browser (counts, captions, scenes, transitions, designs, looks, photo styles, layouts, shapes, sound effects) | landing | beta | Landing page > "Made free in your browser" (directly under "Personalized for every business") | 2026-12-02 | [page](landing/free-styles-showcase.md) |
| Main overview video (landing page) | landing | live | Landing page > Hero, directly under the headline copy (above the looping animation), deep link /#vsl | 2026-12-03 | [page](landing/vsl-video.md) |
| Personalized for every business (before/after reels) | landing | live | Landing page > "Personalized for every business" (below the trust strip) | 2026-11-30 | [page](landing/personalized-reels-gallery.md) |
| Prompt model labels (View Prompt and demo pages) | landing | live | Landing page > any demo card > View Prompt > Model; /demo/[slug] > Model | 2026-11-17 | [page](landing/prompt-model-labels.md) |
| Sign-in, sign-up, password reset and signed-out pages look | landing | live | /sign-in, /sign-up, /forgot-password, /signed-out | 2026-12-09 | [page](landing/auth-pages-look.md) |
| Studio deep dives (landing page) | landing | live | Landing page > Deep dives (below Studio demos), deep link /#deep-dive-<studio id> | 2026-12-03 | [page](landing/studio-deep-dives.md) |
| UGC gallery (landing page) | landing | live | / (landing page, industry sections: "UGC & Creator Ads") | 2026-12-02 | [page](landing/ugc-gallery.md) |
| Advanced media viewer and viewing-only picture tools in the personalization modal | personalization | live | Personalize a video > Step 2 (demo and template players), Step 4 (Preview and approve), result screen | 2026-12-09 | [page](personalization/advanced-media-viewer.md) |
| Animation library (Personalization Step 4) | personalization | beta | Personalize a video > Step 4 (Preview and approve) > Add designs > Animation library | 2026-12-10 | [page](personalization/animation-library.md) |
| Brand discovery from business websites (images, colours, page text) | personalization | live | Personalize a video > Step 1 Find your business > Find My Brand; Step 3 Personalize > Brand colors | 2026-11-04 | [page](personalization/brand-discovery-from-websites.md) |
| Captions in the personalization editor (Caption Studio) | personalization | live | Personalize > Step 3 Personalize > Captions (optional); Personalize > Advanced Editing > Step 4 Preview and approve > Captions | 2026-11-23 | [page](personalization/captions-studio.md) |
| Deep Discovery and Complete Business Profile | personalization | beta | Personalization > Advanced > Client > Website > Quick / Deep / Complete profile | 2026-12-09 | [page](personalization/deep-discovery.md) |
| Design fixes from the template sweep (KPI figures, light logos, sparse brands) | personalization | live | Personalize this demo > Step 4 > Designs | 2026-11-23 | [page](personalization/design-fixes-and-kpi-figures.md) |
| Free branded render for visitors, and AI generation on your own keys | personalization | live | Personalize a video > Step 4 (Preview and approve) > Render branded video / Generate with AI | 2026-11-23 | [page](personalization/free-branded-render-and-ai-keys.md) |
| Free local personalization tools | personalization | beta | Personalization window > editor step (Advanced editing) > "What to personalize" | 2026-12-02 | [page](personalization/local-personalization-tools.md) |
| Hover help and Help drawer in the personalization window | personalization | beta | Personalization window > hover or focus any button, tab or field | 2026-12-11 | [page](personalization/hover-help.md) |
| Opening and closing scenes (Personalization Step 4) | personalization | live | Personalize a video > Step 4 (Preview and approve) > Opening and closing scenes | 2026-11-20 | [page](personalization/opening-and-closing-scenes.md) |
| Personalized thumbnails | personalization | beta | Thumbnail Studio > Design free; Studio result > Publish > Thumbnail > Design > Personalize; Video Outreach > Thumbnails | 2026-12-10 | [page](personalization/personalized-thumbnails.md) |
| Sound effects, film looks and library lower thirds (Personalization) | personalization | beta | Personalize a video > Step 4 (Preview and approve) > Audio mix, Look presets and Add designs > Lower thirds | 2026-12-10 | [page](personalization/sound-effects-looks-and-library-lower-thirds.md) |
| Ask GO AI (help assistant) with studio how-to videos | studio | beta | every studio (floating "Ask GO AI" button, bottom right), Brand Studio, Photo Studio and the Academy | 2026-12-03 | [page](studio/ask-go-ai.md) |
| Caption Studio | studio | live | Clipping Studio > clip > Captions; Personalization > Captions > Studio | 2026-11-20 | [page](studio/caption-studio.md) |
| First-login API key pop-up | studio | live | Any studio, on first visit after sign-up | 2026-11-28 | [page](studio/first-login-key-popup.md) |
| GO AI Studio | studio | live | Studio menu > Automate > GO AI Studio (/studio/muapi-studio) | 2026-12-09 | [page](studio/go-ai-studio.md) |
| Grouped studio menu | studio | live | Landing page header > All studios; Studio header > links in workflow order (Plan, Images, Video & Audio, Finish, Automate) | 2026-12-03 | [page](studio/studio-menu.md) |
| Media downloader (OpenGrab) | studio | beta | Studio > SmartDownloader, when MEDIA_DOWNLOADER=opengrab | 2026-11-29 | [page](studio/media-downloader-opengrab.md) |
| Motion Director "Download Remotion project" | studio | live | Studio > Motion Director (the finished film's card) | 2026-12-11 | [page](studio/motion-director-remotion-project.md) |
| Motion Director 4x hero crop | studio | live | Studio > Motion Director (site capture for any film made from a URL) | 2026-12-11 | [page](studio/motion-director-hero-crop.md) |
| Motion Director background AI steps | studio | live | Studio > Motion Director (any film made with your OpenAI key) | 2026-12-10 | [page](studio/motion-director-background-jobs.md) |
| Motion Director beat check on the rendered film | studio | live | Studio > Motion Director > finished film > Render MP4 | 2026-12-11 | [page](studio/motion-director-beat-check.md) |
| Motion Director motion voice | studio | live | Studio > Motion Director (every film made from a site) | 2026-12-11 | [page](studio/motion-director-motion-voice.md) |
| Motion Director people and testimonials choice | studio | live | Studio > Motion Director > storyboard | 2026-12-11 | [page](studio/motion-director-people-policy.md) |
| Motion Director review loop swaps scenes | studio | live | Studio > Motion Director (films made with AI, after the independent review) | 2026-12-11 | [page](studio/motion-director-review-scene-fixes.md) |
| Motion Director sound inside the shots | studio | live | Studio > Motion Director (every film with recipe shots) | 2026-12-11 | [page](studio/motion-director-shot-sounds.md) |
| Motion Director storyboard styleframes | studio | live | Studio > Motion Director > storyboard (before "Make the film") | 2026-12-11 | [page](studio/motion-director-storyboard-styleframes.md) |
| Motion Studio and Vibe Motion removed | studio | live | /studio (tab row) | 2026-12-03 | [page](studio/motion-studio-vibe-motion-removed.md) |
| Public studio guides (/studios) | studio | beta | /studios (hub) and /studios/<studio> (one guide per studio); public, no sign-in | 2026-12-08 | [page](studio/studio-guides.md) |
| Saved assets library | studio | live | Any image or video studio > Library / Saved button in the prompt bar | 2026-11-07 | [page](studio/saved-assets-library.md) |
| SmartAgentSDR | studio | live | Studio tab bar > SmartAgentSDR (frames https://agentsdr.smartvid.app) | 2026-12-07 | [page](studio/smartagentsdr.md) |
| SmartWarmupAI feature pages | studio | live | /email-warmup (hub), /email-warmup/<feature>; SmartWarmupAI studio > Features | 2026-12-09 | [page](studio/smartwarmupai-feature-pages.md) |
| Social Publishing | studio | live | Studio result > Publish | TBD | [page](studio/social-publishing.md) |
| Storyboard — Send to lock and exact Fit | studio | beta | Studio > Storyboard > planner | 2026-11-30 | [page](studio/storyboard-generation-lock-and-fit.md) |
| Studio demo videos | studio | beta | Internal tooling (no in-app route). Output lands in video/studio-demos/out/ | 2026-11-29 | [page](studio/studio-demo-videos.md) |
| Video Outreach | studio | live | Studio tab bar > Video Outreach (/studio/video-outreach) | 2026-12-02 | [page](studio/video-outreach.md) |
| Video Pages | studio | live | any studio's result > Add to Video Page; Video Pages window > My pages | 2026-11-25 | [page](studio/video-pages.md) |
| Zack D Studio | studio | live | Studio > Zack D Studio | 2026-11-11 | [page](studio/zack-d-studio.md) |
