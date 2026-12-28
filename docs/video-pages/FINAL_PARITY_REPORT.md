# Video Pages: final parity and release readiness (Task 10)

Written by hand. The per-feature rows live in `IMPLEMENTATION_PROGRESS.md` (generated). Every browser result below ran in real Chromium against **stand-in services** (in-memory Supabase REST, signed-out or fake Clerk, fake discovery worker). **Nothing here is production-verified, deployed or merged.**

## Branches

| Repo | Branch | Head when written |
|---|---|---|
| OpenHiggsBolt (to `main`) | `claude/sleepy-carson-v83qg0` | `6d88c2b8` |
| remix-new-editor (to `develop`) | `claude/sleepy-carson-v83qg0` | `75cb8c935` |

## Essential tasks

| Task | OpenHiggsBolt | remix-new-editor |
|---|---|---|
| 01 shared business discovery | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 02 branding | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 03 website to page | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 04 personalization | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 05 media, products, offers | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 06 editor, save, publish | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 07 lead capture, booking | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 08 analytics | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |
| 09 bulk personalized pages | verified in Chromium (stand-ins) | verified in Chromium (stand-ins) |

## Build and test evidence

- OpenHiggsBolt: `next build` exits 0 (after the `signing.ts` type fix and with the declared packages `leaflet` and `@turf/*` installed in the container). 3351 tests under `src/lib/landingPages` pass; manifest check and feature index are clean.
- remix-new-editor: `npm run lint` (eslint plus `check:docs`) exits 0. The main Vite build passes only with a 12 GB heap; the script's hardcoded 6 GB cap ran out of memory in a 15 GB container. Whether Netlify hits the same cap is not known.

## Not done or not verified

- No signed-in run on go.smartvid.app or smartvid.app; real Clerk, Supabase row security and a live discovery worker were never exercised.
- Migrations unapplied: `20261223100000_landing_contact_tokens_honour_revoked_link.sql` and `20261223110000_landing_pages_private_profile.sql`. The privacy one must wait until OpenHiggsBolt is merged and deployed. Until then the public read of `landing_pages` still exposes the saved business profile.
- remix: legacy `record_page_event` RPC still accepts a browser-sent `lead` (needs a migration); `landing_page_interactions` has no creating migration. Ported since the first report (stand-ins only): per-contact video assignment, Calculator and Proposal blocks, resend dedupe in `lead-capture` (not deployed), save conflict detection, CSV import refresh, phone tap targets. Proposal acknowledgements have no email, so no auto-reply.
- Shared Scrapling worker contract changes are not deployed.
- OpenHiggsBolt: VP-012 two-way sync partial; 8 manifest rows still `partial` (VP-012, 031, 035, 036, 038, 039, 044, 128), each with its exact dependency in the matrix. Close-out pass: VP-071, 081, 082, 083, 090, 114 and 133 moved to implemented.
- Re-run in Chromium against the stand-ins after the last fixes: `features-task04` 60/60, `features-task06` 71/71, `features-task07` 66/66, `features-task08` 69/69, `scenarios-c-mobile` 17/17, `scenarios-i-compat` 23/23, `features-t09-csv` 10/10, `features-closeout` 20/20, `features-publish` 164/164. Stand-ins only; not production verification.
- Batches over 200 were not exercised. A CSV of 5 businesses through the Personal links importer into the bulk panel was (features-t09-csv).

## Status counts

No row is FULLY VERIFIED (nothing is deployed). The manifest counts are in `IMPLEMENTATION_PROGRESS.md`; the original 134 are not all individually verified, and this report does not claim they are.
