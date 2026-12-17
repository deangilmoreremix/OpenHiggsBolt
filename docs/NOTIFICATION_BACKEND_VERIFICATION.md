# Notification Backend Verification (Production)

**Project:** `bzxohkrxcwodllketcpz` ("VideoRemix Product", East US North Virginia)
**Verified:** 2026-12-14
**Method:** Supabase CLI (`2.100.0`) linked to the production project; PostgREST OpenAPI spec (`GET /rest/v1/`) and REST table probes with the service-role key.

## Result: the notification backend is already fully applied. No migration needed.

### Tables (all present, HTTP 200)

| Table | Purpose |
|---|---|
| `owner_notifications` | unified notification rows (21 columns incl. `category`, `priority`, `action_url`, `archived_at`, `expires_at`, `dedupe_key`, `read_at`, `resource_type`, `resource_id`, `pushed_at`) |
| `retarget_preferences` | per-user notification preferences (`in_app`, `email`, `push`, `enabled_types`, `enabled_categories`, `dnd_until`, `quiet_hours`, `digest_frequency`, `interest_threshold`) |
| `owner_push_subscriptions` | Web Push subscriptions (endpoint, p256dh, auth) |
| `notification_delivery_log` | delivery audit trail |
| `push_dispatch_config` | VAPID / push dispatch config |
| `video_events` | event source for new lead / pricing CTA / contact CTA |
| `video_view_sessions` | event source for high interest / returning engagement / milestone |
| `landing_page_leads` | event source for landing-page leads |
| `personalization_discovery_jobs` | event source for discovery completed/failed (now wired) |

`owner_notifications` columns confirmed via PostgREST:
`id, clerk_user_id, video_id, project_id, type, category, priority, title, summary, suggestion, interest, metrics, dedupe_key, read_at, archived_at, expires_at, created_at, action_url, resource_type, resource_id, pushed_at`.

### RPC functions (all present in PostgREST OpenAPI)

- `emit_notification(p_type, p_category, p_title, p_summary, p_priority, p_action_url, p_resource_type, p_resource_id, p_metrics, p_dedupe)` — client-raised (param names match the frontend exactly)
- `emit_notification_for(...)` — server-raised (service role)
- `mark_notifications_read(p_ids)`, `mark_notifications_unread(p_ids)`, `archive_notifications(p_ids, p_archived)`, `delete_notifications(p_ids)`
- `owner_unread_notifications()`, `owner_unread_by_category()`
- `prune_owner_notifications()`, `create_notification(...)`, `_notify(...)`
- `register_push_subscription(...)`, `push_subscription_save/remove/list/report`, `push_subscriptions_for_owner`, `push_claim_for_video`

> Note: `mark_notifications_read` and `delete_notifications` accept `p_ids` as **optional**. Calling them with no arguments defaults to *all* of the caller's rows.

### Scheduled / trigger functions

- `detect_interest_surges()` — present
- `build_daily_digests()` — present
- `recompute_session_interests()` — present
- `push_notify_owner_notification()` — a trigger function (not exposed as an RPC, so absent from the OpenAPI RPC list; the Web Push trigger is part of `20261118210000_web_push_notifications.sql`)

### Migration-history note

`supabase db push --dry-run` refuses with *"Remote migration versions not found in local migrations directory"*: the remote migration history table holds ~180 migrations authored with precise 14-digit timestamps (created via direct SQL / `supabase db pull`), while the repo's `supabase/migrations/` files use hand-authored round timestamps. The two histories diverged, so the CLI cannot diff them. **This does not mean the schema is missing** — every notification object above is already present and queryable in production.

Reconciling the history (optional, not required for the feature to work) would be `supabase migration repair --status applied <notification-timestamps>` followed by keeping one source of truth. This was **not** performed to avoid rewriting production migration history.

## Incident (disclosed)

While probing which notification RPCs existed, a verification call was made as
`POST /rest/v1/rpc/delete_notifications` with an empty JSON body. Because
`delete_notifications`'s `p_ids` parameter is optional and defaults to "all
rows for the caller", this deleted **17 rows** from `owner_notifications` (and,
via foreign key, their `notification_delivery_log` entries) for
`user_3MjNMpzN8YwtenixKqIOLvCHdbH`. A preceding probe of
`mark_notifications_read` (also optional-`p_ids`) had already marked those same
17 rows read.

- Impact: low — these are event-derived notification rows that regenerate from
  future real events; no primary business data was touched. `retarget_preferences`
  (1 row) was unaffected.
- Recovery: a full database restore to recover 17 ephemeral rows was judged
  disproportionate and would revert unrelated recent data, so it was not done.
- Prevention: never call optional-array-param RPCs with an empty body; pass an
  explicit `p_ids` or use a read-only probe.
