---
name: Video Outreach - saved profiles, duplicates, approvals and website insights
area: studio
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Prospects step (saved-profile chips, duplicate notice, Review card, Research > Website insights)
code:
  - apps/video-outreach/src/components/outreach/ProspectTable.js
  - apps/video-outreach/src/components/outreach/ReviewPanel.js
  - apps/video-outreach/src/components/outreach/WebsiteInsights.js
  - apps/video-outreach/src/components/outreach/ResearchPanel.js
  - apps/video-outreach/src/lib/outreach/review/approvals.js
  - apps/video-outreach/src/lib/outreach/review/dedupe.js
  - apps/video-outreach/src/lib/outreach/review/merge.js
  - apps/video-outreach/src/lib/outreach/review/researchFacts.js
  - apps/video-outreach/src/lib/outreach/review/savedBusiness.js
  - apps/video-outreach/src/lib/outreach/review/sync.js
  - apps/video-outreach/src/lib/outreach/review/unifiedRemote.js
  - apps/video-outreach/src/lib/outreach/review/approvalContract.js
  - supabase/migrations/20261229090000_unify_outreach_approval_stores.sql
  - apps/video-outreach/src/lib/outreach/research/siteObservations.js
  - apps/video-outreach/src/lib/outreach/research/siteOpportunities.js
  - src/lib/outreach/profileContext.ts
  - scripts/e2e-outreach/prospects.cjs
  - scripts/e2e-outreach/insights.cjs
  - docs/video-outreach/FEATURE_MATRIX.md
---

## What it does
Four things on the Prospects step. (1) A prospect whose website matches a business already saved in Video Pages shows a "saved profile" chip (fresh, stale or device-local), and a Quick research on it is answered without a new site read (VO-P13). (2) When two prospects look like the same business, a duplicate notice offers merge, skip or keep both; nothing is merged automatically (VO-P14). (3) The Review card lists each prospect's facts, pictures, script, thumbnail, message and page; the user approves or takes back each item, an item that is missing must say why, and "approve all" is available (VO-P15). (4) Research > Website insights shows observations from the site and video ideas drawn from them, as drafts the user can copy; nothing is sent (VO-P17, VO-O15).

Business facts follow Research: a business name, product, service or offer the owner approved or typed in Research (or an approved business variable such as a price) also approves that prospect's "Business facts" in the Review card, so the personal page maker, which needs both, no longer stops a prospect whose Research is done. The approval is stamped "Approved in Research" in the approval history. It counts only those business facts: a font, colour, thumbnail picture, tone or slogan is presentation and never approves anything, and a variable that was rejected or taken back does not count. It never approves what research only found, never undoes an item the owner approved, overrode or took back, and a refreshed research profile still asks for a second look. A value the owner decided against an earlier profile (Research stamps `factsRevision` per fact field, for example `{ businessName: 'acme.com@r2' }`, only when that fact is typed or approved; clearing or resetting a fact removes its own stamp and never refreshes another; variables carry their own revision) does not approve a newer profile, not even as the first approval, and every counted fact must carry the current revision itself, so re-confirming one fact after a refresh never vouches for the others; the stamp follows the value that is in effect, so approving a value that a typed value hides leaves that fact's stamp unchanged. An old decision with no stamp, or with the earlier single-value stamp, is not trusted: the owner confirms it in Research or in the Review card. Nothing is approved automatically until the saved reviews have loaded: this device's copy first (a load that finishes after the account or campaign changed writes nothing), then one attempt to sync with the account. Offline, signed out, an error or success settle at once and the approval runs once afterwards. If the pull is still in flight after 5 seconds, the 5 seconds only stop it holding the card back (the owner can act, including approving in the Review card); it is not raced with an automatic approval, because it may bring a revocation from another device. The same pending pull (no second request) is waited for and the approval runs once when it settles, whatever it returns: an account's revoked Business facts stay revoked, and a failure approves as for offline. If the pull never settles, no automatic approval happens. When a sync returns a Business-facts revocation newer than a local automatic approval (note "Approved in Research"), the revocation wins: an automatic approval is never the owner's own edit. After the approval pass the card redraws, and the save/sync runs one at a time; when the owner changes a review while a sync is running, the result of the sync (another device's approvals included) is merged into their newer edits before the synced revision is adopted, so the next push carries both; a prospect the sync first received from the account (not in what the sync was given) is kept, and only one that was in it and has been removed here stays removed. The synced revision is only what the sync reports the account store holds; after an offline or failed sync the earlier one is kept, so another device's copy is merged later instead of overwritten. Rows in the Personal pages card are checked together, with one save and one sync. When facts are not approved, the Personal pages hint says to approve Business facts in the Review card if they were taken back or the profile was refreshed, to research the prospect first (then approve or type the business name) when it has no Research profile yet, and otherwise to approve or type the business name in Research (`review/researchFacts.js`, `ReviewPanel.js`).

## Where in the app
Video Outreach > Prospects step. Needs the `video_outreach` purchase to create anything; others see a read-only sample.

## Depends on
The shared discovery service (`/api/personalization/discover-assets`), saved business profiles from the Video Pages host (`profileContext.ts`, read through `__ovSavedBusinesses` in the harness), and, for account sync of approvals, the one shared approval store (`outreach_research_approvals`, created by `20261211100000_outreach_research_sync.sql`, shared with remix-new-editor). The Review card reads and writes only that store through `review/unifiedRemote.js`; the older pair (`outreach_prospect_reviews`, `outreach_business_profiles` from `20261211090000_outreach_reviews.sql`) is read as a fallback only and is never written. `20261229090000_unify_outreach_approval_stores.sql` copies existing rows across once (not applied).

## Verification status (from docs/video-outreach/FEATURE_MATRIX.md)
- VO-P13, VO-P14, VO-P15, VO-P17: `runtime-verified-standin`. Drawn and run in real Chromium by `scripts/e2e-outreach/prospects.cjs` and `insights.cjs` at 1440x900 and 390x844, against a stand-in host page, stand-in Supabase and a fixed research profile. Results in `docs/outreach/browser-results/prospects.json` and `insights.json`. This is not a real business and not production.
- VO-P16 (approvals synced to the account): `deployment-blocked` until the research-sync migration (`20261211100000_outreach_research_sync.sql`) is applied on the account's database; the Review card says "Not synced yet" until the tables exist.
- VO-P18 (worker business profile mapping, shared with Video Pages): implemented, not runtime-verified (checked against fixtures shaped like the worker's output).
- Insight rows from the worker's structured facts for real estate, restaurant menu, recruitment, FAQ and credibility opportunities (VO-O06, VO-O07, VO-O11..O13) are `deployment-blocked`: the worker must be redeployed with the structured-fact extractor.
- Production-verified items: none.

## How to test
`npx vitest run tests/outreach`. Browser: `bash scripts/e2e-outreach/run.sh` (about 6 minutes). The stand-in demo video is listed in `docs/marketing/demos/README.md`.
