-- 20261213000000_outreach_prospect_page_link.sql
-- Video Outreach, Phase 21: remember the per-prospect Video Page link on the prospect record.
--
-- NOT APPLIED by the change that added it. Apply only when you intend to. The studio is fail-soft: while these columns do not
-- exist it saves the prospect without them (apps/video-outreach/src/lib/outreach/prospectPage.js isMissingPageColumn) and keeps
-- the link in the browser draft.
--
-- Additive only. The existing owner-only row level security policy on outreach_prospects already covers new columns.
-- The link points at a Video Pages page (landing_pages.id) and one of its contacts (landing_page_contacts.id). Both are opaque
-- ids; no profile data, email or private note is stored here. Nothing is published by writing these columns.

alter table public.outreach_prospects add column if not exists page_id text;
alter table public.outreach_prospects add column if not exists page_contact_id text;
alter table public.outreach_prospects add column if not exists page_url text;
alter table public.outreach_prospects add column if not exists page_status text;
alter table public.outreach_prospects add column if not exists page_updated_at timestamptz;

alter table public.outreach_prospects drop constraint if exists outreach_prospects_page_link_check;
alter table public.outreach_prospects add constraint outreach_prospects_page_link_check check (
  (page_id is null or page_id ~ '^[A-Za-z0-9_-]{8,32}$')
  and (page_contact_id is null or page_contact_id ~ '^[A-Za-z0-9_-]{6,40}$')
  and (page_url is null or (char_length(page_url) <= 2048 and page_url ~ '^https://[^[:space:]]+$'))
  and (page_status is null or page_status in ('draft', 'approved', 'published'))
);

create index if not exists outreach_prospects_page_idx on public.outreach_prospects (page_id) where page_id is not null;
