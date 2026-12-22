# Complete Video Pages feature inventory (VP-001..VP-134)

Status words are defined in FEATURE_MATRIX.md. Anything marked partial, depends or not_built is not available to customers as described.

## Discovery

- **VP-001 Find My Business** (implemented; Browser-verified against a local stand-in for the worker and Supabase, not a live worker run (none was authorised in this pass). Live: a deep read of a public site worked earlier on production; a real small-business site and sites that block automated access are untested. No separate Business Finder entry exists in the picker.)
- **VP-002 Deep Website Discovery** (implemented; Quick 4/40, Deep 15/100, Complete 30/200 (pages/assets), all inside the server ceilings of 40 pages and 200 assets (route clamps 1..50 / 6..200, worker caps complete_profile at 40 pages). Progress, partial results, Cancel (browser abort plus the owner-checked server cancel), Retry, cache reuse, stale-response guard and IndexedDB recovery are browser-verified against a local stand-in for the worker; no live worker run was authorised, so real crawl timings and the Complete scope on a real site are unseen.)
- **VP-003 Complete Business Profile** (implemented; Edit, add your own items, approve, save, reopen after reload, refresh with a visible diff that keeps typed edits and typed items, and two-business isolation are browser-verified against a local stand-in for the worker and Supabase. Worker output was checked as a fixture, not a live complete-profile run. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-004 Product Discovery** (implemented; Browser-verified in Chromium against a local stand-in for the worker and Supabase (review, edit, remove, approve, save, reload, refresh keeps typed edits, two-business isolation). The worker change (product card descriptions, linking every published product picture) has Python tests but was NOT deployed or run live. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-005 Service Discovery** (implemented; Browser-verified in Chromium against a local stand-in for the worker and Supabase. Headed service lists are a new worker extractor with Python tests; it is NOT deployed and has not run on a live site, so until the worker is redeployed only JSON-LD Service / OfferCatalog services arrive from production. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-006 Business Image Discovery** (implemented; Browser-verified in Chromium against a local stand-in: only approved, rights-cleared pictures reach the Puck page and the picture chooser, and the choices survive save and reload. Approved pictures are offered in the editor's chooser by address; they are not copied into the studio asset library. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-007 Business Video Discovery** (implemented; Browser-verified in Chromium against a local stand-in for the worker and Supabase: unapproved or rights-less videos never reach the page; an approved file is selectable in the Video player block; YouTube, Vimeo and Wistia videos play inside the page video player (click-to-load, allow-listed hosts only, error fallback with source link); provider playback is verified against local stand-ins, not the live providers (YouTube and Wistia are unreachable from the test sandbox). The worker video extractor is new, has Python tests, is NOT deployed and has not run on a live site. Nothing is downloaded or re-hosted. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-008 Offer Discovery** (implemented; Browser-verified in Chromium against a local stand-in: terms and dates are shown as published and never invented; an offer past its end date is flagged and stays out of the page; approved live offers reach the Puck page and the public /p/ route; an offer that ends after publication disappears at render time (server on every request, client on a timer); countdowns need a real published end date. The worker offer fields are new, have Python tests, are NOT deployed and have not run on a live site. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-009 Contact Discovery** (implemented; Browser-verified in Chromium against a local stand-in: only approved contact details appear on the page; invalid phone numbers and emails are refused with a reason; a private-looking email is never auto-approved; approved contacts render on the public /p/ route and rejected ones are absent from its HTML and JSON; discovery can never overwrite the sender own booking or CTA destinations. Social links stay in the existing social list. The worker contact_points field is new, has Python tests, is NOT deployed and has not run on a live site. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-010 Location Discovery** (implemented; Browser-verified in Chromium against local stand-ins, including the real /p/ route (approved branches present; unapproved absent from HTML and JSON). Branch phone and email never overwrite the sender destinations. The worker location fields are new, have Python tests, are NOT deployed and have not run on a live site. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-011 Testimonial Discovery** (implemented; Browser-verified in Chromium against local stand-ins, including the real /p/ route: a quote without approval and permission never appears in the HTML or JSON. The worker testimonial fields are new, have Python tests, are NOT deployed and have not run on a live site. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-012 Shared Business Profiles** (partial; A reviewed profile (approved, rights-cleared items only) is saved to the owner's clients and the Outreach Personalize panel reads it per prospect; a field-by-field conflict preview lets the owner keep either version; owner and business isolation are tested. The saved profile (from the Personalization Modal or Outreach) can be compared with a page that already has a profile, in the same review as Refresh from website: typed values and approvals stay, changed items need approving again, an older saved copy is never applied. Video Pages saves only approved, rights-cleared pictures for the Modal, a Modal save keeps the Video Pages approvals, and the confirmed business facts from the Modal reach Outreach by owner and website host only. Verified with unit and jsdom tests on stand-ins; the browser spec (features-task04.cjs) was not re-run here because the dev server page did not load, and there is no new picker inside the Personalization Modal. The Lead Finder and Asset Finder were not changed. Still partial.)

## Website to page

- **VP-013 Website-to-Video-Page** (implemented; Browser-verified in Chromium against a stand-in worker and the real page-creation, publish gate and /p/ route over a fake database: the whole path from website to published page works, with a pre-creation summary of what is filled and what stays placeholder, back and cancel without losing edits, the saved-profile skip-crawl path, and owner isolation. Not run against a live worker or production. Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.)
- **VP-014 Automatic Template Matching** (implemented; Deterministic, no AI: ranks the 77 designs by industry, products, services, live offers, quotes, locations, video, picture count, goal and brand colour fit; every recommendation lists its reasons and the data it lacks; the top three show live previews and any design can be chosen instead.)
- **VP-015 Automatic Page Headlines** (implemented; Three to five headline, sub-headline and button candidates per slot from approved facts only, each with its source, applied as an undoable change to existing text boxes; superlatives, guarantees and scarcity claims are held back; typed text is not overwritten without confirmation.)
- **VP-016 Automatic Page Descriptions** (implemented; Deterministic description candidates for the hero, about, section intros and the search and sharing fields from approved facts only; each shows its source, formula and length; applied as an undoable change; the search description is checked at 50 to 160 characters; typed text is never overwritten without a confirmation. Browser-verified on stand-ins and the local /p/ route.)
- **VP-017 Automatic Product Sections** (implemented; Approved products fill the design feature cards or a new cards layout with picture, price as published and excerpt; a link shows only when ticked per item; the owner picks, orders and pins items; missing fields stay empty; a Refresh from approved profile button leaves hand-edited sections alone. A design that uses its own FeaturesCard shows name, price and short text only. Browser-verified on stand-ins and the local /p/ route; hostile names are escaped.)
- **VP-018 Automatic Service Sections** (implemented; Approved services fill the same sections with their approved picture, or an icon chosen deterministically by keyword when there is none; owner picks, orders and pins items; one column on phones; unapproved services are absent from the public page HTML and JSON. Browser-verified on stand-ins and the local /p/ route.)
- **VP-019 Automatic Business Galleries** (implemented; Approved, rights-cleared pictures fill a gallery section the owner picks and orders (grid, carousel or masonry); captions only from approved text; lazy loading, keyboard and swipe lightbox, one picture is never repeated from a design slot. Browser-verified on stand-ins and the local /p/ route; axe-core clean at desktop and phone width.)
- **VP-020 Automatic FAQ Sections** (implemented; Published questions and answers are reviewed, approved and shown in an accessible accordion; FAQPage data is written into the public page only for approved questions whose section is still auto-filled (it sits in the page body, not the head). The worker already extracts FAQs. Browser-verified on stand-ins and the local /p/ route.)
- **VP-021 Automatic Offer Sections** (implemented; Live approved offers fill an offers section with terms and dates as published; a countdown only with a real end date; the section disappears at render time once the offer ends; expired and upcoming offers are not shown; sender destinations are never overwritten. Browser-verified on stand-ins and the local /p/ route with a faked clock.)
- **VP-022 Automatic Contact Sections** (implemented; A contact section built only from approved details and locations: tap-to-call and tap-to-email links, optional click-to-reveal email, address with a plain directions link (no embedded map), hours as published, the matching branch first, business structured data only from the same approved rows. Prospect contacts stay separate from the sender booking and call-to-action destinations. No header contact line (the nav bar has no slot). Browser-verified on stand-ins and the local /p/ route; axe clean.)

## Brand

- **VP-023 Automatic Logo Import** (implemented; Only an approved, rights-cleared logo is applied to the header, hero and footer slots, the tab icon and the share image, always as an image and never inline SVG; no approved logo shows the business name as text. Referenced with a hotlink warning by default; Keep a copy and the owner own upload are explicit actions. Images the browser cannot read (no CORS) are reported as unreadable and the owner is pointed to Upload. Browser-verified on stand-ins; not on live sites.)
- **VP-024 Logo Variations** (implemented; Logo candidates are classified as primary, light-on-dark, dark-on-light, icon or wordmark, previewed on light, dark and brand backgrounds with a contrast reading, and each slot gets a suggestion with its reason; the owner assigns them and the choice persists. An optional one-colour version is made in the browser, previewed, undoable and labelled as made from the owner logo. The worker logo-candidate extraction is new, has Python tests, is NOT deployed and has not run on a live site.)
- **VP-025 Brand Color Import** (partial; Mapped from the worker's real output shape (extractor run on a local sample) in workerProfileMapping.test.js; not yet seen live on a production site. Colours come from the complete-profile read, and can also be suggested from the logo and pictures in the browser (assetIntel.suggestBrandColours; jsdom-tested only).)
- **VP-026 Brand Typography Import** (partial; Mapped from the worker's real output shape (extractor run on a local sample) in workerProfileMapping.test.js; not yet seen live on a production site. Fonts come from the complete-profile read only.)
- **VP-027 Brand Imagery Library** (partial; Pictures are ranked and checked per page (size, shape, near-duplicates); measurements are not stored with the profile and a library shared across pages is not built.)
- **VP-028 Brand Messaging** (implemented)
- **VP-029 Brand Tone Suggestions** (implemented)
- **VP-030 Automatic Theme Recommendations** (implemented)
- **VP-031 Reusable Page Brand Kits** (partial; Kits are kept in this browser for the signed-in owner (like saved sections), so they do not follow the owner to another device. Checked in a real browser on the library panel (desktop and phone) with a stand-in owner; not yet in the full editor signed in.)
- **VP-032 Brand Profile Refresh** (implemented; Refresh needs the discovery service for live data.)

## Editor

- **VP-033 Enhanced Responsive Preview** (existing)
- **VP-034 Undo and Redo** (existing)
- **VP-035 Automatic Draft Saving** (partial; Drafts are kept on this device. A private server-side draft is not built.)
- **VP-036 Page Version History** (partial; History is kept in this browser (20 versions), not on the server.)
- **VP-037 Duplicate Sections** (existing)
- **VP-038 Saved Section Library** (partial; Kept in this browser for the signed-in owner (it does not follow them to another device until server storage is added). Sections are cleaned of credential-like settings and tracking ids when saved and again when read.)
- **VP-039 Reusable Page Templates** (partial; Kept in this browser for the signed-in owner (it does not follow them to another device until server storage is added). Leaves out publish settings, website details, A/B tests, the video, contacts and leads. The picker tab is covered by component tests only: no signed-in browser session was available.)
- **VP-040 Section Visibility Controls** (implemented; Device rules use CSS; personal-link, token and date rules are evaluated at render.)
- **VP-041 Advanced Image Positioning** (implemented)
- **VP-042 Layout Quality Checker** (implemented)
- **VP-043 Accessibility Checker** (implemented; Automated checks do not replace a manual accessibility review. Native checks, not axe-core. Layout-dependent rules (clipping, overflow) only run in a real browser preview; verified with jsdom.)
- **VP-044 Prepublication Checklist** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)

## Personalization

- **VP-045 Personalized Headlines** (existing)
- **VP-046 Personalized Business Logos** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-047 Personalized Brand Colors** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-048 Personalized Hero Images** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-049 Personalized Videos** (existing; Per-contact videos are assigned in the campaign panel; applying them on the page needs server wiring.)
- **VP-050 Personalized Product Galleries** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-051 Personalized Service Sections** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-052 Personalized Offers** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-053 Personalized CTA Messaging** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-054 Conditional Page Content** (implemented)
- **VP-055 Individual Prospect Preview** (existing)
- **VP-056 Bulk Page Personalization** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)

## Interactive video

- **VP-057 Multiple Timed CTAs** (implemented)
- **VP-058 Interactive Product Hotspots** (implemented)
- **VP-059 Interactive Service Hotspots** (implemented)
- **VP-060 Timed Lead Forms** (implemented)
- **VP-061 Video Chapters** (implemented)
- **VP-062 Interactive Transcript** (implemented; Paste or upload WebVTT (or reuse the subtitles file) in the Hero's video fields; the published player shows a clickable, keyboard-reachable transcript that seeks and highlights the spoken line. Not clickable inside the editor preview (Puck's editing overlay). Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser. Published page: lines are clickable and seek, the highlighted line follows playback and moves back on a backward seek, keyboard works, and a subtitles file becomes a real WebVTT track that also feeds the transcript (Chromium, desktop and 390 px). Each click sends a seek event named transcript with no text.)
- **VP-063 Video End Screens** (implemented)
- **VP-064 Interactive Questions** (implemented; The question holds the video (pauses when it appears and again when a seek back re-arms it) and resumes when the answer is sent. The answer is saved as a lead through the lead route (checked against the stand-in database, not Postgres): answer text under the question wording, Consent Yes, a "Video question" message; analytics get an answer event with no text. There is no right or wrong scoring and no per-answer routing: a right and a wrong choice are two recorded answers.)
- **VP-065 Branching Video Experiences** (implemented; Choices appear at the end of a clip (not mid-clip). Start over is the way back; Watch again replays the same clip, or restarts the whole path on a final clip. Each choice sends one seek event carrying the clip id (stored in the stand-in database); the Analytics screen that shows them was not re-run. Chromium only.)
- **VP-066 Video Playlist Sections** (implemented; The next clip is offered as an "Up next" button on the end screen (it then plays by itself); there is no timer that advances on its own and no previous button: go back by choosing an earlier clip in the list. Watch again on the last clip restarts from clip 1.)
- **VP-067 Picture-in-Picture Playback** (implemented; Shown only where the browser supports it; the jsdom test cannot exercise the real button.)
- **VP-068 Advanced Playback Controls** (implemented; Quality choices are extra renditions of the same video the owner lists (one per line); there is no adaptive streaming (HLS levels). Speed was already in the player. Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser.)

## Leads

- **VP-069 Conditional Form Fields** (implemented)
- **VP-070 Multi-Step Lead Forms** (implemented)
- **VP-071 Progressive Profiling** (partial; Boxes a personal link already answers (name, company and similar) are hidden and still sent with the lead (puck/components.jsx); an anonymous visitor is asked everything. Read from the code; not yet shown in a browser.)
- **VP-072 Lead Qualification Questions** (implemented; The questions chosen in Form and scoring are asked on the public form after the form's own boxes (a key the form already asks is not repeated); the scoring rules stay on the server. A question mark and other punctuation in a label is dropped from the stored answer key (the lead route rejects such keys). Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser.)
- **VP-073 Rule-Based Lead Scoring** (implemented; Measures match with your own criteria, not purchase likelihood.)
- **VP-074 Lead Magnet Delivery** (implemented)
- **VP-075 Interactive Video Forms** (implemented)
- **VP-076 Personalized Thank-You Pages** (implemented)
- **VP-077 Appointment Booking** (existing; Confirmed bookings need a booking integration and server-side confirmation.)
- **VP-078 Lead Deduplication** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-079 Lead Source Attribution** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-080 Lead Delivery and Sync** (existing)

## Sales

- **VP-081 Video Sales Letter Pages** (partial; Existing designs are categorised; a dedicated picker filter and new designs are not built.)
- **VP-082 Product Demonstration Pages** (partial; Existing designs are categorised; a dedicated picker filter and new designs are not built.)
- **VP-083 Service Proposal Pages** (partial; Existing designs are categorised; a dedicated picker filter and new designs are not built.)
- **VP-084 Interactive Pricing Sections** (implemented)
- **VP-085 Verified Countdown Offers** (implemented; Counts down to a time you set; it does not enforce the offer.)
- **VP-086 External Checkout Buttons** (implemented)
- **VP-087 Product Purchase CTAs** (implemented)
- **VP-088 Interactive Savings Calculator** (implemented)
- **VP-089 Personalized Proposal Acceptance** (implemented; Records who accepted, when, which version and a short id of the text shown, as a lead through the existing lead endpoint. It is an acknowledgment, not a legally binding signature.)
- **VP-090 Conversion Action Rules** (partial; After-submit actions only; no general rules engine.)

## Analytics

- **VP-091 Advanced Visitor Analytics** (partial; Per-visitor detail needs the server to record interaction events. Until then the panel shows totals and says so.)
- **VP-092 Video Watch Analytics** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-093 Video Drop-Off Reports** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-094 CTA Performance** (implemented; Click rate when shown is measured for timed buttons, hotspots, questions and the in-video button (shown once per cue per visit; ids only), with its own "Interactive video cues" table that names each cue from the saved design and says plainly when nothing was shown. Forms inside the video open by themselves and have no click rate. Page buttons are always on the page, so they show clicks only. Reads the visit-events table and shows totals only until it exists.)
- **VP-095 Lead Form Conversion** (partial; Totals-level conversion works today; per-form detail needs events.)
- **VP-096 Form Abandonment** (implemented; Shows how far visitors got in each page form and where they stopped (the number of the box reached), and the last box touched by NAME before leaving a started form, with counts (never what was typed; names are checked on the server). The in-video form is counted as started or sent only. Reads the visit-events table and shows totals only until it exists.)
- **VP-097 Enhanced Click Heatmaps** (existing)
- **VP-098 Scroll Depth Analytics** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-099 Device Analytics** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-100 Traffic Source Analytics** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-101 Individual Prospect Engagement** (existing)
- **VP-102 Conversion Funnel Reports** (implemented; Totals funnel today; per-visitor funnel needs events.)
- **VP-103 A/B Testing** (implemented; A running test gives each browser a sticky version (headline, sub headline, button text or video of up to 3 other versions) from a random first-party id kept in that browser, shows the version in the page before the first view is sent, and records one exposure per visit with the version on every later event; Do Not Track, Global Privacy Control, opt-out and personal links always get the original and store nothing. Pages with no test render exactly as before. Results name a winner only with enough data and show an empty state until visitors were assigned. Reads the visit-events table.)
- **VP-104 Page Performance Recommendations** (implemented; Observations with evidence; no promised lift.)

## Publishing

- **VP-105 Custom Page Slugs** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-106 SEO Page Titles** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-107 Meta Descriptions** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-108 Social Sharing Previews** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-109 QR Code Sharing** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-110 Responsive Embed Controls** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-111 Public and Private Pages** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-112 Scheduled Publishing** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-113 Page Expiration** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)
- **VP-114 Branded Sharing Assets** (partial; QR and social image settings exist; branded asset generation is not built.)
- **VP-134 Publication Quality Gate** (partial; Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only)

## Campaigns

- **VP-115 Bulk Business Import** (partial; Works from your saved customers; no spreadsheet-of-businesses importer.)
- **VP-116 Bulk Business Profile Reuse** (implemented)
- **VP-117 Bulk Page Preparation** (partial; Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).)
- **VP-118 Bulk Video Assignment** (implemented; Library videos are manual-only: the owner picks one per contact, because a library video carries no business and is never matched by company. A video made for a specific company still matches automatically.)
- **VP-119 Bulk Personalized Links** (implemented)
- **VP-120 Campaign Readiness Report** (implemented)
- **VP-121 Batch Progress** (implemented)
- **VP-122 Cancel and Resume** (implemented; Batches resume from this browser only.)
- **VP-123 Retry Failed Pages** (implemented)
- **VP-124 Campaign Export** (implemented)

## Performance

- **VP-125 Automatic Image Optimization** (implemented; On request for a picked picture; never automatic.)
- **VP-126 Lazy Image Loading** (implemented)
- **VP-127 Lazy Video Loading** (implemented; The first player on a page loads its metadata at once; every later one uses preload none until it is within 300 px of the screen or played. The poster is only what the page provides. Measured on the network in Chromium: Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser.)
- **VP-128 Responsive Images** (partial; Opt-in per image; only for hosts that really resize.)
- **VP-129 Adaptive Page Layouts** (existing)
- **VP-130 Page Speed Diagnostics** (implemented; Measures the editor page in your browser; not a lab benchmark. Safari reports no LCP or INP. Verified with a mocked PerformanceObserver, not in a real browser.)
- **VP-131 Automatic Draft Recovery** (implemented)
- **VP-132 Broken Asset Detection** (implemented)
- **VP-133 Reduced Motion Support** (partial; Applied to the new interactive layer; older design animations are unchanged (the quality check now warns when a page animates with no reduced-motion rule).)
