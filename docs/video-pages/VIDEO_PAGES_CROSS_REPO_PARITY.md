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
