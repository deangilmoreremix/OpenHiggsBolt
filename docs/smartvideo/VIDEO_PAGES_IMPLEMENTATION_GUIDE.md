# Video Pages implementation guide

A map of how Video Pages is built in this repository (OpenHiggsBolt, branch `claude/sleepy-carson-v83qg0`): editor, designs, public renderer, APIs, stores, migrations and test harnesses, plus the features merged on this branch. It is a map for developers, not a user guide. Checked against the files listed at the end; where a file was not read it says so.

**Status:** implemented, **not production-verified**. None of the branch's changes are merged or deployed (tracker: PR to `main` is a draft). Browser checks ran in Chromium against stand-ins for Supabase and Clerk.

## Architecture map

| Layer | Where | Notes |
|---|---|---|
| Studio and editor UI | `src/apps/video-pages/` | `PageEditor.tsx` (editor with Design, Personal links, Leads, Analytics tabs), `MyPagesModal.tsx`, `LandingPagePickerModal.tsx` (designs, Create from website), panels for business profile, quality, publish, versions, library, leads, analytics, sync |
| Editor engine | Puck (`@puckeditor/core`) configured in `src/lib/landingPages/puck/config.jsx` | `puckConfig.components` has **31 components** (counted from the file): VideoReply, NavBar, Hero, Strip, TextBlock, Grid, Band, ContactBand, ListBuilderForm, LeadGeneratorForm, CtaBar, Footer, Showcase, PageImage, PackagesCard, CalculatorBlock, ProposalAcceptance, Countdown, ProfileCards, ImageGallery, LeadMagnetCard, TableCard, StatsCard, ChecklistCard, QuoteCard, StepsCard, FeaturesCard, FaqCard, KpiCard, ScheduleCard, ButtonCard. Designs may add more through `puck/extensions/NN-name.jsx` (13 extension files, merged automatically) |
| Designs | `src/lib/landingPages/puck/designs/*.js`, assembled in `designs.js` | **77 templates**: 1 starter (`puck-starter`) plus 76 design files (`01-leadiq` to `76-pc-bees-short`). Counted by importing `PUCK_TEMPLATES` (length 77). A greeting strip is added to any design that never mentions the person |
| Pure logic | `src/lib/landingPages/enhance/` | business profile, profile patch, approved view, brand kits, quality gate, publishing rules, variants, interactive cues, form rules and scoring, sales blocks, analytics model, campaign, drafts, experiments, template matching, create-from sources, a11y audit |
| Public renderer | `app/p/[slug]/page.tsx` + `PublicPage.tsx` (+ `layout.tsx`, `not-found.tsx`) | Server component; one lookup per request resolves a page id **or** a custom link name; owner can preview non-live pages; applies visibility, schedule and expiry, `noindex` for anything not live, personal-link tokens (`?c=`), A/B arms and sections hidden by visibility rules. The page is `force-dynamic` |
| HTTP API | `app/api/landing-pages/**/route.ts` (see below) | Thin routes over `src/lib/landingPages/server/*` with a Supabase service-role client and Clerk user checks |
| Server data layer | `src/lib/landingPages/server/` | `pages.js`, `drafts.js`, `leadStore.js`, `leadsHeat.js`, `interactions.js`, `publicAccess.js`, `publishGate.js`, `slugs.js`, `contactVariant*.js`, `knownContact.js`, `attribution.js`, `syncSettings.js`, `mailerlite.js`, `videoReply.js`, `replyStorage.js`, `rewriteLlm.js`, `leadDelivery/` |
| Client API and tracker | `src/lib/landingPages/api.js`, `tracker.js`, `heat.js` | Browser calls and the page's event beacon |
| Styles | `src/styles/landing-pages/puck-pages.css` | |

## API routes under `app/api/landing-pages`

`route.ts` (list, create), `[id]/route.ts` (read, update, delete), `[id]/draft`, `[id]/versions`, `[id]/versions/[versionId]`, `[id]/lead` (public submit, 12 per client per 10 min), `[id]/response` (POST: public video reply upload; GET: owner's 10-minute play link), `[id]/leads` (GET owner list; PATCH owner review of a reply), `[id]/form-settings`, `[id]/form-settings/test`, `[id]/events`, `[id]/interactions`, `[id]/stats`, `[id]/heat`, `[id]/arm` (GET; its role in A/B assignment is inferred from the name and from `features-ab.cjs`, the route body was not read), `[id]/contacts`, `[id]/contacts/stats`, `[id]/contacts/[contactId]/variant`, `sync`, `rewrite`, `frame-policy`. 23 route files (counted).

## Stores (Supabase tables read by the server layer)

`landing_pages`, `landing_page_leads`, `landing_page_contacts`, `landing_page_drafts`, `landing_page_versions`, `landing_page_interactions`, `landing_page_form_settings`, `landing_sync_settings`, `webhook_deliveries`, plus the private storage bucket `page-responses` for visitor video replies and the `personalization-assets` bucket used by the image routes. (Table names are the `from('...')` calls in `server/*.js`; table definitions were not all read.) In the browser: drafts and autosave (`useAutosave.ts`, `draftSync.ts`), brand kits and saved sections (this browser, per signed-in owner), the session discovery cache.

## Migrations (`supabase/migrations`)

Status below comes from the repository docs (`docs/video-pages/DEPLOYMENT_AND_ROLLBACK.md`, the SmartVideo tracker and `BULK_CAMPAIGN_GUIDE.md`). **No database was queried in this pass.**

| Migration | Purpose | State per docs |
|---|---|---|
| `20261112000000_landing_pages`, `20261112000100_landing_sync_settings`, `20261113120000_create_landing_pages`, `20261113180000_landing_pages_likes`, `20261118100000_..._leads_heat`, `20261118110000_..._leads_kind`, `20261120090000_..._lead_alerts`, `20261120130000_landing_contact_tokens_personal_extras` | Original tables, heat, kinds, alerts, personal link fields | Pre-existing; state not checked |
| `20261210000000_landing_page_publish` | Slug, publish settings, reserved link names | Reported applied to production |
| `20261210100000_landing_page_drafts` | Server drafts and versions | Reported applied |
| `20261210120000_landing_page_interactions` | `submission_id`, attribution, events table | Reported applied (the code that uses it is not deployed) |
| `20261210130000_landing_page_slug_reserved_studios` | More reserved link names | Not mentioned in the docs read; unverified |
| `20261213000000_outreach_prospect_page_link`, `20261211090000_outreach_reviews` | Outreach page link and synced approvals | Reported applied 2026-12-13 |
| `20261215000000_reserve_white_label_slug` | Reserve `white-label` | **Not applied** |
| `20261216000000_page_responses_bucket` | Private bucket for video replies | **Not applied** |
| `20261216100000_landing_page_leads_reply_review` | `reply_review` column | **Not applied** (until then every reply shows Pending and the review route answers 503) |

The "Email me new leads" setting uses the existing form-settings store and `webhook_deliveries`; no new migration was found for it.

## Features merged on this branch (from `git log claude/sleepy-carson-v83qg0`)

| Commit | Feature | Where |
|---|---|---|
| `f94ef70f` | **HLS playback** in the published video player: Safari/iOS native, otherwise hls.js 1.7.5 loaded on demand for `.m3u8`, one network retry and one media recovery, visible "could not be played" | `puck/hlsSource.js`, `puck/components.jsx`, `features-hls.cjs` (Chromium, hls.js path forced) |
| `3a520795`, hardened by `d1f50abc` | **Video reply block**: visitor records or chooses a WebM/MP4 up to 25 MB, 1 to 120 s; Content-Length required, body capped, header sniffing, per-client and per-page limits, orphan clean-up on page delete, accessible recorder | `puck/videoReply.jsx`, `videoReply.js`, `server/videoReply.js`, `server/replyStorage.js`, `[id]/response/route.ts` |
| `53d2d43b` | **Owner review of replies**: Pending, Approved, Rejected, Undo; kept on the lead and in the CSV | `LeadsTab.tsx`, `[id]/leads/route.ts`, migration `20261216100000` |
| `73c498d4` | **"Email me new leads"** to the owner's verified address, capped at 20 per hour per page, delivery log and test button | `LeadsTab.tsx`, `server/leadsHeat.js`, Resend adapter |
| `71d6dc10` | **Reusable brand kits** (VP-031) in the saved-sections panel; reserves `white-label` | `LibraryPanel.tsx`, `enhance/brandKits.js` |
| `31a593e9` | Library videos offered in Personal links as manual-only choices (VP-118) | not read here |
| `e3089dfe`, `41f5103b` | Video Outreach opens the host's Video Pages and Personalization windows; edit an existing page; personalized hero | `src/lib/outreach/hostModals.ts`, `docs/features/studio/video-outreach-host-windows.md` |
| `3c70578d` | Interactive transcript, lazy video, playback quality, qualification questions connected to the editor and page; publish gate blocks unconfirmed quotes | `puck/transcriptField.jsx`, `puck/interactiveLayer.jsx`, `publishGate.js` |
| `004f6532` (#390), `da0269e6`, `41b544ec` | Enhancements batch; business review (ratings, events, team, headlines, industry hints, unapproved by default); worker source changes (**require a worker redeploy, not deployed**) | |
| `628bc36c` | Free stock: Openverse and Wikimedia Commons with licence filtering and saved credit (used by Personalized Images, not by the Puck editor) | `netlify/functions/openverse.js`, `wikimedia.js` |

Still absent by the tracker: a reply library (replies are leads), a Video Reply block in remix-new-editor, hosted Beam worker redeploy, production verification.

## Test harnesses

- **Unit and component tests:** `src/lib/landingPages/__tests__` (69 files) and `src/apps/video-pages/__tests__` (21 files), run with the repository's Vitest setup. Counts of files only; pass counts were not re-run in this pass.
- **End-to-end (Playwright, real Chromium):** `scripts/e2e-video-pages/` (`npm run e2e:video-pages` runs `run.sh`). It starts a fake Supabase REST server (`fake-supabase.cjs`, `memdb.cjs`, seeded by `seed.mjs`), uses dummy Clerk keys, and copies a harness page into `app/harness-e2e/` for the run. `run.sh` runs: `public`, `enhancements`, `library`, `interactive`, `features-{discovery, profile-persist, editor, interactive, publish, analytics, drafts, events, variants, variant-authoring, ab, video-reply, reply-review, hls}`, `studio`, scenarios `a-flow, b-isolation, de-leads-analytics, c-mobile, j-failure, i-compat`, and `connected-features`. `features-discovery-live.cjs`, `design-public.cjs`, `design-shots.cjs`, `showcase.cjs` and `scenarios-lib.cjs` exist but are not in that loop.
- **Not covered:** real Clerk sign-in, real Supabase row-level security and SQL functions, real webhook receivers, real OpenAI and MailerLite calls, Firefox and Safari.
- **Feature manifest:** `npm run check:video-pages-manifest` (`scripts/video-pages-features.mjs`) generates the feature matrix; item records are in `docs/video-pages/IMPLEMENTATION_PROGRESS.md` (VP-001 to VP-134).

## Stale statements found (not all fixed)

- `scripts/e2e-video-pages/README.md` lists 7 specs; `run.sh` runs many more (listed above).
- A comment in `scripts/e2e-video-pages/run.sh` says "publish ones are the deferred server enforcement"; `server/publishGate.js` now enforces publishing, so that wording is old.
- `docs/video-pages/IMPLEMENTATION_GUIDE.md` ("What is deliberately not done yet") lists publish enforcement, server drafts and versions, lead de-duplication and attribution, interaction collection, A/B arm assignment and per-contact variants as not done. Routes and server code for each exist (`publishGate.js`, `drafts.js`, `leadStore.js`, `attribution.js`, `interactions.js`, `[id]/arm`, `contactVariant.js`). Their database side is reported applied but the code is undeployed.
- `docs/video-pages/LEAD_GENERATION_GUIDE.md` says the server does not store or de-duplicate `submissionId` or attribution; `leadStore.js` does both. Already noted in `LEAD_GENERATION_GUIDE.md` here.
- `docs/video-pages/KNOWN_LIMITATIONS.md` and the matrix say VP-031 reuse on a new page is not wired; commit `71d6dc10` added a kit picker. The tracker row K in `SMARTVIDEO_OUTREACH_PAGES_IMPLEMENTATION_TRACKER.md` still says "GAP: hls.js is not used" while the same file later says hls.js is installed and used; the code uses it.

## Not covered by this guide

Skipped: the body of `puck/components.jsx` and each design file, `PublicPage.tsx` beyond its header and route usage, the Analytics and Insights panels, `enhance/analyticsModel.js`, `variants.js`, `experiments.js`, `campaign.js`, `sales.js`, SQL table definitions beyond the migration headers, `leadDelivery/`, and `PageEditor.tsx` internals. Their behaviour is described in `ANALYTICS_GUIDE.md`, `INTERACTIVE_VIDEO_GUIDE.md`, `LEAD_GENERATION_GUIDE.md` and `BULK_CAMPAIGN_GUIDE.md`, which were each checked against code in the pass that wrote them.

## Source

`src/lib/landingPages/puck/config.jsx` (component list and header), `puck/designs.js`, `puck/designs/` (directory listing), `puck/extensions/` (listing), `puck/hlsSource.js`, `src/lib/landingPages/server/pages.js`, `publishGate.js`, `videoReply.js` (server), `src/lib/landingPages/videoReply.js`, `app/p/[slug]/page.tsx`, `app/api/landing-pages/**/route.ts` (listing; `[id]/lead` and `[id]/response` read), `src/apps/video-pages/` (listing; `LandingPagePickerModal.tsx` read), `supabase/migrations/` (listing; headers of `20261215000000` and `20261216100000`), `scripts/e2e-video-pages/README.md`, `run.sh`, directory listing, `git log claude/sleepy-carson-v83qg0` (messages and `git show --stat` for `71d6dc10`, `004f6532`), `docs/video-pages/DEPLOYMENT_AND_ROLLBACK.md`, `IMPLEMENTATION_GUIDE.md`, `KNOWN_LIMITATIONS.md` (grep), `docs/smartvideo/SMARTVIDEO_OUTREACH_PAGES_IMPLEMENTATION_TRACKER.md`, `docs/features/landing/hls-playback.md`, `video-reply-request.md`.
