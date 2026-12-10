# Video Pages real-browser test report

Real Chromium against the running app at desktop (1500px), tablet (768px) and phone (390px) widths, with a stand-in backend and a fixed signed-out test session. Nothing here ran on production, signed in, or against the live discovery service. Result files: `docs/video-pages/browser-results/`. Regenerate with `node scripts/video-pages-browser-report.mjs`.

Checks: 928 of 928 passed. Features fully browser-tested: 80. Tested in part: 49. Not testable in a browser: 5. Failing: 1. Not covered: 1.

"Not testable" means the behaviour lives on the server (not wired yet, by decision), needs a signed-in session or a live third-party service, or is not rendered on Puck pages. Those features are not advertised.

| ID | Feature | Status | Browser result | First reason not testable |
|---|---|---|---|---|
| VP-001 | Find My Business | implemented | browser-tested in part (30 checks); rest not testable | Live discovery of a real public site needs the shared discovery service and public internet; here only the UI behaviour against stand-in answers is tested (invalid input, request b |
| VP-002 | Deep Website Discovery | partial | browser-tested in part (7 checks); rest not testable | Deep/authorised scope selection cannot be driven: the UI always runs a quick read and the request body carries only {websiteUrl}; there is no scope control and the deeper service u |
| VP-003 | Complete Business Profile | partial | browser-tested (17 checks) |  |
| VP-004 | Product Discovery | partial | browser-tested (4 checks) |  |
| VP-005 | Service Discovery | partial | browser-tested in part (4 checks); rest not testable | Per-service images on the page: the existing card sections have no image field, so service images stay in the saved profile only; the page-level association cannot be asserted in a |
| VP-006 | Business Image Discovery | implemented | browser-tested (18 checks) |  |
| VP-007 | Business Video Discovery | partial | browser-tested in part (1 checks); rest not testable | Verifying that a discovered video is public, rights-cleared and playable, and importing it through the library, needs the live service and is not built in the UI (a video shows as  |
| VP-008 | Offer Discovery | partial | browser-tested (3 checks) |  |
| VP-009 | Contact Discovery | partial | browser-tested (4 checks) |  |
| VP-010 | Location Discovery | partial | browser-tested (1 checks) |  |
| VP-011 | Testimonial Discovery | partial | browser-tested (5 checks) |  |
| VP-012 | Shared Business Profiles | partial | browser-tested in part (3 checks); rest not testable | Reusing a profile saved by Personalization or Video Outreach (shared, private-isolated profiles) is not built, and the server-side no-new-worker-task guarantee needs the live servi |
| VP-013 | Website-to-Video-Page | partial | browser-tested (8 checks) |  |
| VP-014 | Automatic Template Matching | implemented | browser-tested (9 checks) |  |
| VP-015 | Automatic Page Headlines | implemented | browser-tested (15 checks) |  |
| VP-016 | Automatic Page Descriptions | implemented | browser-tested (8 checks) |  |
| VP-017 | Automatic Product Sections | partial | browser-tested (2 checks) |  |
| VP-018 | Automatic Service Sections | partial | browser-tested (3 checks) |  |
| VP-019 | Automatic Business Galleries | partial | browser-tested (4 checks) |  |
| VP-020 | Automatic FAQ Sections | partial | browser-tested (2 checks) |  |
| VP-021 | Automatic Offer Sections | partial | browser-tested (2 checks) |  |
| VP-022 | Automatic Contact Sections | implemented | browser-tested (4 checks) |  |
| VP-023 | Automatic Logo Import | implemented | browser-tested (5 checks) |  |
| VP-024 | Logo Variations | implemented | not testable in a browser | Logo variations: rankLogoVariants() exists but no screen offers logo variants or a light/dark preview, so there is nothing to drive in a browser (unit tests only). |
| VP-025 | Brand Color Import | implemented | browser-tested (5 checks) |  |
| VP-026 | Brand Typography Import | implemented | browser-tested (3 checks) |  |
| VP-027 | Brand Imagery Library | partial | browser-tested in part (3 checks); rest not testable | A brand imagery library shared across pages / the media picker is not built; only persistence of approved pictures on the page is browser-tested. |
| VP-028 | Brand Messaging | implemented | browser-tested (4 checks) |  |
| VP-029 | Brand Tone Suggestions | implemented | browser-tested in part (3 checks); rest not testable | Website-derived tone suggestion (inferTone) is not connected to any screen; only the manual tone choice and its guidance are browser-tested (see the failing persistence check). |
| VP-030 | Automatic Theme Recommendations | implemented | browser-tested (2 checks) |  |
| VP-031 | Reusable Page Brand Kits | partial | browser-tested in part (10 checks); rest not testable | Reusing a brand kit on a NEW page is not wired (no config.brandKit, no kit picker); only the profile kept on the page and its reload are browser-tested. |
| VP-032 | Brand Profile Refresh | implemented | browser-tested (11 checks) |  |
| VP-033 | Enhanced Responsive Preview | existing | browser-tested (6 checks) |  |
| VP-034 | Undo and Redo | existing | browser-tested (4 checks) |  |
| VP-035 | Automatic Draft Saving | partial | browser-tested (14 checks) |  |
| VP-036 | Page Version History | partial | browser-tested (11 checks) |  |
| VP-037 | Duplicate Sections | existing | browser-tested (4 checks) |  |
| VP-038 | Saved Section Library | partial | not testable in a browser | COVERED ELSEWHERE: browser-tested in scripts/e2e-video-pages/library.cjs (save, reload, add to page, owner isolation, delete); not duplicated here. Needs the signed-in owner id, so |
| VP-039 | Reusable Page Templates | partial | not testable in a browser | COVERED ELSEWHERE: browser-tested in scripts/e2e-video-pages/library.cjs (template saved without publish settings, video link or contacts; shown in the picker list); the picker tab |
| VP-040 | Section Visibility Controls | implemented | browser-tested (17 checks) |  |
| VP-041 | Advanced Image Positioning | implemented | browser-tested (6 checks) |  |
| VP-042 | Layout Quality Checker | implemented | browser-tested (5 checks) |  |
| VP-043 | Accessibility Checker | implemented | browser-tested (7 checks) |  |
| VP-044 | Prepublication Checklist | partial | browser-tested in part (8 checks); rest not testable | The matching server-side refusal of critical issues is not in the code (no API route calls checkPage/criticalIssues) and the owner routes need a signed-in Clerk session, so it cann |
| VP-045 | Personalized Headlines | existing | browser-tested (11 checks) |  |
| VP-046 | Personalized Business Logos | partial | browser-tested in part (3 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-047 | Personalized Brand Colors | partial | browser-tested in part (18 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-048 | Personalized Hero Images | partial | browser-tested in part (4 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-049 | Personalized Videos | existing | browser-tested (8 checks) |  |
| VP-050 | Personalized Product Galleries | partial | browser-tested in part (4 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-051 | Personalized Service Sections | partial | browser-tested in part (3 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-052 | Personalized Offers | partial | browser-tested in part (3 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-053 | Personalized CTA Messaging | partial | browser-tested in part (5 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-054 | Conditional Page Content | implemented | browser-tested (12 checks) |  |
| VP-055 | Individual Prospect Preview | existing | browser-tested (4 checks) |  |
| VP-056 | Bulk Page Personalization | partial | browser-tested in part (71 checks); rest not testable | Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: not |
| VP-057 | Multiple Timed CTAs | implemented | browser-tested (27 checks) |  |
| VP-058 | Interactive Product Hotspots | implemented | browser-tested (11 checks) |  |
| VP-059 | Interactive Service Hotspots | implemented | browser-tested (3 checks) |  |
| VP-060 | Timed Lead Forms | implemented | browser-tested (8 checks) |  |
| VP-061 | Video Chapters | implemented | browser-tested (5 checks) |  |
| VP-062 | Interactive Transcript | existing | not testable in a browser | The interactive transcript lives in the legacy template renderer (config.transcript, parseTranscript). The public route app/p/[slug] renders only config.puck and returns 404 for a  |
| VP-063 | Video End Screens | implemented | browser-tested (6 checks) |  |
| VP-064 | Interactive Questions | implemented | browser-tested in part (3 checks); rest not testable | Storing a viewer's answer needs the server to record interaction events (FEATURE_MATRIX VP-064: "Answers are not stored until the server records interaction events"); the browser c |
| VP-065 | Branching Video Experiences | implemented | browser-tested in part (10 checks); rest not testable | Per-clip analytics for branching (which path was chosen, which clip was watched) cannot be observed: the player emits fire("branch")/fire("playlist") to handlers.onInteraction, and |
| VP-066 | Video Playlist Sections | implemented | browser-tested (9 checks) |  |
| VP-067 | Picture-in-Picture Playback | implemented | browser-tested (5 checks) |  |
| VP-068 | Advanced Playback Controls | implemented | browser-tested (7 checks) |  |
| VP-069 | Conditional Form Fields | implemented | browser-tested (11 checks) |  |
| VP-070 | Multi-Step Lead Forms | implemented | browser-tested (14 checks) |  |
| VP-071 | Progressive Profiling | partial | browser-tested (10 checks) |  |
| VP-072 | Lead Qualification Questions | implemented | browser-tested (13 checks) |  |
| VP-073 | Rule-Based Lead Scoring | implemented | browser-tested (10 checks) |  |
| VP-074 | Lead Magnet Delivery | implemented | browser-tested in part (6 checks); rest not testable | The "existing email integration" way of delivering a lead magnet (an email sent after a successful submit) is a server-side step that needs an ESP key; only the download-button rou |
| VP-075 | Interactive Video Forms | implemented | browser-tested (5 checks) |  |
| VP-076 | Personalized Thank-You Pages | implemented | browser-tested (8 checks) |  |
| VP-077 | Appointment Booking | existing | browser-tested in part (2 checks); rest not testable | A confirmed appointment (as opposed to a click on the booking link) needs a booking integration and server-side confirmation from the calendar provider; the stand-in stack has neit |
| VP-078 | Lead Deduplication | partial | browser-tested in part (6 checks); rest not testable | Server-side de-duplication (unique page + submission id; a different submission from the same e-mail is kept and flagged when the Leads list is read) exists in server/leadStore.js  |
| VP-079 | Lead Source Attribution | partial | browser-tested in part (6 checks); rest not testable | The lead route now stores the sanitized attribution (utm tags, referring host, landing path, variant) with the lead; that is verified through the real route in features-events.cjs. |
| VP-080 | Lead Delivery and Sync | existing | not testable in a browser | Lead delivery and sync (signed webhooks, retries, delivery status, tenant isolation) run on the server after the lead is saved (server/leadsHeat.js deliverLead) and are configured  |
| VP-081 | Video Sales Letter Pages | partial | browser-tested (2 checks) |  |
| VP-082 | Product Demonstration Pages | partial | browser-tested (2 checks) |  |
| VP-083 | Service Proposal Pages | partial | browser-tested (5 checks) |  |
| VP-084 | Interactive Pricing Sections | implemented | browser-tested (7 checks) |  |
| VP-085 | Verified Countdown Offers | implemented | browser-tested (10 checks) |  |
| VP-086 | External Checkout Buttons | implemented | browser-tested (6 checks) |  |
| VP-087 | Product Purchase CTAs | implemented | browser-tested (3 checks) |  |
| VP-088 | Interactive Savings Calculator | implemented | browser-tested (10 checks) |  |
| VP-089 | Personalized Proposal Acceptance | implemented | browser-tested (4 checks) |  |
| VP-090 | Conversion Action Rules | partial | browser-tested in part (13 checks); rest not testable | A same-page redirect loop guard is implemented in sanitizeAfterSubmit (unit-tested) but the form uses afterSubmitPlan, which accepts any https redirect for the page-wide rule; on t |
| VP-091 | Advanced Visitor Analytics | partial | browser-tested in part (15 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-092 | Video Watch Analytics | partial | browser-tested in part (5 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-093 | Video Drop-Off Reports | partial | browser-tested in part (8 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-094 | CTA Performance | implemented | browser-tested in part (16 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-095 | Lead Form Conversion | partial | browser-tested in part (3 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-096 | Form Abandonment | implemented | browser-tested in part (20 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-097 | Enhanced Click Heatmaps | existing | browser-tested in part (13 checks); rest not testable | (part) "Version-aware overlay" is not implemented in HeatPanel (no page revision is requested or shown); the 40x40 cells, viewport/range filters, privacy threshold wording and ifra |
| VP-098 | Scroll Depth Analytics | partial | browser-tested in part (7 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-099 | Device Analytics | partial | browser-tested in part (5 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-100 | Traffic Source Analytics | partial | browser-tested in part (2 checks); rest not testable | [Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot obse |
| VP-101 | Individual Prospect Engagement | existing | browser-tested in part (3 checks); rest not testable | (part) Consent and retention rules are not part of the product yet and cannot be tested; per-contact activity (Personal links tab, heat table) and refusal to a signed-out browser a |
| VP-102 | Conversion Funnel Reports | implemented | browser-tested (17 checks) |  |
| VP-103 | A/B Testing | implemented | browser-tested in part (39 checks); rest not testable | (part) Setting up arms and assigning visitors on the live page is not built (reporting only), so stable random assignment and ab_exposure recording cannot be exercised in a browser |
| VP-104 | Page Performance Recommendations | implemented | browser-tested in part (13 checks); rest not testable | (part) Rules are tested from totals and from mocked events; the "evidence" object each rule carries is not rendered, only the numbers inside the sentence. |
| VP-105 | Custom Page Slugs | partial | browser-tested in part (30 checks); rest not testable | Slug uniqueness/collision handling needs the deferred landing_page_slugs claim table and a server route; the editor only validates format. Nothing exists to exercise in a browser. |
| VP-106 | SEO Page Titles | partial | browser-tested in part (12 checks); rest not testable | Enforcement items for VP-105..114 are reported as FAILED checks above (not "not testable"): the public route was loaded with seeded published pages carrying these settings and the  |
| VP-107 | Meta Descriptions | partial | browser-tested (8 checks) |  |
| VP-108 | Social Sharing Previews | partial | browser-tested (8 checks) |  |
| VP-109 | QR Code Sharing | partial | browser-tested (13 checks) |  |
| VP-110 | Responsive Embed Controls | partial | browser-tested (17 checks) |  |
| VP-111 | Public and Private Pages | partial | browser-tested (13 checks) |  |
| VP-112 | Scheduled Publishing | partial | browser-tested (14 checks) |  |
| VP-113 | Page Expiration | partial | browser-tested (13 checks) |  |
| VP-114 | Branded Sharing Assets | partial | browser-tested in part (1 checks); rest not testable | Branded sharing assets are not built (matrix: "QR and social image settings exist; branded asset generation is not built"): there is no branded QR/thumbnail composition, export or  |
| VP-115 | Bulk Business Import | partial | browser-tested in part (3 checks); rest not testable | (part) There is no "spreadsheet of businesses" importer or Business Finder feed in this tab; CSV contacts import and the saved-customers source are tested. Cross-owner isolation is |
| VP-116 | Bulk Business Profile Reuse | implemented | browser-tested in part (3 checks); rest not testable | (part) Cached public profiles and approved private profiles are not wired into the tab: profiles come only from each saved customer's own record. "Cache scope" cannot be tested; th |
| VP-117 | Bulk Page Preparation | partial | browser-tested in part (6 checks); rest not testable | (part) Per-contact page variants are computed in memory only; nothing stores them (no variant is written to the contacts), so preparation can be checked as a readiness report, boun |
| VP-118 | Bulk Video Assignment | implemented | browser-tested in part (7 checks); rest not testable | (part) PageEditor does not pass `videos` to ContactsTab, so the video section is invisible in the real editor; it is tested only through the component harness. Matches are also not |
| VP-119 | Bulk Personalized Links | implemented | browser-tested (5 checks) |  |
| VP-120 | Campaign Readiness Report | implemented | browser-tested (14 checks) |  |
| VP-121 | Batch Progress | implemented | browser-tested (8 checks) |  |
| VP-122 | Cancel and Resume | implemented | browser-tested in part (8 checks); rest not testable | (part) Scale-to-zero/restart of a server job and ownership of a durable job are not applicable: the checkpoint lives in this browser's localStorage (reload and closed-tab cases are |
| VP-123 | Retry Failed Pages | implemented | browser-tested (6 checks) |  |
| VP-124 | Campaign Export | implemented | browser-tested (7 checks) |  |
| VP-125 | Automatic Image Optimization | implemented | browser-tested (10 checks) |  |
| VP-126 | Lazy Image Loading | implemented | browser-tested (4 checks) |  |
| VP-127 | Lazy Video Loading | partial | browser-tested in part (1 checks); rest not testable | The lazy part (preload "none" and loading a clip only when it scrolls near the viewport, via observeNear/videoPreload) is not wired into the video player: the matrix says "the vide |
| VP-128 | Responsive Images | partial | browser-tested (3 checks) |  |
| VP-129 | Adaptive Page Layouts | existing | browser-tested (1 checks) |  |
| VP-130 | Page Speed Diagnostics | implemented | browser-tested (7 checks) |  |
| VP-131 | Automatic Draft Recovery | implemented | browser-tested (14 checks) |  |
| VP-132 | Broken Asset Detection | implemented | browser-tested in part (9 checks); rest not testable | An http:// picture is not reported at all: collectAssets only gathers https URLs, so the "Not a secure (https) link" branch of the panel is unreachable from page data (observed: th |
| VP-133 | Reduced Motion Support | partial | browser-tested in part (4 checks); rest not testable | Older design animations are not covered by reduced motion (the matrix lists VP-133 as partial: "Applied to the new interactive layer; older design animations are unchanged"); only  |
| VP-134 | Publication Quality Gate | partial | browser-tested in part (20 checks); rest not testable | The server-side half ("critical validations enforced on server") cannot be browser-tested: PATCH /api/landing-pages/<id> needs a signed-in Clerk owner and the real route; the dummy |
