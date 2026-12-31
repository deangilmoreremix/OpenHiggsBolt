---
name: Video Pages
area: studio
status: live
added: 2026-11-25
pr: deangilmoreremix/OpenHiggsBolt#251
route: any studio's result > Add to Video Page; Video Pages window > My pages
code:
  - src/apps/video-pages/LandingPagePicker.tsx
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/video-pages/MediaChooser.tsx
  - src/apps/video-pages/MyPagesModal.tsx
  - src/apps/video-pages/VideoPagesStudio.tsx
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/puck/slotFields.js
  - src/lib/landingPages/puck/viewerScope.jsx
  - components/StandaloneShell.js
  - components/VideoPageStep.tsx
  - components/__tests__/VideoPageStep.test.tsx
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/qualityGate.js
  - src/lib/landingPages/enhance/publishing.js
  - src/lib/landingPages/enhance/analyticsModel.js
  - src/lib/landingPages/enhance/campaign.js
  - src/lib/landingPages/enhance/library.js
  - src/lib/landingPages/puck/interactiveLayer.jsx
  - src/lib/landingPages/puck/cueEditorField.jsx
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - src/apps/video-pages/QualityPanel.tsx
  - src/apps/video-pages/PublishPanel.tsx
  - src/apps/video-pages/CampaignPanel.tsx
  - src/apps/video-pages/LibraryPanel.tsx
  - src/apps/video-pages/MyTemplates.tsx
  - src/apps/video-pages/InsightsPanel.tsx
  - scripts/video-pages-features.mjs
  - src/apps/video-pages/useBusinessDiscovery.ts
  - src/apps/video-pages/BusinessProfileReview.tsx
  - src/lib/landingPages/enhance/createFrom.js
  - src/lib/landingPages/enhance/interactive.js
  - src/lib/landingPages/enhance/formRules.js
  - src/lib/landingPages/enhance/qualityGate.js
  - docs/video-pages/FEATURE_MATRIX.md
  - docs/video-pages/IMPLEMENTATION_GUIDE.md
  - scripts/e2e-video-pages/README.md
---

## What it does
Turns a video or picture into a branded, editable landing page with a call to action, a lead form and analytics. Video Pages is two windows, not a studio: the page picker (choose a design, then the full page editor opens; pick or upload the video or picture if none was handed over) and "My pages" (open, edit, publish, share and see analytics for saved pages). Every design with a video offers viewer options: start and stop time, a start frame shown as the picture, a subtitles file (.vtt, loaded by fetch, so it must be on the app origin or Supabase storage; other hosts are blocked by the CSP `connect-src`), text on the video (fills `{{tokens}}`), and a button that appears at a chosen second.

## Where in the app
There is no Video Pages button in the Studio header any more. Next to "Post to social" on each studio's finished pictures and videos (result cards, history and full-screen views) there is an "Add to Video Page" button (`VideoPageStep`). It opens the Video Pages window with that result already attached: the user picks a design, the page editor opens with the video or picture on it, and from there they save it, publish it and copy the link, add personal links, and open My pages to edit it again, share it and see analytics. Results that exist only in the browser (Zack D's final cut, Motion Director and Motion Studio renders) are uploaded first; anything that cannot be attached shows a disabled button with the reason. The saved-assets library tiles also offer "Add to Video Page". The older "Landing page" button in a studio's upload area still attaches the uploaded source. The "Create landing page" link in the generation toast works for any image or video result, even when the URL has no file extension. An old `/studio/video-pages` link opens My pages over Image Studio.

## Depends on
Supabase tables and RPCs behind `src/lib/landingPages/api.js` (pages, contacts, events), the library in `studio/src/lib/assetStore.js` for the media chooser, and the page editor (`@puckeditor/core`).

## How to test
`npx vitest run src/apps/video-pages src/lib/landingPages`. By hand: make a result in Image Studio > Add to Video Page > click a design > edit text > Save as my page; then Open in Video Pages (My pages) and open it.

## Button styling

`VideoPageStep` copies the look of the studio's own "Post to social" button next to it: on result cards that is an icon-only round button (the name "Add to Video Page" is in its tooltip and `aria-label`); in full-screen views, side panels and export bars it is a text button in that studio's button style.

## SmartDownloader, GO AI Studio, history lists and phones

- **SmartDownloader** (downloader mode): a finished video download has "Add to Video Page". The download link is private and expires, so the file is first copied to the Library (once per job) and the Library link is used. Audio downloads have no button. The iframe version of Media Hub (Smartvid Downloader) is a separate app and has no button.
- **GO AI Studio** (`src/apps/go-ai-studio/GenerationsPanel.tsx`): every finished hosted picture or video card has an icon "Add to Video Page" button (studio `muapi-studio`). Audio, unfinished, failed and non-https results have none.
- **Video Studio page** (`src/apps/video-studio/pages/VideoGenerate.tsx`) has the button next to "Post to social".
- **Phones**: result cards hide their hover buttons below `md` and use the "⋯" menu (`MobileGenerationActions`). That menu now takes a `videoPage` prop and lists "Add to Video Page" for a hosted result, in Image, Video, Cinema, Marketing, Lip Sync, Body Swap, Motion Control, Vibe Motion, AI Clipping and AI Influencer.

## Saved sections, My templates and proposal acceptance (VP-038, VP-039, VP-089)
- **Design tab → "Saved sections and templates".** Pick a section of the page, name it and save it; "Add to this page" puts a copy at the end (drag it in the Outline). Saving under the same name updates it and raises its version. "Save as template" keeps the whole design.
- **Picker → "My templates"** appears next to the design tabs once you have a template. Choosing one needs a video first, then opens the editor on a copy with new ids.
- **Private and bounded.** Kept per signed-in owner in this browser (50 sections, 30 templates). Credential-like settings, tracking ids and addresses that carry a secret are removed on save and again on read. A template leaves out the link name and publish settings, website details, A/B tests, the video, contacts and leads. Words you typed are kept, so read them first.
- **Proposal acceptance** is a section (Sections → "Proposal acceptance"). The visitor types a name and ticks the box; the lead holds `ACKNOWLEDGED BY`, `ACKNOWLEDGED AT`, `PROPOSAL VERSION`, `PROPOSAL TEXT ID` and a notice that it is not a legally binding signature. Raise the version when you change the text. Nothing is sent from the editor preview.

## Enhancements VP-001..VP-134

Full status (implemented / existing / partial / depends / not_built) is in `docs/video-pages/FEATURE_MATRIX.md`, generated from `scripts/video-pages-features.mjs`; check with `npm run check:video-pages-manifest`. New logic is in `src/lib/landingPages/enhance/`, new panels are mounted inside the existing Design, Personal links, Leads and Analytics tabs. Server wiring (publish rules at the public link, server drafts, interaction events, lead de-duplication storage, per-contact variants) is deferred; see `docs/video-pages/IMPLEMENTATION_GUIDE.md`.


## Enhancement groups and honest verification status (extension)

The 134 items VP-001..VP-134 fall into groups. Status words below come from `docs/video-pages/FEATURE_MATRIX.md` (58 implemented, 12 existing, 64 partial, 0 not built at the time of writing). "Browser" in that matrix means exercised in a real browser against stand-in data (`scripts/e2e-video-pages/`: dummy Clerk keys, a fake Supabase REST server); it is not a production check.

| Group | Where | Status |
|---|---|---|
| Create from website (VP-001..013) | Picker > "Create from website" | Mixed. Picture discovery and review are implemented and were read live on production for two public sites (python.org, example.com) through the shared worker. Business text fields (name, hours, offers), a real small-business site and the complete-profile scope have not been seen live, so most of these rows are `partial`. See [Create from website](video-pages-create-from-website.md). |
| Page building and quality (VP-014..044) | Editor > Design tab: Business profile, Quality check, Version history | Mostly implemented with unit, DOM and browser tests. Saved sections, templates, draft saving, version history and the prepublication checklist are `partial` (browser-local; server drafts are deferred). |
| Personalization (VP-045..056) | Personal links tab | Existing headline, video and per-prospect preview are regression-tested; logo, colour, hero, gallery, offer and CTA personalization are `partial` (per-contact variants need server wiring). |
| Interactive video (VP-057..068) | Editor > interactive layer (`src/lib/landingPages/puck/interactiveLayer.jsx`) | Timed CTAs, hotspots, chapters, end screens, questions, branching, playlists, picture-in-picture and playback controls are implemented. Real `<video>` playback of chapters, a timed button, hotspot and end screen is exercised by `scripts/e2e-video-pages/interactive.cjs` with a generated clip. Interaction events are not stored by the server yet. Timed moments are authored on a visual timeline in the video section's fields (`cueEditorField.jsx`, see `video-page-cue-editor.md`); branching and playlists are still JSON boxes. |
| Lead forms (VP-069..080) | Leads tab and the public page form | Conditional fields, multi-step forms, qualification, rule-based scoring and thank-you pages are implemented; lead de-duplication and source attribution storage are `partial` (deferred server work). |
| Offers and proposals (VP-081..090) | Sections | Pricing, countdown, checkout buttons, calculator and proposal acceptance are implemented; sales-letter, demo and proposal page kits are `partial`. |
| Analytics and testing (VP-091..104) | Analytics tab | CTA performance, funnel, form abandonment, A/B testing and recommendations are implemented; watch time, drop-off, scroll, device and source analytics are `partial` until interaction events reach the server. |
| Publishing, bulk, performance (VP-105..134) | Publish panel, Campaign panel | Bulk links, readiness report, retry, export and image optimization are implemented; publish rules at the public link (slug, schedule, expiry, private) are `partial` because enforcement at the public route is deferred. |

Nothing in the matrix is production-verified end to end. Do not describe a `partial` item as finished.

## Publish text fields and lead source (notes)

- The Publish panel text boxes (search title, search description, social card title and description, "message after it ends") keep exactly what is typed, spaces included, while the box is focused; the stored value is trimmed and single-spaced and replaces the box text when it loses focus.
- A lead's source comes from the campaign tags (`utm_*`) and referring site of the visit that submitted it. Nothing on the server treats the signed-in owner differently. A lead the owner submits from a link with no campaign tags and no referrer (for example opened from the editor) therefore shows "Direct or unknown". That is expected, not a bug. Every form, plain or multi-step, now sends the visit source with the lead.

## Stand-in demo videos

Short recordings of Create from website, the quality check, an interactive video and the lead form, recorded in a real browser against stand-in data (not production), are listed in `docs/marketing/demos/README.md` (recorded by `scripts/e2e-demos/`).

### Responsive pictures through the Netlify Image CDN (VP-128)
"Optimise this picture" on a Puck Image now also resizes stock-photo pictures (Wikimedia, Flickr, Pixabay) through the site's image service on the deployed site; other hosts keep the plain picture. Code: `src/lib/landingPages/enhance/performance.js` (`NETLIFY_IMAGE_HOSTS`, `responsiveImage`), `netlify.toml` `[images] remote_images`.
