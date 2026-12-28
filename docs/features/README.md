# Feature Registry

One page per feature, kept in the same PR that ships it. Copy `_TEMPLATE.md` into `docs/features/<area>/<feature>.md`,
fill it in, then run `node scripts/build-feature-index.mjs` to refresh this table.
Use `--check` in CI or before committing to catch bad status values and dead code paths.
`added` is the date of the first commit that added the page's main file (a guide, not a release date). `TBD` marks anything not yet verified.

<!-- generated: do not edit below this line -->

| Feature | Area | Status | Where in app | Added | Details |
|---|---|---|---|---|---|
| Décroche (sales-call trainer) | apps | beta | Standalone app on Beam Cloud (vendored in apps/decroche; no in-app route) | 2026-12-15 | [page](apps/decroche.md) |
| SmartChat (studio) | apps | planned | Studio > Finish > Edit > SmartChat (/studio/smartchat), /smartchat-demo (public demo) | 2026-12-17 | [page](apps/smartchat.md) |
| SmartSales AI (studio) | apps | beta | Studio > Finish > Marketing & Outreach > SmartSales AI (/studio/smartsales) | 2026-12-16 | [page](apps/smartsales-ai.md) |
| SmartSales AI sales scenarios (56) | apps | beta | Studio > SmartSales AI > Free Practice / Local AI / Library (/studio/smartsales) | 2026-12-23 | [page](apps/smartsales-scenarios.md) |
| Video Pages help tooltips | apps | live | Video Pages studio > editor (Design, Analytics, Personal links, Publish settings) | 2026-12-25 | [page](apps/video-pages-tooltips.md) |
| Video Pages saved sections, templates and brand kits follow your account | apps | beta | Video Pages studio > editor > Library (saved sections, My templates, My brand kits); Create page > My templates | 2026-12-26 | [page](apps/video-pages-account-library.md) |
| Animated header logo | landing | beta | Landing page (/) > top bar, left | 2026-11-30 | [page](landing/header-animated-logo.md) |
| Business profile stays private whether or not the private-data migration is applied | landing | live | (server only) | 2026-12-23 | [page](landing/private-profile-compat.md) |
| Cyber Week offer (banner, pricing, exit pop-up) | landing | beta | / (banner at the top, #pricing, and a pop-up when the visitor is about to leave) | 2026-12-03 | [page](landing/cyber-week-offer.md) |
| Demo card personalize sidebar | landing | beta | / (demo cards) and any page that renders DemoMediaCard | 2026-12-03 | [page](landing/demo-card-personalize-sidebar.md) |
| Demo detail page | landing | live | /demo/[slug] | 2026-12-13 | [page](landing/demo-detail-page.md) |
| Email me new leads - owner e-mail alert for Video Pages | landing | beta | Video Pages > My pages > the page > Leads tab > "Where leads go" > "Email me new leads" | 2026-12-16 | [page](landing/lead-email-alert.md) |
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
| Practice studio edits carry into the full editor | landing | beta | / (demo cards) > Personalize > Practice studio > Make > Open the full editor with my details | 2026-12-27 | [page](landing/practice-studio-full-editor-handoff.md) |
| Prompt model labels (View Prompt and demo pages) | landing | live | Landing page > any demo card > View Prompt > Model; /demo/[slug] > Model | 2026-11-17 | [page](landing/prompt-model-labels.md) |
| Sign-in, sign-up, password reset and signed-out pages look | landing | live | /sign-in, /sign-up, /forgot-password, /signed-out | 2026-12-09 | [page](landing/auth-pages-look.md) |
| SmartSocial (public pages and Social preview) | landing | beta | /smartsocial (public), /smartsocial-demo (public), /social (preview for visitors, workspace for buyers once the service exists) | 2026-12-17 | [page](landing/smartsocial.md) |
| Streaming (HLS) video plays in the published Video Pages player | landing | beta | Video Pages > editor > Video player > paste an .m3u8 link; shown on the published page | 2026-12-16 | [page](landing/hls-playback.md) |
| Studio deep dives (landing page) | landing | live | Landing page > Deep dives (below Studio demos), deep link /#deep-dive-<studio id> | 2026-12-03 | [page](landing/studio-deep-dives.md) |
| Terms, Privacy and Support pages | landing | beta | /terms, /privacy, /support (public, no sign-in; linked from the landing page footer, the studio guides footer and the SmartSocial pages) | 2026-12-26 | [page](landing/legal-pages.md) |
| UGC gallery (landing page) | landing | live | / (landing page, industry sections: "UGC & Creator Ads") | 2026-12-02 | [page](landing/ugc-gallery.md) |
| Upgrade pricing pop-ups and exit offers | landing | beta | Landing page > Studio demos > an upgrade demo (GO-Viral, SmartWarmupAI, Video Outreach, SmartAgentSDR) > Upgrade card | 2026-12-13 | [page](landing/upgrade-pricing-popups.md) |
| Video Pages - analytics from stored events | landing | beta | Video Pages > My pages > a page > Analytics | 2026-12-23 | [page](landing/video-pages-analytics.md) |
| Video Pages - bulk personalized pages from saved business profiles | landing | beta | Video Pages > My pages > a page > Personal links > Campaign preparation | 2026-12-23 | [page](landing/video-pages-bulk-personalized.md) |
| Video Pages - featured product or service and featured video | landing | beta | Video Pages > New page > Create from website, and the page editor > Business profile > Featured item | 2026-12-23 | [page](landing/video-pages-featured-item.md) |
| Video Pages accessibility sweep (published pages) | landing | live | /p/<page> (every published Video Page design) | 2026-12-16 | [page](landing/video-pages-accessibility-sweep.md) |
| Video Pages conversion path (visit events, lead de-duplication, publish enforcement) | landing | beta | Video Pages > Analytics tab, Leads tab, Publish; public page /p/<slug> | 2026-12-23 | [page](landing/video-pages-conversion-path.md) |
| Video Pages on the studio demo page and the free demo | landing | beta | /demos/video-pages and /demo | 2026-12-25 | [page](landing/video-pages-demo-surfaces.md) |
| Video reply block - visitors record a video answer on a published page | landing | beta | Video Pages > editor > Add section > Sections > "Video reply"; answers appear in Video Pages > Leads | 2026-12-16 | [page](landing/video-reply-request.md) |
| White Label page | landing | beta | /white-label (public; linked from the landing header and its "All studios" menu) | 2026-12-13 | [page](landing/white-label-page.md) |
| A plan per business for the chosen video | personalization | beta | Personalization window > Find business > Bulk > Review personalization plans | 2026-12-10 | [page](personalization/bulk-business-plans.md) |
| Advanced media viewer and viewing-only picture tools in the personalization modal | personalization | live | Personalize a video > Step 2 (demo and template players), Step 4 (Preview and approve), result screen | 2026-12-09 | [page](personalization/advanced-media-viewer.md) |
| Animation library (Personalization Step 4) | personalization | beta | Personalize a video > Step 4 (Preview and approve) > Add designs > Animation library | 2026-12-10 | [page](personalization/animation-library.md) |
| Batch spoken lines from each business's own facts | personalization | beta | Personalization window > options > Batch spoken lines | 2026-12-13 | [page](personalization/batch-lines-from-saved-facts.md) |
| Brand discovery from business websites (images, colours, page text) | personalization | live | Personalize a video > Step 1 Find your business > Find My Brand; Step 3 Personalize > Brand colors | 2026-11-04 | [page](personalization/brand-discovery-from-websites.md) |
| Brand fonts and tone for the video | personalization | beta | Personalization window > Personalize > Prepare this video from the website | 2026-12-10 | [page](personalization/brand-fonts-and-tone.md) |
| Bulk approvals that follow your account | personalization | beta | Personalization window > Find business > Bulk > Review personalization plans | 2026-12-11 | [page](personalization/bulk-approvals-sync.md) |
| Bulk discovery campaigns (30 / 100 / 250 / 500) | personalization | beta | Personalization > Find your business > Bulk discovery | 2026-12-10 | [page](personalization/bulk-campaigns.md) |
| Business overview | personalization | beta | Personalization window > Business profile | 2026-12-10 | [page](personalization/business-overview.md) |
| Business plan preview and image fit | personalization | beta | Personalization window > Find a business > bulk review > Preview on video | 2026-12-11 | [page](personalization/business-plan-preview.md) |
| Captions in the personalization editor (Caption Studio) | personalization | live | Personalize > Step 3 Personalize > Captions (optional); Personalize > Advanced Editing > Step 4 Preview and approve > Captions | 2026-11-23 | [page](personalization/captions-studio.md) |
| Changing the video keeps your choices | personalization | beta | Personalization window > Personalize (after choosing a different video) | 2026-12-11 | [page](personalization/video-change-notice.md) |
| Check photos on this device | personalization | beta | Personalization window > Simple mode > Find your business > Photos | 2026-12-13 | [page](personalization/photo-check.md) |
| Crop a found photo to the video's shape | personalization | beta | Personalization window > Find business > open a photo | 2026-12-11 | [page](personalization/crop-to-video-shape.md) |
| Deep Discovery and Complete Business Profile | personalization | beta | Personalization > Advanced or Simple > Client > Website > Quick / Deep / Complete profile | 2026-12-09 | [page](personalization/deep-discovery.md) |
| Design fixes from the template sweep (KPI figures, light logos, sparse brands) | personalization | live | Personalize this demo > Step 4 > Designs | 2026-11-23 | [page](personalization/design-fixes-and-kpi-figures.md) |
| Dub the video into another language | personalization | beta | Personalization window > Personalize > Spoken personalization > Dub this video into another language | 2026-12-11 | [page](personalization/dub-video-in-modal.md) |
| For this video (role table and end screen) | personalization | beta | Personalization > Personalize > For this video | 2026-12-10 | [page](personalization/for-this-video.md) |
| Free branded render for visitors, and AI generation on your own keys | personalization | live | Personalize a video > Step 4 (Preview and approve) > Render branded video / Generate with AI | 2026-11-23 | [page](personalization/free-branded-render-and-ai-keys.md) |
| Free local personalization tools | personalization | beta | Personalization window > editor step (Advanced editing) > "What to personalize" | 2026-12-02 | [page](personalization/local-personalization-tools.md) |
| Free speech engines in Spoken personalization | personalization | live | Personalization modal > Personalize step > What to personalize > Voice Personalization > Spoken personalization | 2026-12-27 | [page](personalization/free-speech-engines.md) |
| Free stock picker has a Wikimedia Commons tab, with licence and credit kept | personalization | beta | Personalized Images window > any upload zone > "Free stock" > Wikimedia Commons tab | 2026-12-16 | [page](personalization/open-stock-openverse-wikimedia.md) |
| History, background colour, seasonal offers, demo videos and identity check | personalization | beta | Personalization window > Simple mode > Find your business | 2026-12-13 | [page](personalization/inventory-gap-facts.md) |
| Hover help and Help drawer in the personalization window | personalization | beta | Personalization window > hover or focus any button, tab or field | 2026-12-11 | [page](personalization/hover-help.md) |
| Landing page from a business profile | personalization | beta | Personalization > Preview and approve > Create landing page | 2026-12-10 | [page](personalization/landing-page-from-profile.md) |
| Match lips to the spoken line | personalization | beta | Personalization window > Personalize > Spoken personalization > Match lips to this speech | 2026-12-11 | [page](personalization/lip-sync-from-modal.md) |
| Opening and closing scenes (Personalization Step 4) | personalization | live | Personalize a video > Step 4 (Preview and approve) > Opening and closing scenes | 2026-11-20 | [page](personalization/opening-and-closing-scenes.md) |
| Openverse free image and audio picker (with credits) | personalization | beta | Personalize modal > Add images / Add photos zones (free stock picker), product images zone (free audio) | 2026-12-16 | [page](personalization/openverse-media-picker.md) |
| Per-business photo choices in a campaign | personalization | beta | Personalization window > Find business > Bulk | 2026-12-10 | [page](personalization/bulk-photo-preparation.md) |
| Personalized thumbnails | personalization | beta | Thumbnail Studio > Design free; Studio result > Publish > Thumbnail > Design > Personalize; Video Outreach > Thumbnails | 2026-12-10 | [page](personalization/personalized-thumbnails.md) |
| Pick the photo for each part of the video | personalization | beta | Personalization window > "For this video" | 2026-12-13 | [page](personalization/scene-photo-picker.md) |
| Postmill Bulk Create videos that survive a reload | personalization | beta | Postmill tool window > File > Bulk Create > Output: Personalized video (SmartVideo) | 2026-12-16 | [page](personalization/postmill-bulk-create-resume.md) |
| Prepare this video from the business's website | personalization | beta | Personalization > Personalize > Prepare this video from the business's website | 2026-12-10 | [page](personalization/prepare-video-from-website.md) |
| Published reviews and stories, used only with permission | personalization | beta | Personalization window > Business profile | 2026-12-10 | [page](personalization/published-reviews.md) |
| Recommended videos for this business | personalization | beta | Personalization window > Your video | 2026-12-10 | [page](personalization/recommended-videos-for-business.md) |
| Remembered page elements (adaptive tracking) | personalization | beta | Runs inside Deep and Complete discovery (no screen of its own) | 2026-12-10 | [page](personalization/adaptive-tracking.md) |
| Same photo found twice | personalization | beta | Personalization window > Find your business > photos found on the website | 2026-12-11 | [page](personalization/similar-photo-detection.md) |
| Saved business profiles on the server | personalization | beta | Personalization > Client > Saved businesses | 2026-12-10 | [page](personalization/saved-business-profiles.md) |
| Saved clients follow you to other devices (Video Pages) | personalization | beta | Video Pages > Business profile > Save to my clients; Create page > From a website > saved client offer; Personalization > Client | 2026-12-26 | [page](personalization/video-pages-saved-clients-account.md) |
| Server-side personalized links | personalization | beta | Video Pages > Contacts / Campaign | 2026-12-23 | [page](personalization/server-personalized-links.md) |
| Shared business profiles, both ways | personalization | beta | Video Pages > Business profile > Compare with saved profile; Personalization > Client; Video Outreach > Personalize | 2026-12-22 | [page](personalization/shared-profiles-two-way.md) |
| Sound effects, film looks and library lower thirds (Personalization) | personalization | beta | Personalize a video > Step 4 (Preview and approve) > Audio mix, Look presets and Add designs > Lower thirds | 2026-12-10 | [page](personalization/sound-effects-looks-and-library-lower-thirds.md) |
| Spoken lines from the website's facts | personalization | beta | Personalization window > Personalize > Speech | 2026-12-10 | [page](personalization/spoken-lines-from-website.md) |
| Upcoming events, website questions and font weights | personalization | beta | Personalization window > Personalize > Suggested for this video | 2026-12-11 | [page](personalization/events-and-questions.md) |
| Video ideas, FAQs and events in the business profile | personalization | beta | Personalization window > Find business > Found on the website | 2026-12-10 | [page](personalization/video-ideas-and-faq.md) |
| Video Pages - branded sharing pictures, form action rules, reduced motion and the CSV bulk route | personalization | beta | Video Pages editor > Publish > Branded sharing pictures; Video Pages editor > a lead form's options > Rules; published page with reduced motion on; Video Pages > Personal links > Import a CSV | 2026-12-24 | [page](personalization/video-pages-closeout-sharing-rules-motion.md) |
| Video Pages - business galleries, FAQ sections and offer sections (from the approved profile) | personalization | beta | Video Pages > New page > Create from website, and the page editor > Business profile | 2026-12-17 | [page](personalization/video-pages-galleries-faqs-offer-sections.md) |
| Video Pages - contact sections, logo import and logo versions (from the approved profile) | personalization | beta | Video Pages > New page > Create from website, and the page editor > Business profile | 2026-12-17 | [page](personalization/video-pages-contact-logo-sections.md) |
| Video Pages - embedded business videos (YouTube, Vimeo, Wistia) | personalization | beta | Video Pages editor > Video block > Choose a video I made; Video Pages > New page > choose a video; published page /p/<slug> | 2026-12-16 | [page](personalization/video-pages-embedded-videos.md) |
| Video Pages - find my business from a website (modes, progress, cancel, saved profile) | personalization | beta | Video Pages > New page > Create from website; Video Pages editor > Business profile | 2026-12-16 | [page](personalization/video-pages-website-discovery.md) |
| Video Pages - locations, customer quotes and shared business profiles | personalization | beta | Video Pages > New page > Create from website; Video Pages editor > Business profile > Edit saved details > Save to my clients; Video Outreach > Personalize | 2026-12-16 | [page](personalization/video-pages-locations-testimonials-shared-profiles.md) |
| Video Pages - offers and contacts on the public page, with offer expiry | personalization | beta | Video Pages > New page > Create from website; published page /p/<slug> | 2026-12-16 | [page](personalization/video-pages-offer-contact-public-render.md) |
| Video Pages - page descriptions, product sections and service sections (from the approved profile) | personalization | beta | Video Pages > New page > Create from website, and the page editor > Business profile | 2026-12-16 | [page](personalization/video-pages-descriptions-products-services.md) |
| Video Pages - products, services and business pictures from a website | personalization | beta | Video Pages > New page > Create from website; Video Pages editor > Business profile > Edit saved details | 2026-12-16 | [page](personalization/video-pages-products-services-pictures.md) |
| Video Pages - videos, offers and contact details from a website | personalization | beta | Video Pages > New page > Create from website; Video Pages editor > Business profile > Edit saved details | 2026-12-16 | [page](personalization/video-pages-videos-offers-contacts.md) |
| Video Pages - website to page flow (template matching, summary, headline ideas) | personalization | beta | Video Pages > New page > Create from website | 2026-12-16 | [page](personalization/video-pages-website-to-page-flow.md) |
| Video Pages brand colours, fonts and reusable pictures | personalization | beta | Video Pages > Create from website > Review, then the page editor (Business profile panel) | 2026-12-23 | [page](personalization/video-pages-brand-theme-and-images.md) |
| What we found, in tabs | personalization | beta | Personalization window > Simple mode > Find your business | 2026-12-10 | [page](personalization/found-content-tabs.md) |
| Worker compute budget and usage | personalization | beta | Behind the scenes: the discovery worker's /usage route and its crawl limits | 2026-12-11 | [page](personalization/worker-compute-budget.md) |
| AI Micro Drama | studio | beta | Studio > AI Micro Drama | 2026-12-22 | [page](studio/microdrama.md) |
| Ask GO AI (help assistant) with studio how-to videos | studio | beta | every studio (floating "Ask GO AI" button, bottom right), Brand Studio, Photo Studio and the Academy | 2026-12-03 | [page](studio/ask-go-ai.md) |
| Audio model picker | studio | beta | Studio > Audio | 2026-12-28 | [page](studio/audio-model-picker.md) |
| Brand Studio menu refresh and GO-Viral Academy tab | studio | live | Brand Studio > left menu > Brands; GO-Viral > header tabs > Academy | 2026-12-26 | [page](studio/brand-menu-and-viral-academy-fixes.md) |
| Business intelligence tools | studio | beta | Lead Finder / Personalizer, Business overview, Campaign wizard | 2026-12-17 | [page](studio/business-intelligence.md) |
| Caption Studio | studio | live | Clipping Studio > clip > Captions; Personalization > Captions > Studio | 2026-11-20 | [page](studio/caption-studio.md) |
| Clip fullscreen preview and Layers view toggle | studio | live | AI Clipping Studio > Extracted Video Clips; Layers Studio > layer carousel | 2026-12-26 | [page](studio/clipping-fullscreen-and-layers-view-toggle.md) |
| First-login API key pop-up | studio | live | Any studio, on first visit after sign-up | 2026-11-28 | [page](studio/first-login-key-popup.md) |
| GO AI Studio | studio | live | Studio menu > Automate > GO AI Studio (/studio/go-ai-studio) | 2026-12-09 | [page](studio/go-ai-studio.md) |
| GO-Viral image and video viewers | studio | beta | GO-Viral > Feed or Video Prompts > a card | 2026-12-28 | [page](studio/go-viral-viewers.md) |
| Grouped studio menu | studio | live | Landing page header > All studios; Studio side menu > studios in workflow order (GO AI Studio first, Plan, Images, Video, Voice & Audio, Ready-Made Formats, Edit, Sell & Outreach, Automate) | 2026-12-03 | [page](studio/studio-menu.md) |
| Library video viewer and Edit video | studio | beta | Library > click a video | 2026-12-27 | [page](studio/library-video-viewer.md) |
| Media downloader (OpenGrab) | studio | beta | Studio > SmartDownloader, when MEDIA_DOWNLOADER=opengrab | 2026-11-29 | [page](studio/media-downloader-opengrab.md) |
| Motion Director "Download Remotion project" | studio | live | Studio > Motion Director (the finished film's card) | 2026-12-11 | [page](studio/motion-director-remotion-project.md) |
| Motion Director 4x hero crop | studio | live | Studio > Motion Director (site capture for any film made from a URL) | 2026-12-11 | [page](studio/motion-director-hero-crop.md) |
| Motion Director background AI steps | studio | live | Studio > Motion Director (any film made with your OpenAI key) | 2026-12-10 | [page](studio/motion-director-background-jobs.md) |
| Motion Director beat check on the rendered film | studio | live | Studio > Motion Director > finished film > Render MP4 | 2026-12-11 | [page](studio/motion-director-beat-check.md) |
| Motion Director ClipCard (real footage as a card) | studio | live | go.smartvid.app > Motion Director > film (B-roll and attached videos); workbench > Library > ui-entrance > clipcard-looping | 2026-12-16 | [page](studio/motion-director-clipcard.md) |
| Motion Director Freesound sounds | studio | live | go.smartvid.app > Motion Director > storyboard or finished film (Sound effects panel) | 2026-12-16 | [page](studio/motion-director-freesound.md) |
| Motion Director motion voice | studio | live | Studio > Motion Director (every film made from a site) | 2026-12-11 | [page](studio/motion-director-motion-voice.md) |
| Motion Director people and testimonials choice | studio | live | Studio > Motion Director > storyboard | 2026-12-11 | [page](studio/motion-director-people-policy.md) |
| Motion Director review loop swaps scenes | studio | live | Studio > Motion Director (films made with AI, after the independent review) | 2026-12-11 | [page](studio/motion-director-review-scene-fixes.md) |
| Motion Director sound inside the shots | studio | live | Studio > Motion Director (every film with recipe shots) | 2026-12-11 | [page](studio/motion-director-shot-sounds.md) |
| Motion Director stock B-roll | studio | live | go.smartvid.app > Motion Director > storyboard (Stock B-roll panel, B-roll rows) | 2026-12-13 | [page](studio/motion-director-broll.md) |
| Motion Director storyboard styleframes | studio | live | Studio > Motion Director > storyboard (before "Make the film") | 2026-12-11 | [page](studio/motion-director-storyboard-styleframes.md) |
| Motion Studio and Vibe Motion removed | studio | live | /studio (side menu) | 2026-12-03 | [page](studio/motion-studio-vibe-motion-removed.md) |
| Outcomes page (/outcomes) | studio | beta | /outcomes; public, no sign-in | 2026-12-27 | [page](studio/outcomes-page.md) |
| Personalize button in every studio | studio | live | Studio > (AI Apps, Brand Studio landing + Image, Video, AI Clipping, Motion Control, AI Micro Drama, Cinema, Marketing, Recast, VFX, Thumbnail, AI Influencer, Edit, Layers, Design Agent, Storyboard, Motion Director, GO AI, Zack D, Photo/Brand Studio) > prompt bar > Personalize | 2026-12-13 | [page](studio/prompt-bar-personalize-button.md) |
| Public studio guides (/studios) | studio | beta | /studios (hub) and /studios/<studio> (one guide per studio); public, no sign-in | 2026-12-08 | [page](studio/studio-guides.md) |
| Reload after a failed script download | studio | live | Any page (shows only when a page script fails to download) | 2026-12-27 | [page](studio/reload-after-failed-script-download.md) |
| Saved assets library | studio | live | Any image or video studio > Library / Saved button in the prompt bar | 2026-11-07 | [page](studio/saved-assets-library.md) |
| SmartAgentSDR | studio | live | Studio tab bar > SmartAgentSDR (frames https://agentsdr.smartvid.app) | 2026-12-07 | [page](studio/smartagentsdr.md) |
| SmartSocial menu entry, public page and demo | studio | live | Studio menu > Finish > Publish > SmartSocial; /smartsocial/; /smartsocial-demo/ | 2026-12-26 | [page](studio/smartsocial-menu-and-demo.md) |
| SmartSocial MuAPI channels (YouTube, Instagram, TikTok, Facebook, LinkedIn, Pinterest, Threads, X) | studio | beta | Social > SmartSocial composer, calendar, dashboard channels | 2026-12-27 | [page](studio/smartsocial-muapi-channels.md) |
| SmartReports | studio | beta | Studio menu > Finish > Marketing & Outreach > SmartReports (/studio/smartreports) | 2026-12-16 | [page](studio/smart-reports.md) |
| SmartWarmupAI feature pages | studio | live | /email-warmup (hub), /email-warmup/<feature>; SmartWarmupAI studio > Features | 2026-12-09 | [page](studio/smartwarmupai-feature-pages.md) |
| Social Publishing | studio | live | Studio result > Publish | TBD | [page](studio/social-publishing.md) |
| Storyboard Studio (remix-new-editor studio) | studio | beta | Studio > Storyboard (/studio/storyboard) | 2026-12-13 | [page](studio/storyboard-studio-remix.md) |
| Studio demo videos | studio | beta | Internal tooling (no in-app route). Output lands in video/studio-demos/out/ | 2026-11-29 | [page](studio/studio-demo-videos.md) |
| Studio side menu and full-screen studio mode | studio | live | /studio (left side menu) | 2026-12-28 | [page](studio/side-menu.md) |
| Video Outreach | studio | live | Studio tab bar > Video Outreach (/studio/video-outreach) | 2026-12-02 | [page](studio/video-outreach.md) |
| Video Outreach - experimental small gaze adjustment (recorder) | studio | beta | Video Outreach > Record step > Camera > Effects > Eye contact correction (experimental) | 2026-12-28 | [page](studio/video-outreach-eye-correction.md) |
| Video Outreach - eye-contact coaching and report (recorder and Checks) | studio | beta | Video Outreach > Record step > Camera > Settings > Coach my eye contact (estimated); Record step > Checks > Eye contact in your recording | 2026-12-28 | [page](studio/video-outreach-eye-coaching.md) |
| Video Outreach - free local script writer and local voice | studio | beta | Video Outreach > Script (Write with a model on this device) and Video Outreach > Voice (Free local voice) | 2026-12-28 | [page](studio/video-outreach-local-writer-and-voice.md) |
| Video Outreach - free music, sound effects and ducking (audio library) | studio | beta | Video Outreach > Record step > Edit video > Audio (Find free music, Find a sound effect, Level under speech, Audio credits) | 2026-12-28 | [page](studio/video-outreach-audio-library.md) |
| Video Outreach - greeting vs mouth check (Checks) | studio | beta | Video Outreach > Record step > Checks > Eye contact in your recording > Greeting vs mouth | 2026-12-28 | [page](studio/video-outreach-greeting-mouth-check.md) |
| Video Outreach - name card and greeting cover (no lip-sync) | studio | beta | Video Outreach > Voice step > Name card and greeting cover | 2026-12-28 | [page](studio/video-outreach-greeting-cover.md) |
| Video Outreach - record the name yourself (per-prospect name clip) | studio | beta | Video Outreach > Voice step > Record the name yourself | 2026-12-28 | [page](studio/video-outreach-record-the-name.md) |
| Video Outreach - Reduce background noise (recorder) | studio | beta | Video Outreach > Record > camera / screen / audio recorder > Settings > Reduce background noise | 2026-12-16 | [page](studio/video-outreach-reduce-background-noise.md) |
| Video Outreach - saved profiles, duplicates, approvals and website insights | studio | beta | Video Outreach > Prospects step (saved-profile chips, duplicate notice, Review card, Research > Website insights) | 2026-12-11 | [page](studio/video-outreach-prospect-review.md) |
| Video Outreach - scripts, messages, personal pages, bulk campaigns and engagement | studio | beta | Video Outreach > Script and message steps; Generate and share > bulk card, Personal pages, Engagement | 2026-12-11 | [page](studio/video-outreach-scripts-pages-and-bulk.md) |
| Video Outreach - thumbnails, website backgrounds, per-prospect video text and face framing | studio | beta | Video Outreach > Thumbnail designer > Layouts; Video step > Personalize; Recorder setup panel | 2026-12-11 | [page](studio/video-outreach-thumbnails-and-video-text.md) |
| Video Outreach opens the main app's Video Pages, Personalized Images and all 30 thumbnail styles | studio | beta | Video Outreach > Page step (Choose landing page / Edit page), Record step toolbar (Images, Thumbnail) | 2026-12-16 | [page](studio/video-outreach-host-windows.md) |
| Video Outreach prospect research | studio | beta | Video Outreach > Prospects > Research | 2026-12-09 | [page](studio/video-outreach-research.md) |
| Video Outreach video upload limit and progress | studio | live | Video Outreach > Record step (record, upload, or edit a video) | 2026-12-16 | [page](studio/video-outreach-video-upload.md) |
| Video Pages | studio | live | any studio's result > Add to Video Page; Video Pages window > My pages | 2026-11-25 | [page](studio/video-pages.md) |
| Video Pages - Create from website | studio | beta | Video Pages > Choose a landing page > Create from website | 2026-12-11 | [page](studio/video-pages-create-from-website.md) |
| Video Pages visual cue editor | studio | beta | Video Pages > My pages > open a page > select a section with a video > Interactive moments | 2026-12-16 | [page](studio/video-page-cue-editor.md) |
| Zack D Studio | studio | live | Studio > Zack D Studio | 2026-11-11 | [page](studio/zack-d-studio.md) |
