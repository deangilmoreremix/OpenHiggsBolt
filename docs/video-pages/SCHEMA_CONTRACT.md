# Video Pages schema and API contract (Task 07 part 3)

Status: read-only review. Nothing in this document was applied to any database. The production schema was checked with read-only catalog queries
(`pg_indexes`, `pg_policies`, `pg_proc` privileges, `information_schema`) on the shared Supabase project; both repositories use that one project.
Stand-ins (the in-memory REST server, mocked Clerk) are not production verification; the owner-isolation unit and spec results are labelled as such.

## 1. Tables and what writes and reads them

| Table | Written by | Read by | Notes |
|---|---|---|---|
| `landing_pages` | owner routes (service role, `clerk_user_id` filter); remix: `landing-pages-server.js` save | public read selects `PUBLIC_COLUMNS` (no `clerk_user_id`, no profile); owner read selects `OWNER_COLUMNS` | `slug` (unique on `lower(slug)`), `go_live_at`, `expires_at`, `view_count` exist in production |
| `landing_page_private` | trigger moves `businessProfile` / `imports` out of `config` | owner only (`withPrivateData`) | RLS owner policies, `authenticated` only |
| `landing_page_contacts` | owner `addContacts`, `setContactVariant`, `setLinkRevoked` | public `resolvePublicContact` (allow-listed tokens + approved variant only) | `fields` holds email/notes: never sent publicly |
| `landing_page_events` | `landing_page_record_event` (OHB, service role) and `record_page_event` (remix browser, anon) | owner RPCs `landing_page_stats`, `landing_page_events_by_contact` | coarse totals |
| `landing_page_interactions` | `record_page_interaction` (batch of up to 20) and the server-only `lead` row | owner RPC `landing_page_interactions_for_owner_for` (OHB); direct table read after owner check (remix) | detail events, see section 2 |
| `landing_page_heat` | `record_page_heat` | owner RPCs `page_heat_*_for` | median/threshold rules in SQL |
| `landing_page_leads` | `submitLead` (OHB) | `pageLeads` after `getOwnedPage` | `unique (page_id, submission_id)`, `attribution`, `reply_review`; RLS on, no client policy |
| `landing_page_drafts`, `landing_page_versions` | owner routes | owner routes | owner RLS policies, `authenticated` only |
| `landing_page_form_settings` | owner routes | owner routes and `deliverLead` | contains webhook URLs: owner only |
| `landing_page_library_items` | owner `/library` | owner `/library` | PK `(clerk_user_id, kind, item_id)` |
| `personalization_business_profiles` | `/api/personalization/business-profiles` via SECURITY DEFINER RPCs | same | RPCs granted to `service_role` only; the id comes from Clerk auth, never from the request |
| storage bucket `page-responses` | `saveVideoReply` | `signVideoReply` (owner, path must start with the page id) | private bucket, exists in production |

## 2. Event kinds and payloads (one dashboard contract)

Coarse events (`landing_page_events`, totals): `view, play, progress_25, progress_50, progress_75, complete, cta_click, lead, like`.
Remix additionally writes `form_start, form_submit, ab_view_a, ab_view_b, ab_cta_a, ab_cta_b` (allowed by the production check constraint; OHB does not write them and records `form_start` and `ab_exposure` in `landing_page_interactions` instead).

Detail events (`landing_page_interactions.kind`, identical constraint in production and both code bases):
`view, play, progress_25/50/75, complete, cta_click, like, watch, seek, cue_shown, cue_click, form_start, scroll_25/50/75/100, booking_click, ab_exposure` from the browser;
`lead` written only by the server after the lead is stored; `booking_confirmed`, `purchase_confirmed` only by an integration. The browser can never send those three (route and SQL both refuse).

Browser batch body (`POST /api/landing-pages/<id>/events`, remix: `POST landing-pages-server {action:'events'}`):
`{ session: /^[A-Za-z0-9_-]{6,40}$/, contactId?, events: [{ kind, eventId (6..40 chars, dedupe key), ago (ms, <= 3,600,000), device (mobile|tablet|desktop), source (<=80), variant, componentId, clipId, experimentId, revision, value, from, to }] }`, at most 20 events, body at most 12,000 bytes (single legacy event: 2,000 bytes).
Stored row: `page_id, session_id, event_id, contact_id (only a contact of that page), kind, detail{componentId, clipId, experimentId, revision, value, from, to}, device, source, variant, ts` (`ts = now() - ago`). A purchase click is `cta_click` with `componentId` starting `purchase-`; an embedded video's provider is `componentId: embed-<provider>`.
Not stored anywhere: IP, user agent, form values, free text, query strings.

Compatibility verdict: **events are compatible, leads are not.**

| Item | OHB | remix | Compatible |
|---|---|---|---|
| Detail event RPC, kinds, payload, constraint | `record_page_interaction` | same RPC through `landing-pages-server.js` `events` action | yes (same `analyticsModel.js` kind list; only the position of `performanceSummary` differs in the file) |
| Interaction owner read | RPC `..._for_owner_for`, ordered ascending | direct table read, ordered descending | yes, rows map through the same `rowToEvent`; a consumer must sort by `ts` (do not rely on order) |
| Coarse totals | server RPC `landing_page_record_event` (9 kinds) | browser RPC `record_page_event` (13 kinds) | yes for the 9 shared kinds |
| Rate limiting | in-memory per server instance (`limited`) | database `rate_limit_check` (1200/min/page, 120/min/address) | no: OHB is weaker on serverless; see prerequisites |
| Leads | `landing_page_leads` (+ `lead` interaction row, `submission_id` dedupe, `attribution`) | `video_leads` through the `lead-capture` edge function, no `lead` interaction row, no `landing_page_leads` row | **no**: a dashboard reading `lead` interactions or `landing_page_leads` shows nothing for remix pages |
| Video replies | leads + bucket `page-responses` | table `landing_page_video_responses` | no (different tables) |
| Which prospect replied | the reply is a `landing_page_leads` row with `contact_id` (`?c=` kept only if it is a contact of that page, `knownContactId`) | `landing_page_video_responses.contact_id` and `attribution.contactId` (same rule, set by the `video-response` edge function from the verified contact only; a visitor-sent `contactId`/`leadId` is dropped) | same meaning, different tables. `lead_id` on a remix reply stays NULL: it references `landing_page_leads`, which remix never writes |
| Drafts / versions / form settings / heat / reply review | OHB routes and tables | not ported | OHB only |

## 3. Production schema versus what the code needs

Everything the OpenHiggsBolt code reads or writes exists in production: all tables above, the columns `landing_page_leads.submission_id/attribution/reply_review/kind`,
`landing_pages.slug/go_live_at/expires_at/view_count`, `landing_page_contacts` size checks, the unique indexes `landing_page_interactions (page_id,event_id)`,
`landing_page_leads (page_id,submission_id)`, `landing_pages lower(slug)`, the functions `record_page_interaction`, `record_page_heat`, `landing_page_record_event`, `landing_page_stats`,
`landing_page_events_by_contact`, `landing_page_interactions_for_owner_for`, `page_heat_*_for`, the business-profile RPCs, bucket `page-responses`. RLS is enabled on every `landing_page_*` table.
So **no migration is required to run the OHB code in production**. The items below are not missing features but prerequisites or risks to schedule.

### Deployment prerequisites and risks (none applied)

> Task 07 fixes: item 2 (rate limits) is DONE in OHB code (`limitedShared`, falls back to in-memory). Items 1, 3, 4 (retention note), 6 and the anon grants of section 4 are prepared as `docs/video-pages/pending-migrations/20261228010000_landing_page_hardening.sql` (NOT APPLIED, owner approval, apply once). Note for item 1: remix `VideoPage.jsx` does send an anon `lead` event; the SQL replaces it with a server-side trigger on `video_leads`.

1. **Forged lead and event counts through the anon key (pre-existing, production, high).** Production `record_page_event(page_id, kind, contact_id)` is executable by `anon` and accepts `'lead'`, so anyone holding the public anon key can add a `lead` event to a live page by calling the REST function directly, bypassing the route that refuses browser leads. `record_page_interaction` and `record_page_heat` are also anon-executable, so the route checks (known contact id, size caps, per-address limit) can be bypassed; the SQL still enforces kinds, formats, live page and 2000 events per session. Proposed fix, to review before applying (remix's browser code calls `record_page_event` for the other kinds, so keep it anon but drop `lead`):
   `create or replace function public.record_page_event(...)` with the same body plus `if kind = 'lead' then return; end if;`, and a database-side per-address limit (see 2). Confirm remix's lead flow does not rely on an anon `lead` event first (its `lead-capture` function does not write one).
2. **Rate limiting is per server instance in OHB** (`lib/rateLimit`, in memory). On serverless this limits each warm instance only. remix already uses the production function `rate_limit_check`; OHB should call it for `events`, `heat` and `lead` (a small code change, no schema change).
3. **Private pages and the database.** The SQL write functions use `landing_page_is_live(published, go_live_at, expires_at)`, which does not look at private visibility; the app layer (`pageAcceptsVisitors`) does. Direct anon calls to the functions can therefore record events for a private published page. The OHB route now also applies this check to heat samples (fixed in this task).
4. **Retention job.** `prune_landing_page_interactions(400)` exists but nothing schedules it. Schedule it (service role) or the table grows without bound.
5. **`record_page_event` in production differs from every migration file in this repository** (it allows `form_submit` and the `ab_*` kinds, as in remix). The repository has no file that recreates it; the remix migration set is the source of truth for that function. Do not re-run OHB's `20261113120000`/`20261216090000` copies over it without diffing.
6. **Two parallel function families.** `landing_page_record_event` / `landing_page_stats` / `landing_page_events_by_contact` (service role only, used by OHB) and `record_page_event` / `page_stats` / `page_events_by_contact` (anon, used by remix) coexist; `page_stats` and `page_events_by_contact` are anon-executable and return stats for any page id (counts only; no personal data).
7. **Migrations absent from OHB that production has** (`landing_page_revisions`, `landing_page_private`, private-visibility, `landing_page_video_responses`, `rate_limit_check`): they came from remix's migration set. A fresh OHB database needs remix's `20261223110000_landing_pages_private_profile.sql` and `20261227010000_landing_pages_private_visibility.sql`; the OHB code soft-degrades without them.
8. **remix fresh databases lack the interactions table** (its `20261216090000` redefines `record_page_interaction` for a table no remix migration creates). File prepared, not applied: `docs/video-pages/remix-port/20261228000000_landing_page_interactions.sql` (idempotent `create table if not exists`, owner-only by RLS and revoked grants, no `landing_page_leads` changes because remix does not use that table). It is a no-op on production.
9. Clerk, Resend/webhook secrets, and a real browser run on the production site are outside this review.

## 4. Owner isolation

Every owner route resolves the page with `getOwnedPage(db, userId, id)` (404 for anyone else, never a 403 that would confirm the id exists), then filters tables by `page_id` and, where the column exists, by `clerk_user_id`; the owner id always comes from Clerk, never the body, URL or headers.
Public reads select `PUBLIC_COLUMNS` (no owner id) and `publicRow` removes `businessProfile` and `imports`; a personal link resolves one contact and returns only `PUBLIC_TOKEN_KEYS` (no email, no notes) plus that contact's approved variant; revoked, unknown, guessed and other-page ids resolve to the generic page.
Second wall: RLS on all tables with owner policies for `authenticated` only (`drafts`, `versions`, `form_settings`, `library_items`, `private`), none for `landing_page_leads`, `landing_page_interactions`, `landing_page_heat` (service role / security definer functions only).
Known gap in the second wall: `landing_page_contacts`, `landing_page_revisions`, `landing_page_video_responses` and `landing_pages` carry policies for role `anon` as well as `authenticated`; they are owner-JWT based (`auth.jwt() ->> 'sub'`), so an anonymous caller matches no row, but the grants (`INSERT, SELECT, UPDATE, DELETE` to `anon`) are wider than needed and should be reduced when convenient.

Findings fixed in this task: `recordHeat` (public) recorded samples for scheduled, ended and private pages and attributed them to any contact id the visitor invented; it now uses the same live-page and known-contact checks as the event routes (`src/lib/landingPages/server/leadsHeat.js`, tests in `leadsHeatServer.test.js` and `securityIsolation.test.ts`).

Proof: `src/lib/landingPages/__tests__/securityIsolation.test.ts` (74 cases: signed out 401 on 28 owner calls, owner B 404 and no change on the same calls against A's page, no secret in the answer, no analytics query or signed URL, library isolation, public ingestion refusals, rate limit), `src/server/finderContinuity/__tests__/businessProfilesIsolation.test.ts`, and `scripts/e2e-video-pages/features-t07-security.cjs` (real Next routes over HTTP with the stand-in database).
