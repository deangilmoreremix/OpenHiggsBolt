# Discovery: what is blocked, and why

Written from what was actually run or read in this repository. Where something was not run, it says so.

| Item | What happens | Cause | Status |
|---|---|---|---|
| Repo type-check, lint, build | OpenHiggsBolt: `npx tsc --noEmit -p .` and `npx next build` both run here and exit 0 (last run on the footage-placement commit). remix-new-editor: eslint, `npm run build` and `npm run check:docs` run here and pass | Earlier sessions could not install OpenHiggsBolt (the `packages/Open-Poe-AI` submodule was missing); the installed tree in this sandbox now builds | Netlify's deploy preview is still the build that counts for production. |
| Modal and provider tests | `DemoPersonalizeProvider` and `PersonalizationModal` tests cannot load in a standalone harness | They import `next/navigation`, studio packages and Remotion type packages that are not installed (error: `zColor is not a function`) | Panels and pure modules are tested standalone; the Advanced-mode mount is only syntax-checked. |
| Live Beam run | Not run against this code | A worker is deployed and answers `/health`, but it is the older build from `main`: no `/usage`, no FAQ, event or rating fields, no concurrency limit | The owner redeploys from remix-new-editor (`docs/scrapling-worker/DEPLOY.md`), then the real-site and campaign checks run. |
| Supabase tables | Applied | All six migrations (crawl checkpoints, business profiles, bulk campaigns, adaptive elements, bulk approvals, advisory locks) are on the production project | Nothing calls the new functions in production until this branch is merged and deployed. |
| Fonts | Applied from the plan's Brand fonts row | The matched font is one the editor already embeds, so preview and export match; the website's own font files are never used | Weight and style follow the site where the embedded font has them (`fontFaces.ts`). |
| Spoken lines | Business details can become a spoken line, but nothing is generated | Speech needs a local model download and the person's click | By design; consent is kept. |
| Paid scraping | Never runs | No caller opts in (`allowPaidFallback` defaults to false) | Free-only. |
| Two worker tests | Fail in the sandbox | `test_security.py` needs real DNS, which the sandbox blocks; they failed before any of this work | Environmental. |
| Merging a new run into a saved profile | Not done automatically | `mergeProfiles` exists and is tested, but silently carrying old facts forward would keep products a site has since removed | Left unwired on purpose. |

Nothing above is a reason a feature cannot work. Each is either an environment limit of the sandbox or a deliberate rule.
