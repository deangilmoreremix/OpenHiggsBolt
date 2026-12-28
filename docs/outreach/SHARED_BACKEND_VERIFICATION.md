# Shared discovery backend: what was verified live and what was not

Written 2026-12-13 at branch tip `a72ffd17a` (`ccr-1c391769-xzdge2`). The shared backend is the website reader that Video Pages, Video Outreach and Personalization all call through `POST/GET /api/personalization/discover-assets` (source in this repository: `services/scrapling-worker/`; this is the canonical copy, `remix-new-editor` has no such worker). Internal names are used here on purpose; do not copy them into customer-facing text.

Rule used on this page: if the repository does not hold evidence for a statement, the statement is labelled as reported, not proven.

## 1. Verified live

| What | When | Evidence in this repository | Notes |
|---|---|---|---|
| Worker health endpoint answered HTTP 200 | reported during this work (2026-12-10 / 2026-12-11) | **No saved output in the repo.** The `/health` route exists (`services/scrapling-worker/README.md`). | Reported by the operator session, not re-run for this page. |
| Authentication is enforced | reported during this work | **No saved output in the repo.** The route sends the shared secret; the worker is documented to refuse requests without it. | A request without the secret being refused is the expected behaviour; the transcript is not stored here. |
| Deep read of `example.com` through production (`go.smartvid.app`) and the worker | 2026-12-10 | `docs/video-pages/browser-results/results-discovery-live.json`: request carries a worker-backed depth, production answered 202 and the status poll answered, review screen opened with no error banner (3 s), no page errors | Completed. Only a handful of text fields exist on that page. |
| Deep read of `python.org` through production and the worker | 2026-12-10 | same file: 10 of 10 checks passed; review screen opened (8 s); 10 pictures found, shown as reviewable cards; site title found | `docs/video-pages/KNOWN_LIMITATIONS.md` records 10 pictures from 16 pages. |
| Video Pages "Create from website" reached its review step against the live service | 2026-12-10 | same file (spec `features-discovery-live.cjs`) | Signed out; the landing-pages side used a stand-in database. |

Scope of that evidence: public, simple sites; pictures and page counts. It says nothing about business text fields.

## 2. Secret mismatch history

- The worker and the Netlify project that serves `go.smartvid.app` must hold the **same** `BEAM_DISCOVERY_SECRET`. The repository documents this in `docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md` and `docs/video-pages/KNOWN_LIMITATIONS.md`, and `docs/personalization/IMPLEMENTATION_STATUS.md` (older) lists "live Beam worker (old code; needs redeploy and matching `BEAM_DISCOVERY_SECRET`)" as unverified.
- As reported by the operator session, a mismatch between the two values caused requests to be refused before the 2026-12-10 runs; the live runs above succeeded after the two values matched. **No log of the failure or of the fix is stored in this repository**, and the secret value was never written down (correctly). Treat the history as reported.
- Consequence for anyone redeploying: after any change to either side, re-run a single deep read of a public site (for example the `features-discovery-live` spec) before relying on discovery. A mismatch shows up as a generic "could not read that website" error, not as an authentication message.

## 3. Not verified

| Not verified | Why it matters | State |
|---|---|---|
| `complete_profile` on a real business site | The worker returns a business profile (name, contact, hours, brand, catalog) only for this depth. Video Pages and Outreach now always request it (`useBusinessDiscovery.ts`), and the mapping (`src/lib/landingPages/enhance/workerProfile.js`, `src/shared/profileBridge`) is tested on a fixture shaped like the extractor's output (`src/lib/landingPages/__tests__/fixtures/beamWorkerComplete.json`). It has **not** been seen coming back from the live worker for a real business. | Open. VP-002..005, 007..011, 013 stay partial; VO-P18 is contract evidence only. |
| Deeper scopes and larger page budgets | Quick = 4, deep = 5 pages (the worker crawls up to 5 times that, capped at 100), complete = the worker default. Never run on a large real site. | Open. |
| Whether the deployed worker runs the current code | The structured-fact extractor (`structured_facts.py`) and `business_extractor.py` were changed in this repository. Whether the deployed worker image contains them is not confirmed. | The Outreach opportunities for menu, jobs, FAQ, listings and credentials (VO-O06, O07, O11, O12, O13) are marked `deployment-blocked` for this reason. |
| Cancellation reaching the worker | The client now posts to `/api/personalization/discover-assets/cancel`; unit-tested only. | Not run live. |
| Paid fallback opt-in | `allowPaidFallback === true` plus `FIRECRAWL_API_KEY` is now required (`netlify/functions/_personalizationAssets.js`); unit-tested. | Not exercised live; the paid provider was not called. |
| Scale, accuracy, cost, worker time | No benchmark across business types. | Pending; no figure is claimed. |
| Status-poll timing | The worker keeps jobs in memory and idles after 10 seconds; the app polls every 2 seconds. A backgrounded tab or a slow connection can lose the job ("Job not found"). | Known risk, not measured. |

## 4. Known worker gaps (FAQ for operators)

**Does the worker find FAQs?** Only questions a site publishes in its own structured data (FAQPage markup). A visible FAQ section without that markup is not read as questions. Not proven live.

**Does it find ratings or reviews?** Only an aggregate rating the site itself publishes in structured data (`structured_facts.py` turns it into a "credentials" entry such as "4.8 out of 5 from 120 reviews"). It does not read third-party review sites, and no rating is ever shown as the user's own. Not proven live.

**Does it find events?** No dedicated event extraction exists. The Outreach "event opportunity" (VO-O10) reasons only from page types the scan found, and says "not checked" when coverage cannot rule it out.

**Does it find team members?** Not as people. A page whose address looks like "about", "our story", "who we are" or "team" can feed the about text; staff names and roles are not extracted as a list.

**CAPTCHA false positives.** The crawler stops when it detects a CAPTCHA, an authentication wall or an explicit block (`services/scrapling-worker/README.md`: no proxy rotation, no fingerprint spoofing, no access-control bypass). `is_captcha_or_block` in `security.py` is a text heuristic (its own docstring says so). The detection is rule-based and can stop on a page that merely mentions or embeds a CAPTCHA, or sits behind a bot-protection challenge it handles badly. The product then shows a generic error ("We could not read that website") by design and does not retry around the block. Pictures found before the stop are kept when the worker returns them. The rate of false positives has not been measured, and no workaround exists or is intended.

**What the worker never does:** log in, solve challenges, ignore `robots.txt`, or fetch private or loopback addresses.

## 5. What would change these answers

Promote an item to verified only with a file in the repository that shows it: a saved results JSON from a real-browser run against production or a preview, with the site, date and checks listed. A Video Pages style live spec (`scripts/e2e-video-pages/features-discovery-live.cjs`) is the pattern. An Outreach real-browser harness is being added under `scripts/e2e-outreach/` at the time of writing (uncommitted); until it has saved results, no Outreach row moves out of `implemented-not-runtime-verified`, except the two thumbnail rows backed by the committed stand-in image.
