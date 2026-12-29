# Plan: four feature chapters for the December sale page

**Page:** https://agent-6b33718a038bfcd481--smartvideo-go-december.netlify.app/
**Style reference:** https://clipy.online/ (layout and motion only; none of its copy, media or numbers)
**Status:** draft for approval. Nothing on the page has been changed.
**Basis:** reading code and docs, plus viewing both sites at 1440px wide. No app feature was run.

## Goal

Show how much is in the application by giving four things their own chapter: Video Outreach and its pages, Personalized Thumbnails, the Personalization Modal, and free creation and rendering on your computer. Today the page has no chapter for any of them (thumbnails are not mentioned at all).

## Decisions needed first

| # | Question | Recommendation |
|---|---|---|
| 1 | Video Outreach is an upgrade sold separately (`video_outreach`). Show it as included, or as an upgrade? | Full chapter with an "Optional upgrade" badge and its own buy button. |
| 2 | Which preview is the base? A newer one, `agent-6b33d4ffd3b44cd2b2` (sale pricing), was made after the linked one. They have not been compared. | Compare both, then build on the one holding everything you want to keep. |
| 3 | What moves in the animated windows? | Hybrid (below). |
| 4 | Video Pages: no purchase check was found in its main API. Is it part of the base offer? | Confirm before labelling it "included". |

### Approaches for the animations
- **A. Hand-built HTML/CSS mock windows** (what clipy does). Light and sharp, but can drift from the real product.
- **B. Screen recordings of the real app.** Truthful, but heavier and dated when the UI changes.
- **C. Hybrid (recommended).** One mock animated story at the top of each chapter, real recorded loops in the feature cards.

## Where the chapters go

After "How to personalize a video, step by step", in this order:
1. Personalization Modal (the core)
2. Free on your computer
3. Personalized Thumbnails
4. Video Outreach and Video Pages (upgrade)

Add nav links for the four. The page is already about 28,700px tall, so move the "Endless ways" count tiles into chapter 1 and shorten the before/after gallery to its first 12 pairs plus "load more".

## Chapter template
1. Kicker, headline with a highlighter and draw-on underline, one sentence.
2. Animated demo window with step tabs; visitor can click to take over.
3. Three numbered step cards on a dotted path.
4. Feature cards grouped as listed below, each with a short loop or still.
5. "What you need" line (browser, own API key, upgrade).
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

## Chapter 4: Video Outreach and Video Pages (upgrade)
**Headline:** "Record once. Every prospect gets their own video and page."
**Demo:** record, a prospect list fills, their website appears behind the presenter, a personal page publishes, a view notice pops.

- **Record and edit:** camera/screen, teleprompter, noise reduction, backgrounds, trim and silence removal, captions, free music.
- **Personalize per prospect:** CSV import, website research you approve, their site behind you (4 layouts), spoken greeting by name, record-the-name, on-video text and logo.
- **Generate and share:** batch with pause and retry (up to 500 per campaign), personal page and link, copy to Gmail/Outlook/LinkedIn, mail-merge CSV, QR.
- **Follow up:** views, watch time, button clicks, follow-up ranking.
- **Video Pages:** 70+ designs with a visual editor, build from a website, timed buttons and forms, lead forms and inbox, video replies, analytics and A/B, MailerLite and webhooks.
- **Own key required:** cloned and stock voices, lip-sync, AI writing.

**Do not say:** it sends emails or LinkedIn messages, unlimited prospects, fixes eye contact, finds verified leads, proven conversions, legal e-signature, HubSpot or GoHighLevel integration.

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
2. **Prove the claims live** with the QA test accounts, without paid generation: signed-out render, the 4 modal steps, a free thumbnail with GIF export, an outreach draft and page. Anything that fails comes off the copy or is marked beta.
3. **Capture loops and stills** from that run, using demo data only.
4. **Build the motion kit and chapter template**, then chapter 1. Review it on a draft deploy before building the rest.
5. **Build chapters 2 to 4.**
6. **Fix existing problems:** the numbers in "What is actually on this page?" are nearly invisible; step 3 of "In three shifts" implies outreach is in the bundle; check "no sign-up, no upload to a server" and "same panel as on go.smartvid.app".
7. **Check:** desktop and 390px phone screenshots, reduced motion, page weight, links, and every line of copy against the "Do not say" lists.
8. **Publish only after your approval.**

Done when each chapter lists only features confirmed in step 2 or labelled beta, and works on desktop and phone.
