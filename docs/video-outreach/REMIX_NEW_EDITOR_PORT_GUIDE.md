# Port guide: Video Outreach research enhancements to remix-new-editor

This guide was written before the port and has since been followed: the work is in remix-new-editor (`deangilmoreremix/remix-new-editor`, pull request 476, merged into `develop`). Review fixes made afterwards in this repository are ported the same way. Verify every path below against the target before you start.

## Source of truth

- Repository: `deangilmoreremix/OpenHiggsBolt`, branch `feat/video-outreach-scrapling-enhancements`.
- Canonical code: the head of this branch. Code kept changing after `56439483` (the scenes, the brand card, Brand Kit Look deeper, page settings and the review fixes), so port from the head, not from that commit; check `git log -- apps/video-outreach/src` for what changed.
- Port only what [FEATURE_MATRIX.md](FEATURE_MATRIX.md) marks `new`, `enhanced` or `partial`. Do not port unbuilt items.

## Path mapping (the two apps are laid out differently)

| OpenHiggsBolt | remix-new-editor |
|---|---|
| `apps/video-outreach/src/lib/outreach/*` | `src/lib/outreach/*` |
| `apps/video-outreach/src/components/OutreachStudio.js` | `src/components/OutreachStudio.js` |
| `apps/video-outreach/src/components/outreach/ResearchPanel.js` | `src/components/outreach/ResearchPanel.js` |
| `app/api/outreach/site-shot/route.ts` | `netlify/functions/_personalization/app/api/outreach/site-shot/route.ts` (served from `personalization-api.mts`) |
| `app/api/personalization/discover-assets/route.ts` | `netlify/functions/_personalization/app/api/personalization/discover-assets/route.ts` |
| `src/server/discoveryJobs.ts`, `discoveryBeamClient.ts` | `netlify/functions/_personalization/src/server/` |
| `services/scrapling-worker/` | not present in the target: the shared worker is deployed from OpenHiggsBolt, so do not copy it |
| `tests/outreach/research/*.vitest.test.ts` | `tests/` or the target's component test folder; adjust the relative imports |

In OpenHiggsBolt the Netlify copy is a mirror of the Next route. In the target the Netlify copy is the only copy, so apply route changes there directly and run the equivalent of `tests/mirror-discover-assets.vitest.test.ts` as a plain route test.

## Files to port (research code, in dependency order)

1. `lib/outreach/research/profile.js`, `identity.js`, `state.js`, `store.js`, `client.js`, `runner.js`
2. `lib/outreach/research/opportunities.js`, `personalize.js`, `recommend.js`, `apply.js`, `segment.js`, `followup.js`
3. `lib/outreach/draft.js`: **merge, do not replace.** The target's `draft.js` may differ. Add `registerTokenSource` and `registerVariableSource` (with the `tokenVariables` / `extraVariables` helpers that `contactProfile` spreads), `backgroundNote`, the exported `GREETING_LIMIT`, the research keys that `campaignLinks` adds to the link tokens (so a recipient's copy fills `{{product}}`), the `research: {}` key in the default draft and in `loadDraft`, `pageKey`, and the page-aware `sitesToCapture` / `backgroundShotFor`. Keep the target's own earlier changes (for example its retry and backup code).
4. `lib/outreach/landingPage.js`: add `RESEARCH_PAGE_TOKENS` and the extra argument to `landingLink`.
5. `components/outreach/ResearchPanel.js` (it also imports `lib/outreach/research/messages.js`, `notes.js`, `pictures.js`, `scenes.js`, `thumbs.js`, `components/outreach/ScenesPanel.js`, `lib/outreach/scenes.js`, `lib/outreach/pageProfile.js` and `lib/outreach/brandCardImage.js`: copy any the target does not have), then the small edits in `OutreachStudio.js`: import, create the panel after `persist`, append in the Prospects step, remove its state when a contact is removed, `captureSites` posting the chosen page, `logoFor` preferring a chosen logo, and the two `landingLink` call sites passing `research.landingTokensFor`, the "Could mention" line in the follow-up list (`research.followUpTopicsFor`), the thumbnails (`makeThumbnails` calls `research.thumbExtrasFor(c, settings)` for each prospect, uses `extras.image` as the background when one is chosen, renders with `extras.settings`, and adds `extras.settings.bannerColor`, `textColor` and `fontFamily` to the cache key, otherwise a prospect's chosen picture, colour and font are left out), and the recorder notes: `openRecorder` passes `notes: research.recordingNotesFor()` to `new RecorderModal({...})`, and `modals/RecorderModal.jsx` reads `options.notes` into `this.researchNotes` and renders them in the setup panel (copying `research/notes.js` alone shows nothing).
6. Routes: `main` already has the discovery cancel route (`POST /api/personalization/discover-assets/cancel`); the client calls it. The optional `page` in `site-shot` (same-site only) is the only route change of this work.

## API contracts

- `POST/GET /api/personalization/discover-assets` and `POST /api/personalization/discover-assets/cancel` as in [SCRAPLING_BEAM_ENHANCEMENTS.md](SCRAPLING_BEAM_ENHANCEMENTS.md). Cancel needs the user to own the job.
- `POST /api/outreach/site-shot` body `{ url, page? }`; `page` must be on the same site or the request is refused.
- The profile shape is documented at the top of `research/profile.js`.

## Database

No new table or migration is required by the app code. The cancelled status uses the existing discovery jobs table; confirm its status column allows `cancelled` (in OpenHiggsBolt it is a text value, `DiscoveryJobStatus` in `discoveryJobs.ts`). Landing pages: `product` and `service` are not viewer-visible page tokens, so VO-L-series product and service content would need a change to the page-token function and is not in this port.

## Authentication, routing, flags

- Same auth as the other personalization routes (`installPersonalizationApiAuth` on the client).
- No feature flag was added. If the target wants staged rollout, gate `createResearchPanel` in `OutreachStudio.js`.
- Add the studio's documentation per the target's rules: its guide in `src/data/askKb/`, then `npm run docs:studios`, and `npm run check:docs` before a PR.

## Environment variable names (no values)

`BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`, `INTERNAL_FUNCTION_SECRET`, `NEXT_PUBLIC_SITE_URL`.

## Tests to carry over and run

`tests/outreach/research/*` (17 files), `tests/discover-assets-cancel.vitest.test.ts`, `tests/outreach-site-shot-page.vitest.test.ts`. 215 tests passed at the canonical commit. The target's own pre-existing failures must be recorded before the port so they are not blamed on it.

## Marketing and docs to carry over

`docs/marketing/video-outreach/*` (copy from the matrix; the manifest is generated by `scripts/video-outreach-matrix.mjs`), and the README section. The target's `README.md` studio catalog is generated, so add copy through its `src/data/askKb` guide, not by hand.

## Risks

- `draft.js` merge conflicts (highest risk).
- The target has no worker; research needs the shared deployed worker and its credentials.
- Nothing here has been tested against a deployed worker.
- Hotlinked images: a chosen background or logo URL points at the prospect's own site and can break if they move it.

## Batch 3 (scenes, page settings, saved setups, bulk preparation): what the port found

Ported from OpenHiggsBolt commit `16b01d95` as a patch (`git apply --directory=src -p4`), plus the tests with their import paths rewritten.

- **Name collision, fixed in both repos.** remix-new-editor already uses `draft.page` for the landing page design (`{ template, editor }`). The page settings are therefore stored as `draft.pageSettings`. The published project keeps `landing.page` for the settings and does not touch the design. A remix-new-editor test checks that both survive a save and load.
- **The page is drawn by the watch page.** OpenHiggsBolt has no watch page, so L02 to L09 are marked partial there. In remix-new-editor, `src/pages/WatchPage.jsx` calls `buildPageSections` with the visitor's own link values and draws the colour, logo, gallery, background and three texts; `styles/watch.css` has the matching styles. The background picture is set from script so an address can never break out of the style. A test covers a normal link, a hostile link and settings switched off.
- **Token schema.** Three new image tokens (`productImageUrl`, `serviceImageUrl`, `locationImageUrl`) were added next to `lastFrameUrl` in each copy (three in OpenHiggsBolt, one in remix-new-editor).
- **Lint.** remix-new-editor reports `no-control-regex` for `\u0000-\u001f` ranges; use `\p{Cc}` with the `u` flag (done in `research/brand.js` in both repos).
- **Not ported:** the worker change (`structured_facts.py`, plus the five fields in `schemas.py`). remix-new-editor has no Beam client, so the structured menu, job, FAQ, listing and credential ideas only appear there if a profile that already contains them is supplied.
- **Not verified live:** no worker, no deployment, no real pictures drawn in a real browser.

## Last round (the 13 partial items): already ported
Ported to remix-new-editor on branch `claude/adoring-mccarthy-xu8n55` (commit `75220b3eb`, merged with the latest `develop`). Same files, with `apps/video-outreach/src/` becoming `src/`:
`lib/brandKitDeep.js`, `lib/outreach/brandCardImage.js`, `lib/outreach/research/pictures.js`, and edits to `components/modals/BrandKitModal.js`, `components/outreach/ResearchPanel.js`, `components/OutreachStudio.js` (the `makeBrandCard` wiring), `lib/outreach/draft.js`, `lib/outreach/thumbnail.js` and `research/{apply,personalize,scenes,thumbs}.js`. Tests: `finish` and `branddeep` under `src/lib/outreach/__tests__/research/`. The existing `apply` test was changed because the brand card is now made in the browser instead of "later at generation".
Watch out when porting by script: `brandDetails(profile, rec)` takes the profile first.
