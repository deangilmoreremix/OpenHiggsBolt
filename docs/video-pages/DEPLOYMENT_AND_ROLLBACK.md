# Deploying and rolling back the Video Pages branch (OpenHiggsBolt)

Branch `ccr-1c391769-xzdge2`, tip `36d0fbc44`, base `origin/main` `0596b2eaa` (see `REMIX_NEW_EDITOR_PORT_GUIDE.md` for the full inventory). Nothing here has been deployed by this work; the three database migrations are the only part already live (section 2).

## 1. Which branch deploys? (what is true for THIS repo)

The rule "open pull requests against `develop`, production builds from `develop`" is in the **remix-new-editor** `CLAUDE.md`. It does **not** apply to OpenHiggsBolt. What this repo's own files say:

- `AGENTS.md` ("Updating a Branch From `main`") and the history (`Merge pull request #333`, `#329`, ...) show pull requests land on **`main`**. There is no `develop` branch on `origin` (there is `origin/development`, which no document here refers to).
- `RELEASE_PROCEDURE.md` governs production for site `marvelous-strudel-a6dc23` (`https://go.smartvid.app`): build, **deploy preview**, smoke tests against the preview, **explicit human approval**, then `netlify deploy --build --prod`. It forbids `netlify deploy --prod` without `--build` and forbids GitHub Actions for deploys. `AGENTS.md` names `smartvid.app` and `go.smartvid.app` as the production sites.
- `CONTRIBUTING.md`: there is no CI; run the checks yourself and say in the PR which commands ran.

What I could **not** verify from the repository: which branch each Netlify site is configured to build for production, and whether a merge to `main` auto-deploys. Check Netlify's site settings before merging. Until then, treat a merge to `main` as possibly reaching production.

Process to follow:

1. Run the pre-deploy checklist (section 3).
2. Open a pull request into `main` from `ccr-1c391769-xzdge2`. Do not use `-s ours` or `-X ours` when updating from `main`; run `node scripts/check-branch-scope.mjs` (it reported "OK: 0 files changed that the branch never touched (limit 20)" at the tip; re-run after any further merge).
3. Use the Netlify deploy preview for the PR, run the smoke tests and the checklist in `REMIX_NEW_EDITOR_PORT_GUIDE.md` section 12 against it.
4. A person authorises production (`RELEASE_PROCEDURE.md` step E). Do not promote without that.
5. After release, verify on production with a signed-in QA account (`AGENTS.md`, "Testing Signed In on Production"). Production behaviour is **unverified** until this is done.

## 2. Order: migrations first, then code

The three migrations are **already applied to the production Supabase project of OpenHiggsBolt**: `landing_page_publish`, `landing_page_drafts`, `landing_page_interactions`, plus the later constraint-only change `landing_page_slug_reserved_add_signed_out_email_warmup` (adds `signed-out` and `email-warmup` to the reserved link names; in the repository it is the final text of `20261210000000_landing_page_publish.sql`). They are additive and idempotent and are safe to leave in place even if the code is never merged: the currently deployed app does not read the new columns or tables. This documentation pass did not query the database, so the applied state is as reported by the person who applied them, not re-verified here. Confirm with the dashboard or `supabase migration list` before the release.

If a future change needs the migrations re-applied (for example a fresh environment), run them in file order: publish, drafts, interactions.

## 3. Pre-deploy checklist

- [ ] `git fetch origin main`, `git merge origin/main` (normal merge), conflicts resolved by hand; `node scripts/check-branch-scope.mjs` passes.
- [ ] Reserved link names still match the app's top-level routes: if `main` added a new folder under `app/` or `public/`, add it to `RESERVED_SLUGS` in `src/lib/landingPages/enhance/publishing.js` and to both arrays in `20261210000000_landing_page_publish.sql`, **and re-run the constraint on the production database** (this is what happened with `signed-out` and `email-warmup`). The unit test "reserved words match the real routes" must pass with no `app/harness-e2e*` folders present.
- [ ] `npm run lint` passes.
- [ ] `npm run build` passes.
- [ ] `npx vitest run src/apps/video-pages src/lib/landingPages` passes (last local run: 2,159 of 2,160; the one failure was the reserved-words test tripping over the temporary `app/harness-e2e*` folders of a concurrent e2e run; re-run with none present).
- [ ] `npm run check:video-pages-manifest` passes.
- [ ] Generated docs are current: `FEATURE_MANIFEST.json`, `FEATURE_MATRIX.md`, `COMPLETE_FEATURE_INVENTORY.md` (from `node scripts/video-pages-features.mjs --write`) and `BROWSER_TEST_REPORT.md` (from `node scripts/video-pages-browser-report.mjs`). At the time this page was written they were last generated before the server work landed and still describe the server enforcement as deferred; regenerate them after the matrix source is updated (see `KNOWN_LIMITATIONS.md`).
- [ ] No secrets in the diff; no new environment variables are required (the server work adds none).
- [ ] Netlify: the middleware self-fetch (`frame-policy`) is checked on the **deploy preview**. It uses the request's own origin and has not been tested on any Netlify deploy.
- [ ] A person has approved the production release.

## 4. What is safe and backward compatible

- **Existing pages, links and designs** render unchanged. Page ids still work in `/p/<id>`; a custom link name only adds a second way in.
- **New `config` keys** (`publish`, `imports`, `businessProfile`, `profileRevision`, `qualification`, and the interactive/sales/visibility extras) are optional; older code ignores them (`sanitizeConfig` drops unknown keys, so an old code version that saves a page would drop them: do not edit pages with an old build after enabling the new features and expect the new settings to survive).
- **Public API shape**: the old single-event body of `/events` and the old lead body keep working; the new fields are optional.
- **Out-of-order deploys degrade, they do not fail:** without migration 1 link names stay in config and pages open by id; without migration 2 the editor keeps drafts and versions on the device (`503 DRAFTS_UNAVAILABLE`); without migration 3 detail events are dropped and Insights shows totals, and leads are stored in the old shape.
- **Gates only block publishing.** Saving a draft and unpublishing are never refused by the server. A page that was already published before the release is not re-checked until it is saved with `published: true` or edited while live (a live save re-checks the schedule and expiry link, not the quality gate).
- **Privacy defaults**: events carry a random per-visit id, no IP, user agent or form values; Do Not Track, Global Privacy Control and an opt-out key stop collection.
- **No dependency changes**, no new environment variables, no new workers.

Things that are **not** fully backward compatible:

- The unique link-name index is enforced by the database; a page claiming a name makes it unavailable to everyone else. Rolling back the code does not release claimed names (they stay in `landing_pages.slug`, harmless).
- Per-visit events and lead `submission_id`/`attribution` are only readable by the new code.
- `/p/<id>` now sets a `Content-Security-Policy` `frame-ancestors` for framed loads of pages whose owners saved embed origins. A page previously embeddable anywhere stays so unless the owner restricts it (`embedAnywhere` defaults to true).

## 5. Rollback

Order: application first, database last, and the database only if an object itself causes a problem.

1. **Roll back the deploy.** If a bad release reached production, use `RELEASE_PROCEDURE.md` section 4: in the Netlify dashboard publish the previous deploy ("Roll back this deploy") or `netlify deploy --prod <deploy-id>`, then re-run the smoke tests. Do not force-push or reset branches.
2. **Revert the merge in git** (`git revert -m 1 <merge-commit>` on `main`, through a pull request) so the next deploy does not bring it back. Stored `publish`, `imports`, `businessProfile`, `profileRevision`, `qualification` keys are ignored by older code.
3. **Database (optional).** Leaving migrations in place is safe. To remove them use the SQL in `REMIX_NEW_EDITOR_PORT_GUIDE.md` section 6.2 (each migration's header also carries its rollback), in reverse order: interactions, drafts, publish. Warnings: dropping `landing_page_interactions` or `landing_page_leads.submission_id`/`attribution` discards that data; dropping the drafts tables discards drafts and the saved versions (live pages are unaffected); dropping `landing_pages.slug` releases every claimed link name (pages still open by id and the names stay in `config.publish.slug`).
4. **Reserved-word constraint only:** to undo the `signed-out` / `email-warmup` addition, re-create `landing_pages_slug_not_reserved` without those two words (not recommended: it would let a customer claim a name that shadows a real route).
5. **Feature flags:** none exist. Rolling back means the steps above; there is no switch to turn the new behaviour off in place.

## 6. After the release

- Verify on production with a QA account, not the owner's account: publish with a critical problem (expect `422`), claim and open a link name, a private page signed out, a scheduled page, a draft reload, one lead twice, and Insights showing per-visit numbers. Record the results; until then everything in `BROWSER_TEST_REPORT.md` is stand-in-backend evidence only.
- Decide on a retention job: `select public.prune_landing_page_interactions(400);` from a scheduled service-role job. None exists.
- Remove nothing and delete no data as part of a rollback unless the owner asks.
