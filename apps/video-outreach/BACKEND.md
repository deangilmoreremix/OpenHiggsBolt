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
| API routes: `/api/outreach/site-shot`, `/api/personalization/find-businesses/enhance`, `/api/brand-kit` | `app/api/` |
| Netlify functions: `/api/timeline-image-generate`, `/api/agent-audio` | `netlify/functions/` + `netlify.toml` |
| `/api/landing-sync`, `/api/landing-rewrite` | rewritten to `/api/landing-pages/{sync,rewrite}` in `next.config.mjs` |

Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLERK_SECRET_KEY`,
`INTERNAL_FUNCTION_SECRET`, `OPENAI_API_KEY`, `MUAPI_API_KEY`, plus `RESEND_API_KEY` / `VAPID_*` for alerts and push.

Not ported (optional, the studio degrades gracefully without them): `/api/analytics`, `/api/plugins`, `/api/system-fonts`.
