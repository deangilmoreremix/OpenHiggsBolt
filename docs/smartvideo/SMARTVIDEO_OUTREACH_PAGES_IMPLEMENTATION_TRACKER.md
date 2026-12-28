# SmartVideo Outreach and Video Pages: implementation tracker (master prompt, sections A to X)

Branch `claude/sleepy-carson-v83qg0` in both repositories. Written 2026-12-16. This file maps the master prompt's sections onto the two feature trackers that already hold the item-by-item records, and lists what this pass changed.

- Item records: `docs/video-pages/IMPLEMENTATION_PROGRESS.md` (VP-001 to VP-134) and `docs/video-outreach/FEATURE_MATRIX.md` (VO-P, VO-B, VO-V, VO-S, VO-T, VO-L, VO-C, VO-O, and VO-I added by VO-05: 133 items). Acceptance of the Outreach repair: `docs/VIDEO_OUTREACH_INTEGRATION_TRACKER.md` (VO-FIX-001 to 030).
- **Nothing here is production verified.** None of the changes are merged or deployed (PR [OpenHiggsBolt#401](https://github.com/deangilmoreremix/OpenHiggsBolt/pull/401) to `main`, [remix-new-editor#564](https://github.com/deangilmoreremix/remix-new-editor/pull/564) to `develop`, both draft). A signed-in run on go.smartvid.app on 2026-12-16 confirmed the original defect on live (the host hooks `__ovOpenVideoPages` and `__ovOpenPersonalization` do not exist there).
- Browser checks were run in Chromium only, against stand-ins for Supabase and Clerk. Firefox and Safari were not run.

## Status words used

| Status | Meaning |
|---|---|
| NEW, BROWSER VERIFIED | Built in this pass; run in real Chromium against the stand-in backend |
| NEW, UNIT VERIFIED | Built in this pass; unit/component tests only |
| EXISTING | Was already in the code base; not changed or re-run in this pass, so its state is whatever its own tracker says |
| GAP | Confirmed absent after reading the code (not just searching) |

## Built in this pass

| ID | What | Where the customer finds it | Free API | Evidence |
|---|---|---|---|---|
| VO-FIX-001 to 030 | Outreach opens the real Video Pages / Puck, Personalization window and 30-style thumbnail designer | Outreach > Pages, Personalize, Thumbnails | Same-origin bridge | 22 browser verified, 5 unit verified, 2 implemented, 1 blocked (see the VO-FIX tracker) |
| SP-J1 | Free stock: Openverse images and audio, Wikimedia Commons images, licence-filtered (public domain, CC0, BY, BY-SA only), credit saved | Personalized Images > upload zone > Free stock (both repos); remix Stock browser | Openverse API, Wikimedia Commons API | NEW, UNIT VERIFIED. Openverse checked live (10 image and 5 audio results); Wikimedia answered 429 to this container so only fixtures ran |
| SP-P1 | **Video reply block**: a visitor records a video answer on a published page; the owner plays it in Leads | Editor > Add section > Sections > Video reply; Leads tab > Play video reply | getUserMedia, MediaRecorder, Blob, XMLHttpRequest | NEW, BROWSER VERIFIED: 48/48 in Chromium with a fake camera (desktop and phone) against the real route and a stand-in Supabase (REST + Storage); 19 unit tests. Needs migration `20261216000000_page_responses_bucket.sql` applied (not applied). Owner playback was proven only up to "signed-out caller gets 401" plus unit tests; the signed link was served by the stand-in |

## Section by section

| Section | Capability | Library (installed here) | State | Gap / next |
|---|---|---|---|---|
| A | Quick, deep, complete discovery; logos, colours, fonts, products, services, offers, testimonials, contacts, socials, profile refresh, readiness | Shared Scrapling Beam worker; cheerio 1.0.0-rc.12, crawlee 3.18.1 | EXISTING (VO-B, VO-P, VO-C: implemented, not runtime verified; 5 VO-O items deployment-blocked until the worker is redeployed with the structured-fact extractor) | Worker redeploy and a live site run need owner authorisation. tldts and fast-xml-parser are not used in this repo (crawling is in the Python worker) |
| B | Puck editor, components, themes, versions, drafts, quality and accessibility checks | @puckeditor/core 0.24.2, axe-core 4.11.3 | EXISTING (VP-033 to 044) | Per VP tracker: 114 partial, 20 implemented-not-verified, 0 fully verified |
| C | Website-to-page, template matching, personalised pages, unique links, fallbacks | Puck, zod 4.3.6 | EXISTING (VP-013 to 022, VP-045 to 056, VO-L) | Same |
| D | Webcam, screen, screen + webcam recording, device pick, meter, countdown, teleprompter, presenter overlay | getUserMedia, getDisplayMedia, MediaRecorder | EXISTING (recorder spec 24/24 on the stand-in host) | |
| E | Background removal, blur, virtual backgrounds, face framing | @mediapipe/tasks-vision 0.10.17 (selfie segmenter, face landmarker), onnxruntime-web | EXISTING | |
| F | Waveform, trim, gain, fades, music mix, sound check | wavesurfer.js 7.12.12, Web Audio | EXISTING (sound check in `audioQuality.js`) | **NEW: optional RNNoise noise reduction in the Video Outreach recorder** (licence reviewed: Apache-2.0 wrapper, BSD-3 RNNoise; dataset licences for the model were not audited). Browser-checked with a synthetic signal only |
| G | Local transcription, captions, TTS | @huggingface/transformers 3.8.1; models `onnx-community/whisper-*_timestamped`, `Kokoro-82M-v1.0-ONNX` (downloaded only after the user agrees) | EXISTING | Translation and 32 caption looks: existing per VO/personalization docs, not re-run |
| H | Local video export, MP4 muxing, WebCodecs, FFmpeg fallback | mediabunny 1.50.8 (MPL-2.0), @ffmpeg/ffmpeg 0.12.10, remotion 4.0.540 | EXISTING | Remotion has its own licence; see the licence matrix |
| I | 30 personalised thumbnails, GIFs, bulk, QR | gifenc 1.0.3, qrcode 1.5.4, Canvas | EXISTING and re-verified in this pass (styles 50/50, thumbnails 62/62, bulk 37/37 at 1, 10, 30, 100 prospects) | |
| J | Stock media: Pexels, Pixabay, Openverse, Wikimedia | proxies in `netlify/functions` | Pexels and Pixabay EXISTING; Openverse and Wikimedia NEW (above) | **Freesound not added**: its terms for commercial redistribution were not reviewed |
| K | Interactive video: timed CTAs, hotspots, chapters, forms, questions, branching, playlist, PiP, speed | HTMLVideoElement, TextTrack | EXISTING (VP-057 to 068; the cue list is already versioned in `enhance/interactive.js`) | **NEW: HLS playback** uses hls.js 1.7.5 where the browser lacks native HLS (browser-checked in Chromium, stand-in backend) |
| L | Lead forms, scoring, webhooks, booking, proposals, countdowns | Existing lead pipeline | EXISTING (VP-069 to 090) | Real lead delivery to a configured webhook was not run against a live receiver |
| M | Analytics: views, plays, retention, CTA, forms, heatmaps, scroll, A/B | Beacon, IntersectionObserver | EXISTING (VP-091 to 104) | |
| N | Outreach scripts, messages, follow-ups, opportunities (14 rules + website observations) | Native templates | EXISTING (`research/opportunities.js`, `siteOpportunities.js`) | Messages are prepared for approval; nothing is sent |
| O | Bulk jobs: resume, cancel, retry, duplicates, ZIP, multi-tab guard | Web Workers, IndexedDB, `tabGuard.js` (Web Locks + BroadcastChannel), `zipStore.js` | EXISTING; scale re-measured in this pass (100 prospects in 5 s as stills, about 11 MB) | |
| P | Sharing and video responses | MediaRecorder, QR | **Video reply: NEW (above).** QR, embeds, slugs, scheduling: EXISTING (VP-105 to 114) | Owner review of replies (Pending / Approved / Rejected, Undo, kept on the lead, in the CSV) is built; it needs migration `20261216100000_landing_page_leads_reply_review.sql` applied. A response library is not built: replies are leads in the Leads tab. Notifications use the existing lead alerts |
| Q | Effects and animation catalogue | motion 11.18.2, lottie-web 5.13.0, Remotion | EXISTING | |
| R | Outreach to Video Pages repairs | | NEW, BROWSER VERIFIED on the stand-in host (host.cjs 38/38) | Production unverified |
| S | Capability registry and detection | `capabilities.js` | EXISTING | |
| T | Cost control, Beam | | EXISTING | Beam scale-to-zero config was not inspected or changed |
| U | Database and security | Supabase, RLS | One new additive migration (bucket), not applied | |

## What is not done, and why

- Production verification of everything above: needs the PRs merged and deployed, which needs your approval.
- Applying `20261216000000_page_responses_bucket.sql` and the earlier `20261215000000_reserve_white_label_slug.sql`: not applied to any database.
- Redeploying the Beam worker (structured-fact extractor): needs authorisation.
- Freesound: NO-GO until UPF agrees commercial use in writing (terms read; see the licence matrix). RNNoise noise reduction: built as an optional recorder setting (`ea1fb673`-merged `d2d55a71`), browser-checked in Chromium with a synthetic signal only.
- The video reply block is not ported to remix-new-editor: its Puck pages send leads to the shared Supabase `lead-capture` edge function, which has no upload action, and redeploying that function was not authorised.
- The guides listed in section Y (recording, creation, thumbnails, lead, analytics, bulk guides and so on) were not written: they would describe features this pass did not verify. One feature page exists for the new block: `docs/features/landing/video-reply-request.md`.
- hls.js 1.7.5 (Apache-2.0) is installed and used for HLS playback in the published video player; verified in Chromium (28/28, forced hls.js path).
