# Video Outreach backend parity

Everything the remix-new-editor Video Outreach studio needs on the server side is in this repo.
Both apps point at the same Supabase project (`bzxohkrxcwodllketcpz`), which already has this schema and these
functions deployed. Nothing here was applied to the live project; deploy only when you intend to.

| Piece | Where |
| --- | --- |
| Schema (outreach, publishing, retargeting, push, live calls, recipients, alerts, landing pages, storage policies) | `supabase/migrations/` (all remix migrations, idempotent; the earlier `20261112000000_landing_pages.sql` is kept and the later `create_landing_pages` is a no-op over it) |
| SQL assertions | `supabase/tests/` |
| Edge functions: `lead-capture`, `outreach-alerts`, `muapi-proxy`, `muapi-webhook`, `process-upload`, `create-share`, `generation-history`, `frame-agent`, `videoagent`, `social-schedule`, `social-schedule-worker`, `ai-cinematic-prompt-generator`, `ai-thumbnail-generator` | `supabase/functions/` (+ `_shared/clerkAuth`, `distributed-rate-limiter`, `sanitize-error`, `scheduledPosts`) |
| `verify_jwt = false` for the functions that are live that way | `supabase/config.toml` |
| Next API routes: `/api/outreach/site-shot`, `/api/personalization/find-businesses/enhance` | `app/api/` |
| Every remix Netlify function (`supabase-token`, `storage-delete`, `video-events`, `watch-voice`, `push-dispatch`, `push-quiet-flush`, `scheduled-publish`, `digest-daily`, `domain-alert-sweep`, `timeline-*`, `landing-sync`, `landing-rewrite`, `brand-kit`, `brand-scrape`, `agent-audio`, `cinegen`, `zackd`, `video-agent*`, `website-builder-*`, `pexels`, `pixabay`, ...) with `_shared/` and their repo imports | `netlify/functions/`, `src/`, `apps/openthorn/api/` |
| Function config, schedules and `/api/*` redirects | `netlify.toml` |

Also ported: remix's `personalization-api.mts`, `motion-studio-capture-background.mts` and `personalization-browser-discovery.cjs`, which replace OpenHiggsBolt's older `.js` versions (those required `netlify/lib/*` files that did not exist). `/api/analytics`, `/api/plugins` and `/api/system-fonts` have no server in remix production either (dev proxy or browser-only fallback), so there is nothing to bring over.

Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLERK_SECRET_KEY`, `INTERNAL_FUNCTION_SECRET`, `OPENAI_API_KEY`, `MUAPI_API_KEY`, `RESEND_API_KEY`, `VAPID_*`, `PUSH_DISPATCH_SECRET`, `SCHEDULER_KEY_SECRET`.
