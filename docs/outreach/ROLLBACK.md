# Video Outreach (2026-12-13 phase): rollback

Written at branch tip `a72ffd17a`, branch `ccr-1c391769-xzdge2`.

**Nothing for Outreach has been applied anywhere.** No migration was applied, nothing was deployed, no production service was called. The only thing to undo today is code in the repository (and nothing if the branch has not been merged).

There are no feature flags for this phase. Rollback is a revert and a redeploy. Most of the new features are off until a person presses a button (thumbnail layouts are off unless switched on in the Layouts tab), but the new cards and fields appear for everyone once deployed.

## 1. Canonical commits

| Commit | What |
|---|---|
| `2fe06c4fda51db73b851c20a44227c0320f34d7b` | Website insights, scripts, messages (copy and export only) |
| `9d0781cf03500ac28d102a5e9d57506af40dc30b` | Profiles, duplicate checks, approvals; migration `20261211090000_outreach_reviews.sql` |
| `a0a79494bf26f3fd4df9c05c75b86c70db30fba5` | Per-prospect pages, bulk campaigns, engagement, template matching, Create-from; reserves `video-outreach-app` as a link name |
| `c331e3b145f1a82099ae39379748650ef1bfcf9d` | Thumbnails, face framing, website backgrounds, per-prospect video overlays; stand-in sample |
| `a72ffd17a1ee9970bca09c295b4f033f69623e88` | Personal page per prospect (draft), bulk buttons, page-visit events; migration `20261213000000_outreach_prospect_page_link.sql` |

Related but separate: `08ec62753f4e29d659972bccde632606d7cccc4b` (discovery: worker profile mapping, complete-profile request, paid fallback needs opt-in, cancel reaches the worker, VP-022/025/026 demoted). It is shared with Video Pages. **Do not revert it as part of an Outreach rollback unless you mean to**: reverting it makes the paid page-reading provider run again on the environment key alone, without a per-request opt-in.

## 2. Revert the code

Newest first, as one revert commit:

```
git revert --no-commit a72ffd17a c331e3b14 a0a79494b 9d0781cf0 2fe06c4fd
git status           # expect the Outreach files only; resolve any conflict by hand
npm run lint && npm run build
git commit           # message of your choice
```

The five commits changed 115 files (90 added, 25 modified, `git diff --stat 2fe06c4fd^ HEAD`). The modified shared files that a revert also restores: `apps/video-outreach/src/components/OutreachStudio.js`, `.../ResearchPanel.js`, `.../ThumbnailDesigner.js`, `.../RecorderModal.jsx`, `apps/video-outreach/src/lib/recorder/effects.js`, `.../outreach/draft.js`, `.../outreach/thumbnail.js`, `.../research/profile.js`, `src/apps/video-outreach/VideoOutreachStudio.tsx`, `src/lib/outreach/profileContext.ts`, `src/shared/profileBridge/profileBridge.ts`, `src/apps/video-pages/*` (Create-from, picker, review), `src/lib/landingPages/enhance/{brand,businessProfile,publishing,savedProfile}.js`, `src/lib/landingPages/api.js`, `scripts/video-pages-features.mjs` with the Video Pages matrix, manifest and inventory text, and the two already-applied migrations (see section 4).

A narrower rollback is possible by feature (the matrix lists each item's files), but untested; prefer the full revert.

If the branch is merged and deployed, redeploy after the revert. `package.json` and the lockfile were not changed, so no dependency rollback is needed.

## 3. Migrations

The Outreach migrations were **applied to production on 2026-12-13**. Rolling back the code does not remove them (they are additive and ignored by older code). To remove them, use the SQL below. Each file is additive; the studio keeps working without them (it falls back to this device).

### 3.1 `20261211090000_outreach_reviews.sql`

The rollback is in the file header (copied here so it can be run without opening it). It drops every stored review and business approval; nothing else is affected, and the studio keeps its device copy. Idempotent.

```sql
drop trigger if exists outreach_business_profiles_rev on public.outreach_business_profiles;
drop trigger if exists outreach_prospect_reviews_rev on public.outreach_prospect_reviews;
drop function if exists public.outreach_rev_guard();
drop table if exists public.outreach_prospect_reviews;
drop table if exists public.outreach_business_profiles;
```

### 3.2 `20261213000000_outreach_prospect_page_link.sql`

**This file has no rollback block in its header.** The statements below are derived from what it adds (five columns, one check constraint, one index on `outreach_prospects`); they were written for this page and have not been run. Dropping the columns discards every saved page link (page id, contact id, url, status, time); the prospects themselves are untouched, and the link stays in the browser draft if the studio still holds it.

```sql
drop index if exists public.outreach_prospects_page_idx;
alter table public.outreach_prospects drop constraint if exists outreach_prospects_page_link_check;
alter table public.outreach_prospects drop column if exists page_url;
alter table public.outreach_prospects drop column if exists page_status;
alter table public.outreach_prospects drop column if exists page_updated_at;
alter table public.outreach_prospects drop column if exists page_contact_id;
alter table public.outreach_prospects drop column if exists page_id;
```

Roll back the code first (so the studio stops writing the columns), then the SQL. If the code is rolled back after the columns are dropped, the studio is fail-soft (`isMissingPageColumn`) and keeps working.

## 4. The two edited, already-applied migrations

Commit `a0a79494b` appended `'video-outreach-app'` to the reserved link-name list inside `20261210000000_landing_page_publish.sql` and `20261210130000_landing_page_slug_reserved_studios.sql`. Those files were reported as already applied to production. Editing them changed text only: **it did not change any database**, and a revert changes text only. If production's reserved list needs that name, or needs it removed, that is a new migration (not written). Do not re-run the edited files expecting a change.

## 5. Not part of this rollback

- The shared website reader (`services/scrapling-worker`): not touched by these commits; no redeploy is part of the Outreach rollback. If it was redeployed for the structured facts later, roll that back through its own deploy guide (`docs/BEAM_DEPLOY.md`, `docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md`).
- `remix-new-editor`: not modified by this work. If Outreach was later rebuilt there, roll back there separately (see section 14 of `docs/video-pages/REMIX_NEW_EDITOR_PORT_GUIDE.md`).
- Documentation (`README.md`, `docs/video-outreach/FEATURE_MATRIX.md`, this folder): leave in place after a code rollback, then edit the matrix source so the rows say `not-built` or are removed, and regenerate with `node scripts/video-outreach-matrix.mjs`.

## 6. Check after a rollback

`npm run lint`, `npm run build`, `npx vitest run tests/outreach src/lib/landingPages src/apps/video-pages`, `node scripts/video-outreach-matrix.mjs --check`, `node scripts/video-pages-features.mjs --check`, and `node scripts/check-branch-scope.mjs` (after `git fetch origin main`).
