-- ===========================================================================
-- landing_page_leads_reply_review.sql — the owner's review of a visitor's VIDEO REPLY (approved / rejected)
--
-- One nullable column on the lead row. NULL = pending (the default for every existing and new lead). The column is written only by
-- the server with the service role, after the Clerk user is checked to own the page (PATCH /api/landing-pages/<id>/leads); the
-- table has no client policy, so a visitor can never set it. Additive and idempotent. NOT APPLIED by the change that added it:
-- until it is applied the Leads tab reads leads exactly as before (everything pending) and the review route answers 503.
-- Rollback:
--   alter table public.landing_page_leads drop constraint if exists landing_page_leads_reply_review_check;
--   alter table public.landing_page_leads drop column if exists reply_review;
-- ===========================================================================
alter table public.landing_page_leads add column if not exists reply_review text;
alter table public.landing_page_leads drop constraint if exists landing_page_leads_reply_review_check;
alter table public.landing_page_leads add constraint landing_page_leads_reply_review_check
  check (reply_review is null or reply_review in ('approved', 'rejected'));
