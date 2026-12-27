# VO-05 integration audit: Scrapling discovery into the Personalization Modal, Video Outreach and Video Pages

Branch `feat/vo-05-integration` (from `main` 30164c526). Written 2026-12-27. The Python worker is changed on a separate branch (`feat/vo-05-worker`) and is **not** touched here.

**Evidence levels used below.** `unit` = pure logic tests. `component` = the real screen in jsdom. `browser (stand-in)` = the built studio in real Chromium against a stand-in research service whose answer is **a fixture written from `services/scrapling-worker/schemas.py`, not output of the deployed worker** (`scripts/e2e-outreach/vo05.cjs`, `docs/outreach/browser-results/vo05.json`). `contract` = fixture shaped like the worker contract. **Nothing in this file is production verified.** No live Beam, Supabase, smartvid.app or go.smartvid.app run was made.

Status words: **done** (exists and connected), **partial**, **missing**, **not connected** (exists but not reachable from this flow). The last column says what this branch did.

## 1. Personalization Modal (`src/shared/personalization`)

| Capability | Where | Status before | Evidence | This branch |
|---|---|---|---|---|
| Submit a URL, Quick / Deep / Complete | `DiscoveryDepthControl.tsx`, `DemoPersonalizeProvider.tsx` (`/discover-assets`, polls `/status`) | done | unit, component (`sharedDiscovery`, `businessAutoLoad`) | none needed |
| Choose content kinds (the twelve categories) | `discoveryContent.ts`, `contentSelectionBody` | done | unit | mirrored for Outreach (below) |
| Progress, cancel | `DemoPersonalizeProvider.tsx` -> `/status`, `/cancel` | done | unit (`discover-assets-cancel`, `discoveryStatusResume`) | none |
| Resume after the worker restarted | `/status` route resubmits a lost job (max 2), resumes from a checkpoint | done | unit | none |
| Review extracted info | `BusinessProfilePanel.tsx`, `BusinessOverview.tsx` (every row carries its source) | done | component | none |
| Review images, approve / reject | `DiscoveredAssetGrid.tsx`, `restoreDiscoveredAsset`, opt-outs | done | component (`DiscoveredAssets`) | none |
| Rediscover without losing approvals | `mergeDiscoveredAssets` carries client decisions over | done | unit | none |
| Select a product or service | `BusinessProfilePanel` `pick`, `usePlanSelection` -> `personalizationPlan` (`productService`, `offer`) | done | component | none |
| Save an approved profile, reopen saved profiles | `profileBridge/savedProfileStore.ts`, `profileServerSync.ts`, `businessProfilesApi.ts` | done | unit (`profileBridge/__tests__`) | none |
| Does not duplicate the modal | one `PersonalizationModal`, reused by Outreach through the host bridge | done | n/a | none added |

The modal side was audited from code and its existing tests, not re-run in a browser in this task.

## 2. Video Outreach (`apps/video-outreach`)

| Capability | Status before | Evidence | This branch |
|---|---|---|---|
| Same discovery route as the modal | done (`research/client.js`) | unit | **fixed**: polled `GET ?jobId=`, which asks the worker even for a finished job; now polls `/status` like the modal and Pages |
| Quick / Deep / Complete, cancel, resume after reload, retry failed, one crawl per business, stored results with a freshness rule | done | unit, component, browser (stand-in, earlier specs) | none |
| A stop read as a stop | **bug**: a job closed by Stop is saved as `error` + `CANCELLED` and showed as "failed" | none | **fixed** in `client.js` (`cancelled`) |
| Everything the worker publishes reaches the profile | **partial (lossy adapter)**: `normalizeBeam` dropped item pages, buy and booking links, price parts, extra pictures, offer links / dates / discount, people, calls to action, headlines, extra contact points, video titles, review platform | none | **done** (`profile.js`), contract tests |
| Look again at chosen kinds only | **missing** (`start` sent `categories` only; no UI; a refresh re-read everything and merged by union) | none | **done**: `categories.js`, runner, card control |
| Approve / reject facts and pictures, review board, revision-aware approvals, sync | done | unit, browser (stand-in) | none |
| Selected product / service drives names, prices, descriptions, booking and purchase links | **partial**: only a product or service **name** was a variable (`{{product}}`, `{{service}}`) | none | **done**: `selectedItem.js`, six new tokens |
| Greeting / script / teleprompter / Kokoro / local writer use only approved facts | done (`researchValues` is the single gate; `contactValues` and `facts.js` read it) | unit | new tokens pass through the same gate, with their source page |
| Campaign prospect records carry the variables | done (`contactProfile` -> `tokenVariables`) | unit | new tokens ride the same path |
| Logo, brand colour, imagery | done (user-chosen logo, colour override, picture slots) | unit, browser (stand-in) | none |
| Headlines, calls to action, testimonials with permission | headlines and `testimonial` token done; worker `ctas` / `headlines` were **not read** | unit | read and shown (not spoken automatically) |
| Local writer / Kokoro unchanged | done | unit | new facts appear in the writer's fact list only after the item is chosen |

## 3. Video Pages / Puck (`src/apps/video-pages`, `src/lib/landingPages`)

| Capability | Status | Evidence | Note |
|---|---|---|---|
| Discovery panel, depth, categories, progress, cancel | done (`useBusinessDiscovery.ts`, `discoveryModes.js`) | component | none |
| Branding, logo roles and slots, colours | done (`logos.js`, `brand.js`) | unit | none |
| Headlines and CTAs | done (`pageHeadlines.js`; unapproved never used) | unit | none |
| Products, services, images, featured item | done (`catalogItems.js`, `featuredItem.js` `applyFeatured`, `SectionsPanels.tsx`) | unit, component | the existing "which product or service this page promotes" choice |
| Testimonials (permission, third-party platform), offers (windows), locations, videos, contact, FAQs, lead forms | done (`testimonials.js`, `offerWindow.js`, `locations.js`, `profileVideos.js`, `contactSections.js`, `extraSections.js`) | unit | none |
| Booking and purchase links | done; a prospect's own links never replace the sender's (`variants.js`, `SENDER_OWNED_KEY`) | unit | rule kept |
| Outreach -> Pages handoff of the chosen item | **partial**: the variant carried names only | unit | **done**: name + page description only |

## 4. Defects found and fixed

1. `GET /api/personalization/discover-assets?jobId=` called the worker for every read, including finished jobs. The worker scales to zero, so each re-read could wake it. Fixed in the app route and in the Netlify mirror; `tests/discover-assets-no-wake.vitest.test.ts` fails without the fix (3 of 4 tests fail on the old route).
2. Outreach showed a stopped job as failed (see above).
3. The Outreach adapter discarded most of what the worker publishes (see above).
4. During the browser run: the new "kinds" list collapsed on every tick (the card is redrawn per change), and a stray line comment hid its label. Both fixed and covered by a test.

## 5. Rules kept

- Unapproved items are never used: item details exist only after the user chooses the item; before that the six tokens are left out with the reason.
- Extracted vs inferred stays visible: every fact has `sourceUrl`, `method`, `discoveredAt`; inferred labels carry `inferred: true`; third-party reviews carry `thirdParty`; `permission` stays `unknown` until the user ticks it.
- A price is only spoken if the page published it, it is under a day old, or the user typed it. A rescan that changes a chosen item's detail is shown as a change and applied only when the user chooses the item again.
- The prospect's buy and booking links are text for scripts only; they never become the sender's call-to-action or page button.
- Nothing sends, publishes or generates. No new library, table, migration, deployment, pricing or entitlement change.

## 6. Contract notes for the worker branch

The Outreach adapter reads these fields from `business_profile`: `products[].{item_url,purchase_url,image_urls,amount,currency,availability,category}`, `services[].{item_url,booking_url,...}`, `offers[].{discount,description,availability,url,valid_from,valid_until,conditions}`, `testimonials[].{platform,published_by,rating,about}`, `people`, `team_members`, `ctas`, `headlines`, `contact_points`, `video_items`. All are optional; an older worker that sends none still validates. No worker change is needed. If the worker branch renames or nests any of these, `profile.js normalizeBeam` and `tests/outreach/research/vo05.fixtures.ts` must follow.

## 7. Not done, and why

- No production verification of anything: no live worker, Supabase or site run; scale-to-zero is not measured here (only that the app no longer asks a worker about a finished job).
- Video Pages editor was not re-run in a browser; its handoff is checked at the Outreach side (the request the stand-in host receives).
- The modal flows were audited from code and existing tests only.
- Firefox and Safari were not run.
