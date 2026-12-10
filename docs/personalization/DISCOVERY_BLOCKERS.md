# Discovery: what is blocked, and why

Written from what was actually run or read in this repository. Where something was not run, it says so.

| Item | What happens | Cause | Status |
|---|---|---|---|
| Repo type-check, lint, build | Cannot run in the cloud sandbox | `npm install` fails: the `packages/Open-Poe-AI` submodule is not present | The Netlify deploy preview is the first real type-check. |
| Modal and provider tests | `DemoPersonalizeProvider` and `PersonalizationModal` tests cannot load in a standalone harness | They import `next/navigation`, studio packages and Remotion type packages that are not installed (error: `zColor is not a function`) | Panels and pure modules are tested standalone; the Advanced-mode mount is only syntax-checked. |
| Live Beam run | Not run | Deployment is not confirmed from the sandbox. A status call to `api.beam.cloud/v2/deployment/` answered 401 (the proxy credential is not applied to that path); the Supabase `service_endpoints` table lists no discovery worker | Needs the deployed worker URL and secret confirmed, then a live run. |
| Supabase tables | Four migrations not applied | The project's `service_endpoints` shows other workers only; none of `scrapling_crawl_checkpoints`, `personalization_business_profiles`, `personalization_bulk_campaigns`, `scrapling_adaptive_elements` exist | Needs approval to apply. |
| Fonts | Discovered fonts are shown, with the closest bundled font named, but not applied | The editor renders only its bundled fonts so preview and export match | By design; see `fontRecommend.ts`. |
| Spoken lines | Business details can become a spoken line, but nothing is generated | Speech needs a local model download and the person's click | By design; consent is kept. |
| Paid scraping | Never runs | No caller opts in (`allowPaidFallback` defaults to false) | Free-only. |
| Two worker tests | Fail in the sandbox | `test_security.py` needs real DNS, which the sandbox blocks; they failed before any of this work | Environmental. |
| Merging a new run into a saved profile | Not done automatically | `mergeProfiles` exists and is tested, but silently carrying old facts forward would keep products a site has since removed | Left unwired on purpose. |

Nothing above is a reason a feature cannot work. Each is either an environment limit of the sandbox or a deliberate rule.
