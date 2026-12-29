# Video Pages cross-repo parity: Task 02, automatic business branding

Repositories: OpenHiggsBolt (this one, SmartVideo AI / `smartvid.app` code line) and remix-new-editor (SmartVideo GO AI). This page records what Task 02 found, repaired, added and what is still to be ported to remix-new-editor. It is updated by each task; Task 02 is the first section.

**Honesty rule.** Every browser result below ran in real Chromium against STAND-INS: a fake discovery worker answered from the spec file, a fake Supabase REST server in front of the real data layer (`src/lib/landingPages/server/pages.js`), dummy Clerk keys (signed out, a fixed owner id) and picture hosts answered by the browser. None of it is production verification. Nothing was pushed, merged, migrated or deployed. No paid AI, no new service or key.

## Task 02 scope

Manifest rows VP-006, VP-023, VP-024, VP-025, VP-026, VP-027 (all `implemented` before this task), plus the applicable VP-012 production-QA fixes that exist in remix-new-editor (branch `claude/sleepy-carson-v83qg0`, commits `c0ad33e60..fa515060b`). Nothing was rebuilt: the existing `enhance/` modules, the Business profile panel, the logo panel, the review screen and the Puck components were used and repaired.

## 1. Already complete before this task (proved again, unchanged)

| Requirement | Evidence (this task, stand-ins) |
|---|---|
| Logos: discover, rank, light/dark preview, approved logo only, transparency and shape kept, manual replacement, Keep a copy / upload, saved and reopened, name as text when none | `features-task08.cjs`: 69 of 69 checks (header/hero/footer logos, tab icon, 4:1 shape not stretched, light/dark/brand preview with contrast, unapproved and third-party logos absent from the page and public HTML, hand-typed logo kept, publish, public page at desktop and phone, axe) |
| Saved profile supplies branding; approvals, picture rights and the profile survive save and reopen; unapproved facts never reach the public page | `features-task05.cjs`: 70 of 70; `features-task04.cjs`: 60 of 60 (two businesses, two owners, no leakage) |

## 2. Defects found and repaired in OpenHiggsBolt

| # | Defect found by the new browser spec | Fix |
|---|---|---|
| D1 | "Apply brand colours and fonts" overwrote an accent colour or font the owner had changed by hand, with no question asked | `planBrandRoot` (brand.js): the page records what the brand last wrote (`config.brandKit.applied`, sanitized to hex colours and font keys in `configExtras.js`); a value that differs from it is the owner's and is kept. The panel asks before replacing it; declining keeps it. Creation records `applied` too |
| D2 | "Apply brand" read the raw profile, so fonts and a logo the owner never approved could be applied | The panel now builds the kit from `approvedView(profile)` |
| D3 | Only one colour was used; there was no secondary colour and a page text colour that did not read was left as it was | Second site colour becomes `root.secondary` (`--pk-secondary`: label tint, tick marks, footer rule); a text colour below 4.5:1 on the page background is replaced by the best of black or white (not when the owner set it) |
| D4 | The accent was accepted at 3:1 but is used as text (links, big numbers, highlighted words): axe reported insufficient contrast on the public page | The primary brand colour is kept and darkened (or lightened on a dark page) just enough to reach 4.5:1 (`ACCENT_MIN`); a later colour is used only if the primary cannot be made to read |
| D5 | Labels on accent-coloured bands and call-outs were hard-coded white | `puck-pages.css` uses `--pk-on-accent` (already computed per accent) in the band, icon box, step number, calendar and window highlights |
| D6 | The Hero and the About (text + picture) section never received a business picture; a picture the site marks as its main one was not ranked for the hero (`hero` was missing from the role's categories) | `profilePatch.js` proposes the best approved, rights-cleared picture for the Hero (`background` for the photo-story arrangement, else `photo`) and a different one for the first Showcase; hero-category pictures rank first (`assetIntel.js`). Only pictures already reduced to approved and rights-cleared are used |
| D7 | With no approved logo, the design's stock sample logo (`/landing-art/...`) stayed in the header instead of the business name | `profilePatch.js` clears a stock sample logo in the menu bar, hero and footer when there is a business name and no approved logo; a typed logo and a `{{companylogo}}` token are never touched |
| D8 | A video poster from an unreachable host (a blocked external resource) showed a broken-picture icon on the page | `embedPlayer.jsx` drops the poster when it fails to load; the play button stays |

## 3. Missing functionality implemented in OpenHiggsBolt

- Secondary brand colour and text-colour repair (D3).
- Hero and About picture fill, "main picture" ranking (D6).
- VP-012 production-QA fixes, checked one by one against what OpenHiggsBolt already had:

| Remix fix | OpenHiggsBolt before | Now |
|---|---|---|
| D2 typed tagline / phone persist through "Save to my clients" | Only on create; an update replaced the snapshot and left the client's own phone/tagline unchanged. `ClientProfile` had no tagline | Update and create fill name, industry, address, phone, description and tagline without blanking any (`savedProfileStore.ts`, `types.ts`, `clientProfile.ts`, server allow-list `finderContinuity/validate.ts`). Component test |
| D4 empty-profile guard | The creation summary already says "Nothing was approved ..." but the button created at once | Pressing "Create the page" with nothing approved asks first (`WebsiteFlowPanels.tsx`). The page title in this app is the chosen video's title, so the Remix title rule does not apply |
| D5 visible reason when Publish is blocked | A message already showed the reason; the Quality check stayed closed | The message is kept and the Quality check now opens (`PageEditor.tsx`) |
| D7 in-editor business switch | Only "same site" refresh from the saved copy | "Use a different saved business" in the Business profile panel: search the owner's saved businesses (other owners and the current site excluded), preview, "Review this business" (no website read) then the usual review and approval, then the existing Apply step, which keeps text typed by hand (`SavedProfileBridge.tsx`, `BusinessProfilePanel.tsx`). Component test; NOT browser-verified (the harness is signed out, so there is no owner id to list saved businesses) |
| D3 Personalizer hub lists Video Pages clients | OpenHiggsBolt already mirrors clients (`profileSync`, `profileServerSync`); not changed | Not part of this task |

## 4. Verification results (Chromium, stand-ins)

`scripts/e2e-video-pages/features-brand.cjs` (new): **46 of 46** checks passed on a fresh stand-in database.

| Requirement | Result |
|---|---|
| 1 Saved profile supplies branding | PASS: review lists colours with contrast and maps fonts (Playfair Display, Lato; the unknown one listed as unmatched); page created with accent, secondary, heading and body fonts, brand record, hero and about pictures, logo |
| 2 Logos | PASS (task08, 69 of 69) plus: no approved logo, the header shows the business name and no logo picture (FIXED, D7) |
| 3 Colours | PASS/FIXED: accent 4.5:1, secondary, readable text; primary button, call-to-action bar and band labels read at 4.5:1; axe colour-contrast finds nothing on the public page at 1280 and 390 px (FIXED, D4, D5); the owner's purple accent survives Apply brand (declined), Refresh from the approved profile and a save; "agree" brings the brand colour back and records it again (FIXED, D1) |
| 4 Imagery | PASS/FIXED: hero, about, gallery, product and service pictures from approved pictures; the rejected, third-party-rights and dead-link pictures are in neither the page nor the public HTML; the dead link is flagged broken in the review; no broken picture on the public page (FIXED, D8); no second media library (the existing chooser and brand kit are used) |
| 5 Typography | PASS: heading Playfair Display and body DM Sans on the published page equal the editor preview, files load from this app (`document.fonts.load`), fallback stacks end in a system font. Unknown font not loaded from the site |
| 6 Customer content, contacts, booking, videos | PASS: after Apply brand and Refresh the typed headline, button links, form destinations, video and contact fields are unchanged (compared before and after) |
| 7 Save, reopen, publish, isolation | PASS: published page carries the same colours and fonts as the editor; business B (own palette, no logo) shares nothing with A (words, pictures, colours, fonts) in its page or public HTML and A's public page is unchanged; owner B cannot open A's page |

Other runs: unit tests `src/lib/landingPages`, `src/apps/video-pages`, `src/shared/profileBridge`, `src/server/finderContinuity`, `src/shared/personalization` all pass after the fixes (two older expectations were updated on purpose: the brand accent now follows the 4.5:1 rule, and the hero picture takes one of the pictures). `features-task08` 69/69, `features-task05` 70/70, `features-task04` 60/60 after the change. `next build`: see the final report.

## 5. Commits (OpenHiggsBolt, branch of this work, not pushed)

| Commit | Content |
|---|---|
| `57c17caa` | Branding repairs D1 to D8, the new browser spec and unit tests, VP-012 ports (tagline/phone, Publish reason, in-editor switch) |
| `bf1d889d` | Primary colour rule, switch and empty-profile guard tests, manifest and feature page |
| `30549aff` | Spec honesty fixes; task05 expectation |
| (this page) | Parity record |

remix-new-editor: **not modified** (read-only in this task). Commit hashes for that repository: none.

## 6. To port to remix-new-editor (adapt, do not copy directories)

Remix has its own Video Pages architecture (`src/lib/landingPages`, `src/components/LandingPagesStudio.js`, Netlify functions), and already has the VP-012 fixes D2 to D7. Port, in this order, checking each file exists first:

1. `enhance/brand.js` (`planBrandRoot`, `ACCENT_MIN`, `planBrandColours` rule), `enhance/applySiteProfile.js`, `enhance/configExtras.js` (`brandKit.applied`).
2. `puck/config.jsx` (root `secondary`) and `styles/landing-pages/puck-pages.css` (`--pk-secondary`, `--pk-on-accent` on bands and call-outs).
3. `enhance/profilePatch.js` (hero and about picture proposals, stock sample logo cleared) and `enhance/assetIntel.js` (`hero` category and ranking bonus).
4. `puck/embedPlayer.jsx` (poster fallback).
5. The "Apply brand" button wiring (approved view only, ask before replacing, record `applied`) in Remix's Business profile control.
6. Tests: `brandApply.test.js`; adapt `features-brand.cjs` to Remix's browser spec harness (`tp*.spec.js`) and stand-ins.

Not ported (not applicable): the OpenHiggsBolt "Use a different saved business" component (Remix already has its own in-editor switch from the VP-012 follow-up).

## 7. Remaining blockers that depend on a deployment

- Live Beam/Scrapling worker output (real palettes, `typography` strings, picture categories and sizes, logo candidates) has not been seen; the worker logo-candidate extraction from Task 08 is still not deployed.
- Real Clerk sign-in, real Supabase RLS, the real media library upload and real picture hosts (CORS, hotlinking, slow or blocked hosts) are not exercised.
- Fonts are served from this app's bundle; the check that the files are delivered by the production CDN with the right cache headers needs a deployed build.
- The in-editor business switch has only a component test; a signed-in browser run is needed.
- remix-new-editor: nothing from Task 02 is applied there yet (section 6).

---

# Task 03: automatic website-to-Video-Page creation (VP-013, VP-014, VP-030, VP-032)

**Honesty rule.** Every browser result below ran in real Chromium against STAND-INS (a fake discovery worker answered from the spec, a fake Supabase REST server in front of the real data layer and publish gate, dummy Clerk keys with a fixed owner id). Nothing here is production verification. No live Beam worker, live website, Clerk sign-in, Supabase RLS or paid AI was used.

## T3.1 Already implemented (proved again, unchanged)
Create from website with review and approval, summary of what is filled, three recommended designs with reasons and live previews, any of the 77 designs by choice, page opens in Puck, save/reopen/publish through `/p/<id>`, saved-profile reuse by typed website, stale-response protection in `useBusinessDiscovery` (AbortController plus request tokens), explicit Refresh with diff (`diffProfiles`, `mergeRefresh`), axe colour-contrast at 390 and 1280 px (Task 02 code). `features-task05.cjs` 70 of 70, `features-task04.cjs` 60 of 60, `features-profile-persist.cjs` 22 of 22 on this branch.

## T3.2 Missing, and repaired
| # | Gap found | Repair |
|---|---|---|
| G1 | Only four goals existed (leads, bookings, awareness, sales). Personalized video outreach, agency presentation, website audit, product demonstration, service promotion and business introduction could not be chosen, so the ranking could not respond to them | New `enhance/objectives.js` (one table: label, goal phrase, sections wanted, capability weights, button words). `templateMatch.js`, `templateRecommend.js` (goal bonus from what the design can show, a video goal only counts a video-first design when a video exists), `pageHeadlines.js`, `brand.js` and the picker read it. `bookings` and `awareness` stay readable (aliases of `booking` and `intro`); `createFrom.js` suggests `promo`, `booking`, `intro` |
| G2 | Create from > Saved business could not be used in the picker with the owner the picker already resolved (`CreateFromPanel` read Clerk only), so it was never browser-testable and showed "Sign in" when the picker had an owner | `CreateFromPanel` takes `ownerId` like `SavedProfileOffer` does |
| G3 | A page made from a website could be published with the design's made-up names, numbers and quotes (a client-only confirmation, no server check) and `placeholder-text` was only a warning | Pages made by the picker carry `config.publish.samplesOk: false`; with that setting `sample-content` and `placeholder-text` are critical in `qualityGate.checkPage`, and `server/publishGate.js` refuses the publish for every caller (422 PUBLISH_BLOCKED). The owner can still confirm ("Publish anyway?" in the picker and in the editor), which saves `samplesOk: true`. Pages with no setting keep the old warning. `sanitizePublish` keeps the boolean |
| G4 | After a Refresh, "Apply selected" ticked a change to the hero headline by default even when the owner had typed their own words (the browser run showed "Our own words" replaced by the tagline) | `profilePatch.buildProposals` accepts `original` (the design's own data); a copy proposal on text the owner changed from the design gets a warning and is not ticked by default. `BusinessProfilePanel` gets `templateId` from `PageEditor` |

## T3.3 Verification (stand-ins; not production)
`features-site2page.cjs`: 52 of 52. Saved business reused with zero discovery requests (no POST, status poll or cancel), nine goals selectable with three designs each and at least three different top-three lists, 77 designs to choose from, ended offer and unapproved/unlicensed picture absent from the saved page and public HTML, page in Puck, edit headline, save, decline then accept the sample-content question, shareable link shown and copied, server gate refuses (422) then allows with `samplesOk`, public page 200 with no unapproved text and no discovery fields, axe colour-contrast clean at 390 and 1280 px, no sideways scroll, late answer of a cancelled read does not change the selected business, an almost-empty read still gives a review and general-purpose designs with the design's own text kept as editable placeholders, Refresh: no request when the editor opens, diff before applying, new service waits for approval, the owner's headline kept after Apply, no new timer and no extra request in 7 s idle.
Unit: `npx vitest run src/lib/landingPages` 99 files, 3405 tests pass (new: goals in `templateRecommend.test.js`, publish gate in `enhanceQuality.test.js`, `profilePatch.test.js`).
Other specs re-run after the changes: task05 70/70, task04 60/60, profile-persist 22/22, brand 46/46, task08 69/69, task06 71/71, task07 66/66. Specs that publish a picker-made page through the data layer now confirm `samplesOk` (brand, featured, task06, task07, task08) because the gate now refuses sample content by default. `features-discovery.cjs` and `studio.cjs`: see T3.5b (baselined and resolved).

## T3.4 Not newly verified
Replacing the personalised video and swapping pictures inside the Puck canvas were not re-driven in this spec (covered by `studio.cjs`, `features-editor.cjs`, `features-task05.cjs`); the video was chosen before creation and the headline edited through the headline panel. Real Beam worker output, Clerk, RLS and hosted pictures are untested.

## T3.5 To port to remix-new-editor (adapt; Remix has its own `src/lib/landingPages`, `LandingPagesStudio.js`, Netlify functions)
1. `enhance/objectives.js` (new) and its use in `templateMatch.js`, `templateRecommend.js`, `pageHeadlines.js`, `brand.js` (`OBJECTIVE_KEYS`), `createFrom.js` (suggested goals), plus the picker's goal list and labels.
2. `CreateFromPanel` owner prop (if Remix has the Create from list).
3. `qualityGate.js` (`sampleSeverity` from `publish.samplesOk === false`), `publishing.js` (`samplesOk` boolean), Remix's server publish gate (the same `samplesStrict` argument), the picker's create config (`publish.samplesOk: false`) and its publish confirmation (`samplesOk: true`), `PageEditor` publish confirmation.
4. `profilePatch.js` (`original`), `BusinessProfilePanel` `templateId`.
5. Tests: goals test, publish-gate test, `profilePatch.test.js`; adapt `features-site2page.cjs` to Remix's browser spec harness.

## T3.5b Baselined failures (resolved; stale specs, no code defect)
Each spec was run on a fresh stand-in database (webpack dev server; Turbopack cannot follow the shared `node_modules` link in the throwaway checkouts, a harness note only) on `23bbf308` (before Task 03) and on this branch.
| Spec / check | Baseline `23bbf308` | Cause | Fix | Final |
|---|---|---|---|---|
| `features-discovery.cjs`, 3 VP-025 accent checks (wizard save, proposal label, Apply brand colours and fonts) | The same 3 fail there too (accent `#938780`/`#897c74`, not `#c0392b`): not from Task 03 | Task 02 keeps the brand primary `#3a2418` and adjusts it to 4.5:1 (`planBrandColours`), so `#c0392b` is no longer the expected value | Expected accent is now derived from the real `planBrandColours` / `contrastRatio` (primary kept, adjusted, raw `#3a2418` never written or proposed as the new value, contrast >= 4.5 on the saved background). The proposal check reads the "old to new" value, because the amber note may name the adjusted site colour | 129/129 |
| `features-discovery.cjs`, "Apply brand colours and fonts" heading font (found while fixing the above) | Failed on `23bbf308` too (no heading font written) | Fonts only reach the page once the owner ticks "Use fonts" (approved content only); the editor-flow scenario never ticked it | The scenario ticks "Use fonts" like the wizard scenario. No code change | 129/129 |
| `studio.cjs` "analytics shows the numbers" | Fails on `23bbf308` too (23/24) | Task 08 (`af8870b4`) made the Play rate one decimal (7 plays / 12 views = 58.3%); the spec still looked for `58%`. Analytics code is correct and was untouched by Tasks 02/03 | Spec reads the Views, Plays and Play rate cards and expects `58.3%` computed from the stand-in numbers | 24/24 |
Scenarios A and B of discovery timed out once when two dev servers shared memory (cold compile); a single run on an idle machine passed them.

## T3.6 Commits (OpenHiggsBolt, not pushed)
| Commit | Content |
|---|---|
| `4bbf07f1`, `a7027372` | Goals table and ranking (G1) |
| `6c10a987` | First sample-content gate, Create from > Saved business owner (G2) |
| `e182cb2b` | Owner wording never ticked (G4), `features-site2page.cjs` |
| `b9eeb979` | Gate scoped to `publish.samplesOk: false` (G3), specs, manifest, feature page, this record |

`next build` finished with exit 0. remix-new-editor: not modified.

## T3.7 Remaining deployment dependencies
Live Beam/Scrapling worker (saved-business reuse needs none; a first read does), real Clerk sign-in, Supabase RLS, hosted pictures and videos. No migration is required by Task 03 (`publish.samplesOk` lives in the existing page config JSON).


## Task 04: server isolation (personalised pages)
The public route `/p/[slug]` resolves one prospect's variant on the server only, for that prospect's opaque `?c=` link. It sends no-store headers (`next.config.mjs`), builds metadata from the generic page (never the variant), and now (a) keeps a booking or checkout link out of the page unless the owner stored it in the variant by ticking "Use each business's own booking and checkout link" (default off; `renderableVariant` passes the variant through and tests pin both cases; the prospect's own email, phone and website never become a link), and (b) never lets an unresolved placeholder through: `fillTokens` handles `{{x}}`, `{x}`, `${x}`, `[x]`, `%X%`, `<<x>>`, `*|X|*` with safe fallbacks ("there", "your business", "your industry"), and `stripPii` (metadata) uses it. Files to port to remix: `src/lib/landingPages/templates.js` (fillTokens), `src/lib/landingPages/enhance/publishing.js` (stripPii import/line), `src/lib/landingPages/server/contactVariant.js` (renderableVariant), `app/p/[slug]/page.tsx` (use renderableVariant), `src/lib/landingPages/__tests__/personaliseIsolation.test.js`.

---

# Task 04: personalised page messaging for a prospect (VP-015, 016, 045, 046, 047, 048, 053)

Scope: reuse the existing generators, the Task 02 branding path and the server-side contact resolver; repair what did not work; no new AI, crawl, service, key, table or migration. OpenHiggsBolt only so far; remix-new-editor is NOT changed yet (T4.6).

## T4.1 Already complete (proved again in Chromium, unchanged)
Per-contact variant storage and the public resolver (`server/contactVariant.js`, `app/p/[slug]/page.tsx`): own logo, accent colour and hero picture reach only that contact's page; the page-level `no-store` headers on `/p/*` (next.config.mjs); the sender's button link is never rewritten by a variant (only a calendar or checkout link when the owner ticks "Use each business's own booking and checkout link", off by default, a Task 09 option). Headline and description generators (`pageHeadlines.js`, `pageDescriptions.js`) strip `{{tokens}}` from their output and were not touched.

## T4.2 Defects found and repaired
| # | Defect | Evidence | Repair |
|---|---|---|---|
| 1 | A variable with spaces, capitals or dots, or an unclosed one (`{{ First Name }}`, `{{ company.name }}`, `{{x`) was not matched by `fillTokens` and showed as raw braces on the published page | spec check "NO {{variable}} anywhere" (the seeded page holds five such shapes) | `fillTokens` matches loose keys, removes every unknown or broken variable (`stripUnresolved`) |
| 2 | `{{sender}}` and `{{brand}}` resolved to nothing (the page argument of `useTokens` was ignored) | footer "Sent by {{sender}}" rendered empty | the server and the editor preview supply the page's own business name (`senderTokens`) |
| 3 | A missing first name, business, industry or product left holes ("Hey , we created ...") | panel and public checks for the prospect with almost no details | plain built-in fallbacks (`TOKEN_FALLBACKS`: there, your business, your industry, what you offer, our team) unless the text gives its own `{{x\|fallback}}` |
| 4 | The page title, the search/social title and description and the data sent to the browser (RSC payload) carried raw variables | meta, og and RSC checks | `app/p/[slug]/page.tsx` fills page words and title for the request's own contact (`resolvePuckText`); `buildMetadata` fills the sharing card from the sender's business name only (a link preview never carries a prospect's details, as before) |
| 5 | A stored variant could hold a variable | unit test | `sanitizeVariant` strips them |
| 6 | The editor preview showed only the first prospect | editor check | "Preview as" selector (any saved prospect; nothing is saved by choosing) |
| 7 | A variant's button text only reached a bottom button bar; designs whose button is in the hero got nothing | unit test | falls back to the hero's first linked button (label only; link unchanged) |

## T4.3 Missing functionality implemented
`enhance/personalize.js` (deterministic substitution, approved product/service pick, validated button destination via the URL API, hero words, page-wide variable resolution); an opt-in **Personalise the words** block in Personal links > Campaign preparation (headline, description, button text; suggested example "Hey Sarah, we created this video specifically for Sunshine Dental."; "Start from my page's headline and description" reuses the generator output; a per-prospect **Preview as** card listing the details that were not known and where the button goes); `prepareVariants` fills the three lines per contact from that contact's own details and approved profile (industry, first approved product else service, sender business name); Preview as in the page editor. Default is off, so existing personal pages and the older specs behave exactly as before.

## T4.4 Verification (stand-ins; not production)
`features-personalise.cjs` 23 of 23 in Chromium (dev server, in-memory Supabase stand-in, Clerk signed out, owner calls answered by the real server functions, SVG pictures): example sentence, fallbacks, mistyped variables, CTA text with the business and the sender's link unchanged, preview for two and then three prospects, approve and save, reopen, real `/p/<id>?c=` for each prospect (own words, logo, colour, picture), the sender's booking link on every page and no prospect's own link, no `{{` in text, HTML, RSC payload (alternating requests with and without the RSC header, seven rounds), title, meta and og tags, picture descriptions; no prospect data in another prospect's HTML or payload (all ordered pairs); `no-store` and no ETag/Age on every response; a later hand edit kept; the editor's Preview as; zero discovery requests. Vitest: `personalize.test.js` (8), `CampaignPanel.test.tsx` (+2). Not exercised: real Clerk, Supabase RLS, a CDN in front of the route (the `no-store` and `CDN-Cache-Control` headers are asserted on the dev server, not behind Netlify).

## T4.5 Commits (OpenHiggsBolt, not pushed)
See the final report of this task for the hashes: engine and public route (`db26e6d2`), words from the page's own headline (`57fe6050`), spec, manifest and feature page (`52823557`).

## T4.6 To port to remix-new-editor (adapt to its own `src/lib/landingPages`, Netlify functions and public renderer; do not copy directories)
1. `templates.js`: `fillTokens` (loose keys, `TOKEN_FALLBACKS`, `stripUnresolved`).
2. `enhance/personalize.js` (new, pure).
3. `enhance/variants.js`: `sanitizeVariant` strips variables; `applyVariantToPuck` button text falls back to the hero's first linked button.
4. `enhance/campaign.js`: `prepareVariants` options `templates` and `sender`, `personalFallbacks`, `profileFromCustomer` `industry`.
5. `enhance/publishing.js`: `buildMetadata` `tokens` option.
6. Remix's public page route (its equivalent of `app/p/[slug]/page.tsx`): resolve page words and title with `resolvePuckText` after the contact's variant and visibility are applied; pass `senderTokens` to the metadata builder. Keep Remix's contact resolver as the only source of contact data.
7. UI: `CampaignPanel` (Personalise the words block), `ContactsTab` and `PageEditor` props (`senderName`, `cta`, `pageWords`) and Preview as.
8. Tests: `personalize.test.js`, the two `CampaignPanel` tests; adapt `features-personalise.cjs` to Remix's browser harness.

## T4.7 Deployment dependencies
None for this code (no migration, key or service). Behaviour on production still depends on the live Clerk session, the real Supabase RLS on `landing_page_contacts`, hosted pictures, and Netlify honouring the `/p/*` no-store headers.

## Task 06 leads/booking/CTA

Reused as-is: `server/leadStore.js` (idempotent submission id, quick-resend dedupe), `server/attribution.js`, `knownContactId` (prospect attribution), owner-only `pageLeads`/`getOwnedPage`, per-IP rate limit on the lead route, `sanitizeAfterSubmit`, `isCalendarUrl`.

Repaired / added:
- `templates.js`: new `safeBookingUrl` (https only, localhost http allowed, no credentials/control chars/spaces), `cleanEmail`, `CTA_PRESETS` (the eight standard buttons), `email` added to `CTA_KINDS`, `ctaHref` now rejects URL credentials/control characters, builds `mailto:` only from a bare address (no `?cc=` injection) and `tel:` only from a clean number; `isCalendarUrl` rejects control characters.
- `server/pages.js` `submitLead`: server-side required-field check from the page's form config (`MISSING_FIELD`), honeypot (`extra.honeypot` -> status `ignored`, nothing stored or alerted), declined consent refused (`extra.consent === false`).
- `app/api/landing-pages/[id]/lead/route.ts`: passes `website` (honeypot) and `consent` from the body.
- Tests: `src/lib/landingPages/__tests__/t06Leads.test.js`.

Files to port to remix-new-editor: the four source files above plus the test.
Deployment dependencies: the public form client must render a hidden `website` input and send `consent` for the server checks to engage (server is backward compatible). No migration needed; `submission_id`/`attribution` columns from migration 20261210120000 still enable idempotency (soft-degrades without it).


## Task 06 client wiring

Wires the Task 06 server rules (honeypot, consent, required fields, CTA presets) into the browser. Verified with Vitest/jsdom only (`__tests__/t06ClientWiring.test.jsx`); no real browser run yet.

- Lead form (`LeadFormBody`): off-screen `website` honeypot (aria-hidden, tabindex -1, autocomplete off) sent as `website`; consent checkbox when `page.consent.notice` is set, sent as `consent`; constraint validation text shown in the status line; double-submit guard; one `submissionId` per form instance reused on retry; `leadErrorText` maps MISSING_FIELD / CONSENT / 429 / network / other to safe messages.
- CTA presets: `ctaPresets.js` (pure helpers using `CTA_PRESETS`, `ctaHref`), `CtaPresetFields.jsx` (Hero `buttons` editor, CtaBar type field + `resolveCtaBar`), `CtaBarPicker.jsx` (lazy, editor only). Existing saved buttons are unchanged (no preset = "Custom").
- Golden render hashes re-blessed because every public form now contains the honeypot (`WRITE_GOLDEN=now` for publicPageGolden).

Files to port to remix-new-editor:
- `src/lib/landingPages/puck/components.jsx` (LeadFormBody, leadErrorText, HONEYPOT_STYLE)
- `src/lib/landingPages/puck/ctaPresets.js`, `CtaPresetFields.jsx`, `CtaBarPicker.jsx`, `config.jsx` (Hero `buttons`, CtaBar `ctaPreset` + `resolveData`)
- `src/lib/landingPages/api.js` (`submitPageLead` sends `website`, `consent`)
- `app/p/[slug]/PublicPage.tsx`, `app/p/[slug]/page.tsx` (pass `consent.notice`, send honeypot/consent, return `code`/`status` on errors)
- Tests: `__tests__/t06ClientWiring.test.jsx`, edited `formOptions.test.jsx`, `videoPagesRender.test.jsx`, `publicPageGolden.test.jsx`, fixtures `publicPageRender.json`, `unchangedRender.json`.

Needs a browser check: honeypot not visible/tabbable, consent box layout, CtaBar picker inside the real Puck editor (lazy usePuck), preset fills label on pick.

# Task 05 content: personalised video, thumbnail, products, services and offers (OpenHiggsBolt)

Status of each requirement before this task (existing code reused, nothing rebuilt): per-prospect `variant.video` (hero `slotVideo`) PASS for direct files only; the one video player and the embed facade (YouTube, Vimeo, Wistia) PASS; the 30 thumbnail styles and canvas drawing live only in Video Outreach / Thumbnail designer, no Video Pages hook; product and service cards from the approved profile PASS (name and description only); offers: a prospect offer overwrote the sender's own button-bar text.

## T5.1 Defects found and repaired
| # | Defect | Found by | Repair |
|---|---|---|---|
| 1 | A prospect's YouTube / Vimeo / Wistia video (and an HLS link) was silently dropped by `sanitizeVariant` (only `.mp4/.webm/.mov/.m4v`) | unit test, browser | `variantVideoUrl`: https file or playlist, or a provider video in canonical form via the existing `parseEmbed`; a provider address that is not a video, plain http and other pages are dropped |
| 2 | Per-prospect video was only selectable from the library list, and only when the library had videos | browser | Videos step takes a pasted https file or provider address, an upload (existing library upload) and library videos |
| 3 | A prospect's own video wore the generic page's poster (`poster_url`, the poster of the page's own video) | browser | `posterForVariant` (server and editor preview) drops it unless the prospect has a thumbnail or picture; the provider's own picture then shows |
| 4 | A video file that could not load showed nothing; the browser's error event can also be lost before hydration | browser (404 file) | `VideoPlayer`: error state "This video can't be played here" with "Open the video in a new tab"; also reads the element's own `error` after mount |
| 5 | The next prospect's video in the same tab kept the previous play state | unit + browser | `VideoPlayer` resets started/ended/time/error when the video changes |
| 6 | A video the saved profile lists as not approved or without a rights decision could reach a personal page (only pictures were checked) | unit + browser | `unapprovedAssetUrls` also covers `profile.videos`, matching embeds by provider and id whatever the address form |
| 7 | The editor's Preview as showed names only: the prospect's video, logo, picture, products and offer were not previewable, so preview and published page could differ | browser | read-only "Show this prospect's own page" built by the same `applyVariantToPuck` + `previewVariantFor` the public page uses; the editor stays mounted (nothing unsaved lost) |
| 8 | A prospect's offer replaced the sender's own button-bar text (the sender appeared to make the prospect's offer) and carried no end date for the browser to re-check | unit | prospect offer is its own labelled "Offer from <business>" `ProfileCards` section with the published description, terms, price, discount, link and end date; ended offers removed by the existing `applyOfferWindows` on the server and in the browser |
| 9 | A date-only offer end ("valid until 31 Dec") ended at the START of that day | unit | end of that day, as `windowInstant` already reads it |
| 10 | Product / service cards dropped the picture, price and link; a saved customer's price was stuffed into the description | unit | cards carry published price and approved https link (and the picture in a picture-card section); `profileFromCustomer` keeps `price` apart |

## T5.2 Missing functionality implemented
`PersonalThumbnails.tsx` (Personal links > Thumbnails): one of the 30 existing styles through `outreachBridge` (`outreachTemplates`, `drawOutreachTemplate`), the prospect's business name and approved logo, a frame of their video (`openFrameSource`) or an uploaded picture, a per-prospect preview, PNG upload through the existing library upload, an own picture per prospect, stored as `variant.poster` and shown before play. The page's sharing card stays generic on purpose (no prospect data in link previews).

## T5.3 Files to port to remix-new-editor (adapt to its own paths; do not copy directories)
1. `src/lib/landingPages/enhance/variants.js`: `variantVideoUrl`, `poster`, card `price`/`url`, offer fields, prospect-offer section, `endInstant`, `posterForVariant`, `previewVariantFor`, `unapprovedAssetUrls` (videos + embeds).
2. `src/lib/landingPages/enhance/campaign.js`: `prepareVariants` `posters`, price/url/`by`; `profileFromCustomer` price.
3. `src/lib/landingPages/enhance/profileBlocks.js`: `validUntil` as an ISO instant.
4. `src/lib/landingPages/puck/components.jsx` (`VideoPlayer`): error state, reset on video change.
5. Public route (`app/p/[slug]/page.tsx` equivalent): `posterForVariant`.
6. `src/apps/video-pages/CampaignPanel.tsx` (Videos step with link, upload, library; Thumbnails step), new `PersonalThumbnails.tsx`, `PageEditor.tsx` (Preview as the prospect), `tooltipCopy.ts` (`bulkThumbnails`). Remix needs the thumbnail bridge files under `components/social-publishing/thumbnail/designer/personalized/` and the library upload (`assetStore.saveUploadedFile`) it already has.
7. Tests: `enhanceVariants.test.js` additions, `personalContent.test.jsx`, adapt `scripts/e2e-video-pages/features-t05-content.cjs` to Remix's harness.

## T5.4 Deployment dependencies
None for this code (no migration, key, service or paid call). Needs on production: the signed-in session for the asset library upload, a storage host that serves uploaded pictures and videos with CORS for frame capture (a logo or video host without CORS is reported and left out of the thumbnail, never faked), and the providers' own players for YouTube, Vimeo and Wistia (not exercised here).

## T5.5 Verification (stand-ins; not production)
- `features-t05-content.cjs`: 30 of 30 in Chromium on a fresh stand-in database (dev server, in-memory Supabase, Clerk signed out, owner calls answered by the real server functions, generated VP8 clip and SVG pictures, asset-library upload answered in the browser, YouTube/Vimeo/Wistia players not loaded). Includes the real Personal links panel (pasted YouTube address, pasted https file, library video, uploaded file; 30 thumbnail styles, canvas preview differs per prospect, thumbnails stored, own upload replaces one), the real `/p/<id>?c=` at 1280 and 390 px, the editor's Preview as, all ordered pairs checked in HTML and RSC data, client navigation between prospects, play/pause/volume/fullscreen on the native player. Results: `docs/video-pages/browser-results/results-t05-content.json`.
- Re-run on fresh databases: `features-task05.cjs` 70 PASS / 0 FAIL, `features-personalise.cjs` 23 / 0, `features-site2page.cjs` 52 of 52.
- vitest: `src/lib/landingPages` and `src/apps/video-pages` 3757 passed; the single failure is `serverPublish.test.js` "every top-level route folder of app/ is unusable as a slug", which fails only while the e2e harness folders `app/harness-e2e*` exist (they are copied in for a run and removed after; never committed).
- Not exercised: the real YouTube, Vimeo and Wistia players, real Clerk, Supabase RLS, CDN CORS on real hosts, real library storage.

## T5.6 Commits (OpenHiggsBolt, not pushed)
`28af1fef` variants/campaign/offers/video kinds; `6f383ff3` player error state and reset; `9122fe47` editor Preview as the prospect; `6c18c46a` Videos step and Thumbnails step; the spec, manifest, feature page and this section are in the final commit of the branch.

## Task 06 browser pass

Everything below was run in real Chromium against the real Next routes (`/p/<id>`, `/api/landing-pages/<id>/lead`) and the real Puck editor, with a stand-in database (in-memory Supabase REST, not Postgres, no RLS), Clerk signed out, booking and redirect destinations stubbed. Not production.

### Defects found and fixed
| # | Defect | Fix |
|---|---|---|
| 1 | The List Builder form (`ListBuilderForm`), its gate and `EmailSignup` (the e-mail sign-up band) sent no honeypot, no consent and no stable `submissionId` although the server enforces them | New `puck/leadGuards.js` (honeypot, consent box, visitor error words, shared with `LeadFormBody`); `optinForm.jsx` and `EmailSignup` use it; `rawAnswers` drops the guard keys |
| 2 | The inline List Builder form's click-demo pointer is a full-size dimmed layer that was never hidden (no tap handler, no timer): it covered the boxes, consent box and send button for ever | Tap or the "Show for" seconds hides it (`optinForm.jsx`) |
| 3 | A phone number typed key by key into a Hero button link (Call business) was rewritten on every key press and saved as a broken `tel:+1555987 6543` | `CtaButtonRow` keeps what is typed and cleans it to `tel:` / `mailto:` when the box is left; `ctaHref` accepts an already stored `tel:` / `sms:` value; saved buttons render through `buttonHref` |
| 4 | Bottom button bar: a phone/e-mail typed for Call business / Send email was drawn as a link to `#lead` | `CtaBar` uses the button type (`ctaDestination`) to build `tel:` / `mailto:` |
| 5 | Picking a button type on the bottom bar did not fill the text: its starting text "Book a Free Consultation" counted as the owner's own words | `PLACEHOLDER_LABELS` in `ctaPresets.js` (only placeholders are replaced; text the owner wrote is kept) |

### Browser results (`features-t06-leads.cjs`, 63 of 63, fresh run on a stand-in database)
Honeypot off-screen, `aria-hidden`, skipped by Tab and Shift+Tab, sent as `website`, a filled one stores no lead; consent box only with a notice, blocks until ticked, sends `consent`; required and bad-e-mail messages; double click and a lost-connection retry store one lead with the same `submissionId`; MISSING_FIELD (real), CONSENT (answer mocked, the client blocks it first), real 429 after 12 sends; booking button and approved https redirect; 390 px (no sideways scroll, boxes, consent row and send button >= 36 px); Band and List Builder with the same guards; REAL `pageLeads`: personal-link leads matched to Maya and Omar, direct lead unmatched, other owner gets 404 and the other page's lead is absent; Leads tab text for owner A and B; all eight presets in the real Puck sidebar (lazy `usePuck`), invalid link inline errors, save, reopen, published `tel:` / `mailto:` / Calendly / Cal.com / Google booking / Visit website / View offer links, no `javascript:` link.

### Other specs re-run on fresh databases (same dev server, stand-ins)
`features-t05-content` 30/30, `features-personalise` 23/23, `features-site2page` 52/52, `features-task05` 70/0, `features-task06` 71/0, `features-brand` 46/0, `studio.cjs` 24/0. (An earlier pass of `task06` and `task05` showed failures only because the dev server was killed for memory mid-run; the reruns above are complete.) vitest `src/lib/landingPages` + `src/apps/video-pages`: 3791 passed.

### Files to port to remix-new-editor
`src/lib/landingPages/puck/leadGuards.js` (new), `puck/components.jsx` (`EmailSignup`, `CtaBar`, button hrefs, imports), `puck/optinForm.jsx`, `puck/ctaPresets.js` (`PLACEHOLDER_LABELS`, `buttonHref`), `puck/CtaPresetFields.jsx` (blur cleaning), `templates.js` (`ctaHref` tel:/sms: prefix), tests `t06ClientWiring.test.jsx`, `optinForm.test.jsx`, `scripts/e2e-video-pages/features-t06-leads.cjs`, `fake-supabase.cjs` (`resetLeads`), `scenarios-lib.cjs` (`E2E_IP_OCTET`, contactRow owner); golden fixtures re-blessed after the port.

### Not exercised
Real Clerk sign-in and the real owner routes, Supabase RLS, real e-mail/webhook/CRM delivery, real booking providers, a real phone (390 px was Chromium with touch emulation). Note: the form's default click-demo pointer still swallows the first tap on the inline List Builder form by design (it hides itself after a few seconds).

## Task 05/06 gap closure
Branch `claude/sleepy-carson-v83qg0` (not pushed by this pass). Stand-ins are not production.

- **Booking fallback link.** OpenHiggsBolt has no embedded booking calendar (no Calendly/Cal.com/Google iframe and no CSP `frame-src` for them), so there is nothing to fall back from here. The thank-you booking button is already an ordinary new-tab link; it now re-checks the address (`safeUrl`) and carries `data-booking-fallback`. The embed with an always-present "Calendar not showing? Open the booking page" link exists only in remix (`OutreachActions`); it is not ported and would need a CSP `frame-src` decision first. The sender's booking URL is never overwritten by a prospect's contact (checked in the workflow spec, step E24).
- **Owner chooses which card details appear (VP-017/018/050/051).** `ProfileCards` gets `showImage`, `showPrice`, `showDescription`, `showLink` (stored only when `false`; absent = shown). Honoured by every renderer of the section: editor preview, `/p/`, and prospect variant cards (variants keep the section's props and only replace its items; no price is invented).
- **Workflows A-E.** `scripts/e2e-video-pages/features-t0506-workflows.cjs` (added to `run.sh` and the README).
- **Files to port to remix-new-editor:** `src/lib/landingPages/puck/profileBlocks.jsx` (`ProfileCards` props + render), `puck/config.jsx` (`SHOW_FIELD`, four fields, defaultProps), `enhance/profileBlocks.js` (`CARD_SHOW_KEYS`, sanitizer), `puck/components.jsx` (thank-you button `safeUrl` guard), test `__tests__/t0506GapClosure.test.jsx`, spec `features-t0506-workflows.cjs`. In remix the cards live under `src/lib/landingPages/editor/`; apply the same changes there.

## Booking embed
Branch `claude/sleepy-carson-v83qg0` (not pushed by this pass). Stand-ins are not production. Closes the "Booking fallback link" note above: OpenHiggsBolt now has an optional inline booking embed like remix's `OutreachActions`.

- **Behaviour.** Opt-in per booking button (`buttons[].embed = 'yes'`, Hero and Text-and-buttons card) and for the thank-you state (`formOptions.afterEmbed`, only with the "thank-you button" action). Default stays the plain button. Calendly, Cal.com and Google Calendar appointment https URLs only (`enhance/bookingEmbed.js`, exact host list on top of `safeBookingUrl`). Sandboxed iframe (`allow-scripts allow-same-origin allow-forms allow-popups`), lazy via IntersectionObserver, 12 s load timeout with a visible message, and an "Open the booking page" link (new tab, `noopener noreferrer`, same URL) always under it. The sender's booking URL is never replaced by a prospect's contact.
- **CSP (deployment dependency).** `lib/pageCsp.js`, `withEmbedProviders` (applied by `middleware.js` on `/p/...` and `/studio/video-pages` only), `frame-src` gains exactly `https://calendly.com https://www.calendly.com https://cal.com https://www.cal.com https://app.cal.com https://calendar.google.com`:
  ```diff
  +const BOOKING_FRAME = 'https://calendly.com https://www.calendly.com https://cal.com https://www.cal.com https://app.cal.com https://calendar.google.com';
  -... d.startsWith('frame-src ') ? `${d} ${EMBED_FRAME}` : d
  +... d.startsWith('frame-src ') ? `${d} ${EMBED_FRAME} ${BOOKING_FRAME}` : d
  ```
  `netlify.toml` has no `frame-src` (its `/*` policy is overridden by the middleware policy for app routes), so nothing changes there. Any host that serves these pages (remix, a custom domain, a CDN or proxy that sets its own CSP) must allow the same six hosts in `frame-src`, or the frame is blocked and visitors see the message and the plain link.
- **Files to port to remix-new-editor** (remix already has its own embed in `OutreachActions`; port the shared rules): `src/lib/landingPages/enhance/bookingEmbed.js` (allow-list), `puck/bookingEmbed.jsx`, button `embed` field, `formOptions` `afterEmbed`, tests `bookingEmbed.test.jsx`, spec `features-booking-embed.cjs`, and the CSP change.
- **Not exercised.** Real Calendly / Cal.com / Google frames (stubbed hosts), real framing refusals by a provider (a browser shows its own error page inside the frame without an error event; the plain link covers it).
## Offer clock, lead export
Branch `claude/sleepy-carson-v83qg0` (not pushed by this pass). Stand-ins are not production; no migration was applied.

- **Offer clock in the browser.** The logic already existed (`enhance/offerWindow.js`, `app/p/[slug]/PublicPage.tsx`). New spec `scripts/e2e-video-pages/features-offer-clock.cjs` (in `run.sh` and the README) drives it with Playwright's fake clock on stand-ins: an offer ending soon disappears from an open page without reload, an ended offer is absent on load, and the prospect's own offer and the sender's offers end independently. Result on a fresh stand-in database: 12 of 12 checks passed (dev server, Chromium, fake clock).
- **Lead export.** `LeadsTab.tsx`: the existing CSV button is now labelled "Download CSV" (`aria-label="Download CSV"`); it uses the repo's `csv.js` `cell()` (formula-safe) via `csvCell`; no new library. Test: `src/apps/video-pages/__tests__/leadsExport.test.tsx`.
- **Submission id readiness.** `src/lib/landingPages/__tests__/submissionIdMigration.test.js` wraps the in-memory database so `submission_id` / `attribution` answer as missing columns (42703 / 42P10) and checks the old-shape insert, the resend check, the Leads list read and the migrated behaviour. No code change was needed: `leadStore.js` and `leadsHeat.js` already degrade.
- **Files to port to remix-new-editor:** `src/apps/video-pages/LeadsTab.tsx` (button label only), the two tests above, `scripts/e2e-video-pages/features-offer-clock.cjs`, and the `offer-clock` entry in `scripts/e2e-video-pages/run.sh`. The offer logic itself is the same file in both repos if the earlier parity ports were done.


## Task 07 analytics
Branch `claude/sleepy-carson-v83qg0` (not pushed by this pass). Stand-ins are not production; no migration was written or applied (the live schema already has `landing_page_interactions`, `landing_page_events`, `landing_page_leads`, `landing_page_heat`, `landing_pages.view_count`; no new table).

**What changed (VP-091, 092, 094, 095, 101, 102).** The collection and dashboard already existed (Task 08 pass); this pass repaired what was wrong and filled what was missing.
- **Repaired: owner visits counted.** `loadPublicPage` only set `isOwner` for a page the viewer could not otherwise see, so the owner of a LIVE page was counted as a visitor. It now sets it whenever the signed-in viewer owns the page; `app/p/[slug]/page.tsx` passes `isOwner` to `PublicPage`, which then starts no tracker, sends no coarse event, no heat; the events route also ignores a signed-in owner (`{ ok: true, ignored: 'owner' }`). The editor preview already used the `preview` handler flag.
- **Repaired: a seek credited milestones.** `puck/components.jsx` credited every milestone whose fraction the playhead was past, so dragging to 80 percent stored 25/50/75. New `enhance/watchProgress.js` (`stepProgress`, `completionCredited`) credits a milestone only when successive readings advance by at most 2.5 seconds across it (a seek, a backward move, a hidden tab or an unknown length restarts without crediting); a finish (`complete`) counts only after `progress_75` was credited (or when the length is unknown). Same rule for HTML5 `timeupdate` and the YouTube / Vimeo / Wistia adapters (their `onTime`).
- **Repaired: reload repeated the coarse events.** `once()` in the player now also keeps the sent kinds in `sessionStorage` key `vp-f-<pageId>`, so a reload or a second player in the same visit does not send `play` / `progress_*` / `complete` again.
- **Repaired: a hidden tab was watching.** `tracker.js` `onTime` closes the open watch stretch and records nothing while `document.visibilityState === 'hidden'`.
- **Repaired: dashboard mixed raw totals into per-visit rates.** With stored events the cards Plays, Play rate, Completed and Completion rate count visits that reached the step (`performanceSummary`); without them the old totals are shown. New card Booking link clicks.
- **Implemented: "Video by player" (VP-092).** `analyticsModel.playerReport` lists HTML5 file / YouTube / Vimeo / Wistia that were used (provider from the component id `embed-<provider>`); a player that was played but never reported its position shows "Unavailable" for milestones, never zero.
- **Implemented: funnel booking step (VP-102).** `FUNNEL_STEPS` step 5 is "Clicked a button or booking link" (`cta_click` or `booking_click`), via an optional `match` on a step.
- **Implemented: personal link activity (VP-101).** `analyticsModel.contactEngagement` / `engagementWords`, rendered in `ContactsTab.tsx` from `fetchPageInteractionsResult(pageId, { days: 90 })`: opened, video played on this link, milestones, button / booking / checkout clicks, form sent. Worded about the LINK ("Link opened (1 visit) · video played on this link"), never "Maria watched". Older totals line is the fallback when the events table is unavailable.

**Event contract (unchanged on the wire; written here for porting).** `POST /api/landing-pages/<id>/events`
- single (coarse, totals in `landing_page_events`): `{ kind, contactId }`, `kind` in `view play progress_25 progress_50 progress_75 complete cta_click like`; `lead` is refused (400).
- batch (per visit, `landing_page_interactions` via RPC `record_page_interaction`, up to 20): `{ session, contactId, events: [{ kind, eventId, ago, device, source, variant, componentId, clipId, experimentId, revision, value, from, to, provider }] }`; `eventId` makes a resend idempotent. Browser kinds: `view play progress_25 progress_50 progress_75 complete cta_click like watch seek cue_shown cue_click form_start scroll_25 scroll_50 scroll_75 scroll_100 booking_click ab_exposure`. `watch` needs `to > from` (seconds). Embedded video: `componentId = embed-youtube | embed-vimeo | embed-wistia` on `play / progress_* / complete / watch / seek`. Purchase click = `cta_click` with `componentId` `purchase-<n>`; booking click = `booking_click` with `booking-<n>`; button = `cta_click` `button-<n>` (position, never text).
- server only: `lead` (written by `/lead` after the lead row is stored, needs the visit `session`), `booking_confirmed`, `purchase_confirmed` (integration). Rejected from browsers.
- A lead counts only after the server stored it; a refused or lost submission is never counted.

**Files to port to remix-new-editor:** `src/lib/landingPages/enhance/watchProgress.js` (new), `enhance/analyticsModel.js` (`FUNNEL_STEPS` match, `playerReport`, `contactEngagement`, `engagementWords`), `puck/components.jsx` (the `once`/`sessKey`, `progress`, `stepProgress`, `completionCredited`, `onSeeking` edits), `tracker.js` (hidden-tab line in `onTime`), `server/publicAccess.js` (`isOwner` on a live page), `app/p/[slug]/page.tsx` + `PublicPage.tsx` (the `isOwner` prop), the events route owner check, `AnalyticsTab.tsx`, `InsightsPanel.tsx` (Video by player), `ContactsTab.tsx`, the tests `t07Analytics.test.js` and the `beforeEach(sessionStorage.clear)` / ramp edits in `videoSlot.test.jsx`, `embeddedVideos.test.jsx`, `InteractionsInsightsLeads.test.tsx`, `savedProfile.test.jsx` (`isOwner` prop), and `scripts/e2e-video-pages/features-t07-analytics.cjs` (+ the `t08` complete path now plays through).

**Provider limits (honest).** HTML5 exposes play / timeupdate / ended with duration. YouTube (IFrame API states + `getCurrentTime`), Vimeo (player messages) and Wistia (embed API `timechange`/`end`) are driven by their adapters; none of the three was exercised against the real provider here (only fakes), so provider milestones are unverified in production. If a provider never reports time the dashboard says Unavailable.

**Not covered here.** The signed-in owner suppression has vitest coverage (`serverPublish.test.js`, `interactionRoutes.test.ts`) but no browser spec: the harness runs with Clerk signed out. Real Postgres / RLS / Clerk are not exercised.
## Design layout audit
Spec `scripts/e2e-video-pages/features-designs-layout.cjs` (`SPECS=designs-layout bash scripts/e2e-video-pages/run.sh`); results `docs/video-pages/browser-results/designs-layout.json` (after) and `designs-layout.before.json` (before the CSS below). Every design (77) as a published page at 390 and 1280 px in Chromium, seeded with a video, two hero buttons, the lead form with Send, Products and Services cards and a booking button bar. Checks: (a) sideways scroll, (b) clipped controls, (c) a control covered (`elementFromPoint` at its centre and edges, click-through decorative layers made hit-testable) or sitting on text / another control, (d) buttons and inputs under 36 px, (e) video player fit. Stand-ins (in-memory Supabase, signed-out Clerk, generated clip); not production.

**Result:** before 32 of 77 designs pass (45 fail tap targets, 3 fail covering; 0 overflow, 0 clipped, 0 video); after 77 of 77 pass. Nothing left unfixable. Not covered by the audit: real phone hardware (390 px is Chromium with touch emulation) and the editor UI.

### Exact CSS changes (OpenHiggsBolt paths; in remix-new-editor apply to the matching design css, shown per design)
1. **Every design, tap-target floor** (45 designs failed: 30 `pc-*` designs had the plain-link second hero button at 23-29 px because of `min-height: 0`; the rest had 28-35 px text boxes and buttons). Append to the shared page stylesheet (`puck-pages.css`, before the reduced-motion block), `!important` is needed to beat the per-design compact heights:
   ```css
   .pk-page :is(input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"]):not([type="range"]), select, textarea, .pk-btn) { min-height: 36px !important; }
   .pk-ctabar-social { align-items: center; justify-content: center; min-width: 36px; min-height: 36px; }
   ```
   Affected designs (before): all `puck-pc-*` second hero buttons (plumbing, pest, landscape, cleaning, vet, vision, insurance, preschool, moving, solar, roofing, hvac, detailing, realestate, gym, septic-long/short, radon-long/short, crawl-long/short, tub-long/short, pool-long/short, drone-short, grooming-short, crawl-beforeafter, septic-elite, bees-short), `puck-neon` (secondary 35 px), and the lead-form boxes of leadiq, reach, persona, mono, local, enterprise, spark and others; `puck-pa-local` social icons were 22 px.
2. **`01-leadiq.css` (Neon lead-gen, 1280 px): hero buttons covered the Send button.** The form card only reserves 80 px under the form for ONE hero button. Inside the existing `@media (min-width: 1100px)` block that ends with `.pk-d-leadiq .pk-actions { grid-row: 4; ... }` add:
   ```css
   .pk-d-leadiq .pk-hero:has(.pk-actions .pk-btn:nth-child(2)) .pk-hero-form .pk-form { padding-bottom: 144px; }
   .pk-d-leadiq .pk-hero:has(.pk-actions .pk-btn:nth-child(3)) .pk-hero-form .pk-form { padding-bottom: 196px; }
   ```
   (This is the same defect remix fixed in its own `01-leadiq.css`; keep whichever fix remix already has and just confirm Send is not covered with two buttons.)
3. **`03-reach.css` (Reach):**
   - the lead-magnet card's email box shrank to 26 px behind its button at 1280 px: replace `.pk-d-reach .pk-card--magnet .pk-mini { flex-wrap: nowrap; }` with `flex-wrap: wrap;` and add `.pk-d-reach .pk-card--magnet .pk-mini-field { flex: 1 1 130px; min-width: 130px; }`;
   - testimonial arrows `.rc-q-arrow` 22 px to `width: 36px; height: 36px;` and `.rc-q-arrow svg` 10 px to 12 px;
   - with two or more hero buttons the curved white edge cut the last button's border: append `@media (min-width: 1100px) { .pk-d-reach .pk-hero:has(.pk-actions .pk-btn:nth-child(2)) { padding-bottom: 40px; } }`.
4. **`08-local.css` (Local, 1100-1499 px):** the one-line sign-up title ran under the name box. Remove `.pk-d-local .lc-news-text b { white-space: nowrap; }` from the `@media (min-width: 1100px)` block and add `@media (min-width: 1500px) { .pk-d-local .lc-news-text b { white-space: nowrap; } }`.

Seeding note: `persona` and `realtor` have their own hero components with one button (`PersonaHero.buttonLabel`, `RealtorHero`), so only one hero button was seeded there (recorded as `seedMissing`, not a failure).

Tests: `src/lib/landingPages/__tests__/tapTargets.test.js` gains a guard for the floor rule. Files to port: the CSS above, `scripts/e2e-video-pages/features-designs-layout.cjs` (reads `PUCK_TEMPLATES` and `defaultConfig`, so it works in any repo with the same design registry).
## Task 07 security and schema

Full detail: `docs/video-pages/SCHEMA_CONTRACT.md`.

- **Fixed (OHB):** public heat samples (`server/leadsHeat.js recordHeat`) now accept only pages open to visitors (published, inside the schedule, not private) and drop a contact id that is not that page's. Test: `leadsHeatServer.test.js`, `securityIsolation.test.ts`.
- **Proved (OHB, stand-ins labelled):** owner B cannot read or change anything of owner A through any landing-page route; signed-out callers get 401; unpublished, unknown, revoked, guessed and other-page links expose nothing; ingestion refuses malformed, oversized, forged and closed-page input and is rate limited. `securityIsolation.test.ts`, `businessProfilesIsolation.test.ts`, `scripts/e2e-video-pages/features-t07-security.cjs`.
- **Schema:** production already has everything the OHB code needs; no migration is required to run it. Open deployment items (forged `lead` events through the anon `record_page_event`, per-instance rate limits, retention job, anon grants) are listed in SCHEMA_CONTRACT section 3.
- **Port notes for remix-new-editor:**
  1. Copy `docs/video-pages/remix-port/20261228000000_landing_page_interactions.sql` into `supabase/migrations/` (no-op on production, creates the table on a fresh database).
  2. Apply the same public-writer rule to any heat endpoint remix adds: live page only, contact id must belong to the page (remix's `recordInteractions` already does both).
  3. Events are compatible (same RPC, kinds and payload). Leads are not: remix writes `video_leads`, OHB writes `landing_page_leads` plus a server `lead` interaction row. A shared dashboard needs remix's `lead-capture` to also store a `lead` interaction (server side, after the lead is stored) before lead conversion can be compared across the two.
  4. `listInteractions` order differs (remix descending, OHB ascending): sort by `ts` in consumers.
  5. Use the production `rate_limit_check` function in OHB's event, heat and lead routes (remix already does).

## Task 07 bulk
Branch `claude/sleepy-carson-v83qg0` (not pushed by this pass). Stand-ins are not production; no migration; analytics code untouched.

- **Reused (already working):** campaign batches with Cancel / Resume / Retry and concurrency of 5 (VP-122), saved-profile to variant mapping, per-prospect approval, manual-edit preservation, sender CTA/booking untouched, Turn link off/on (revoke), CSV importer into the panel, Copy link and Preview.
- **Implemented:** `screenProspects` (duplicates by website/name/existing contact, invalid rows, Ready vs Needs information with what is missing, "left out" list), `bulkCounts` line (selected / ready / completed / need attention / failed), Copy all links, Export links CSV as name, business, link, status (no e-mail; replaces the old e-mail-bearing export on the Contacts tab), New link (regenerate: `regenerateContactLink` + `/regenerate` route + `api.js`).
- **Files to port to remix-new-editor:** `src/lib/landingPages/enhance/campaign.js` (the new functions at the end), `src/apps/video-pages/CampaignPanel.tsx` and `ContactsTab.tsx` (screened candidates, counts line, copy all, status CSV, New link), `src/lib/landingPages/server/contactVariantAdmin.js` (`regenerateContactLink`), `app/api/landing-pages/[id]/contacts/[contactId]/regenerate/route.ts`, `api.js` (`regenerateContactLink`), tests `enhanceBulkSelection.test.js` and the regenerate case in `serverContactVariant.test.js`, spec `features-t07-bulk.cjs` (+ `run.sh`, README).
- **Required migrations:** none. **Deployment dependency:** none new.

## Task 07 fixes
Branch `claude/sleepy-carson-v83qg0` (not pushed by this pass). Closes the open items of "Task 07 security and schema". Stand-ins are not production; nothing was applied to any database.

- **Shared rate limits (OHB code, done):** the public `events`, `heat`, `lead`, `response` (recorded reply) and `arm` routes now call the production function `rate_limit_check(p_scope, p_key, p_limit, p_window_seconds)` through the existing server client (`limitedShared` / `limitedSharedByAddress` in `src/lib/landingPages/server/http.ts`). Scopes are `ohb-<name>`, keys are a 32-character SHA-256 prefix of the client address (or the page id for the per-page ceiling), limits and windows are exactly the old ones (events 60/min batch, 90/min single, 1200/min per page, heat 40/min, lead 12 per 10 min, reply 4 per 10 min, arm 60/min). If the function errors, times out (1.5 s), is missing or answers without `allowed`, the old in-memory limiter decides (fail open to the per-instance limit). Tests: `sharedRateLimit.test.ts` (limited -> 429, RPC error / throw / odd answer / timeout -> fallback, normal -> pass, call signature, hashed key, route numbers).
- **No browser `lead` event (OHB code, done):** the only OHB code that names the anon `record_page_event` is the studio sub-app helper `apps/video-outreach/src/lib/landingPages/client.js`; it no longer lists `lead` (it has no caller). Lead events are written only by the server (`landing_page_record_event`, service role, after the lead is stored). Test: `noAnonLeadEvent.test.ts`.
- **Canonical hardening SQL (prepared, NOT APPLIED, needs owner approval; shared project, apply once):** `docs/video-pages/pending-migrations/20261228010000_landing_page_hardening.sql` + `README.md`. Anon `record_page_event` drops `lead`; the four record functions honour private visibility; anon revoked on `page_stats` / `page_events_by_contact`; anon grants on `landing_pages` (SELECT only) and `landing_page_contacts` (none) tightened; retention job note. **Finding for remix:** its `src/pages/VideoPage.jsx` calls `track('lead')` after a successful submit, i.e. remix DOES use the anon `lead` event; the SQL keeps remix's lead counters alive with a server-side trigger on `video_leads` (landing-page rows only). Remix may delete its browser `track('lead')`.
- **Port to remix-new-editor:** copy the SQL file into `supabase/migrations/` once applied; nothing else is required in remix code. The `rate_limit_check` scopes used here are `ohb-*`, separate from remix's `page-events*` counters.
- **Browser run (stand-in, one clean pass after the merge):** `features-t07-security.cjs` (68 steps, includes the 429 event flood through the fallback because the stand-in has no `rate_limit_check`), `features-t07-bulk.cjs` (A1-A7, B1-B8) and `features-t07-analytics.cjs` all passed; the combined Contacts tab shows both the per-link activity line and "New link". Required migrations: none for the code; the SQL above is optional hardening.

## Task 08 Scrapling

Full detail: `docs/video-pages/SCRAPLING_CONTRACT.md`. Nothing was deployed, run or called against Beam or the worker.

- **Deployed versus source:** the repository worker is `2026.12.28` (last commit `fa47308c`) and is byte-identical in both repositories. Which build is live is **not known**: `config/beam-services.json` has the service as `UNKNOWN`, the Beam API read was refused (401, no credential injected in this session), and the worker's own `/health` was not called. Repo docs say the live worker is an older build, so the videos, offers, contacts, locations and testimonial-detail facts are probably absent in production until the owner redeploys (`beam deploy services/scrapling-worker/beam_app.py:pod --name smartvideo-personalization-discovery`, not run).
- **Both parsers accept old and new shapes:** new vitest cases cover the old shape, the new shape, partial, null and garbage fields, 500-row arrays, hostile addresses (`javascript:`, `data:`, `http:` and private hosts, credentials in the address) and offer expiry.
- **OHB fixes:** `httpsUrl` now rejects credentials in the address and loopback, private, link-local and internal hosts; `businessContentFromBeamProfile` no longer throws on non-array `products` / `services` or a non-object `social_profiles`; social and CTA links filled into the client form are https only.
- **Remix:** same defects, listed with file, function, input and fix in `SCRAPLING_CONTRACT.md` section 5 (R1 to R4) for the remix port. Not edited here.
- **No periodic worker traffic:** no scheduled function, keep-alive or polling loop touches the worker in either repository; the only polling is user-started and bounded.
- **Owner needs to:** check `/health` of the live worker, redeploy if it is older than `2026.12.28`, confirm the pod secret `BEAM_DISCOVERY_SECRET` matches Netlify.

## Task 08 release readiness

`main` is merged into the branch (clean). Merge fallout repaired: the new `licenses` and `vendor` top-level routes are reserved as link names (code + unapplied migration `20261228020000_reserve_licenses_vendor_slugs.sql`, tests updated). The exact merge, migration, redeploy and Beam steps, and the stage-by-stage status, are in `docs/video-pages/RELEASE_CHECKLIST.md`.

## Task 08 gaps

**Autoplayed muted video no longer counts as a play.** Rule: loading is not a play; a `play` (once per visit, sessionStorage dedupe, Do Not Track gate, hidden-tab rule and editor-preview silence all unchanged) is recorded only after the visitor interacted with the player. Milestones (25/50/75) and completion count only after that first interaction, still by the walked-playback rule (the playhead position keeps being followed before it, but nothing is credited). A video without autoplay behaves as before because the visitor's click always precedes its play.

Files and functions to port to remix:
- `src/lib/landingPages/enhance/playGate.js` (new): `createPlayGate()` with `play(fn)` (hold or release), `touch()`, `stop()`, `touched`.
- `src/lib/landingPages/puck/components.jsx`, `VideoPlayer`: `gate`, `root`, `engaged`, `startPlay`, `touch` and the document listeners effect (pointerdown, keydown, touchstart inside the player; fullscreenchange; window blur with an IFRAME active inside the player); `touch()` also called from `play`, `seek`, `replay`; `<video>` gets `data-vp-gate` (`wait` until touched, then `open`), `onVolumeChange` (unmuted counts), `onPause`; `onPlay` uses `startPlay`; `onTimeUpdate`, `onEnded` and the embed `onTime`/`onEnded`/`onPause` credit milestones and `complete` only when `gate.current.touched`; `embedEvents.onGesture`.
- `src/lib/landingPages/puck/embedPlayer.jsx`, `EmbedFrame.press`: calls `events.onGesture` (the facade press is the gesture). Embeds: the provider cannot tell whether a start was user-initiated, so a play counts only after a gesture on the embed container (facade press, or focus moving into the provider frame). No provider volume events are used.
- `src/lib/landingPages/tracker.js`, `createTracker`: `waiting(v)`; `onPlaying`, `onTime`, `onSeeking` ignore a `<video data-vp-gate="wait">` so no `watch` or `seek` rows are stored for an un-engaged autoplay.
- Tests: `src/lib/landingPages/__tests__/playGate.test.jsx` (new); `videoSlot.test.jsx` helpers now dispatch a `pointerdown` before the `play` event (the visitor's press); `scripts/e2e-video-pages/features-t07-analytics.cjs` only ADDS two autoplay checks and presses the player with a real mouse click in `start`.
- Docs: `docs/features/landing/video-pages-analytics.md` (Task 07 rules paragraph).
