/**
 * Single source of truth for the Video Pages enhancement matrix (VP-001..VP-134).
 * `node scripts/video-pages-features.mjs --write` regenerates docs/marketing/video-pages/FEATURE_MANIFEST.json and
 * docs/video-pages/FEATURE_MATRIX.md. `--check` fails if an id is missing or a status is not allowed.
 *
 * Status meanings (honest, not aspirational):
 *   implemented  working UI + logic in this repo, covered by unit/jsdom tests. Browser-verified only where "verification" says so.
 *   existing     already shipped before this work; kept, with regression tests.
 *   partial      UI and logic exist but part of the effect needs the deferred server wiring (see "limitation").
 *   depends      UI and mapping exist; live data needs the shared discovery backend, not verified from this environment.
 *   not_built    not implemented.
 * "advertisable" is true only when a feature was exercised in a real browser (verification includes "browser").
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TITLES = {
  "VP-001": "Find My Business",
  "VP-002": "Deep Website Discovery",
  "VP-003": "Complete Business Profile",
  "VP-004": "Product Discovery",
  "VP-005": "Service Discovery",
  "VP-006": "Business Image Discovery",
  "VP-007": "Business Video Discovery",
  "VP-008": "Offer Discovery",
  "VP-009": "Contact Discovery",
  "VP-010": "Location Discovery",
  "VP-011": "Testimonial Discovery",
  "VP-012": "Shared Business Profiles",
  "VP-013": "Website-to-Video-Page",
  "VP-014": "Automatic Template Matching",
  "VP-015": "Automatic Page Headlines",
  "VP-016": "Automatic Page Descriptions",
  "VP-017": "Automatic Product Sections",
  "VP-018": "Automatic Service Sections",
  "VP-019": "Automatic Business Galleries",
  "VP-020": "Automatic FAQ Sections",
  "VP-021": "Automatic Offer Sections",
  "VP-022": "Automatic Contact Sections",
  "VP-023": "Automatic Logo Import",
  "VP-024": "Logo Variations",
  "VP-025": "Brand Color Import",
  "VP-026": "Brand Typography Import",
  "VP-027": "Brand Imagery Library",
  "VP-028": "Brand Messaging",
  "VP-029": "Brand Tone Suggestions",
  "VP-030": "Automatic Theme Recommendations",
  "VP-031": "Reusable Page Brand Kits",
  "VP-032": "Brand Profile Refresh",
  "VP-033": "Enhanced Responsive Preview",
  "VP-034": "Undo and Redo",
  "VP-035": "Automatic Draft Saving",
  "VP-036": "Page Version History",
  "VP-037": "Duplicate Sections",
  "VP-038": "Saved Section Library",
  "VP-039": "Reusable Page Templates",
  "VP-040": "Section Visibility Controls",
  "VP-041": "Advanced Image Positioning",
  "VP-042": "Layout Quality Checker",
  "VP-043": "Accessibility Checker",
  "VP-044": "Prepublication Checklist",
  "VP-045": "Personalized Headlines",
  "VP-046": "Personalized Business Logos",
  "VP-047": "Personalized Brand Colors",
  "VP-048": "Personalized Hero Images",
  "VP-049": "Personalized Videos",
  "VP-050": "Personalized Product Galleries",
  "VP-051": "Personalized Service Sections",
  "VP-052": "Personalized Offers",
  "VP-053": "Personalized CTA Messaging",
  "VP-054": "Conditional Page Content",
  "VP-055": "Individual Prospect Preview",
  "VP-056": "Bulk Page Personalization",
  "VP-057": "Multiple Timed CTAs",
  "VP-058": "Interactive Product Hotspots",
  "VP-059": "Interactive Service Hotspots",
  "VP-060": "Timed Lead Forms",
  "VP-061": "Video Chapters",
  "VP-062": "Interactive Transcript",
  "VP-063": "Video End Screens",
  "VP-064": "Interactive Questions",
  "VP-065": "Branching Video Experiences",
  "VP-066": "Video Playlist Sections",
  "VP-067": "Picture-in-Picture Playback",
  "VP-068": "Advanced Playback Controls",
  "VP-069": "Conditional Form Fields",
  "VP-070": "Multi-Step Lead Forms",
  "VP-071": "Progressive Profiling",
  "VP-072": "Lead Qualification Questions",
  "VP-073": "Rule-Based Lead Scoring",
  "VP-074": "Lead Magnet Delivery",
  "VP-075": "Interactive Video Forms",
  "VP-076": "Personalized Thank-You Pages",
  "VP-077": "Appointment Booking",
  "VP-078": "Lead Deduplication",
  "VP-079": "Lead Source Attribution",
  "VP-080": "Lead Delivery and Sync",
  "VP-081": "Video Sales Letter Pages",
  "VP-082": "Product Demonstration Pages",
  "VP-083": "Service Proposal Pages",
  "VP-084": "Interactive Pricing Sections",
  "VP-085": "Verified Countdown Offers",
  "VP-086": "External Checkout Buttons",
  "VP-087": "Product Purchase CTAs",
  "VP-088": "Interactive Savings Calculator",
  "VP-089": "Personalized Proposal Acceptance",
  "VP-090": "Conversion Action Rules",
  "VP-091": "Advanced Visitor Analytics",
  "VP-092": "Video Watch Analytics",
  "VP-093": "Video Drop-Off Reports",
  "VP-094": "CTA Performance",
  "VP-095": "Lead Form Conversion",
  "VP-096": "Form Abandonment",
  "VP-097": "Enhanced Click Heatmaps",
  "VP-098": "Scroll Depth Analytics",
  "VP-099": "Device Analytics",
  "VP-100": "Traffic Source Analytics",
  "VP-101": "Individual Prospect Engagement",
  "VP-102": "Conversion Funnel Reports",
  "VP-103": "A/B Testing",
  "VP-104": "Page Performance Recommendations",
  "VP-105": "Custom Page Slugs",
  "VP-106": "SEO Page Titles",
  "VP-107": "Meta Descriptions",
  "VP-108": "Social Sharing Previews",
  "VP-109": "QR Code Sharing",
  "VP-110": "Responsive Embed Controls",
  "VP-111": "Public and Private Pages",
  "VP-112": "Scheduled Publishing",
  "VP-113": "Page Expiration",
  "VP-114": "Branded Sharing Assets",
  "VP-115": "Bulk Business Import",
  "VP-116": "Bulk Business Profile Reuse",
  "VP-117": "Bulk Page Preparation",
  "VP-118": "Bulk Video Assignment",
  "VP-119": "Bulk Personalized Links",
  "VP-120": "Campaign Readiness Report",
  "VP-121": "Batch Progress",
  "VP-122": "Cancel and Resume",
  "VP-123": "Retry Failed Pages",
  "VP-124": "Campaign Export",
  "VP-125": "Automatic Image Optimization",
  "VP-126": "Lazy Image Loading",
  "VP-127": "Lazy Video Loading",
  "VP-128": "Responsive Images",
  "VP-129": "Adaptive Page Layouts",
  "VP-130": "Page Speed Diagnostics",
  "VP-131": "Automatic Draft Recovery",
  "VP-132": "Broken Asset Detection",
  "VP-133": "Reduced Motion Support",
  "VP-134": "Publication Quality Gate",
};

const U = 'unit', D = 'unit+dom';
const E = (status, area, where, tests, limitation = '', verification = D) => ({ status, area, where, tests, limitation, verification });
const SRV_ENFORCED = 'Enforced on the server once supabase/migrations/20261210000000_landing_page_publish.sql is applied; verified in a browser against a stand-in backend only';
const SERVER_PERSONAL = 'Resolved on the server for the contact\'s opaque link only (src/lib/landingPages/server/contactVariant.js resolvePublicContact, app/p/[slug]/page.tsx): allow-listed tokens and variant keys only, pictures the saved profile lists as unapproved are removed, a turned-off link shows the standard page. Covered by jsdom/stand-in database tests only; not browser-verified, and pictures that are not in the page profile (a prospect profile) rely on the owner approving them in the campaign panel.';
const MIG = 'Needs supabase/migrations/20261210120000_landing_page_interactions.sql applied (not applied by this change); until then the lead and event routes fall back to the old shape and the panel shows totals only. Not checked in a browser.';
const MIG_PUB = 'Enforced on the server (the save route, the public page, and the public lead and event routes) once supabase/migrations/20261210000000_landing_page_publish.sql is applied; not applied by this change and not checked in a browser.';
const SRV = 'Needs the deferred server wiring (sanitized storage is in place; enforcement and collection are not).';
const DISC_LIVE = 'Verified live on production (deep read through the shared Beam worker, python.org and example.com): pictures found and shown for review. Not yet seen live: business text fields (name, hours, offers), a real small-business site, and the complete-profile scope. Sites that block automated access return an error by design.';
const DISC = DISC_LIVE;
const DISC_UI = 'src/apps/video-pages/useBusinessDiscovery.ts, BusinessProfileReview.tsx, src/lib/landingPages/enhance/businessProfile.js';
const PATCH = 'src/lib/landingPages/enhance/profilePatch.js, src/apps/video-pages/BusinessProfilePanel.tsx';
const BRAND = 'src/lib/landingPages/enhance/brand.js, src/apps/video-pages/BusinessProfilePanel.tsx';
const PRES = 'src/lib/landingPages/enhance/variants.js, src/lib/landingPages/enhance/campaign.js, src/apps/video-pages/CampaignPanel.tsx';
const PLAYER = 'src/lib/landingPages/puck/interactiveLayer.jsx, enhance/interactive.js';
const FORM = 'src/lib/landingPages/enhance/formRules.js, puck/components.jsx (LeadFormBody)';
const SALES = 'src/lib/landingPages/enhance/sales.js, puck/salesBlocks.jsx';
const AN = 'src/lib/landingPages/enhance/analyticsModel.js, src/apps/video-pages/InsightsPanel.tsx';
const PUB = 'src/lib/landingPages/enhance/publishing.js, src/apps/video-pages/PublishPanel.tsx';
const T_PROFILE = 'enhanceProfile.test.js, businessProfile.test.tsx';

const FACT_T = 'videosOffersContacts.test.js, factsReview.test.tsx, features-task03.cjs, services/scrapling-worker/tests/test_videos_offers_contacts.py';
const CAT_T = 'catalogDiscovery.test.js, catalogReview.test.tsx, features-task02.cjs, services/scrapling-worker/tests/test_catalog_items.py';

export const FEATURES = {
  'VP-001': E('implemented', 'Discovery', DISC_UI + ', discoveryModes.js (website validation, cache key), LandingPagePickerModal.tsx ("Create from website", "Saved business"), createFrom.js', T_PROFILE + ', discoveryModes.test.js, discoveryTask01.test.tsx, features-task01.cjs', 'Browser-verified against a local stand-in for the worker and Supabase, not a live worker run (none was authorised in this pass). Live: a deep read of a public site worked earlier on production; a real small-business site and sites that block automated access are untested. No separate Business Finder entry exists in the picker.'),
  'VP-002': E('implemented', 'Discovery', DISC_UI + ', discoveryModes.js, DiscoveryStatus.tsx, discoveryRecovery.ts, app/api/personalization/discover-assets/cancel/route.ts', T_PROFILE + ', discoveryModes.test.js, discoveryTask01.test.tsx, discover-assets-cancel.vitest.test.ts, features-task01.cjs', 'Quick 4/40, Deep 15/100, Complete 30/200 (pages/assets), all inside the server ceilings of 40 pages and 200 assets (route clamps 1..50 / 6..200, worker caps complete_profile at 40 pages). Progress, partial results, Cancel (browser abort plus the owner-checked server cancel), Retry, cache reuse, stale-response guard and IndexedDB recovery are browser-verified against a local stand-in for the worker; no live worker run was authorised, so real crawl timings and the Complete scope on a real site are unseen.'),
  'VP-003': E('implemented', 'Discovery', DISC_UI + ', workerProfile.js, savedProfile.js (selling points, calls to action, social links, brand wording and fonts, extra facts, worker meta, published ratings, events, team names and roles, headlines and industry hints are saved and shown for review, each with its source and its own tick)', T_PROFILE + ', workerFactsPersist.test.js, workerFactsPhase26.test.js, workerFactsReview.test.tsx, workerFactsBridge.test.ts, discoveryModes.test.js, features-task01.cjs', 'Edit, add your own items, approve, save, reopen after reload, refresh with a visible diff that keeps typed edits and typed items, and two-business isolation are browser-verified against a local stand-in for the worker and Supabase. Worker output was checked as a fixture, not a live complete-profile run. ' + DISC),
  'VP-004': E('implemented', 'Discovery', DISC_UI + ' (product review: description, price and currency only when published, pictures, source and read time; edit, add, remove, approve; duplicates merged; removed items stay removed after a refresh), profilePatch.js (approved products reach the page), savedProfile.js, services/scrapling-worker/business_extractor.py (card descriptions, every product picture linked)', T_PROFILE + ', ' + CAT_T, 'Browser-verified in Chromium against a local stand-in for the worker and Supabase (review, edit, remove, approve, save, reload, refresh keeps typed edits, two-business isolation). The worker change (product card descriptions, linking every published product picture) has Python tests but was NOT deployed or run live. ' + DISC),
  'VP-005': E('implemented', 'Discovery', DISC_UI + ' (service review: description, picture, published price, source and read time; edit, add, remove, approve; typed services kept across a refresh), profilePatch.js (approved services reach the page), services/scrapling-worker/business_extractor.py (headed service lists such as "Our services", with their pictures)', T_PROFILE + ', ' + CAT_T, 'Browser-verified in Chromium against a local stand-in for the worker and Supabase. Headed service lists are a new worker extractor with Python tests; it is NOT deployed and has not run on a live site, so until the worker is redeployed only JSON-LD Service / OfferCatalog services arrive from production. ' + DISC),
  'VP-006': E('implemented', 'Discovery', DISC_UI + ' (asset grid: category filter, size, source page, link to its product or service, rights, approval, broken-picture handling, 120-picture bound), enhance/profileImages.js, puck/ImageField.jsx and MediaChooser.tsx (approved pictures offered in the media chooser), profilePatch.js (approved pictures on the page)', T_PROFILE + ', ' + CAT_T, 'Browser-verified in Chromium against a local stand-in (features-task02.cjs, features-brand.cjs: Hero, About and gallery pictures, a dead link, a blocked video poster host): only approved, rights-cleared pictures reach the Puck page and the picture chooser, and the choices survive save and reload. Approved pictures are offered in the editor\'s chooser by address; they are not copied into the studio asset library. ' + DISC),
  'VP-007': E('implemented', 'Discovery', DISC_UI + ' (video review: title, picture, kind, source page and read time; approve plus an owned or licensed choice; edit title, remove, add by https address; duplicates merged; 24-video bound), enhance/factUtils.js, enhance/profileVideos.js, puck/ImageField.jsx and MediaChooser.tsx (approved video files offered in the Video player block and the media chooser), profilePatch.js (embeds become links only), services/scrapling-worker/business_extractor.py (video/source tags, embeds, JSON-LD VideoObject, og:video, direct file links)', T_PROFILE + ', ' + FACT_T, 'Browser-verified in Chromium against a local stand-in for the worker and Supabase: unapproved or rights-less videos never reach the page; an approved file is selectable in the Video player block; YouTube, Vimeo and Wistia videos play inside the page video player (click-to-load, allow-listed hosts only, error fallback with source link); provider playback is verified against local stand-ins, not the live providers (YouTube and Wistia are unreachable from the test sandbox). The worker video extractor is new, has Python tests, is NOT deployed and has not run on a live site. Nothing is downloaded or re-hosted. ' + DISC),
  'VP-008': E('implemented', 'Discovery', DISC_UI + ' (offer review: terms, discount and validity dates as published, source and read time; edit, approve, remove, add; ended offers flagged and never put on the page), enhance/factUtils.js (offerStatus), profilePatch.js (approved live offers reach the CtaBar, Countdown, PackagesCard or an Offers section), services/scrapling-worker/business_extractor.py (JSON-LD Offer/Event validity and price, fine print next to page-text offers)', T_PROFILE + ', ' + FACT_T, 'Browser-verified in Chromium against a local stand-in: terms and dates are shown as published and never invented; an offer past its end date is flagged and stays out of the page; approved live offers reach the Puck page and the public /p/ route; an offer that ends after publication disappears at render time (server on every request, client on a timer); countdowns need a real published end date. The worker offer fields are new, have Python tests, are NOT deployed and have not run on a live site. ' + DISC),
  'VP-009': E('implemented', 'Discovery', DISC_UI + ' (contact review: phone, email, address, hours, contact page and form with source and read time; phone and email validated and normalized for display; edit, approve, remove, add; own-business warning; private-looking emails need an explicit confirmation), enhance/factUtils.js, approvedView.js, profilePatch.js (approved contacts reach the footer, contact band and footer links), services/scrapling-worker/business_extractor.py (tel/mailto links, contact pages and forms)', T_PROFILE + ', ' + FACT_T, 'Browser-verified in Chromium against a local stand-in: only approved contact details appear on the page; invalid phone numbers and emails are refused with a reason; a private-looking email is never auto-approved; approved contacts render on the public /p/ route and rejected ones are absent from its HTML and JSON; discovery can never overwrite the sender own booking or CTA destinations. Social links stay in the existing social list. The worker contact_points field is new, has Python tests, is NOT deployed and has not run on a live site. ' + DISC),
  'VP-010': E('implemented', 'Discovery', DISC_UI + ' (locations review: edit, approve, remove, add, merge duplicate addresses; hours parsed only when unambiguous; open-now only with a published time zone), enhance/locations.js, ProfileLocationsQuotes.tsx, profilePatch.js (locations role, footer, contact band, matching branch first), services/scrapling-worker/business_extractor.py', T_PROFILE + ', ' + 'locationsTestimonials.test.js, locationsQuotes.test.tsx, sharedProfile.test.ts, profileSync.test.ts, features-task04.cjs, e2e-outreach/sharedprofile.cjs, services/scrapling-worker/tests', 'Browser-verified in Chromium against local stand-ins, including the real /p/ route (approved branches present; unapproved absent from HTML and JSON). Branch phone and email never overwrite the sender destinations. The worker location fields are new, have Python tests, are NOT deployed and have not run on a live site. ' + DISC),
  'VP-011': E('implemented', 'Discovery', DISC_UI + ' (testimonials review: approve plus a permission confirmation, verbatim quotes shortened only, anonymous and third-party platform reviews flagged, aggregate rating only as published with count and source), enhance/testimonials.js, ProfileLocationsQuotes.tsx, puck QuoteCard meta line, services/scrapling-worker/business_extractor.py', T_PROFILE + ', ' + 'locationsTestimonials.test.js, locationsQuotes.test.tsx, sharedProfile.test.ts, profileServerSync.test.ts, SavedProfileBridge.test.tsx, features-task04.cjs, features-profile-account.cjs, e2e-outreach/sharedprofile.cjs, services/scrapling-worker/tests', 'Browser-verified in Chromium against local stand-ins, including the real /p/ route: a quote without approval and permission never appears in the HTML or JSON. The worker testimonial fields are new, have Python tests, are NOT deployed and have not run on a live site. ' + DISC),
  'VP-012': E('partial', 'Discovery', 'useBusinessDiscovery.ts (session cache), config.businessProfile, src/shared/profileBridge/ (sharedProfile.ts, savedProfileStore.ts, profileSync.ts, profileServerSync.ts), SavedProfileBridge.tsx, BusinessProfilePanel.tsx, VideoOutreachStudio.tsx, apps/video-outreach review/sharedProfile.js and PersonalizedPanel.js (window.__ovSharedProfile)', T_PROFILE + ', ' + 'locationsTestimonials.test.js, locationsQuotes.test.tsx, sharedProfile.test.ts, features-task04.cjs, e2e-outreach/sharedprofile.cjs, services/scrapling-worker/tests', 'A reviewed profile (approved, rights-cleared items only) is saved to the owner\'s clients and the Outreach Personalize panel reads it per prospect; a field-by-field conflict preview lets the owner keep either version; owner and business isolation are tested. The saved profile (from the Personalization Modal or Outreach) can be compared with a page that already has a profile, in the same review as Refresh from website: typed values and approvals stay, changed items need approving again, an older saved copy is never applied. Video Pages saves only approved, rights-cleared pictures for the Modal, a Modal save keeps the Video Pages approvals, and the confirmed business facts from the Modal reach Outreach by owner and website host only. Verified with unit and jsdom tests and in Chromium against stand-ins (features-task04.cjs, 60 of 60 checks). Saved clients are now also kept per owner on the server: the existing business-profiles route and migration 20261210000100_personalization_business_profiles.sql (service role only, 200 per owner, last-write-wins) are wired into Video Pages by src/shared/profileBridge/profileServerSync.ts, so a profile saved on one device is offered on another (a device-only profile is still labelled and claimable, and uploading it is not a claim); the account copy carries only the Video Pages marker, never a browser owner id, and only what the owner approved. Fail-soft: without the account the profile stays on this device. The Personalization Modal already has a saved-client picker (the cards, or Select Existing Client), so the earlier "no picker" wording was out of date. Tested on a throwaway local Postgres 16 (RPCs, isolation, no direct table or RPC access for browser roles; supabase/tests/58_video_pages_owner_data_assertions.sql) and in Chromium with two fresh browser contexts as two devices (features-profile-account.cjs, 17 checks, real RPCs on local Postgres, fixed owner id). Still partial because of one thing this repo cannot remove: the Video Outreach side was checked only through its host bridge with stand-ins, not in a deployed Outreach bundle with a real sign-in, and the account copy needs the saved-businesses migration applied on the real project. The Lead Finder and Asset Finder were not changed. Nothing here is deployed or production-verified.'),
  'VP-013': E('implemented', 'Website to page', 'LandingPagePickerModal.tsx (site, review, pick, summary, create), WebsiteFlowPanels.tsx, enhance/creationSummary.js, ' + PATCH, T_PROFILE + ', templateRecommend.test.js, pageHeadlines.test.js, creationSummary.test.js, websiteFlow.test.tsx, features-task05.cjs, features-site2page.cjs', 'Browser-verified in Chromium against a stand-in worker and the real page-creation, publish gate and /p/ route over a fake database: the whole path from website (or a saved business, with zero discovery requests) to published page works, a page made from a profile is not published with the design\'s sample content unless the owner confirms (server-enforced), with a pre-creation summary of what is filled and what stays placeholder, back and cancel without losing edits, the saved-profile skip-crawl path, and owner isolation. Not run against a live worker or production. ' + DISC),
  'VP-014': E('implemented', 'Website to page', BRAND + ' (recommendTheme, rankTemplates), enhance/templateRecommend.js (recommendDesigns), WebsiteFlowPanels.tsx', 'enhanceProfile.test.js, templateRecommend.test.js, pageHeadlines.test.js, creationSummary.test.js, websiteFlow.test.tsx, features-task05.cjs, features-site2page.cjs', 'Deterministic, no AI: ranks the 77 designs by industry, products, services, live offers, quotes, locations, video, picture count, brand colour fit and one of nine goals (objectives.js: leads, personalized video outreach, agency presentation, website audit, product demo, service promotion, appointment booking, business introduction, sell products); every recommendation lists its reasons and the data it lacks; the top three show live previews and any design can be chosen instead.'),
  'VP-015': E('implemented', 'Website to page', PATCH + ', enhance/pageHeadlines.js, WebsiteFlowPanels.tsx', 'enhanceProfile.test.js, businessProfile.test.tsx, templateRecommend.test.js, pageHeadlines.test.js, creationSummary.test.js, websiteFlow.test.tsx, features-task05.cjs, personalize.test.js, features-personalise.cjs', 'Three to five headline, sub-headline and button candidates per slot from approved facts only, each with its source, applied as an undoable change to existing text boxes; superlatives, guarantees and scarcity claims are held back; typed text is not overwritten without confirmation.'),
  'VP-016': E('implemented', 'Website to page', PATCH + ', enhance/pageDescriptions.js, enhance/textFit.js, SectionsPanels.tsx', 'enhanceProfile.test.js, catalogSections.test.js, pageDescriptions.test.js, catalogFlow.test.tsx, sectionsPanels.test.tsx, features-task06.cjs, personalize.test.js, features-personalise.cjs', 'Deterministic description candidates for the hero, about, section intros and the search and sharing fields from approved facts only; each shows its source, formula and length; applied as an undoable change; the search description is checked at 50 to 160 characters; typed text is never overwritten without a confirmation. Browser-verified on stand-ins and the local /p/ route.'),
  'VP-017': E('implemented', 'Website to page', PATCH + ', puck/profileBlocks.jsx (ProfileCards), enhance/catalogSections.js, enhance/catalogItems.js, enhance/featuredItem.js, SectionsPanels.tsx, applySiteProfile.js', 'enhanceProfile.test.js, profilePipeline.test.jsx, catalogSections.test.js, pageDescriptions.test.js, catalogFlow.test.tsx, featuredItem.test.js, sectionsPanels.test.tsx, features-task06.cjs, features-featured.cjs', 'Approved products fill the design feature cards or a new cards layout with picture, price as published and excerpt; a link shows only when ticked per item; the owner picks, orders and pins items; missing fields stay empty; a Refresh from approved profile button leaves hand-edited sections alone. A design that uses its own FeaturesCard shows name, price and short text only. Browser-verified on stand-ins and the local /p/ route; hostile names are escaped.'),
  'VP-018': E('implemented', 'Website to page', PATCH + ', puck/profileBlocks.jsx (ProfileCards), enhance/catalogSections.js, enhance/catalogItems.js, enhance/featuredItem.js, SectionsPanels.tsx, applySiteProfile.js', 'enhanceProfile.test.js, profilePipeline.test.jsx, catalogSections.test.js, pageDescriptions.test.js, catalogFlow.test.tsx, featuredItem.test.js, sectionsPanels.test.tsx, features-task06.cjs, features-featured.cjs', 'Approved services fill the same sections with their approved picture, or an icon chosen deterministically by keyword when there is none; owner picks, orders and pins items; one column on phones; unapproved services are absent from the public page HTML and JSON. Browser-verified on stand-ins and the local /p/ route.'),
  'VP-019': E('implemented', 'Website to page', PATCH + ', enhance/extraSections.js, puck/profileBlocks.jsx (ImageGallery), SectionsPanels.tsx', 'enhanceProfile.test.js, profilePipeline.test.jsx, extraSections.test.js, extraSectionsDom.test.tsx, features-task07.cjs', 'Approved, rights-cleared pictures fill a gallery section the owner picks and orders (grid, carousel or masonry); captions only from approved text; lazy loading, keyboard and swipe lightbox, one picture is never repeated from a design slot. Browser-verified on stand-ins and the local /p/ route; axe-core clean at desktop and phone width.'),
  'VP-020': E('implemented', 'Website to page', PATCH + ', enhance/extraSections.js, puck/profileBlocks.jsx (FaqSection), ProfileFactsReview.tsx (FaqsReview), app/p/[slug]/PublicPage.tsx', 'enhanceProfile.test.js, extraSections.test.js, extraSectionsDom.test.tsx, features-task07.cjs', 'Published questions and answers are reviewed, approved and shown in an accessible accordion; FAQPage data is written into the public page only for approved questions whose section is still auto-filled (it sits in the page body, not the head). The worker already extracts FAQs. Browser-verified on stand-ins and the local /p/ route.'),
  'VP-021': E('implemented', 'Website to page', PATCH + ', enhance/extraSections.js, enhance/offerWindow.js, puck/profileBlocks.jsx', 'enhanceProfile.test.js, extraSections.test.js, extraSectionsDom.test.tsx, features-task07.cjs', 'Live approved offers fill an offers section with terms and dates as published; a countdown only with a real end date; the section disappears at render time once the offer ends; expired and upcoming offers are not shown; sender destinations are never overwritten. Browser-verified on stand-ins and the local /p/ route with a faked clock.'),
  'VP-022': E('implemented', 'Website to page', PATCH + ', workerProfile.js, enhance/contactSections.js, puck/profileBlocks.jsx (ContactDetails), SectionsPanels.tsx', 'enhanceProfile.test.js, workerProfileMapping.test.js, profilePipeline.test.jsx, contactSections.test.js, logos.test.js, contactLogoDom.test.tsx, features-task08.cjs, services/scrapling-worker/tests/test_logo_candidates.py', 'A contact section built only from approved details and locations: tap-to-call and tap-to-email links, optional click-to-reveal email, address with a plain directions link (no embedded map), hours as published, the matching branch first, business structured data only from the same approved rows. Prospect contacts stay separate from the sender booking and call-to-action destinations. No header contact line (the nav bar has no slot). Browser-verified on stand-ins and the local /p/ route; axe clean.'),
  'VP-023': E('implemented', 'Brand', BRAND + ', ' + PATCH + ', enhance/logos.js, LogoVariants.tsx', 'enhanceProfile.test.js, contactSections.test.js, logos.test.js, contactLogoDom.test.tsx, features-task08.cjs, features-brand.cjs, services/scrapling-worker/tests/test_logo_candidates.py', 'Only an approved, rights-cleared logo is applied to the header, hero and footer slots, the tab icon and the share image, always as an image and never inline SVG; no approved logo shows the business name as text (a design\'s own stock sample logo is replaced by the name). Referenced with a hotlink warning by default; Keep a copy and the owner own upload are explicit actions. Images the browser cannot read (no CORS) are reported as unreadable and the owner is pointed to Upload. Browser-verified on stand-ins; not on live sites.'),
  'VP-024': E('implemented', 'Brand', BRAND + ' (rankLogoVariants), enhance/logos.js, enhance/assetIntel.js (measureImage), AssetChecks.tsx, LogoVariants.tsx', 'enhanceProfile.test.js, assetIntel.test.js, assetChecks.test.tsx, contactSections.test.js, logos.test.js, contactLogoDom.test.tsx, features-task08.cjs, services/scrapling-worker/tests/test_logo_candidates.py', 'Logo candidates are classified as primary, light-on-dark, dark-on-light, icon or wordmark, previewed on light, dark and brand backgrounds with a contrast reading, and each slot gets a suggestion with its reason; the owner assigns them and the choice persists. An optional one-colour version is made in the browser, previewed, undoable and labelled as made from the owner logo. The worker logo-candidate extraction is new, has Python tests, is NOT deployed and has not run on a live site.'),
  'VP-025': E('implemented', 'Brand', BRAND + ' (planBrandColours, applyBrandKitToRoot), profilePatch.js (accent proposal), approvedView.js, AssetChecks.tsx (BrandColourChoices), applySiteProfile.js', 'enhanceProfile.test.js, workerProfileMapping.test.js, assetIntel.test.js, brandThemeImages.test.js, brandApply.test.js, features-brand.cjs', "A readable site colour is used as is (4.5:1, since the accent is also used as text); a second site colour becomes the secondary colour; if none reaches 4.5:1 the main colour is darkened (or lightened on a dark page) just enough and the review says so. A colour the owner switches off never reaches a page. Applied automatically when a page is created from an approved profile. A colour or font the owner changed by hand is kept when the brand is applied again (asked before replacing; the page records what the brand wrote). Browser-verified in Chromium against stand-ins (colour variables, button and band labels, axe colour-contrast on the public page, desktop and phone); not seen live on a production site."),
  'VP-026': E('implemented', 'Brand', BRAND + ' (mapFonts), enhance/brandFonts.js (ensureBrandFonts), approvedView.js, PageEditor.tsx, AssetChecks.tsx (BrandColourChoices), workerProfile.js', 'enhanceProfile.test.js, workerProfileMapping.test.js, brandThemeImages.test.js, brandApply.test.js, features-brand.cjs', "Only fonts the owner approved are used, mapped to the self-hosted licensed fonts with a system fallback in each stack; the editor loads them through FontFace (document.fonts.load) and says when the fallback is showing. A site font is never loaded from the site and unmatched fonts are listed. Browser-verified in Chromium against stand-ins: the published page and the editor preview use the same heading and body fonts and the font files load from this app; unit-tested with a stand-in FontFace loader as well. Not seen live."),
  'VP-027': E('implemented', 'Brand', 'config.imports.profile.assets, BusinessProfileReview.tsx, enhance/assetIntel.js (rankAssetsForRole, dHash near-duplicates, cropToAspect), profilePatch.js (gallery order), AssetChecks.tsx, brand.js (brandKitFrom images), profileImages.js (brandImageLibrary), brandKits.js, PageEditor.tsx', 'enhanceProfile.test.js, assetIntel.test.js, assetChecks.test.tsx, brandThemeImages.test.js, brandApply.test.js, features-brand.cjs', 'Approved, rights-cleared pictures are kept with the page\'s brand kit (up to 12) and the owner\'s saved kits, so another page for the same business offers them in every picture field; a picture rejected or without rights on that page is dropped. No new storage. Like saved kits, the stored kits stay in this browser for the signed-in owner. Picture measurements are still taken per session, not stored. The Hero and the About (text + picture) section take the best approved picture (one the site marks as its main picture ranks first); rejected, third-party-rights and dead-link pictures are absent from the page and the public HTML. Browser-verified in Chromium against stand-ins; not seen live.'),
  'VP-028': E('implemented', 'Brand', BRAND + ' (brandKitFrom)', 'enhanceProfile.test.js'),
  'VP-029': E('implemented', 'Brand', BRAND + ' (inferTone, TONE_GUIDE)', 'enhanceProfile.test.js'),
  'VP-030': E('implemented', 'Brand', BRAND + ' (recommendTheme)', 'enhanceProfile.test.js, features-site2page.cjs', 'Theme from approved colours, logo and pictures (Task 02 code); the generated public page has no colour-contrast violation at 390 and 1280 px in the stand-in run.'),
  'VP-031': E('implemented', 'Brand', "src/lib/landingPages/server/library.js, app/api/landing-pages/library/route.ts, enhance/librarySync.js, useLibrarySync.ts, " + BRAND + ", config.brandKit, enhance/brandKits.js, LibraryPanel.tsx (\"My brand kits\": save the page's kit, use it on another page)", "enhanceProfile.test.js, enhanceLibrary.test.js, brandKits.test.js, serverLibrary.test.js, librarySync.test.js, libraryRoute.test.ts, LibraryPanel.test.tsx, features-library-sync.cjs (27 checks, stand-in services), supabase/tests/58_video_pages_owner_data_assertions.sql and pg-server-code.cjs (throwaway local Postgres 16)", "Saved to the signed-in owner's account as well as this browser (supabase/migrations/20261226000000_landing_page_library.sql; owner-only row security; 100 per kind; fail-soft: until the table exists the route answers 503 and the panel says it is kept in this browser only). Last-write-wins merge with delete markers, so a delete on one device does not come back from another. Tested against a throwaway local Postgres 16 (owner reads and writes own rows, another owner sees none, signed-out denied, caps and size limits) and in Chromium with two fresh browser contexts as two devices, with stand-in services. Remaining dependency: the migration must be applied to the real project and one real signed-in session used; until then it behaves as browser-only. Nothing here is deployed or production-verified."),
  'VP-032': E('implemented', 'Brand', 'BusinessProfilePanel.tsx (refresh, diffProfiles, mergeRefresh)', 'businessProfile.test.tsx, enhanceProfile.test.js, profilePatch.test.js, features-site2page.cjs', 'Explicit only (no timers or background requests, asserted in a browser), diff before anything changes, new facts wait for approval, wording the owner changed is not ticked by default. Refresh needs the discovery service for live data.'),
  'VP-033': E('existing', 'Editor', 'Puck viewport controls', 'existing editor tests', '', 'existing'),
  'VP-034': E('existing', 'Editor', 'Puck undo/redo', 'existing editor tests', '', 'existing'),
  'VP-035': E('implemented', 'Editor', "src/apps/video-pages/useAutosave.ts, enhance/drafts.js, src/lib/landingPages/server/drafts.js, app/api/landing-pages/[id]/draft/route.ts", "autosaveVersions.test.tsx, features-drafts.cjs (29 checks, stand-in services), supabase/tests/58_video_pages_owner_data_assertions.sql and pg-server-code.cjs (local Postgres 16)", "A private draft per page is saved on the server as well as this device (supabase/migrations/20261210100000_landing_page_drafts.sql; owner-only row security, one row per page, conflict check). Fail-soft: until the table exists the route answers 503 and the draft stays on this device. Tested on a throwaway local Postgres 16 (owner isolation, replace in place, anon denied, cascade on page delete) and in Chromium with stand-in services. The earlier 'not built' wording was out of date. Remaining dependency: the migration applied to the real project (the docs report it applied; not checked here) and a real signed-in session. Nothing here is deployed or production-verified."),
  'VP-036': E('implemented', 'Editor', "src/apps/video-pages/VersionHistory.tsx, src/lib/landingPages/server/drafts.js, app/api/landing-pages/[id]/versions/route.ts", "autosaveVersions.test.tsx, features-drafts.cjs (29 checks, stand-in services), supabase/tests/58_video_pages_owner_data_assertions.sql and pg-server-code.cjs (local Postgres 16)", "Versions are kept on the server as well as this browser (supabase/migrations/20261210100000_landing_page_drafts.sql; newest 20 kept by a trigger, rows cannot be edited, owner-only row security). Fail-soft to this browser until the table exists. Tested on a throwaway local Postgres 16 (20-version prune, immutability, owner isolation) and in Chromium with stand-in services. Remaining dependency: the migration applied to the real project and a real signed-in session. Nothing here is deployed or production-verified."),
  'VP-037': E('existing', 'Editor', 'Puck duplicate', 'existing editor tests', '', 'existing'),
  'VP-038': E('implemented', 'Editor', "src/lib/landingPages/server/library.js, app/api/landing-pages/library/route.ts, enhance/librarySync.js, useLibrarySync.ts, src/lib/landingPages/enhance/library.js, src/apps/video-pages/LibraryPanel.tsx", "enhanceLibrary.test.js, brandKits.test.js, serverLibrary.test.js, librarySync.test.js, libraryRoute.test.ts, LibraryPanel.test.tsx, features-library-sync.cjs (27 checks, stand-in services), supabase/tests/58_video_pages_owner_data_assertions.sql and pg-server-code.cjs (throwaway local Postgres 16)", "Saved to the signed-in owner's account as well as this browser (supabase/migrations/20261226000000_landing_page_library.sql; owner-only row security; 100 per kind; fail-soft: until the table exists the route answers 503 and the panel says it is kept in this browser only). Last-write-wins merge with delete markers, so a delete on one device does not come back from another. Tested against a throwaway local Postgres 16 (owner reads and writes own rows, another owner sees none, signed-out denied, caps and size limits) and in Chromium with two fresh browser contexts as two devices, with stand-in services. Remaining dependency: the migration must be applied to the real project and one real signed-in session used; until then it behaves as browser-only. Nothing here is deployed or production-verified."),
  'VP-039': E('implemented', 'Editor', "src/lib/landingPages/server/library.js, app/api/landing-pages/library/route.ts, enhance/librarySync.js, useLibrarySync.ts, enhance/library.js (makeSavedTemplate, templateToDraftConfig), LibraryPanel.tsx, MyTemplates.tsx, LandingPagePickerModal.tsx (\"My templates\")", "LandingPagePickerModal.test.tsx, enhanceLibrary.test.js, brandKits.test.js, serverLibrary.test.js, librarySync.test.js, libraryRoute.test.ts, LibraryPanel.test.tsx, features-library-sync.cjs (27 checks, stand-in services), supabase/tests/58_video_pages_owner_data_assertions.sql and pg-server-code.cjs (throwaway local Postgres 16)", "Saved to the signed-in owner's account as well as this browser (supabase/migrations/20261226000000_landing_page_library.sql; owner-only row security; 100 per kind; fail-soft: until the table exists the route answers 503 and the panel says it is kept in this browser only). Last-write-wins merge with delete markers, so a delete on one device does not come back from another. Tested against a throwaway local Postgres 16 (owner reads and writes own rows, another owner sees none, signed-out denied, caps and size limits) and in Chromium with two fresh browser contexts as two devices, with stand-in services. Remaining dependency: the migration must be applied to the real project and one real signed-in session used; until then it behaves as browser-only. Nothing here is deployed or production-verified. The real page picker was driven in Chromium on a fresh device: the template saved on another device is listed under My templates and starts a page (fixed owner id, no real Clerk session)."),
  'VP-040': E('implemented', 'Editor', 'src/lib/landingPages/puck/visibility.jsx', 'videoPagesRender.test.jsx', 'Device rules use CSS; personal-link, token and date rules are evaluated at render.'),
  'VP-041': E('implemented', 'Editor', 'puck/components.jsx (imageLook, ImageScope)', 'videoPagesRender.test.jsx'),
  'VP-042': E('implemented', 'Editor', 'enhance/qualityGate.js, QualityPanel.tsx', 'enhanceQuality.test.js, qualityPublish.test.tsx'),
  'VP-043': E('implemented', 'Editor', 'enhance/qualityGate.js (auditDocument), enhance/a11yAudit.js (keyboard, forms, reduced motion, clipped text, anchors), QualityPanel.tsx', 'enhanceQuality.test.js, a11yAndVitals.test.js, qualityPublish.test.tsx', 'Automated checks do not replace a manual accessibility review. Native checks, not axe-core. Layout-dependent rules (clipping, overflow) only run in a real browser preview; verified with jsdom.'),
  'VP-044': E('implemented', 'Editor', 'QualityPanel.tsx, PageEditor.tsx publish gate, src/lib/landingPages/server/publishGate.js, pages.js (assertPublishable)', 'qualityPublish.test.tsx, serverPublish.test.js, features-publish.cjs (stand-in services), pg-server-code.cjs (publish gate against a throwaway local Postgres 16)', "The checklist runs in the editor and the server refuses to publish a page that fails it (422 PUBLISH_BLOCKED), whether or not any migration is applied; unpublish is never blocked. Only the custom link name (VP-105) needs supabase/migrations/20261210000000_landing_page_publish.sql (slug column): the code is fail-soft when that column is missing (the page saves, the link name is not stored) and the migration was run twice on local Postgres with unique, format and reserved-name rules asserted. Remaining dependency: that migration applied to the real project. Nothing here is deployed or production-verified."),
  'VP-045': E('implemented', 'Personalization', 'src/lib/landingPages/templates.js (fillTokens, stripUnresolved), src/lib/landingPages/enhance/personalize.js, src/lib/landingPages/enhance/campaign.js, src/lib/landingPages/enhance/publishing.js, app/p/[slug]/page.tsx, src/apps/video-pages/CampaignPanel.tsx, src/apps/video-pages/PageEditor.tsx', 'personalize.test.js, CampaignPanel.test.tsx, features-personalise.cjs', "Words are filled by plain string substitution from the prospect's own saved details and the sender's business name; a missing detail becomes plain wording and no variable survives on a page, in the title or in the sharing card. Browser-verified on stand-ins and the local /p/ route; real Clerk, RLS and a deployed worker are not exercised."),
  'VP-046': E('implemented', 'Personalization', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'enhanceVariants.test.js, enhanceCampaign.test.js, serverContactVariant.test.js, personalize.test.js, features-personalise.cjs', SERVER_PERSONAL),
  'VP-047': E('implemented', 'Personalization', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'enhanceVariants.test.js, serverContactVariant.test.js, personalize.test.js, features-personalise.cjs', SERVER_PERSONAL),
  'VP-048': E('implemented', 'Personalization', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'enhanceVariants.test.js, serverContactVariant.test.js, personalize.test.js, features-personalise.cjs', SERVER_PERSONAL),
  'VP-049': E('implemented', 'Personalization', 'enhance/variants.js (video), enhance/campaign.js (assignVideos), server/contactVariant.js, app/p/[slug]/page.tsx', 'enhanceVariants.test.js, serverContactVariant.test.js', SERVER_PERSONAL),
  'VP-050': E('implemented', 'Personalization', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'enhanceVariants.test.js, serverContactVariant.test.js', SERVER_PERSONAL),
  'VP-051': E('implemented', 'Personalization', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'enhanceVariants.test.js, serverContactVariant.test.js', SERVER_PERSONAL),
  'VP-052': E('implemented', 'Personalization', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'enhanceVariants.test.js, serverContactVariant.test.js', SERVER_PERSONAL),
  'VP-053': E('implemented', 'Personalization', PRES + ' (button text only, never the link), src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx', 'enhanceVariants.test.js, serverContactVariant.test.js, personalize.test.js, features-personalise.cjs', SERVER_PERSONAL),
  'VP-054': E('implemented', 'Personalization', 'puck/visibility.jsx, enhance/variants.js (evaluateRule)', 'videoPagesRender.test.jsx, enhanceVariants.test.js'),
  'VP-055': E('existing', 'Personalization', 'PageEditor.tsx previews the first personal-link contact', 'existing', '', 'existing'),
  'VP-056': E('implemented', 'Personalization', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'CampaignPanel.test.tsx, serverContactVariant.test.js', SERVER_PERSONAL),
  'VP-057': E('implemented', 'Interactive video', PLAYER, 'videoPagesRender.test.jsx, enhanceInteractive.test.js'),
  'VP-058': E('implemented', 'Interactive video', PLAYER + ' (hotspots with a keyboard list)', 'videoPagesRender.test.jsx'),
  'VP-059': E('implemented', 'Interactive video', PLAYER, 'videoPagesRender.test.jsx'),
  'VP-060': E('implemented', 'Interactive video', PLAYER, 'videoPagesRender.test.jsx'),
  'VP-061': E('implemented', 'Interactive video', PLAYER, 'videoPagesRender.test.jsx'),
  'VP-062': E('implemented', 'Interactive video', 'puck/components.jsx (VideoPlayer), puck/interactiveLayer.jsx (Transcript), puck/transcriptField.jsx, puck/slotFields.js, enhance/interactive.js (parseVtt, activeTranscriptIndex)', 'connectedFeatures.test.jsx, connectedGolden.test.jsx, e2e connected-features.cjs, e2e features-interactive-verify.cjs', "Paste or upload WebVTT (or reuse the subtitles file) in the Hero's video fields; the published player shows a clickable, keyboard-reachable transcript that seeks and highlights the spoken line. Not clickable inside the editor preview (Puck's editing overlay). Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser. Published page: lines are clickable and seek, the highlighted line follows playback and moves back on a backward seek, keyboard works, and a subtitles file becomes a real WebVTT track that also feeds the transcript (Chromium, desktop and 390 px). Each click sends a seek event named transcript with no text."),
  'VP-063': E('implemented', 'Interactive video', PLAYER, 'videoPagesRender.test.jsx'),
  'VP-064': E('implemented', 'Interactive video', PLAYER, 'videoPagesRender.test.jsx, e2e features-interactive-verify.cjs', 'The question holds the video (pauses when it appears and again when a seek back re-arms it) and resumes when the answer is sent. The answer is saved as a lead through the lead route (checked against the stand-in database, not Postgres): answer text under the question wording, Consent Yes, a "Video question" message; analytics get an answer event with no text. There is no right or wrong scoring and no per-answer routing: a right and a wrong choice are two recorded answers.'),
  'VP-065': E('implemented', 'Interactive video', PLAYER + ' (validateBranching)', 'videoPagesRender.test.jsx, enhanceInteractive.test.js, e2e features-interactive-verify.cjs', 'Choices appear at the end of a clip (not mid-clip). Start over is the way back; Watch again replays the same clip, or restarts the whole path on a final clip. Each choice sends one seek event carrying the clip id (stored in the stand-in database); the Analytics screen that shows them was not re-run. Chromium only.'),
  'VP-066': E('implemented', 'Interactive video', PLAYER + ' (sanitizePlaylist)', 'videoPagesRender.test.jsx, e2e features-interactive-verify.cjs', 'The next clip is offered as an "Up next" button on the end screen (it then plays by itself); there is no timer that advances on its own and no previous button: go back by choosing an earlier clip in the list. Watch again on the last clip restarts from clip 1.'),
  'VP-067': E('implemented', 'Interactive video', PLAYER, 'videoPagesRender.test.jsx', 'Shown only where the browser supports it; the jsdom test cannot exercise the real button.'),
  'VP-068': E('implemented', 'Interactive video', PLAYER + ' (speed, Picture-in-Picture, quality choices), puck/interactiveLayer.jsx (PlayerBar), puck/slotFields.js (viewerExtras, viewerQualities)', 'videoPagesRender.test.jsx, connectedFeatures.test.jsx, e2e connected-features.cjs', 'Quality choices are extra renditions of the same video the owner lists (one per line); there is no adaptive streaming (HLS levels). Speed was already in the player. Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser.'),
  'VP-069': E('implemented', 'Leads', FORM, 'videoPagesRender.test.jsx, enhanceFormsSales.test.js'),
  'VP-070': E('implemented', 'Leads', FORM, 'videoPagesRender.test.jsx, enhanceFormsSales.test.js'),
  'VP-071': E('implemented', 'Leads', 'enhance/formRules.js (profileFields), puck/components.jsx (LeadFormBody)', 'enhanceFormsSales.test.js, features-closeout.cjs', 'Name-like boxes (name, first and last name, company, role, city) that a personal link already answers are hidden and still sent with the lead; an anonymous visitor is asked everything. Nothing is inferred from the device or browser. Browser-verified against the stand-ins (personal link hides name and company, the lead carries the known values, the contact e-mail never appears in the page).'),
  'VP-072': E('implemented', 'Leads', FORM + ', QualificationPanel.tsx, puck/components.jsx (LeadFormBody asks config.qualification questions), formRules.js (qualificationQuestions, publicQualification), app/p/[slug]/page.tsx', 'QualificationLeads.test.tsx, connectedFeatures.test.jsx, connectedGolden.test.jsx, e2e connected-features.cjs', "The questions chosen in Form and scoring are asked on the public form after the form's own boxes (a key the form already asks is not repeated); the scoring rules stay on the server. A question mark and other punctuation in a label is dropped from the stored answer key (the lead route rejects such keys). Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser."),
  'VP-073': E('implemented', 'Leads', 'formRules.js (scoreLead), LeadsTab.tsx, QualificationPanel.tsx', 'QualificationLeads.test.tsx', 'Measures match with your own criteria, not purchase likelihood.'),
  'VP-074': E('implemented', 'Leads', 'sales.js (sanitizeAfterSubmit), puck/components.jsx', 'videoPagesRender.test.jsx'),
  'VP-075': E('implemented', 'Leads', PLAYER, 'videoPagesRender.test.jsx'),
  'VP-076': E('implemented', 'Leads', 'sales.js (thankYouText)', 'videoPagesRender.test.jsx'),
  'VP-077': E('existing', 'Leads', 'existing calendar embed', 'existing tests', 'Confirmed bookings need a booking integration and server-side confirmation.', 'existing'),
  'VP-078': E('implemented', 'Leads', 'server/leadStore.js (storeLead, withRepeatCounts), formRules.js (submissionId), app/api/landing-pages/[id]/lead/route.ts, LeadsTab.tsx', 'interactionsServer.test.js, conversionPath.test.js, videoPagesRender.test.jsx', MIG + ' ' + 'Repeat policy: the same submission id, or an identical resend by the same e-mail within 10 minutes, is stored once; any other repeat is stored and flagged in the Leads list.'),
  'VP-079': E('implemented', 'Leads', 'server/attribution.js, formRules.js (sanitizeAttribution), LeadsTab.tsx source column', 'interactionsServer.test.js, QualificationLeads.test.tsx', MIG + ' Stored with the lead on the server: allow-listed campaign tags, referring host and landing path only (no full URLs, no query strings).'),
  'VP-080': E('existing', 'Leads', 'server/leadDelivery (signed webhooks, retries)', 'existing tests', '', 'existing'),
  'VP-081': E('implemented', 'Sales', 'enhance/sales.js (categorizeTemplate, DESIGN_CATEGORIES), LandingPagePickerModal.tsx (Page type filter)', 'enhanceFormsSales.test.js, LandingPagePickerModal.test.tsx, features-closeout.cjs', 'The picker has a Page type filter; 33 of the 77 designs are video sales letters. Browser-verified against the stand-ins. Categories come from each design\'s name, id and sections, so a design the rules do not recognise is listed under General.'),
  'VP-082': E('implemented', 'Sales', 'enhance/sales.js (categorizeTemplate, DESIGN_CATEGORIES), LandingPagePickerModal.tsx (Page type filter)', 'enhanceFormsSales.test.js, LandingPagePickerModal.test.tsx, features-closeout.cjs', 'The picker has a Page type filter; 3 designs are product demonstrations (Lead, Reach, Spark). No design was added for this type. Browser-verified against the stand-ins.'),
  'VP-083': E('implemented', 'Sales', 'enhance/sales.js (categorizeTemplate, DESIGN_CATEGORIES), LandingPagePickerModal.tsx (Page type filter), puck/salesBlocks.jsx (ProposalAcceptance)', 'enhanceFormsSales.test.js, LandingPagePickerModal.test.tsx, features-closeout.cjs', 'The picker has a Page type filter; 1 design is a service proposal (Enterprise navy), and the proposal acceptance, packages and calculator blocks can be added to any design. No design was added for this type. Browser-verified against the stand-ins.'),
  'VP-084': E('implemented', 'Sales', SALES + ' (PackagesCard)', 'videoPagesRender.test.jsx'),
  'VP-085': E('implemented', 'Sales', SALES + ' (Countdown)', 'videoPagesRender.test.jsx', 'Counts down to a time you set; it does not enforce the offer.'),
  'VP-086': E('implemented', 'Sales', SALES + ' (allow-listed checkout hosts only)', 'videoPagesRender.test.jsx'),
  'VP-087': E('implemented', 'Sales', SALES, 'videoPagesRender.test.jsx'),
  'VP-088': E('implemented', 'Sales', SALES + ' (CalculatorBlock)', 'videoPagesRender.test.jsx, enhanceFormsSales.test.js'),
  'VP-089': E('implemented', 'Sales', 'puck/salesBlocks.jsx (ProposalAcceptance), enhance/sales.js (makeAcknowledgment)', 'proposalAcceptance.test.jsx, enhanceFormsSales.test.js, e2e library.cjs', 'Records who accepted, when, which version and a short id of the text shown, as a lead through the existing lead endpoint. It is an acknowledgment, not a legally binding signature.'),
  'VP-090': E('implemented', 'Sales', 'sales.js (sanitizeAfterSubmit, sanitizeAfterRules, matchAfterRule), puck/formOptions.jsx (afterRules field, afterSubmitPlan), puck/components.jsx (LeadFormBody)', 'videoPagesRender.test.jsx, afterRules.test.js, formOptions.test.jsx, features-closeout.cjs, features-interactive.cjs', 'Page-wide after-send action (message, booking link, download, scroll, https redirect) plus up to five per-form rules: when a typed answer is / is not / contains a value or has any answer, show a thank-you button or redirect to an https page; the first match wins and a rule with an unsafe destination is dropped. Rules choose where the visitor goes; they do not change the stored lead, the score or any e-mail. The Puck rules editor itself was not driven in a browser (the rules run on the public page and were).'),
  'VP-091': E('implemented', 'Analytics', AN, 'InsightsPanel.test.tsx, InteractionsInsightsLeads.test.tsx, enhanceAnalytics.test.js, tracker.test.js, interactionRoutes.test.ts, features-t08-analytics.cjs', MIG + ' Events are per visit (a random id kept for the visit), never per named person.'+' Headline cards (Views, Unique visitors per visit session, Plays, Completion rate, Lead conversion rate), 25/50/75/100% milestones and booking / purchase link clicks (kept apart from button clicks) are counted from stored events; a click is never reported as a booking or sale. Browser-checked on stand-ins (features-t08-analytics.cjs): dashboard numbers equal the stored events.'),
  'VP-092': E('implemented', 'Analytics', AN, 'InsightsPanel.test.tsx, enhanceAnalytics.test.js, conversionPath.test.js, features-t08-analytics.cjs', MIG),
  'VP-093': E('implemented', 'Analytics', AN, 'InsightsPanel.test.tsx, enhanceAnalytics.test.js, conversionPath.test.js', MIG),
  'VP-094': E('implemented', 'Analytics', AN + ' (cueReport, cuesInPuck), puck/components.jsx (cue_shown), tracker.js', 'enhanceAnalytics.test.js, tracker.test.js, InsightsPanel.test.tsx, features-t08-analytics.cjs', 'Click rate when shown is measured for timed buttons, hotspots, questions and the in-video button (shown once per cue per visit; ids only), with its own "Interactive video cues" table that names each cue from the saved design and says plainly when nothing was shown. Forms inside the video open by themselves and have no click rate. Page buttons are always on the page, so they show clicks only. Reads the visit-events table and shows totals only until it exists.'),
  'VP-095': E('implemented', 'Analytics', AN, 'InsightsPanel.test.tsx, conversionPath.test.js, interactionRoutes.test.ts, features-t08-analytics.cjs', MIG + ' A lead is counted only by the server after the form is stored; a lead sent by a browser is refused.'),
  'VP-096': E('implemented', 'Analytics', AN + ' (formFieldAbandonment), tracker.js (box number reached, box name touched)', 'enhanceAnalytics.test.js, tracker.test.js, interactionsServer.test.js, InsightsPanel.test.tsx', 'Shows how far visitors got in each page form and where they stopped (the number of the box reached), and the last box touched by NAME before leaving a started form, with counts (never what was typed; names are checked on the server). The in-video form is counted as started or sent only. Reads the visit-events table and shows totals only until it exists.'),
  'VP-097': E('existing', 'Analytics', 'HeatPanel.tsx', 'leadsHeatPanels.test.ts', '', 'existing'),
  'VP-098': E('implemented', 'Analytics', AN + ', tracker.js (IntersectionObserver scroll markers; device class; source from the URL API)', 'enhanceAnalytics.test.js, tracker.test.js, conversionPath.test.js', MIG),
  'VP-099': E('implemented', 'Analytics', AN + ', tracker.js (IntersectionObserver scroll markers; device class; source from the URL API)', 'enhanceAnalytics.test.js, tracker.test.js, conversionPath.test.js', MIG),
  'VP-100': E('implemented', 'Analytics', AN + ', tracker.js (IntersectionObserver scroll markers; device class; source from the URL API)', 'enhanceAnalytics.test.js, tracker.test.js, conversionPath.test.js', MIG),
  'VP-101': E('existing', 'Analytics', 'ContactsTab.tsx (per-contact stats)', 'existing tests', '', 'existing'),
  'VP-102': E('implemented', 'Analytics', AN, 'InsightsPanel.test.tsx', 'Totals funnel today; per-visitor funnel needs events.'),
  'VP-103': E('implemented', 'Analytics', AN + ' (abReport, assignVariant), enhance/experiments.js, tracker.js (visitor id, deferred first view), ExperimentsPanel.tsx, app/p/[slug]/PublicPage.tsx, app/api/landing-pages/[id]/arm', 'enhanceAnalytics.test.js, experiments.test.js, tracker.test.js, publicPageGolden.test.jsx, ExperimentsPanel.test.tsx, InsightsPanel.test.tsx, savedProfile.test.jsx, interactionRoutes.test.ts', 'A running test gives each browser a sticky version (headline, sub headline, button text or video of up to 3 other versions) from a random first-party id kept in that browser, shows the version in the page before the first view is sent, and records one exposure per visit with the version on every later event; Do Not Track, Global Privacy Control, opt-out and personal links always get the original and store nothing. Pages with no test render exactly as before. Results name a winner only with enough data and show an empty state until visitors were assigned. Reads the visit-events table.'),
  'VP-104': E('implemented', 'Analytics', AN + ' (recommendations)', 'InsightsPanel.test.tsx', 'Observations with evidence; no promised lift.'),
  'VP-105': E('implemented', 'Publishing', PUB, 'enhancePublishing.test.js, qualityPublish.test.tsx, serverPublish.test.js', MIG_PUB),
  'VP-106': E('implemented', 'Publishing', PUB, 'enhancePublishing.test.js, serverPublish.test.js', MIG_PUB),
  'VP-107': E('implemented', 'Publishing', PUB, 'enhancePublishing.test.js, serverPublish.test.js', MIG_PUB),
  'VP-108': E('implemented', 'Publishing', PUB, 'enhancePublishing.test.js, serverPublish.test.js', MIG_PUB),
  'VP-109': E('implemented', 'Publishing', PUB + ' (qrSvgFor)', 'enhancePublishing.test.js, qualityPublish.test.tsx, serverPublish.test.js', MIG_PUB),
  'VP-110': E('implemented', 'Publishing', PUB + ' (embedHtml)', 'enhancePublishing.test.js, qualityPublish.test.tsx, serverPublish.test.js', MIG_PUB),
  'VP-111': E('implemented', 'Publishing', PUB + ' (accessFor)', 'enhancePublishing.test.js, serverPublish.test.js', MIG_PUB),
  'VP-112': E('implemented', 'Publishing', PUB + ' (scheduleState)', 'enhancePublishing.test.js, serverPublish.test.js', MIG_PUB),
  'VP-113': E('implemented', 'Publishing', PUB, 'enhancePublishing.test.js, serverPublish.test.js', MIG_PUB),
  'VP-114': E('implemented', 'Publishing', PUB + ', enhance/shareAssets.js, PublishPanel.tsx (Branded sharing pictures)', 'enhancePublishing.test.js, shareAssets.test.js, qualityPublish.test.tsx, features-closeout.cjs', 'A 1200 x 630 social card (page title, business name, link, accent and background colours, QR) and a QR in the accent colour (near-black when the accent would be hard to scan) download as PNG or SVG; the QR modules are checked against an independent QR for the page link. They are downloads: nothing is hosted, so the owner uploads the card and pastes its https link into Social card picture. The card has no photo or logo (a picture from another site would block the PNG export).'),
  'VP-115': E('implemented', 'Campaigns', PRES + ', customerProfile.js', 'CampaignPanel.test.tsx, enhanceCampaign.test.js', 'Businesses come from saved profiles (choose which) or the existing CSV import on the Contacts tab.'),
  'VP-116': E('implemented', 'Campaigns', PRES, 'CampaignPanel.test.tsx, enhanceCampaign.test.js, enhanceVariants.test.js'),
  'VP-117': E('implemented', 'Campaigns', PRES + ', src/lib/landingPages/server/contactVariant.js, app/p/[slug]/page.tsx, app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts, src/apps/video-pages/ContactsTab.tsx', 'CampaignPanel.test.tsx, serverContactVariant.test.js', SERVER_PERSONAL),
  'VP-118': E('implemented', 'Campaigns', PRES + ' (assignVideos), ContactsTab.tsx + useLibraryVideos.ts (the owner\'s library videos are offered in the real studio)', 'CampaignPanel.test.tsx, enhanceCampaign.test.js', 'Library videos are manual-only: the owner picks one per contact, because a library video carries no business and is never matched by company. A video made for a specific company still matches automatically.'),
  'VP-119': E('implemented', 'Campaigns', 'CampaignPanel.tsx (existing addContacts)', 'CampaignPanel.test.tsx'),
  'VP-120': E('implemented', 'Campaigns', PRES + ' (readinessReport)', 'CampaignPanel.test.tsx, enhanceCampaign.test.js'),
  'VP-121': E('implemented', 'Campaigns', 'CampaignPanel.tsx, enhance/campaign.js', 'CampaignPanel.test.tsx'),
  'VP-122': E('implemented', 'Campaigns', 'CampaignPanel.tsx, enhance/campaign.js', 'CampaignPanel.test.tsx, enhanceCampaign.test.js', 'Batches resume from this browser only.'),
  'VP-123': E('implemented', 'Campaigns', 'CampaignPanel.tsx, enhance/campaign.js', 'CampaignPanel.test.tsx'),
  'VP-124': E('implemented', 'Campaigns', 'enhance/campaign.js (campaignCsv, formula-safe, email opt-in)', 'CampaignPanel.test.tsx, enhanceCampaign.test.js'),
  'VP-125': E('implemented', 'Performance', 'enhance/performance.js (optimiseImage), QualityPanel.tsx', 'enhanceCampaign.test.js, qualityPublish.test.tsx', 'On request for a picked picture; never automatic.'),
  'VP-126': E('implemented', 'Performance', 'puck/components.jsx (imageAttrs)', 'videoPagesRender.test.jsx'),
  'VP-127': E('implemented', 'Performance', 'enhance/performance.js (videoPreload, observeNear), puck/components.jsx (VideoPlayer, ImageScope/VideoRegistry)', 'connectedFeatures.test.jsx, enhanceCampaign.test.js, e2e connected-features.cjs', 'The first player on a page loads its metadata at once; every later one uses preload none until it is within 300 px of the screen or played. The poster is only what the page provides. Measured on the network in Chromium: Verified in a real browser (editor, save, reopen, published page, phone width) against a stand-in backend only: in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser.'),
  'VP-128': E('partial', 'Performance', 'enhance/performance.js (responsiveImage)', 'enhanceCampaign.test.js', 'Opt-in per image; only for hosts that really resize. Blocked on: an image host or CDN that resizes (for example the Netlify image service, which exists only on a deployed site); nothing is left to build in this repo.'),
  'VP-129': E('existing', 'Performance', 'existing responsive designs', 'existing tests', '', 'existing'),
  'VP-130': E('implemented', 'Performance', 'enhance/performance.js (measureDiagnostics, observeVitals: LCP, CLS, INP via PerformanceObserver), QualityPanel.tsx', 'enhanceCampaign.test.js, a11yAndVitals.test.js, assetChecks.test.tsx, qualityPublish.test.tsx', 'Measures the editor page in your browser; not a lab benchmark. Safari reports no LCP or INP. Verified with a mocked PerformanceObserver, not in a real browser.'),
  'VP-131': E('implemented', 'Performance', 'useAutosave.ts, enhance/drafts.js', 'autosaveVersions.test.tsx'),
  'VP-132': E('implemented', 'Performance', 'enhance/performance.js (probeAll), QualityPanel.tsx', 'qualityPublish.test.tsx, enhanceCampaign.test.js'),
  'VP-133': E('implemented', 'Performance', 'interactive.js (prefersReducedMotion), puck-enhance.css, puck-pages.css (page-wide prefers-reduced-motion rule), enhance/a11yAudit.js (auditMotion flags pages that animate with no prefers-reduced-motion rule)', 'videoPagesRender.test.jsx, a11yAndVitals.test.js, features-closeout.cjs', 'Every element of a published page, including older design animations and transitions, runs for a single near-instant step with no smooth scrolling when the visitor asks for reduced motion; checked in Chromium on a published page. Autoplaying video is a separate setting.'),
  'VP-134': E('implemented', 'Publishing', 'enhance/qualityGate.js, server/publishGate.js (assertPublishable, assertNoNewCritical), PageEditor.tsx', 'enhanceQuality.test.js, qualityPublish.test.tsx, serverPublish.test.js, conversionPath.test.js', MIG_PUB),
};

export const STATUSES = ['implemented', 'existing', 'partial', 'depends', 'not_built'];
const ids = Array.from({ length: 134 }, (_, i) => `VP-${String(i + 1).padStart(3, '0')}`);

export function problems() {
  const out = [];
  ids.forEach((id) => {
    if (!TITLES[id]) out.push(`${id}: no title`);
    const f = FEATURES[id];
    if (!f) { out.push(`${id}: not in the matrix`); return; }
    if (!STATUSES.includes(f.status)) out.push(`${id}: bad status ${f.status}`);
    if (f.status !== 'not_built' && !f.where) out.push(`${id}: no source`);
  });
  Object.keys(FEATURES).forEach((id) => { if (!ids.includes(id)) out.push(`${id}: unknown id`); });
  return out;
}

export function manifest(browserVerified = new Set()) {
  return {
    version: 1,
    generated: 'node scripts/video-pages-features.mjs --write',
    note: 'advertisable is true only for features exercised in a real browser. Unverified or partial features must not be advertised as available.',
    counts: STATUSES.reduce((o, s) => ({ ...o, [s]: ids.filter((id) => FEATURES[id].status === s).length }), {}),
    features: ids.map((id) => {
      const f = FEATURES[id];
      const browser = browserVerified.has(id);
      return { id, title: TITLES[id], area: f.area, status: f.status, source: f.where, tests: f.tests, verification: browser ? `${f.verification}+browser` : f.verification, limitation: f.limitation, advertisable: browser && (f.status === 'implemented' || f.status === 'existing') };
    }),
  };
}

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bad = problems();
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  const verifiedFile = path.join(root, 'docs/marketing/video-pages/browser-verified.json');
  const verified = new Set(fs.existsSync(verifiedFile) ? JSON.parse(fs.readFileSync(verifiedFile, 'utf8')) : []);
  const m = manifest(verified);
  if (process.argv.includes('--write')) {
    fs.mkdirSync(path.join(root, 'docs/marketing/video-pages'), { recursive: true });
    fs.mkdirSync(path.join(root, 'docs/video-pages'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs/marketing/video-pages/FEATURE_MANIFEST.json'), JSON.stringify(m, null, 2) + '\n');
    const rows = m.features.map((f) => `| ${f.id} | ${f.title} | ${f.area} | ${f.status} | ${f.verification} | ${f.source || '-'} | ${f.tests || '-'} | ${f.limitation || ''} |`);
    fs.writeFileSync(path.join(root, 'docs/video-pages/FEATURE_MATRIX.md'), `# Video Pages feature implementation matrix\n\nGenerated from \`scripts/video-pages-features.mjs\`. Counts: ${Object.entries(m.counts).map(([k, v]) => `${k} ${v}`).join(', ')}.\n\nStatus: **implemented** (UI + logic + tests), **existing** (shipped before; regression-tested), **partial** (part needs the deferred server wiring), **depends** (needs the shared discovery service; mocked here), **not_built**. \"browser\" in Verification means exercised in a real browser.\n\n| ID | Feature | Area | Status | Verification | Source | Tests | Limitation |\n|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
    const areas = [...new Set(m.features.map((f) => f.area))];
    const inv = areas.map((a) => `## ${a}\n\n${m.features.filter((f) => f.area === a).map((f) => `- **${f.id} ${f.title}** (${f.status}${f.limitation ? `; ${f.limitation}` : ''})`).join('\n')}`).join('\n\n');
    fs.writeFileSync(path.join(root, 'docs/video-pages/COMPLETE_FEATURE_INVENTORY.md'), `# Complete Video Pages feature inventory (VP-001..VP-134)\n\nStatus words are defined in FEATURE_MATRIX.md. Anything marked partial, depends or not_built is not available to customers as described.\n\n${inv}\n`);
    console.log('written', JSON.stringify(m.counts));
  } else {
    const onDisk = path.join(root, 'docs/marketing/video-pages/FEATURE_MANIFEST.json');
    if (!fs.existsSync(onDisk) || JSON.stringify(JSON.parse(fs.readFileSync(onDisk, 'utf8'))) !== JSON.stringify(m)) { console.error('FEATURE_MANIFEST.json is out of date: run node scripts/video-pages-features.mjs --write'); process.exit(1); }
    console.log('manifest ok', JSON.stringify(m.counts));
  }
}
