# Pending migrations (NOT APPLIED)

Files here are **prepared, reviewed and not applied**. They are kept out of `supabase/migrations/` on purpose so no deploy or `supabase db push` can run them by accident. The production database (project `bzxohkrxcwodllketcpz`) is **shared by OpenHiggsBolt and remix-new-editor**, so each file is applied **once**, by the owner, and then copied unchanged into both repositories' migration folders.

| File | What | Status |
|---|---|---|
| `20261228010000_landing_page_hardening.sql` | No anon `lead` events, private pages honoured by the record functions, anon closed on `page_stats` / `page_events_by_contact`, tighter anon grants on `landing_pages` / `landing_page_contacts`, retention note | NOT APPLIED, requires owner approval |

## How to apply (one file)

1. Read the header of the file (what changes, what breaks if a code path was missed) and the section list below.
2. Run verification query 7 first and keep the output (current function bodies), then run the file in the Supabase SQL editor on the production project. It is one transaction and idempotent.
3. Run verification queries 1 to 6 (they are at the bottom of the file). Open **My pages**, a contacts list and **Analytics** as a signed-in owner once.
4. Copy the file to `supabase/migrations/` in OpenHiggsBolt and remix-new-editor (same name), so a fresh database matches.
5. Move the row above to "applied" with the date.

## How to roll back

The exact SQL is in the `ROLLBACK` block at the bottom of the file, one block per section. The record functions are restored from the files named there (or from the definitions saved in step 2). Sections are independent: to back out only the grants, run the two `grant` lines of section 4.

## Code paths verified before writing it (2026-12-28, grep in both repositories)

| Function / table | Anon callers found | Result |
|---|---|---|
| `record_page_event` | remix `client.js recordPageEvent` via `VideoPage.jsx track()`: view, play, progress_*, complete, cta_click, like, form_start, form_submit, ab_*, **and `lead`**; OHB studio sub-app `apps/video-outreach/.../client.js` (no caller; its kind list no longer has `lead`) | `lead` removed for anon; remix's counter kept alive by a server-side trigger on `video_leads` (section 1b) |
| `landing_page_record_event` | OHB server only (service role) | unchanged except private check; still accepts `lead` |
| `record_page_interaction`, `record_page_heat` | remix `client.js` (anon browser), OHB studio sub-app (heat); OHB Next.js app uses the service role | only the private check added; grants unchanged |
| `page_stats`, `page_events_by_contact` | remix `client.js fetchPageStats` / `fetchContactStats`, called only by owner panels with the Clerk client (`LandingPagesStudio`, `leadsPanel`, `heatPanel`, `contactsPanel`); OHB none | anon revoked, authenticated kept |
| `landing_pages` anon SELECT | remix `fetchPublicPage`, `netlify/edge-functions/page-meta.js`; OHB studio sub-app `fetchPublicPage` | kept |
| `landing_pages` anon INSERT / UPDATE / DELETE, `landing_page_contacts` anon anything | none (owner policies match on the Clerk `sub`; owner traffic arrives as `authenticated`, as for `page_funnel_stats` and `landing_page_form_settings`) | revoked |

Not changed (follow-ups): authenticated users can still call `page_stats` / `page_events_by_contact` with any page id (counts only); fix is the `page_funnel_stats` pattern (security invoker) and needs the production function bodies. Retention is a comment, no cron job is created.

## What was tested

The file was run twice (idempotent) on a throwaway local Postgres 16 with a minimal copy of the tables and roles (not the production database): anon `lead` recorded nothing, `form_submit` / `view` still recorded, a private page and an unknown page recorded nothing (events, interactions, heat), the `video_leads` trigger wrote one `lead` row per stored landing-page lead (preview rows and a made-up contact id handled), `page_stats` closed to anon and open to authenticated, anon left with SELECT on `landing_pages` and nothing on `landing_page_contacts`. Production's own function bodies could not be diffed here (no access): verification query 7 does that before applying.
