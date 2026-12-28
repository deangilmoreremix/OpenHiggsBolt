#!/usr/bin/env node
// Single source of truth for the Video Outreach enhancement items: the original 104 (VO-P01 ... VO-O14) plus 24 added on 2026-12-13 for the Outreach profile, approval, thumbnail, page, bulk and engagement work.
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
//
// Verification state (a second, separate axis, added 2026-12-13; it never promotes anything on its own):
//   implemented-not-runtime-verified : code plus unit / jsdom tests only. This is the default for every item.
//   runtime-verified-standin         : drawn or run in a real browser against stand-in data (not a real business, not production). Needs a file in the repo.
//   production-verified              : proven live on a deployment. Needs `PROD_EVIDENCE[id]` to name a file in the repo. There is none today.
//   deployment-blocked               : cannot work end to end until something unapplied is done (a migration, a preview deploy, a worker redeploy).
//   not-built                        : not built.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const A = 'apps/video-outreach/src/';
const R = `${A}lib/outreach/research/`;
const PANEL = `${A}components/outreach/ResearchPanel.js`;
const STUDIO = `${A}components/OutreachStudio.js`;
const T = 'tests/outreach/research/';
const t = (...n) => n.map((x) => `${T}${x}.vitest.test.ts`);
const rt = (...n) => n.map((x) => `tests/outreach/review/${x}.vitest.test.ts`);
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
  // VO-05 (2026-12-27): the shared Scrapling discovery reaching Outreach and Video Pages. Stand-in evidence is a contract-shaped fixture, never worker output.
  ['VO-I01', 'The product or service a video is about', 'Discovery integration', 'new', [`${R}selectedItem.js`, `${R}personalize.js`, `${R}facts.js`, PANEL], t('selectedItem', 'vo05panel'), 'Research card > Details > The product / service this video is about', 'component', 'Choosing an item approves it with the details its own page published (description, price as printed, buy or booking link). A price older than a day is left out unless typed. Nothing is used before the choice, and a rescan that changes a detail is shown, not applied.'],
  ['VO-I02', 'Look again at only some kinds of content', 'Discovery integration', 'new', [`${R}categories.js`, `${R}runner.js`, `${R}client.js`, PANEL], t('categories', 'vo05panel'), 'Research card > Look again at only some kinds of content', 'component', 'Sends the ticked kinds (same twelve as the personalization modal) and replaces only those in the stored profile; approvals, the chosen item and rejected pictures are kept. A first partial reading is marked partial and never answers a full request.'],
  ['VO-I03', 'Everything the worker publishes reaches the Outreach profile', 'Discovery integration', 'enhanced', [`${R}profile.js`, `${R}diff.js`], t('beamAdapter'), 'Research card > What was found', 'contract', 'Item pages, buy and booking links, price parts, offer links and dates, people, calls to action, headlines, extra contact points and video titles are now kept with their source page. Verified against a fixture written from schemas.py, not against the deployed worker.'],
  ['VO-I04', 'Finished discovery jobs are read from the saved row', 'Discovery integration', 'enhanced', ['app/api/personalization/discover-assets/route.ts', 'netlify/functions/_personalization/app/api/personalization/discover-assets/route.ts', `${R}client.js`], ['tests/discover-assets-no-wake.vitest.test.ts', ...t('categories')], 'Behind the research card, the modal and Video Pages', 'unit', 'A finished job is no longer re-read from the worker (which would wake a scaled-to-zero worker); Outreach now polls the same /status route as the modal and Video Pages and reads a Stop as a stop. Scale-to-zero itself is not measured here.'],
  ['VO-I05', 'The chosen item\'s description goes to the prospect\'s page', 'Discovery integration', 'enhanced', ['apps/video-outreach/src/lib/outreach/personalPage.js'], t('selectedItem'), 'Generate & share > Personal pages', 'component', 'Only the chosen product or service name and the description its page published go to the page variant. Price, the prospect\'s buy and booking links and pictures stay out, and the sender\'s own links are never replaced.'],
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
  ['VO-T08', 'Bulk thumbnails', 'Thumbnails', 'existing', [STUDIO], [], 'Make thumbnails for N prospects', 'unit', 'The existing bulk run is unchanged. Picture-layout thumbnails (VO-T14) add a second, separate bulk path.'],
  ['VO-T09', 'Preview and approval', 'Thumbnails', 'existing', [STUDIO], [], 'Thumbnail settings preview', 'unit', 'The existing preview is unchanged. The Layouts tab adds a quality check (VO-T13).'],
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
  // ---- 2026-12-13 phase: Outreach profiles, approvals, website insights, thumbnails, face framing, per-prospect pages, bulk, engagement
  ['VO-P13', 'Saved business profiles for prospects', 'Prospect Intelligence', 'new', [`${A}lib/outreach/review/registry.js`, `${A}lib/outreach/review/savedBusiness.js`, `${A}lib/outreach/review/business.js`, `${A}components/outreach/ReviewPanel.js`], rt('saved', 'panel'), 'Prospects step > "saved profile" chip on each prospect row; a saved Video Pages business answers a Quick research without a new read', 'component', 'Keyed by website domain (or name and address). Reads a business profile the signed-in person already saved in Video Pages; it does not create one. Kept on this device; the account copy needs the unapplied reviews migration.'],
  ['VO-P14', 'Duplicate business check', 'Prospect Intelligence', 'new', [`${A}lib/outreach/review/dedupe.js`, `${A}lib/outreach/review/merge.js`, `${A}components/outreach/ReviewPanel.js`], [...rt('dedupe', 'merge', 'panel'), 'tests/outreach/merge.vitest.test.ts'], 'Prospects step > duplicate-business notice (merge / skip / keep both)', 'component', 'Never blocks. Distinct branches and people are not merged by the rules (tested). Matching quality on real prospect lists has not been measured.'],
  ['VO-P15', 'Per-prospect approvals', 'Prospect Intelligence', 'new', [`${A}lib/outreach/review/approvals.js`, `${A}components/outreach/ReviewPanel.js`], rt('approvals', 'panel'), 'Prospects step > Review card (facts, pictures, script, thumbnail, message, page)', 'component', 'An approval is tied to the profile revision: a refresh makes it "needs review" again. Kept on this device (IndexedDB). Approving sends, publishes and generates nothing.'],
  ['VO-P16', 'Approvals synced to the account', 'Prospect Intelligence', 'new', [`${A}lib/outreach/review/sync.js`, `${A}lib/outreach/review/remote.js`, 'supabase/migrations/20261211090000_outreach_reviews.sql'], rt('sync'), 'Review card status line ("Not synced yet" until the tables exist)', 'unit', 'Tested against a fake store only. The tables do not exist anywhere until migration 20261211090000_outreach_reviews.sql is applied; until then the studio keeps the device copy and says so.'],
  ['VO-P17', 'Website insights', 'Prospect Intelligence', 'new', [`${R}siteObservations.js`, `${R}facts.js`, `${A}components/outreach/WebsiteInsights.js`], [`${T}siteinsights.vitest.test.ts`, `${T}websiteinsights.vitest.test.tsx`], 'Research card details > Website insights and drafts', 'component', 'Plain statements of what the scanned pages show, each with its page. "Not found" means not found on the pages read; unknown coverage is shown as not checked. No traffic, ranking or revenue figure anywhere.'],
  ['VO-P18', 'Worker business profile mapping (shared)', 'Prospect Intelligence', 'new', ['src/lib/landingPages/enhance/workerProfile.js', 'src/shared/profileBridge/profileBridge.ts', 'src/lib/outreach/profileContext.ts'], ['src/lib/landingPages/__tests__/workerProfileMapping.test.js', 'src/shared/profileBridge/__tests__/workerFactsBridge.test.ts', 'src/lib/landingPages/__tests__/workerFactsPersist.test.js'], 'Automatic (Video Pages and Outreach read the same mapped profile)', 'contract', 'Mapped from a fixture shaped like the extractor’s output (beamWorkerComplete.json). A complete_profile read of a real business has not been seen live.'],
  ['VO-O15', 'Video ideas from website observations', 'Opportunities', 'new', [`${R}siteOpportunities.js`, `${R}siteObservations.js`], [`${T}siteinsights.vitest.test.ts`], 'Research card details > Website insights and drafts > Ideas', 'unit', 'Each idea cites the observation it comes from. These are suggestions, not predicted results.'],
  ['VO-S13', 'Personalized recording script', 'Scripts', 'new', [`${R}scriptPrep.js`, `${A}components/outreach/WebsiteInsights.js`], [`${T}scriptmessages.vitest.test.ts`], 'Research card details > Website insights and drafts > Recording script', 'unit', 'Uses approved and typed facts only; a gap is shown as a gap, not filled with a guess. Not scrolled into the teleprompter automatically.'],
  ['VO-S14', 'Message drafts: copy and export only', 'Scripts', 'new', [`${R}messagePack.js`, `${R}exportItems.js`, `${A}components/outreach/WebsiteInsights.js`], [`${T}scriptmessages.vitest.test.ts`, `${T}noautosend.vitest.test.ts`], 'Research card details > Website insights and drafts > Copy / Download', 'unit', 'Copy to clipboard and download as text or CSV (formula-safe). Nothing is sent; no mail service is contacted (tested).'],
  ['VO-S15', 'Face framing in the recorder', 'Scripts', 'new', [`${A}lib/recorder/faceFrame.js`, `${A}lib/recorder/effects.js`, `${A}lib/recorder/mediapipeAssets.js`, `${A}components/modals/RecorderModal.jsx`], ['tests/outreach/faceFrame.vitest.test.ts', 'tests/outreach/recorder-effects-frame.vitest.test.ts'], 'Recorder setup panel', 'unit', 'The crop maths is tested with synthetic masks. It reuses the Selfie Segmenter already used for background blur; a real camera, a real person and the on-device model were not run in this work. Left uncropped if no mask is available.'],
  ['VO-T10', 'Picture-layout thumbnails', 'Thumbnails', 'new', [`${A}lib/outreach/thumb/layouts.js`, `${A}lib/outreach/thumb/compose.js`, `${A}lib/outreach/thumb/render.js`, `${A}components/outreach/ThumbnailLayoutsPane.js`], ['tests/outreach/thumb-compose-bulk.vitest.test.ts', 'tests/outreach/thumb-math.vitest.test.ts'], 'Thumbnail designer > Layouts tab', 'component', 'Off unless switched on. Four layouts were drawn with stand-in pictures: docs/outreach/samples/personalized-thumbnails-standin.png (real pixels, which jsdom cannot produce). The script that made the sample is not committed, so it cannot be re-run from this repository, and no real prospect, logo or site was used.'],
  ['VO-T11', 'Brand fonts on thumbnails (open-font mapping)', 'Thumbnails', 'new', [`${A}lib/outreach/thumb/fonts.js`, `${A}lib/outreach/thumb/fontLoader.js`], ['tests/outreach/thumb-fonts-plan.vitest.test.ts'], 'Thumbnail designer > Layouts tab > Brand font', 'unit', 'A site’s font name is mapped to a bundled open-licence font or the closest bundled look, and labelled "similar to". A proprietary font is never loaded or copied. Mapping is by name; no real site’s fonts were checked.'],
  ['VO-T12', 'Fit text and pictures to the thumbnail', 'Thumbnails', 'new', [`${A}lib/outreach/thumb/fitText.js`, `${A}lib/outreach/thumb/cropMath.js`], ['tests/outreach/thumb-math.vitest.test.ts'], 'Automatic in the Layouts tab', 'component', 'Long text shrinks and wraps; round and square picture crops appear in the stand-in sample above (one tile has an over-long line). Not rechecked by eye for every font.'],
  ['VO-T13', 'Thumbnail quality check', 'Thumbnails', 'new', [`${A}lib/outreach/thumb/quality.js`, `${A}components/outreach/ThumbnailLayoutsPane.js`], ['tests/outreach/thumb-compose-bulk.vitest.test.ts', 'tests/outreach/thumb-bridge.vitest.test.ts'], 'Layouts tab > Quality check', 'unit', 'Rule-based checks tested on synthetic input. Not a judgement of whether a thumbnail is persuasive.'],
  ['VO-T14', 'Bulk layout thumbnails and variations', 'Thumbnails', 'new', [`${A}lib/outreach/thumb/bulk.js`, `${A}lib/outreach/thumb/bulk.worker.js`, `${A}lib/outreach/thumb/plan.js`, `${A}lib/outreach/thumb/variants.js`, `${A}lib/outreach/thumb/studioBridge.js`], ['tests/outreach/thumb-compose-bulk.vitest.test.ts', 'tests/outreach/thumb-bridge.vitest.test.ts'], 'Thumbnail designer > Layouts tab > bulk check and download; Generate and share', 'unit', 'Drawn in this browser and uploaded with the studio’s uploader; no paid generation. Never run on hundreds of real prospects; time per thumbnail is not measured.'],
  ['VO-V15', 'Presenter-over-website layouts', 'Backgrounds', 'new', [`${A}lib/outreach/siteLayouts.js`, STUDIO], ['tests/outreach/site-experience.vitest.test.ts'], 'Background > Layout (bubble, window, side by side, stacked)', 'unit', 'Preview styles are tested as values; the layouts were not looked at in a real browser. The recorded video itself is unchanged.'],
  ['VO-V16', 'Choose which page of their website to show', 'Backgrounds', 'new', [`${A}lib/outreach/siteLayouts.js`, STUDIO], ['tests/outreach/site-experience.vitest.test.ts'], 'Background > Page shown for this prospect', 'unit', 'Offers the home page and any product or service page the scan found on the prospect’s own site. A page that needs a login cannot be captured: the fallback is used.'],
  ['VO-V17', 'Per-prospect text on the video', 'Backgrounds', 'new', [`${A}lib/outreach/experience.js`, `${A}components/outreach/PersonalizedPanel.js`], ['tests/outreach/site-experience.vitest.test.ts'], 'Video step > Personalize (name, logo, headline, call to action, pictures)', 'component', 'Prepares one source video for many prospects; the text travels in each prospect’s link. The existing player draws it; it was not looked at in a real browser. Voice and lip-sync stay behind their own buttons.'],
  ['VO-L16', 'Personal page per prospect (draft only)', 'Landing pages', 'new', [`${A}lib/outreach/personalPage.js`, `${A}lib/outreach/hostBridge.js`, `${A}components/outreach/PersonalPages.js`, `${A}components/outreach/BulkAndPages.js`, 'src/lib/outreach/personalPageHost.ts'], ['tests/outreach/bulk/personalPage.vitest.test.ts', 'tests/outreach/bulk/personalPageHost.vitest.test.ts'], 'Generate and share > Personal pages > Create personal page', 'unit', 'Asks Video Pages to make a DRAFT from approved facts only; never publishes or sends. Tested with a fake host; no page was created in a real Video Pages session.'],
  ['VO-L17', 'Prospect page link saved on the prospect', 'Landing pages', 'new', [`${A}lib/outreach/prospectPage.js`, 'supabase/migrations/20261213000000_outreach_prospect_page_link.sql'], ['tests/outreach/bulk/prospectPage.vitest.test.ts'], 'Automatic after Create personal page', 'unit', 'Needs migration 20261213000000_outreach_prospect_page_link.sql (not applied). Until then the prospect is saved without the five page columns and the link stays in the browser draft.'],
  ['VO-C17', 'Bulk campaign runs (staged)', 'Campaign', 'new', [`${A}lib/outreach/bulkCampaign.js`, `${A}lib/outreach/bulkDriver.js`, `${A}lib/outreach/bulkSteps.js`, `${A}components/outreach/BulkAndPages.js`], ['tests/outreach/bulk/bulkCampaign.vitest.test.ts', 'tests/outreach/bulk/bulkDriver.vitest.test.ts', 'tests/outreach/bulk/bulkSteps.vitest.test.ts', 'tests/outreach/bulk/noPaidNoSend.vitest.test.ts'], 'Generate and share > bulk card (Start / Continue / Cancel / Retry failed / next stage)', 'unit', 'Stages 30, 100, 250, 500 (hard maximum 500). Only simulated timing exists (docs/outreach/BULK_BENCHMARK.md); real per-prospect time, rate limits and browser limits at 250 or 500 are unmeasured. Never sends, publishes or pays (tested).'],
  ['VO-C18', 'Readiness table and CSV', 'Campaign', 'new', [`${A}lib/outreach/bulkCampaign.js`, `${A}components/outreach/CampaignInsights.js`], ['tests/outreach/bulk/bulkCampaign.vitest.test.ts', 'tests/outreach/bulk/campaignInsights.vitest.test.ts'], 'Generate and share > bulk card > readiness and CSV', 'component', 'Shows what each prospect still lacks; the CSV is formula-safe.'],
  ['VO-C19', 'Engagement analytics', 'Campaign', 'new', [`${A}lib/outreach/engagement.js`, `${A}components/outreach/CampaignInsights.js`, `${A}components/outreach/BulkAndPages.js`], ['tests/outreach/bulk/engagement.vitest.test.ts', 'tests/outreach/bulk/campaignInsights.vitest.test.ts', 'tests/outreach/bulk/insightsWiring.vitest.test.ts'], 'Generate and share > Engagement card', 'unit', 'Counts only what was recorded, with fixed scoring rules; no reply or purchase prediction. Page-visit details need the Video Pages events table and a host that can read it, otherwise the card says "not available yet". Never seen with real visitor data.'],
  ['VO-C20', 'Suggested follow-up text (copy only)', 'Campaign', 'new', [`${A}lib/outreach/followUpText.js`, STUDIO], ['tests/outreach/bulk/insightsWiring.vitest.test.ts'], 'Follow-up list > Copy suggested follow-up', 'unit', 'Written from what was recorded. Copy only; nothing is sent.'],
];

const STATUSES = ['existing', 'enhanced', 'new', 'partial', 'not_implemented'];

// Verification state (see the header). Default for every item is implemented-not-runtime-verified; only the exceptions are listed here.
const STATES = ['implemented-not-runtime-verified', 'runtime-verified-standin', 'production-verified', 'deployment-blocked', 'not-built'];
const WORKER_REDEPLOY = 'The worker must be redeployed with the structured-fact extractor, and a real site must return the field, before this can work live.';
const STATE_OVERRIDES = {
  // Real pixels exist in the repo (docs/outreach/samples/personalized-thumbnails-standin.png), drawn from stand-in pictures: not a real business, not production.
  'VO-T10': ['runtime-verified-standin', 'docs/outreach/browser-results/thumbnails.json'],
  'VO-T12': ['runtime-verified-standin', 'docs/outreach/browser-results/thumbnails.json'],
  // Real headless Chromium against the built studio, stand-in host/Supabase/research/pictures (scripts/e2e-outreach/README.md). Not production, not a real business.
  'VO-P13': ['runtime-verified-standin', 'docs/outreach/browser-results/prospects.json'],
  'VO-P14': ['runtime-verified-standin', 'docs/outreach/browser-results/prospects.json'],
  'VO-P15': ['runtime-verified-standin', 'docs/outreach/browser-results/prospects.json'],
  'VO-P17': ['runtime-verified-standin', 'docs/outreach/browser-results/insights.json'],
  'VO-L16': ['runtime-verified-standin', 'docs/outreach/browser-results/insights.json'],
  'VO-C17': ['runtime-verified-standin', 'docs/outreach/browser-results/insights.json'],
  'VO-C18': ['runtime-verified-standin', 'docs/outreach/browser-results/insights.json'],
  'VO-C19': ['runtime-verified-standin', 'docs/outreach/browser-results/insights.json'],
  'VO-C20': ['runtime-verified-standin', 'docs/outreach/browser-results/insights.json'],
  'VO-T11': ['runtime-verified-standin', 'docs/outreach/browser-results/thumbnails.json'],
  'VO-T13': ['runtime-verified-standin', 'docs/outreach/browser-results/thumbnails.json'],
  'VO-T14': ['runtime-verified-standin', 'docs/outreach/browser-results/thumbnails.json'],
  'VO-V17': ['runtime-verified-standin', 'docs/outreach/browser-results/thumbnails.json'],
  'VO-I01': ['runtime-verified-standin', 'docs/outreach/browser-results/vo05.json'],
  'VO-I02': ['runtime-verified-standin', 'docs/outreach/browser-results/vo05.json'],
  'VO-I05': ['runtime-verified-standin', 'docs/outreach/browser-results/vo05.json'],
  // Need something unapplied.
  'VO-O06': ['deployment-blocked', WORKER_REDEPLOY],
  'VO-O07': ['deployment-blocked', WORKER_REDEPLOY],
  'VO-O11': ['deployment-blocked', WORKER_REDEPLOY],
  'VO-O12': ['deployment-blocked', WORKER_REDEPLOY],
  'VO-O13': ['deployment-blocked', WORKER_REDEPLOY],
};
// production-verified needs a file in the repo that shows it. Nothing for Outreach has one.
const PROD_EVIDENCE = {};
const items = rows.map(([id, name, category, status, impl, tests, ui, verified, gap]) => {
  const [state, stateEvidence] = STATE_OVERRIDES[id] || ['implemented-not-runtime-verified', ''];
  return { id, name, category, status, impl, tests, ui, verified, gap, state, stateEvidence };
});
items.sort((a, b) => a.id.localeCompare(b.id));

const problems = [];
const ids = new Set();
for (const it of items) {
  if (ids.has(it.id)) problems.push(`duplicate id ${it.id}`);
  ids.add(it.id);
  if (!STATUSES.includes(it.status)) problems.push(`${it.id}: bad status ${it.status}`);
  if (!STATES.includes(it.state)) problems.push(`${it.id}: bad verification state ${it.state}`);
  if (it.state === 'production-verified' && !(PROD_EVIDENCE[it.id] && fs.existsSync(path.join(root, PROD_EVIDENCE[it.id])))) problems.push(`${it.id}: production-verified needs an evidence file in the repo`);
  if (it.state === 'runtime-verified-standin' && !(/\.(png|json|md)$/.test(it.stateEvidence) && fs.existsSync(path.join(root, it.stateEvidence)))) problems.push(`${it.id}: runtime-verified-standin needs an evidence file in the repo`);
  for (const f of [...it.impl, ...it.tests]) if (!fs.existsSync(path.join(root, f))) problems.push(`${it.id}: missing file ${f}`);
  if (['new', 'enhanced', 'partial'].includes(it.status) && !it.tests.length) problems.push(`${it.id}: ${it.status} needs test evidence`);
  if (it.status === 'partial' && !it.gap) problems.push(`${it.id}: partial must state what is missing`);
  if (it.status === 'not_implemented' && it.tests.length) problems.push(`${it.id}: not_implemented must not list tests`);
}
const expected = { I: 5, P: 18, B: 12, V: 17, S: 15, T: 14, L: 17, C: 20, O: 15 };
for (const [k, n] of Object.entries(expected)) { const c = items.filter((i) => i.id.startsWith(`VO-${k}`)).length; if (c !== n) problems.push(`VO-${k}: expected ${n} items, found ${c}`); }
if (items.length !== 133) problems.push(`expected 133 items (104 original + 24 added 2026-12-13 + 5 added by VO-05), found ${items.length}`);

const count = (s) => items.filter((i) => i.status === s).length;
const summary = Object.fromEntries(STATUSES.map((s) => [s, count(s)]));
const stateSummary = Object.fromEntries(STATES.map((s) => [s, items.filter((i) => i.state === s).length]));
const md = [
  '# Video Outreach enhancement matrix',
  '',
  'Generated by `node scripts/video-outreach-matrix.mjs` from the table in that file. Do not edit by hand.',
  '',
  `**${items.length} items.** ${STATUSES.map((s) => `${summary[s]} ${s.replace('_', ' ')}`).join(', ')}.`,
  '',
  `**Verification state:** ${STATES.map((s) => `${stateSummary[s]} ${s}`).join(', ')}.`,
  '',
  'Verification state, from weakest to strongest claim: `implemented-not-runtime-verified` (code and unit / simulated-browser tests only; the default), `runtime-verified-standin` (drawn or run in a real browser against stand-in data, with a file in the repo; not a real business, not production), `production-verified` (proven live; needs an evidence file; **none today**), `deployment-blocked` (cannot work end to end until an unapplied migration, preview deploy or worker redeploy is done), `not-built`. The original 104 rows keep their ids and meaning; 24 rows added on 2026-12-13 continue the numbering (VO-P13 ... VO-P18, VO-O15, VO-S13 ... VO-S15, VO-T10 ... VO-T14, VO-V15 ... VO-V17, VO-L16, VO-L17, VO-C17 ... VO-C20).',
  '',
  '"Evidence" is how far the test goes: `unit` is pure logic, `component` is the screen in a simulated browser, `contract` means a fixture shaped like the worker\'s documented output (not real worker output). **No item has live deployment evidence.** See BENCHMARK.md.',
  '',
  '| ID | Item | Status | Verification | Evidence | Where in the app | Missing / limits |',
  '|---|---|---|---|---|---|---|',
  ...items.map((i) => `| ${i.id} | ${i.name} | ${i.status.replace('_', ' ')} | ${i.state}${i.stateEvidence ? ` (${i.stateEvidence})` : ''} | ${i.verified || '-'} | ${i.ui || '-'} | ${i.gap || ''} |`),
  '',
].join('\n');

const manifest = {
  manifestVersion: '1.0',
  application: 'OpenHiggsBolt',
  featureArea: 'video-outreach-enhancements',
  note: 'VO ids are traceability ids for the enhancement spec. Counts here are items by status, not a marketing feature count. Nothing here has been verified on a live deployment (see each feature\'s verification field).',
  summary,
  verificationSummary: stateSummary,
  features: items.map((i) => ({
    id: i.id, name: i.name, category: i.category, status: i.status, verification: i.state, verificationEvidence: i.stateEvidence || null, evidence: i.verified || null,
    aiCreditsRequired: false, serverProcessingRequired: /^VO-(P0[1-9]|P1[0-2]|P18|B|O|C(0[1-3]|1[1-6]))/.test(i.id),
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
