# Notification Event Sources — Verification Report

**Repository:** OpenHiggsBolt (target), branch `scrapling-upgrade` (worktree)
**Date:** 2026-12-13
**Purpose:** Document the real backend event source for each Phase 6 prospect/business notification. No event is simulated; missing sources are listed as explicit blockers with evidence.

---

## Backend event sources that exist (confirmed by reading migrations)

| Migration | Real event source | What it produces |
|---|---|---|
| `supabase/migrations/20261112030000_retargeting_notifications.sql` | trigger `video_events_notify` (after insert on `video_events`) → `_on_video_event()` | `new_lead` (lead_submit), `pricing_cta` (pricing-label cta_click), `contact_cta` (call_click / contact-label cta_click) |
| `supabase/migrations/20261112030000_retargeting_notifications.sql` | trigger `video_sessions_interest` (after update on `video_view_sessions`) → `_on_session_change()` | `high_interest` (score ≥ threshold), `returning_engagement` (is_return), `milestone` (plays milestones) |
| `supabase/migrations/20261112030000_retargeting_notifications.sql` | scheduled function `detect_interest_surges()` (service role) | `interest_surge`, `followup_opportunity` |
| `supabase/migrations/20261112030000_retargeting_notifications.sql` | scheduled function `build_daily_digests(boolean)` (service role) | `daily_digest` |
| `supabase/migrations/20261118130000_outreach_watch_alerts.sql` + `20261123000000_outreach_alerts_followup.sql` + `20261130120000_outreach_alerts_no_duplicates.sql` | trigger `video_events_outreach_alert` (after insert on `video_events`) → `_on_outreach_event()` (outreach videos only) | `followup_opportunity` for play / progress_75 / complete / cta_click / call_click, dedupe `outreach:<video>:<contact>:<stage>` |
| `supabase/migrations/20261120090000_landing_page_lead_alerts.sql` | triggers on `landing_page_leads` + `video_leads` → `_on_landing_page_lead()` | `new_lead` (no video attached) |
| `supabase/migrations/20261126120000_scheduled_publishing.sql` | Netlify `_shared/scheduledPublish.js` `notify()` → PostGREST insert into `owner_notifications` | `post_published`, `post_failed` (dedupe `post:<job_key>:<outcome>`) |
| `supabase/migrations/20261202090000_notifications_core.sql` | RPC `emit_notification_for()` (service role) / `emit_notification()` (authenticated client) | arbitrary rows, dedupe on `(clerk_user_id, dedupe_key)` |
| `supabase/migrations/20261118210000_web_push_notifications.sql` | trigger `owner_notifications_push` → `push_notify_owner_notification()` | web-push dispatch only (not a notification source) |

The `type` constraint is a format check (`^[a-z][a-z0-9_.]{0,63}$`) after `20261202090000_notifications_core.sql`; new types need no migration. Category comes from `_alert_category()`.

---

## Mapping of all 17 required notifications

| # | Required notification | Backend type | Category | Source | Real events? |
|---|---|---|---|---|---|
| 1 | New lead captured | `new_lead` | `leads` | `_on_video_event` (lead_submit) + `_on_landing_page_lead` | yes |
| 2 | Prospect viewing a video | `followup_opportunity` | `hot_prospects` | `_on_outreach_event` (play, outreach only) | yes (outreach only) |
| 3 | Prospect watching most of a video | `followup_opportunity` | `hot_prospects` | `_on_outreach_event` (progress_75/complete, outreach only) | yes (outreach only) |
| 4 | Prospect rewatching a video | none | — | — | **NO (blocker)** |
| 5 | Prospect clicking a CTA | `contact_cta` | `video_engagement` | `_on_video_event` (call_click / contact-label cta_click) | yes (contact CTAs only; generic cta_click gap) |
| 6 | Prospect clicking pricing information | `pricing_cta` | `video_engagement` | `_on_video_event` (pricing-label cta_click) | yes |
| 7 | Prospect returning to a video page | `returning_engagement` | `hot_prospects` | `_on_session_change` (is_return) | yes |
| 8 | Lead form submission | `new_lead` | `leads` | same as #1 | yes |
| 9 | Hot prospect score reached | `high_interest` | `hot_prospects` | `_on_session_change` (score ≥ threshold) | yes |
| 10 | Follow-up opportunity | `followup_opportunity` | `hot_prospects` | `detect_interest_surges()` + `_on_outreach_event` (click) | yes |
| 11 | Landing page published | none | — | — | **NO (blocker)** |
| 12 | Website discovery completed | none | — | — | **NO (blocker)** |
| 13 | Website discovery failed | none | — | — | **NO (blocker)** |
| 14 | Personalization job completed | none | — | — | **NO (blocker)** |
| 15 | Batch personalization completed | none | — | — | **NO (blocker)** |
| 16 | Video export completed | none | — | — | **NO (blocker)** |
| 17 | Workflow completed or failed | none | — | — | **NO (blocker)** |

---

## Blockers with evidence (no real event source; not simulated)

**#4 Prospect rewatching a video:** `section_rewatch` is read by `recompute_session_interests()` but `_on_video_event()` explicitly ignores it (migration `20261112030000_retargeting_notifications.sql`, line 309). No rewatch-specific trigger or type exists; rewatch only feeds the `high_interest` score.

**#11 Landing page published:** `public.landing_pages` has only `landing_pages_touch` (sets `updated_at`). No trigger on publish state change; no `emit_notification_for`/`owner_notifications` insert anywhere in `app/api/` or `netlify/functions/` (grep = zero matches).

**#12/#13 Website discovery completed/failed:** Jobs live in `public.personalization_discovery_jobs` and `public.lead_finder_discovery_jobs`. Neither has a trigger. `app/api/personalization/discover-assets/route.ts`, the status route, `src/server/discoveryJobs.ts`, and `netlify/functions/personalization-browser-discovery.cjs` all write terminal `complete`/`error` status but never call `emit_notification`/`emit_notification_for` or insert into `owner_notifications`.

**#14 Personalization job completed:** `public.personalization_outputs` has no trigger, only RLS insert/select policies; no `emit_notification_for` call found in `app/api/`.

**#15 Batch personalization completed:** no table/trigger/function/route for batch completion found anywhere.

**#16 Video export completed:** export lives in client code (`src/apps/motion-director`, `apps/video-outreach`, `exportMp4`); no route inserts into `owner_notifications` or calls `emit_notification`/`emit_notification_for` on completion (grep = zero matches).

**#17 Workflow completed or failed:** no workflow-jobs completion/failure trigger; Workflow Studio completion is not wired to `owner_notifications`.

---

## Dedupe confirmation (no duplicate notifications)

- `owner_notifications` has `unique (clerk_user_id, dedupe_key)` (migration `20261112030000_retargeting_notifications.sql`, line 73).
- `_notify()` uses `on conflict (clerk_user_id, dedupe_key) do update` (bumps `count` when `p_bump=true`, otherwise updates in place; never inserts a second row).
- `_on_outreach_event()` uses `on conflict ... do nothing` and returns early when the row exists (dedupe `outreach:<video>:<contact>:<stage>`) (migration `20261130120000_outreach_alerts_no_duplicates.sql`).
- `emit_notification_for()` uses `on conflict (clerk_user_id, dedupe_key) do update` — refreshes in place and does **not** re-push (push trigger fires only on INSERT). Omitting `p_dedupe` defaults to `gen_random_uuid()::text`, so a caller that omits it always creates a new row.
- `emit_notification()` (client) tags metrics `src=client`, delegates to `emit_notification_for()` with the caller's own `clerk_user_id` (never a parameter), rate-limited to 60 client events/minute.
- Web-push trigger swallows errors and never rolls back the notification insert.

Dedupe is enforced at the DB unique-constraint level plus `on-conflict` update/no-op in every write path (`_notify`, `_on_outreach_event`, `emit_notification_for`). Duplicates cannot be created by re-firing the same real event.

---

## Summary

- **10 of 17** required notifications have a real backend event source (trigger / scheduled function / RPC) firing on real events.
- **7 of 17** have no backend source at all: #4 rewatch, #11 landing page published, #12/#13 discovery completed/failed, #14 personalization job completed, #15 batch personalization completed, #16 video export completed, #17 workflow completed or failed. These are explicit blockers listed above with the files checked; none were simulated.
- **Note:** Whether pg_cron / Netlify scheduler actually invokes `detect_interest_surges` / `build_daily_digests` in the target environment is a deployment concern outside the migration source (migrations grant execute to `service_role`; only `outreach-alerts-retry` schedule is confirmed).
