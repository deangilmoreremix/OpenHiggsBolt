# Plan: four feature chapters for the December sale page

**Page:** https://agent-6b33718a038bfcd481--smartvideo-go-december.netlify.app/
**Style reference:** https://clipy.online/ (layout and motion only; none of its copy, media or numbers)
**Status:** draft for approval. Nothing on the page has been changed.
**Basis:** reading code and docs, plus viewing both sites at 1440px wide. No app feature was run.

## Goal

Show how much is in the application by giving four things their own chapter: Video Pages, Personalized Thumbnails, the Personalization Modal, and free creation and rendering on your computer. Today the page has no chapter for any of them (thumbnails are not mentioned at all).

## Decisions needed first

| # | Question | Recommendation |
|---|---|---|
| 1 | Which preview is the base? A newer one, `agent-6b33d4ffd3b44cd2b2` (sale pricing), was made after the linked one. They have not been compared. | Compare both, then build on the one holding everything you want to keep. |
| 2 | What moves in the animated windows? | Hybrid (below). |

Video Pages is shown as part of the offer. It is a different product from Video Outreach, which gets no chapter here and stays in the upgrade cards. No separate purchase check was found for Video Pages (sign-in only).

### Approaches for the animations
- **A. Hand-built HTML/CSS mock windows** (what clipy does). Light and sharp, but can drift from the real product.
- **B. Screen recordings of the real app.** Truthful, but heavier and dated when the UI changes.
- **C. Hybrid (recommended).** One mock animated story at the top of each chapter, real recorded loops in the feature cards.

## Where the chapters go

After "How to personalize a video, step by step", in this order:
1. Personalization Modal (the core)
2. Free on your computer
3. Personalized Thumbnails
4. Video Pages

Add nav links for the four. The page is already about 28,700px tall, so move the "Endless ways" count tiles into chapter 1 and shorten the before/after gallery to its first 12 pairs plus "load more".

## Chapter template
1. Kicker, headline with a highlighter and draw-on underline, one sentence.
2. Animated demo window with step tabs; visitor can click to take over.
3. Three numbered step cards on a dotted path.
4. Feature cards grouped as listed below, each with a short loop or still.
5. "What you need" line (browser, own API key).
6. Button.

## Chapter 1: Personalization Modal
**Headline idea:** "Find the business. Pick the video. Make it theirs."
**Demo:** the four steps cycling: Find your business, Your video, Personalize, Preview and approve.

- **Find:** local business finder, Find My Brand from a website (logo, photos, colours, text), lead filters and saved leads, saved businesses, bulk discovery (beta).
- **Video:** upload, AI Demos library, saved videos, recommendations, Full Body Recast (own MuAPI key).
- **Personalize:** name/headline/offer/call to action, brand colours, 5 layouts, Caption Studio (32 looks, 22 fonts), end card, free local voices, translation to and from Spanish, French and German.
- **Edit:** layers and timeline, 546 animations, 13 lower thirds, 11 film looks, 39 sound effects (these three are beta), free stock, layout check.
- **Deliver:** free branded render, 9:16 / 1:1 / 4:5 / 16:9, MP4 / WebM / GIF, batch per saved contact, landing page handoff, email merge-tag links.
- **Own key required:** AI generation, lip-sync (beta), dubbing (beta), branding removal.

## Chapter 2: Free on your computer
**Headline:** "Brand, caption and export on your own computer. No render fees."
**Demo:** a video gaining logo, name, captions, then an export bar filling and an MP4 card dropping.

- Branded video render in the browser (MP4, WebM fallback).
- Every shape from one project; GIF export.
- Captions transcribed on the device, with SRT/VTT export.
- Voiceovers from on-device voices (Kokoro, Piper in 34 languages, Supertonic, HeadTTS).
- Translation, background removal, person cutout.
- Thumbnails as still, GIF and MP4.

**Small print:** "Needs a modern browser with WebCodecs, such as recent Chrome or Edge. Some tools download a model the first time. AI video generation is separate and uses your own API key."
**Do not say:** free AI video generation, offline, desktop app, any device, free lip-sync/dubbing/voice cloning, or that nothing ever leaves the computer.

## Chapter 3: Personalized Thumbnails
**Headline:** "One design. A different thumbnail for every contact."
**Demo:** one template, the name, website screenshot and logo swapping per contact, then a stack fanning out.

- **30 layouts** in 8 categories with rule-based suggestions.
- **Their details and pictures**, pulled from their website or your library; your brand, theirs or both; your own font; QR card.
- **Editor:** layers, align and snap, 10 website mark-up tools, 4 device frames, cut-out and enhance.
- **Video frames:** best-frame scoring.
- **Checks:** design score in 7 areas, platform and phone previews.
- **Export:** PNG/JPEG/WebP, 8 sizes plus custom, email GIF with still fallback, 9 movement effects, MP4.
- **Bulk:** up to 2,000 rows, retry, zip with manifest; saved designs and templates (in this browser).
- **Own key required:** AI picture tools, region edit, AI concepts.

**Do not say:** higher clicks or opens, AI picks the template, designs sync across devices, it sends the email.

## Chapter 4: Video Pages
**Headline:** "Turn any video into a page that asks for the next step."
**Demo:** a finished video, "Add to Video Page", a design picked, brand colours and words filling in, publish, a lead arriving.

- **Start:** "Add to Video Page" on any studio result; pick a video or picture.
- **Designs:** 70+ (including video sales letters), visual drag-and-edit editor, saved sections and your own templates.
- **Build from a website:** reads the business, you approve the facts, three suggested designs, brand colours, fonts and logo (beta).
- **Sections:** forms, pricing, calculator, countdown, FAQ, gallery, offers, testimonials, proposal acceptance.
- **Interactive video:** timed buttons, hotspots, questions, chapters and end screens on a visual timeline (beta); YouTube, Vimeo and Wistia embeds.
- **Leads:** multi-step forms with conditional fields, lead inbox, rule-based scoring, webhook and email delivery, visitor video replies.
- **Personal links:** one link per contact from a CSV, with revoke.
- **Publish and measure:** link name, search and social preview, embed code, QR, analytics, A/B tests, heat maps (beta), MailerLite.
- **Own key required:** AI rewrite (OpenAI). MailerLite needs its own key.

**Before claiming:** the repository's feature matrix marks many of these partial, including watch-time analytics and scheduled, private or expiring links. Nothing in it is verified end to end on production.
**Do not say:** proven conversions, legal e-signature, HubSpot or GoHighLevel integration, AI picks your design, secure private pages.

## Motion kit (matching clipy)

clipy has no scroll fade-ins or pinned sections. Its feel comes from looping demos and hand-drawn details, built with CSS keyframes and IntersectionObserver.

| Effect | Spec |
|---|---|
| Demo story | about 4.2s per phase, plays only in view, click to take over, resumes after 15s |
| Underline / arrow draw-on | 900ms `cubic-bezier(.6,.1,.3,1)`, staggered 250ms upward |
| Doodle wiggle | 5s ease-in-out, +/-5deg |
| Dotted path | 1.6s linear dash |
| UI pop-in | 320ms `cubic-bezier(.2,.8,.2,1)` |
| Button hover | move -1px/-1px with hard shadow, 160ms |
| Loops | muted, `preload="none"`, poster, mounted near the viewport |

Reduced motion shows each demo's final state. The page already has a pause control to respect. It is plain HTML, CSS and JS, so no framework is needed: add `go-chapters.css` and `go-chapters.js`.

## Work, in order

1. **Get the source.** The page is not in this repository. Confirm where it is edited (the Netlify Agent Runner history suggests there) and settle decision 2.
2. **Prove the claims live** with the QA test accounts, without paid generation: signed-out render, the 4 modal steps, a free thumbnail with GIF export, a Video Page from design pick to lead. Anything that fails comes off the copy or is marked beta.
3. **Capture loops and stills** from that run, using demo data only.
4. **Build the motion kit and chapter template**, then chapter 1. Review it on a draft deploy before building the rest.
5. **Build chapters 2 to 4.**
6. **Fix existing problems:** the numbers in "What is actually on this page?" are nearly invisible; step 3 of "In three shifts" says "from your own mailbox", which belongs to the separately sold Video Outreach; check "no sign-up, no upload to a server" and "same panel as on go.smartvid.app".
7. **Check:** desktop and 390px phone screenshots, reduced motion, page weight, links, and every line of copy against the "Do not say" lists.
8. **Publish only after your approval.**

Done when each chapter lists only features confirmed in step 2 or labelled beta, and works on desktop and phone.
