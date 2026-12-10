#!/usr/bin/env node
// Single source of truth for the 104 Video Outreach enhancement items (VO-P01 ... VO-O14).
// Generates docs/video-outreach/FEATURE_MATRIX.md and docs/marketing/video-outreach/FEATURE_MANIFEST.json,
// and checks that every referenced file exists. `--check` writes nothing and exits 1 on any problem.
//
// Status vocabulary (honest, per the spec's definition of done):
//   existing         : already in the app before this work; unchanged; listed so nothing is double-counted
//   enhanced         : existing feature extended; evidence is a test
//   new              : added by this work; evidence is a test
//   partial          : part of the item works and is tested; the missing part is stated in `gap`
//   not_implemented  : not built in this work (stated in `gap`)
// `verified` says how far the evidence goes: 'unit' (pure logic), 'component' (jsdom UI), 'contract' (fixture shaped like the worker contract,
// NOT real worker output). No item has live-deployment evidence; see docs/video-outreach/BENCHMARK.md.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const A = 'apps/video-outreach/src/';
const R = `${A}lib/outreach/research/`;
const PANEL = `${A}components/outreach/ResearchPanel.js`;
const STUDIO = `${A}components/OutreachStudio.js`;
const T = 'tests/outreach/research/';
const t = (...n) => n.map((x) => `${T}${x}.vitest.test.ts`);
const WORKER = ['services/scrapling-worker/business_extractor.py', 'services/scrapling-worker/structured_facts.py'];
const WTEST = ['services/scrapling-worker/tests/test_business_extractor.py', 'services/scrapling-worker/tests/test_structured_facts.py'];

// id, name, category, status, impl[], tests[], ui, verified, gap
const rows = [
  // ---- Prospect intelligence
  ['VO-P01', 'Automatic prospect research', 'Prospect Intelligence', 'new', [`${R}runner.js`, `${R}client.js`, PANEL], t('runner', 'panel'), 'Prospects step > Research card > Research selected', 'contract', 'Run against fixtures shaped like the worker contract; a live Beam run has not been made.'],
  ['VO-P02', 'Bulk prospect enrichment', 'Prospect Intelligence', 'new', [`${R}state.js`, `${R}identity.js`], t('state', 'identity', 'panel'), 'Research card > Research all, with a plan preview', 'contract', ''],
  ['VO-P03', 'Business contact discovery', 'Prospect Intelligence', 'new', [`${R}client.js`, `${R}runner.js`, `${R}apply.js`], [`${T}enrich.vitest.test.ts`, `${T}profile.vitest.test.ts`, `${T}panel.vitest.test.ts`], 'Research card > Contact details found > Fill / Replace / Undo', 'contract', 'Quick scans now also call the existing quick enrichment route; a failure there never fails the research. Tested with a fake of that route, not the live one.'],
  ['VO-P04', 'Social media discovery', 'Prospect Intelligence', 'new', [`${R}profile.js`, `${R}brand.js`, PANEL, ...WORKER], [...t('profile', 'brand', 'panel'), ...WTEST], 'Research card > Brand details > Social pages', 'component', 'One safe link per network is shown. Social links are not used in scripts or pages.'],
  ['VO-P05', 'Website verification', 'Prospect Intelligence', 'new', [`${R}client.js`, PANEL, `${R}identity.js`], [`${T}scenespanel.vitest.test.ts`, `${T}identity.vitest.test.ts`], 'Research card > Find website (for a prospect with none) > Use this website', 'component', 'Uses the existing website finder; what it finds is shown with its evidence and written to the contact only when you press Use.'],
  ['VO-P06', 'Multi-location discovery', 'Prospect Intelligence', 'new', [`${R}apply.js`, PANEL], [`${T}scenespanel.vitest.test.ts`, `${T}apply.vitest.test.ts`], 'Research card details > Which branch is this prospect?', 'component', 'Branches are kept apart; you pick which one is theirs and the address you can fill follows. Branch pictures are not tied to branches.'],
  ['VO-P07', 'Product discovery', 'Prospect Intelligence', 'new', [`${R}profile.js`, ...WORKER], [...t('profile'), ...WTEST], 'Research card > Product picture > Use as thumbnail picture', 'contract', 'Each product found is linked to its own picture when the scan labelled one, and you choose it per prospect.'],
  ['VO-P08', 'Service discovery', 'Prospect Intelligence', 'new', [`${R}profile.js`, ...WORKER], [...t('profile'), ...WTEST], 'Research card > Service picture > Use as thumbnail picture', 'contract', 'Same as products, for services.'],
  ['VO-P09', 'Opportunity suggestions', 'Prospect Intelligence', 'new', [`${R}opportunities.js`, PANEL], t('opportunities', 'panel'), 'Research card details > Ideas', 'unit', ''],
  ['VO-P10', 'Research reports', 'Prospect Intelligence', 'new', [`${R}opportunities.js`, PANEL], t('opportunities', 'panel'), 'Research card details (what was found, with its page)', 'component', ''],
  ['VO-P11', 'Segmentation', 'Prospect Intelligence', 'new', [`${R}segment.js`, PANEL], t('segment', 'panel'), 'Research card > Show by industry / city / service', 'component', 'Groups only by values you approved or typed, never by a guess. There is no saved tag, and Research all still means every eligible prospect.'],
  ['VO-P12', 'Personalization readiness', 'Prospect Intelligence', 'new', [`${R}personalize.js`, PANEL], t('personalize', 'panel'), 'Research card header counts and per-row status', 'component', ''],
  // ---- Brand
  ['VO-B01', 'Deep brand discovery', 'Brand Intelligence', 'enhanced', [`${R}client.js`, PANEL], t('runner', 'panel'), 'Brand Kit window > Look deeper (and the Research card depth selector)', 'contract', 'The existing Brand Kit window gets a Look deeper button that runs the same scan as the Research card and fills only empty fields; Scan more pages is unchanged. Not run against a live worker.'],
  ['VO-B02', 'Logo discovery', 'Brand Intelligence', 'enhanced', [`${R}recommend.js`, PANEL, STUDIO], t('recommend', 'panel'), 'Brand Kit window > logo options > Use this logo', 'component', 'Logos found by the deeper scan are listed in the Brand Kit window; the one you pick is kept when you save. Not run against a live worker.'],
  ['VO-B03', 'Alternative logos', 'Brand Intelligence', 'enhanced', [`${R}recommend.js`], t('recommend', 'panel'), 'Logo picker shows variants as "Other version"', 'component', 'Each logo says what its file type can do (PNG, SVG, WebP and GIF may have a transparent background; JPG has a solid one). This is read from the file type only, not from the image itself.'],
  ['VO-B04', 'Brand colors', 'Brand Intelligence', 'new', [`${R}brand.js`, `${R}recommend.js`, PANEL], t('brand', 'recommend', 'panel'), 'Research card > Brand details > Colours (type your own to override)', 'component', 'Colours show with their source; guesses are labelled; a typed colour wins.'],
  ['VO-B05', 'Typography', 'Brand Intelligence', 'partial', [`${R}brand.js`, PANEL, ...WORKER], [...t('brand', 'panel'), ...WTEST], 'Research card > Brand details > Fonts seen', 'component', 'Fonts every computer has (Arial, Georgia, Verdana and the like) can be used on the thumbnail text for a prospect. A custom font is shown by name but not used, because drawing it needs the font file and its licence.'],
  ['VO-B06', 'Brand messaging', 'Brand Intelligence', 'new', [`${R}brand.js`, PANEL], t('brand', 'panel'), 'Research card > Brand details > Slogan, Headline', 'component', 'Each is shown with its page; a typed value replaces it and is marked as yours.'],
  ['VO-B07', 'Business description', 'Brand Intelligence', 'new', [`${R}brand.js`, PANEL], t('brand', 'panel'), 'Research card > Brand details > Description', 'component', 'Shown with its source and editable. It is not placed into scripts automatically.'],
  ['VO-B08', 'Brand personality', 'Brand Intelligence', 'new', [`${R}brand.js`, PANEL], t('brand', 'panel'), 'Research card > Brand details > Tone', 'component', 'A tone is suggested only when two words on the site agree, labelled as inferred; a typed tone wins. It does not change scripts by itself.'],
  ['VO-B09', 'Offers', 'Brand Intelligence', 'new', [`${R}personalize.js`], t('personalize'), 'Research card details > Offers (approve, with date or same-day confirmation)', 'unit', 'An offer is only used once approved and not expired.'],
  ['VO-B10', 'Testimonials', 'Brand Intelligence', 'new', [`${R}brand.js`, PANEL, ...WORKER], [...t('brand', 'panel'), ...WTEST], 'Research card > Brand details > Testimonials > Use in my text', 'component', 'A quote reaches a script only after permission is ticked and the quote is chosen; withdrawing permission removes it from the text. It is also offered as the customer-quote script.'],
  ['VO-B11', 'Reusable brand profiles', 'Brand Intelligence', 'new', [`${R}brand.js`, PANEL], [`${T}scenespanel.vitest.test.ts`], 'Research card > Brand details > Save this brand / Apply a saved brand', 'component', 'Saves only what you typed or approved for a prospect, applies it to another, and re-checks it every time. Public results are also cached and reused automatically.'],
  ['VO-B12', 'Profile refresh', 'Brand Intelligence', 'new', [`${R}diff.js`, `${R}state.js`, `${R}runner.js`, PANEL], t('diff', 'state', 'runner', 'panel'), 'Research card > Refresh selected, then the changes box', 'component', 'Refresh re-reads the site, keeps approvals and typed values, and shows what was added or removed. Changes are not applied to anything automatically.'],
  // ---- Video backgrounds
  ['VO-V01', 'Homepage background', 'Backgrounds', 'enhanced', [`${A}lib/outreach/draft.js`, 'app/api/outreach/site-shot/route.ts'], ['tests/outreach-site-shot-page.vitest.test.ts', ...t('apply')], 'Existing website background', 'unit', ''],
  ['VO-V02', 'Product page background', 'Backgrounds', 'enhanced', [`${R}apply.js`, `${A}lib/outreach/draft.js`], t('apply'), 'Research card > Use as background > product page', 'unit', 'Offered when a product page was found on the scan.'],
  ['VO-V03', 'Service page background', 'Backgrounds', 'enhanced', [`${R}apply.js`], t('apply'), 'Research card > Use as background > service page', 'unit', 'Offered when a service page was found on the scan.'],
  ['VO-V04', 'Offer page background', 'Backgrounds', 'new', [`${R}recommend.js`, `${R}apply.js`], t('recommend', 'apply'), 'Research card > background note for each prospect', 'unit', 'The card says which background each prospect will get, including a failed capture with or without a fallback picture.'],
  ['VO-V05', 'Location background', 'Backgrounds', 'new', [`${R}apply.js`], t('apply'), 'Use as background > location image', 'unit', 'When a branch is picked, the location picture comes from that branch\'s own page if the scan found one; otherwise the first one is used.'],
  ['VO-V06', 'Branded presentation background', 'Backgrounds', 'new', [`${R}recommend.js`], t('recommend'), 'Research card > Background > Brand card', 'unit', 'The brand card (logo on a plate, their colours and name) is drawn in the browser, uploaded with the studio\'s uploader and set as the prospect\'s background. It never replaces a screenshot you uploaded. Drawn and tested with a fake canvas; not looked at in a real browser by eye.'],
  ['VO-V07', 'Background recommendations', 'Backgrounds', 'new', [`${R}recommend.js`, PANEL], t('recommend', 'panel'), 'Research card > Images and background (ranked, with reasons)', 'component', ''],
  ['VO-V08', 'Multiple background scenes', 'Backgrounds', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Research card > Pictures in the video and on the page > Product / Service / Location scene > Whole screen', 'unit', 'Each is a clip using a picture token filled per prospect, drawn by the editor\u2019s existing image clips. The drawing was not checked by eye.'],
  ['VO-V09', 'Opening frames', 'Backgrounds', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures in the video > Opening frame', 'unit', 'Drawn by the editor\u2019s existing image clips; not checked by eye.'],
  ['VO-V10', 'Closing frames', 'Backgrounds', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures in the video > Closing frame', 'unit', 'Drawn by the editor\u2019s existing image clips; not checked by eye.'],
  ['VO-V11', 'Product showcase', 'Backgrounds', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures in the video > Product scene', 'unit', 'Picture you chose for that prospect, in a corner or whole screen for the seconds you set.'],
  ['VO-V12', 'Service showcase', 'Backgrounds', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures in the video > Service scene', 'unit', 'Same as the product showcase.'],
  ['VO-V13', 'Brand overlays', 'Backgrounds', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures in the video > Brand overlay', 'unit', 'Their logo (the one you approved) in a free corner; a prospect without one gets no overlay.'],
  ['VO-V14', 'Background preview', 'Backgrounds', 'enhanced', [PANEL], t('panel'), 'Research card image previews before Use', 'component', 'Images are previewed before choosing, and a note says what background each prospect will get, including a failed capture.'],
  // ---- Scripts
  ['VO-S01', 'Business-specific scripts', 'Scripts', 'new', [`${R}personalize.js`, PANEL], t('personalize', 'panel'), 'Research card > Script templates', 'component', ''],
  ['VO-S02', 'Personalized introductions', 'Scripts', 'enhanced', [`${A}lib/outreach/draft.js`, `${R}personalize.js`], t('personalize', 'panel'), 'Greeting and email text', 'component', ''],
  ['VO-S03', 'Product scripts', 'Scripts', 'new', [`${R}personalize.js`], t('personalize'), 'Script templates (needs an approved product)', 'unit', ''],
  ['VO-S04', 'Service scripts', 'Scripts', 'new', [`${R}personalize.js`], t('personalize'), 'Script templates (needs an approved service)', 'unit', ''],
  ['VO-S05', 'Industry scripts', 'Scripts', 'new', [`${R}personalize.js`, PANEL], [`${T}messages.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Research card details > Suggested for their industry', 'component', 'Ten reviewed starting scripts. Suggested only from an industry you approved or typed; never from the business name.'],
  ['VO-S06', 'Location scripts', 'Scripts', 'new', [`${R}personalize.js`], t('personalize'), 'Script templates (needs an approved city or location)', 'unit', ''],
  ['VO-S07', 'Offer scripts', 'Scripts', 'new', [`${R}personalize.js`], t('personalize'), 'Script templates (omitted when the offer is expired or unconfirmed)', 'unit', ''],
  ['VO-S08', 'Sales pitch suggestions', 'Scripts', 'new', [`${R}personalize.js`, `${R}opportunities.js`], t('personalize', 'opportunities'), 'Research card details > Ideas', 'unit', ''],
  ['VO-S09', 'Voiceover variables', 'Scripts', 'new', [`${A}lib/outreach/draft.js`, `${R}personalize.js`], [`${T}messages.vitest.test.ts`], 'Same {{tokens}} as the written text', 'unit', 'The spoken greeting request is filled with the same approved details as the text, with your fallback when one is missing. The voice itself was not generated in a test.'],
  ['VO-S10', 'Closing statements', 'Scripts', 'new', [`${R}personalize.js`], t('personalize'), 'Research card > Closing', 'unit', ''],
  ['VO-S11', 'CTA suggestions', 'Scripts', 'new', [`${R}personalize.js`], t('personalize'), 'Research card details', 'unit', 'The sender’s own booking link is never overwritten.'],
  ['VO-S12', 'Research-assisted teleprompter', 'Scripts', 'new', [`${R}notes.js`, `${A}components/modals/RecorderModal.jsx`, STUDIO], t('notes'), 'Recorder setup panel > Research notes (collapsed)', 'component', 'Shows approved and typed facts only (max 8). It is not scrolled into the teleprompter text. Tested with the recorder effects mocked.'],
  // ---- Thumbnails
  ['VO-T01', 'Logo overlay', 'Thumbnails', 'enhanced', [PANEL, STUDIO], t('panel'), 'Logo picker; thumbnail settings > their logo', 'component', 'Only a logo you chose is used; a recommended one is not applied silently.'],
  ['VO-T02', 'Brand-color thumbnails', 'Thumbnails', 'new', [`${R}thumbs.js`, STUDIO], t('thumbs', 'panel'), 'Research card > Brand details > Colour', 'component', 'A chosen colour becomes that prospect’s banner with readable text. Others keep the campaign colour. Rendering was tested in jsdom, not by eye.'],
  ['VO-T03', 'Personalized headlines', 'Thumbnails', 'enhanced', [`${A}lib/outreach/draft.js`, `${A}lib/outreach/thumbnail.js`], t('panel'), 'Thumbnail text uses {{businessname}}, {{service}}, {{city}} etc.', 'component', 'Approved facts fill the tokens. The existing two-line wrapping handles long names.'],
  ['VO-T04', 'Product thumbnails', 'Thumbnails', 'new', [`${R}thumbs.js`, PANEL, STUDIO], t('thumbs', 'panel'), 'Research card > asset list > Use on thumbnail', 'component', 'Pick a product picture for one prospect\'s thumbnail; the button is off, with the reason, when the scan found none.'],
  ['VO-T05', 'Service thumbnails', 'Thumbnails', 'new', [`${R}thumbs.js`, PANEL, STUDIO], t('thumbs', 'panel'), 'Research card > asset list > Use on thumbnail', 'component', 'Same as products, for service pictures.'],
  ['VO-T06', 'Website thumbnails', 'Thumbnails', 'enhanced', [`${A}lib/outreach/draft.js`, 'app/api/outreach/site-shot/route.ts'], ['tests/outreach-site-shot-page.vitest.test.ts', ...t('apply')], 'Thumbnail uses the chosen page capture', 'unit', ''],
  ['VO-T07', 'Personalized GIFs', 'Thumbnails', 'existing', [`${A}lib/outreach/thumbnail.js`], [], 'Thumbnail settings', 'unit', 'Unchanged. It picks up the new logo and tokens through the existing path.'],
  ['VO-T08', 'Bulk thumbnails', 'Thumbnails', 'existing', [STUDIO], [], 'Make thumbnails for N prospects', 'unit', 'Unchanged.'],
  ['VO-T09', 'Preview and approval', 'Thumbnails', 'existing', [STUDIO], [], 'Thumbnail settings preview', 'unit', 'Unchanged.'],
  // ---- Landing pages
  ['VO-L01', 'Personalized headlines', 'Landing pages', 'enhanced', [`${A}lib/outreach/landingPage.js`, PANEL], t('landing'), 'Page links carry city and industry; company and name already did', 'unit', ''],
  ['VO-L02', 'Automatic prospect branding', 'Landing pages', 'partial', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures in the video and on the page > On their video page > Their brand colour and logo', 'unit', 'The page is drawn by the watch page, which lives in remix-new-editor (ported there and tested). OpenHiggsBolt has no watch page: here the setting, the per-prospect values and the safety checks are built and tested.'],
  ['VO-L03', 'Product galleries', 'Landing pages', 'partial', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'On their video page > Products pictures', 'unit', 'The page is drawn by the watch page, which lives in remix-new-editor (ported there and tested). OpenHiggsBolt has no watch page: here the setting, the per-prospect values and the safety checks are built and tested.'],
  ['VO-L04', 'Service galleries', 'Landing pages', 'partial', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'On their video page > Services pictures', 'unit', 'The page is drawn by the watch page, which lives in remix-new-editor (ported there and tested). OpenHiggsBolt has no watch page: here the setting, the per-prospect values and the safety checks are built and tested.'],
  ['VO-L05', 'Business-specific video', 'Landing pages', 'existing', [`${A}lib/outreach/landingPage.js`], t('landing'), 'Per-contact player link', 'unit', 'Unchanged; the test checks the player parameters survive.'],
  ['VO-L06', 'Background imagery', 'Landing pages', 'partial', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'On their video page > A background picture', 'unit', 'The page is drawn by the watch page, which lives in remix-new-editor (ported there and tested). OpenHiggsBolt has no watch page: here the setting, the per-prospect values and the safety checks are built and tested.'],
  ['VO-L07', 'Introductory message', 'Landing pages', 'partial', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'On their video page > Introduction', 'unit', 'The page is drawn by the watch page, which lives in remix-new-editor (ported there and tested). OpenHiggsBolt has no watch page: here the setting, the per-prospect values and the safety checks are built and tested.'],
  ['VO-L08', 'Proposal content', 'Landing pages', 'partial', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'On their video page > Proposal', 'unit', 'The page is drawn by the watch page, which lives in remix-new-editor (ported there and tested). OpenHiggsBolt has no watch page: here the setting, the per-prospect values and the safety checks are built and tested.'],
  ['VO-L09', 'Offer sections', 'Landing pages', 'partial', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'On their video page > Your offer', 'unit', 'The page is drawn by the watch page, which lives in remix-new-editor (ported there and tested). OpenHiggsBolt has no watch page: here the setting, the per-prospect values and the safety checks are built and tested. The offer is your own wording: a prospect\u2019s advertised offer is never shown as yours.'],
  ['VO-L10', 'CTA messaging', 'Landing pages', 'existing', [`${A}lib/outreach/landingPage.js`], t('landing'), 'Unchanged', 'unit', 'Unchanged.'],
  ['VO-L11', 'Automatic page preparation', 'Landing pages', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`, `${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures card > Prepare pictures for selected', 'component', 'Fills only empty picture slots from the scan\u2019s own labels, only for the prospects you selected, only when pressed. The counts show who will get what.'],
  ['VO-L12', 'Bulk personalized pages', 'Landing pages', 'existing', [STUDIO], [], 'Existing per-contact page links', 'unit', 'Unchanged.'],
  ['VO-L13', 'Reusable page profiles', 'Landing pages', 'new', [`${A}lib/outreach/pageProfile.js`, `${A}components/outreach/ScenesPanel.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures card > Save setup / Use a saved setup / Delete', 'component', 'A named setup of the scenes and page settings, kept with the campaign and in this browser; re-checked on load.'],
  ['VO-L14', 'Personalized QR codes', 'Landing pages', 'existing', [STUDIO], [], 'Existing QR packs', 'unit', 'Unchanged and not re-tested separately by this work.'],
  ['VO-L15', 'Engagement tracking', 'Landing pages', 'existing', [`${A}lib/outreach/landingPage.js`, `${A}lib/outreach/followUp.js`], t('landing'), 'Unchanged', 'unit', 'Unchanged; the link test asserts the contact id and player parameters are kept.'],
  // ---- Campaign
  ['VO-C01', 'Research selected', 'Campaign', 'new', [PANEL, `${R}state.js`], t('panel', 'state'), 'Research card > Research selected', 'component', 'Unselected contacts are never queued (tested).'],
  ['VO-C02', 'Research all', 'Campaign', 'new', [PANEL, `${R}state.js`], t('panel', 'state'), 'Research card > Research all, with counts and skipped reasons', 'component', 'Cost is not shown because none has been measured.'],
  ['VO-C03', 'Bulk profiles', 'Campaign', 'new', [`${R}identity.js`, `${R}runner.js`], t('identity', 'runner'), 'Contacts at one business share one read', 'contract', ''],
  ['VO-C04', 'Asset recommendations', 'Campaign', 'new', [`${R}recommend.js`, PANEL], t('recommend', 'panel'), 'Research card > Images and background', 'component', 'Your choice overrides the ranking.'],
  ['VO-C05', 'Bulk video preparation', 'Campaign', 'new', [`${A}lib/outreach/scenes.js`, `${R}scenes.js`, `${A}components/outreach/ScenesPanel.js`, `${A}lib/outreach/draft.js`], [`${T}scenes.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Pictures card (counts, Prepare pictures)', 'unit', 'Each prospect\u2019s own pictures travel in their link and fill the shared video\u2019s picture clips; the existing per-contact player does the rest. Not run against a live player.'],
  ['VO-C06', 'Bulk message preparation', 'Campaign', 'new', [`${R}messages.js`, PANEL], [`${T}messages.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Research card > Preview all messages', 'component', 'Shows every prospect\u2019s message and what was left out and why. Nothing is sent from here.'],
  ['VO-C07', 'Email subject suggestions', 'Campaign', 'new', [`${R}personalize.js`], t('personalize'), 'Research card details', 'unit', ''],
  ['VO-C08', 'Email introductions', 'Campaign', 'new', [`${R}messages.js`, PANEL], [`${T}messages.vitest.test.ts`, `${T}scenespanel.vitest.test.ts`], 'Research card > Preview all messages > Preview the introduction email > Use it as my email', 'component', 'A line that needs an unknown detail is left out for that prospect.'],
  ['VO-C09', 'Follow-up suggestions', 'Campaign', 'new', [`${R}followup.js`, STUDIO], t('followup'), 'Follow-up list > "Could mention" line', 'unit', 'Talking points use only approved facts and never change the measured score (tested). The line in the studio\u2019s follow-up list has no screen test.'],
  ['VO-C10', 'Readiness dashboard', 'Campaign', 'new', [`${R}state.js`, PANEL], t('state', 'panel'), 'Research card counts', 'component', ''],
  ['VO-C11', 'Progress tracking', 'Campaign', 'new', [`${R}runner.js`, `${R}client.js`], t('runner'), 'Per-row status and progress', 'contract', 'Refresh recovery is tested; polling against a real worker is not.'],
  ['VO-C12', 'Cancellation', 'Campaign', 'new', [`${R}runner.js`, 'app/api/personalization/discover-assets/route.ts', 'services/scrapling-worker/app.py'], [...t('runner', 'state'), 'tests/discover-assets-cancel.vitest.test.ts'], 'Research card > Stop', 'contract', 'A finished job is never overwritten by a cancel (tested).'],
  ['VO-C13', 'Resume campaigns', 'Campaign', 'new', [`${R}state.js`, `${R}runner.js`], t('state', 'runner'), 'Research card > Resume', 'unit', 'Reload recovery is tested; recovery after a real worker restart is not.'],
  ['VO-C14', 'Retry failures', 'Campaign', 'new', [`${R}state.js`], t('state', 'panel'), 'Research card > Retry failed', 'component', ''],
  ['VO-C15', 'Duplicate detection', 'Campaign', 'new', [`${R}identity.js`], t('identity'), 'Research plan', 'unit', 'Distinct branches and people are not merged (tested).'],
  ['VO-C16', 'Shared profile reuse', 'Campaign', 'new', [`${R}store.js`, `${R}profile.js`], t('store', 'profile'), 'Automatic', 'unit', 'A shallow result never satisfies a deeper request (tested).'],
  // ---- Opportunities
  ...[
    ['VO-O01', 'Product video opportunity'], ['VO-O02', 'Service video opportunity'], ['VO-O03', 'Company intro opportunity'], ['VO-O04', 'Promotion opportunity'],
    ['VO-O05', 'Catalog opportunity'], ['VO-O08', 'Location opportunity'], ['VO-O09', 'Testimonial opportunity'], ['VO-O10', 'Event opportunity'], ['VO-O14', 'Service-category opportunity'],
  ].map(([id, name]) => [id, name, 'Opportunities', 'new', [`${R}opportunities.js`], t('opportunities'), 'Research card details > Ideas', 'unit', 'Based on the pages scanned only; where coverage cannot rule it out, the idea says "not checked" instead of "absent".']),
  ...[
    ['VO-O07', 'Restaurant menu opportunity'], ['VO-O11', 'Recruitment opportunity'], ['VO-O12', 'FAQ opportunity'],
  ].map(([id, name]) => [id, name, 'Opportunities', 'new', [`${R}opportunities.js`, `${R}profile.js`, ...WORKER], [...t('structured', 'opportunities'), ...WTEST], 'Research card details > Ideas', 'contract', 'Built on dishes, job posts and questions the site publishes in its own structured data; a page of that kind without such data still only says a page exists. Fixtures, not a live site.']),
  ['VO-O06', 'Real estate opportunity', 'Opportunities', 'new', [`${R}opportunities.js`, `${R}profile.js`, ...WORKER], [`${T}structured.vitest.test.ts`, ...WTEST], 'Research card details > Ideas', 'contract', 'Only when the site\u2019s own listing data was read. Tested with fixtures shaped like the worker output, not a live site.'],
  ['VO-O13', 'Credibility opportunity', 'Opportunities', 'new', [`${R}opportunities.js`, `${R}profile.js`, ...WORKER], [`${T}structured.vitest.test.ts`, ...WTEST], 'Research card details > Ideas', 'contract', 'Awards, memberships and a published rating, only as the business itself publishes them, and worded as theirs, never yours.'],
];

const STATUSES = ['existing', 'enhanced', 'new', 'partial', 'not_implemented'];
const items = rows.map(([id, name, category, status, impl, tests, ui, verified, gap]) => ({ id, name, category, status, impl, tests, ui, verified, gap }));
items.sort((a, b) => a.id.localeCompare(b.id));

const problems = [];
const ids = new Set();
for (const it of items) {
  if (ids.has(it.id)) problems.push(`duplicate id ${it.id}`);
  ids.add(it.id);
  if (!STATUSES.includes(it.status)) problems.push(`${it.id}: bad status ${it.status}`);
  for (const f of [...it.impl, ...it.tests]) if (!fs.existsSync(path.join(root, f))) problems.push(`${it.id}: missing file ${f}`);
  if (['new', 'enhanced', 'partial'].includes(it.status) && !it.tests.length) problems.push(`${it.id}: ${it.status} needs test evidence`);
  if (it.status === 'partial' && !it.gap) problems.push(`${it.id}: partial must state what is missing`);
  if (it.status === 'not_implemented' && it.tests.length) problems.push(`${it.id}: not_implemented must not list tests`);
}
const expected = { P: 12, B: 12, V: 14, S: 12, T: 9, L: 15, C: 16, O: 14 };
for (const [k, n] of Object.entries(expected)) { const c = items.filter((i) => i.id.startsWith(`VO-${k}`)).length; if (c !== n) problems.push(`VO-${k}: expected ${n} items, found ${c}`); }
if (items.length !== 104) problems.push(`expected 104 items, found ${items.length}`);

const count = (s) => items.filter((i) => i.status === s).length;
const summary = Object.fromEntries(STATUSES.map((s) => [s, count(s)]));
const md = [
  '# Video Outreach enhancement matrix',
  '',
  'Generated by `node scripts/video-outreach-matrix.mjs` from the table in that file. Do not edit by hand.',
  '',
  `**${items.length} items.** ${STATUSES.map((s) => `${summary[s]} ${s.replace('_', ' ')}`).join(', ')}.`,
  '',
  '"Evidence" is how far the test goes: `unit` is pure logic, `component` is the screen in a simulated browser, `contract` means a fixture shaped like the worker\'s documented output (not real worker output). **No item has live deployment evidence.** See BENCHMARK.md.',
  '',
  '| ID | Item | Status | Evidence | Where in the app | Missing / limits |',
  '|---|---|---|---|---|---|',
  ...items.map((i) => `| ${i.id} | ${i.name} | ${i.status.replace('_', ' ')} | ${i.verified || '-'} | ${i.ui || '-'} | ${i.gap || ''} |`),
  '',
].join('\n');

const manifest = {
  manifestVersion: '1.0',
  application: 'OpenHiggsBolt',
  featureArea: 'video-outreach-enhancements',
  note: 'VO ids are traceability ids for the enhancement spec. Counts here are items by status, not a marketing feature count. Nothing here has been verified on a live deployment.',
  summary,
  features: items.map((i) => ({
    id: i.id, name: i.name, category: i.category, status: i.status, evidence: i.verified || null,
    aiCreditsRequired: false, serverProcessingRequired: /^VO-(P0[1-9]|P1|B|O|C(0[1-3]|1[1-6]))/.test(i.id),
    sourceFiles: i.impl, tests: i.tests, screenshots: [], demoVideos: [], verifiedMetrics: [],
    limits: i.gap || null,
  })),
};

// Customer-facing copy must not name the internal crawler or host, and must not promise earnings.
const MKT = 'docs/marketing/video-outreach';
if (fs.existsSync(path.join(root, MKT))) {
  for (const f of fs.readdirSync(path.join(root, MKT)).filter((n) => n.endsWith('.md'))) {
    const body = fs.readFileSync(path.join(root, MKT, f), 'utf8');
    if (/scrapling|\bbeam\b/i.test(body.replace(/Do not name the internal crawler or its host[^\n]*/gi, ''))) problems.push(`${MKT}/${f}: names the internal crawler or host`);
    if (/guaranteed (results|revenue|clients)|\$\d[\d,]*\s*(per|a|\/)\s*(month|year)|10x|double your/i.test(body)) problems.push(`${MKT}/${f}: looks like an earnings or results promise`);
  }
}

if (process.argv.includes('--check')) {
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  const same = (f, s) => fs.existsSync(path.join(root, f)) && fs.readFileSync(path.join(root, f), 'utf8') === s;
  const stale = [];
  if (!same('docs/video-outreach/FEATURE_MATRIX.md', md)) stale.push('docs/video-outreach/FEATURE_MATRIX.md');
  if (!same('docs/marketing/video-outreach/FEATURE_MANIFEST.json', `${JSON.stringify(manifest, null, 2)}\n`)) stale.push('docs/marketing/video-outreach/FEATURE_MANIFEST.json');
  if (stale.length) { console.error(`out of date: ${stale.join(', ')} (run without --check)`); process.exit(1); }
  console.log(`ok: ${items.length} items`, summary);
} else {
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  fs.mkdirSync(path.join(root, 'docs/video-outreach'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs/marketing/video-outreach'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs/video-outreach/FEATURE_MATRIX.md'), md);
  fs.writeFileSync(path.join(root, 'docs/marketing/video-outreach/FEATURE_MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wrote matrix and manifest: ${items.length} items`, summary);
}
