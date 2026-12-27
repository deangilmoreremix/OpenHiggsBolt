-- Asserting checks for the owner-private Video Pages data (VP-012, VP-031, VP-035, VP-036, VP-038, VP-039, VP-044):
--   20261226000000_landing_page_library.sql      saved sections / templates / brand kits   (new)
--   20261210100000_landing_page_drafts.sql       private autosave drafts + version history
--   20261210000100_personalization_business_profiles.sql   saved clients on the account (RPCs, service role only)
--   20261210000000_landing_page_publish.sql      custom link names (the one database part of the publish checks)
-- Any failed expectation raises and psql exits non-zero. Run through supabase/tests/run-video-pages-assertions.sh (throwaway database).
\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

create schema if not exists t58;
create or replace function t58.ok(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', label; end if;
  raise notice 'ok - %', label;
end $$;
create or replace function t58.fails(label text, stmt text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok - % (%)', label, left(sqlerrm, 80); return; end;
  raise exception 'ASSERTION FAILED (statement succeeded): %', label;
end $$;
-- act as a signed-in owner (the JWT `sub` the policies read) or as anon / the service role
create or replace function t58.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, false); end $$;
-- rows touched by a data-changing statement, run with the CURRENT role (so RLS applies)
create or replace function t58.n(stmt text) returns bigint language plpgsql as $$
declare c bigint; begin execute stmt; get diagnostics c = row_count; return c; end $$;
grant usage on schema t58 to anon, authenticated, service_role;
grant execute on all functions in schema t58 to anon, authenticated, service_role;

-- fixtures (as the table owner): one page each for owner A and owner B
insert into public.landing_pages (id, clerk_user_id, title, video_url) values
  ('PageOfUserA01', 'userA', 'A page', 'https://cdn.test/a.mp4'),
  ('PageOfUserB01', 'userB', 'B page', 'https://cdn.test/b.mp4');

-- =============================================================== library items (VP-031, VP-038, VP-039)
set role authenticated; select t58.as_user('userA');
insert into public.landing_page_library_items (kind, item_id, name, data) values
  ('section', 'sec_1', 'Pricing band', '{"id":"sec_1","kind":"section","item":{"type":"TextBlock","props":{}}}'),
  ('template', 'tpl_1', 'Spring offer', '{"id":"tpl_1","kind":"template","config":{"puck":{"content":[]}}}'),
  ('brand_kit', 'kit_1', 'Joe brand', '{"id":"kit_1","kind":"kit","kit":{"colors":["#b91c1c"]}}');
select t58.ok('owner A can save a section, a template and a brand kit (owner id comes from the JWT)',
  (select count(*) from public.landing_page_library_items) = 3
  and (select bool_and(clerk_user_id = 'userA') from public.landing_page_library_items));
select t58.ok('owner A can update their own item', t58.n($q$update public.landing_page_library_items set version = 2, name = 'Pricing band v2' where item_id = 'sec_1'$q$) = 1);
select t58.fails('owner A cannot hand an item to another owner', $$update public.landing_page_library_items set clerk_user_id = 'userB' where item_id = 'sec_1'$$);
select t58.fails('owner A cannot write a row for another owner', $$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userB', 'section', 'x', 'x', '{}')$$);

select t58.as_user('userB');
select t58.ok('another owner sees 0 of A''s items', (select count(*) from public.landing_page_library_items) = 0);
select t58.ok('another owner cannot update A''s items (0 rows)', t58.n($q$update public.landing_page_library_items set name = 'hijack'$q$) = 0);
select t58.ok('another owner cannot delete A''s items (0 rows)', t58.n($q$delete from public.landing_page_library_items$q$) = 0);
-- same item id for a different owner is a different row (the owner is part of the key)
insert into public.landing_page_library_items (kind, item_id, name, data) values ('section', 'sec_1', 'B''s own', '{"id":"sec_1"}');
select t58.ok('the same item id under another owner is its own row', (select count(*) from public.landing_page_library_items) = 1);

reset role; set role anon; select t58.as_user('userA');
select t58.fails('anon cannot read items', $$select * from public.landing_page_library_items$$);
select t58.fails('anon cannot write items', $$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userA', 'section', 'z', 'z', '{}')$$);

reset role;
select t58.ok('the service role (the app routes) sees every owner''s rows, which is why every route filters by the signed-in owner',
  (select count(*) from public.landing_page_library_items) = 4);
select t58.fails('a kind outside section / template / brand_kit is refused', $$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userA', 'page', 'p', 'p', '{}')$$);
select t58.fails('a name over 60 characters is refused', $$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userA', 'section', 'long', repeat('x', 61), '{}')$$);
select t58.fails('item data must be an object', $$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userA', 'section', 'arr', 'arr', '[]')$$);
select t58.fails('item data over 200000 bytes is refused', $$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userA', 'section', 'big', 'big', jsonb_build_object('x', (select string_agg(md5(i::text), '') from generate_series(1, 8000) i)))$$);
-- the cap: 100 per owner and kind; replacing an existing item at the cap is still allowed
insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data)
  select 'userC', 'section', 'sec_' || i, 'Section ' || i, '{}' from generate_series(1, 100) i;
select t58.fails('the 101st item of one kind is refused (54000)', $$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userC', 'section', 'sec_101', 'one more', '{}')$$);
select t58.ok('replacing an item at the cap (upsert) is allowed',
  t58.n($q$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userC', 'section', 'sec_7', 'Section 7 again', '{"v":2}')
              on conflict (clerk_user_id, kind, item_id) do update set name = excluded.name, data = excluded.data$q$) = 1
  and (select count(*) from public.landing_page_library_items where clerk_user_id = 'userC') = 100);
select t58.ok('the cap is per kind and per owner', t58.n($q$insert into public.landing_page_library_items (clerk_user_id, kind, item_id, name, data) values ('userC', 'template', 'tpl_1', 'T', '{}'), ('userD', 'section', 'sec_1', 'S', '{}')$q$) = 2);

-- =============================================================== drafts and version history (VP-035, VP-036)
set role authenticated; select t58.as_user('userA');
insert into public.landing_page_drafts (page_id, puck, title, base_updated_at) values ('PageOfUserA01', '{"content":[],"root":{"props":{}}}', 'Draft', now());
select t58.ok('owner A keeps a private draft of their own page (owner id from the JWT)', (select clerk_user_id from public.landing_page_drafts where page_id = 'PageOfUserA01') = 'userA');
select t58.fails('owner A cannot attach a draft to B''s page', $$insert into public.landing_page_drafts (page_id, puck) values ('PageOfUserB01', '{"content":[]}')$$);
select t58.ok('the draft is replaced in place (one draft per page)', t58.n($q$insert into public.landing_page_drafts (page_id, puck, title) values ('PageOfUserA01', '{"content":[1]}', 'Draft 2') on conflict (page_id) do update set puck = excluded.puck, title = excluded.title$q$) = 1 and (select count(*) from public.landing_page_drafts) = 1);
select t58.fails('a draft must be a JSON object', $$insert into public.landing_page_drafts (page_id, puck) values ('PageOfUserA01', '[]') on conflict (page_id) do update set puck = excluded.puck$$);
-- versions: newest 20 kept, immutable, owner only
insert into public.landing_page_versions (page_id, label, title, puck, created_at)
  select 'PageOfUserA01', 'v' || i, 'T', jsonb_build_object('content', jsonb_build_array(i)), now() + (i || ' seconds')::interval from generate_series(1, 25) i;
select t58.ok('only the newest 20 versions of a page are kept (backstop trigger)', (select count(*) from public.landing_page_versions where page_id = 'PageOfUserA01') = 20
  and (select min(label) from (select label from public.landing_page_versions order by created_at asc limit 1) q) = 'v6');
select t58.ok('a saved version cannot be edited (no update privilege)', (select has_table_privilege('authenticated', 'public.landing_page_versions', 'update')) = false);
select t58.fails('owner A cannot save a version of B''s page', $$insert into public.landing_page_versions (page_id, puck) values ('PageOfUserB01', '{"content":[]}')$$);
select t58.fails('a version label over 60 characters is refused', $$insert into public.landing_page_versions (page_id, label, puck) values ('PageOfUserA01', repeat('x', 61), '{"content":[]}')$$);

select t58.as_user('userB');
select t58.ok('another owner sees none of A''s drafts or versions', (select count(*) from public.landing_page_drafts) = 0 and (select count(*) from public.landing_page_versions) = 0);
select t58.ok('another owner cannot delete A''s versions (0 rows)', t58.n($q$delete from public.landing_page_versions$q$) = 0);
reset role; set role anon;
select t58.fails('anon cannot read drafts', $$select * from public.landing_page_drafts$$);
select t58.fails('anon cannot read versions', $$select * from public.landing_page_versions$$);
reset role;
select t58.ok('a page can be deleted', t58.n($q$delete from public.landing_pages where id = 'PageOfUserA01'$q$) = 1);
select t58.ok('deleting a page deletes its draft and versions', (select count(*) from public.landing_page_drafts) = 0 and (select count(*) from public.landing_page_versions) = 0);

-- =============================================================== saved clients on the account (VP-012)
create or replace function t58.up(u text, cid text, host text, ts timestamptz, nm text) returns jsonb language sql as $$
  select to_jsonb(public.personalization_business_profiles_upsert(u, cid, host, jsonb_build_object('businessName', nm), '{"schemaVersion":1,"host":"bella.com","origin":"video-pages"}'::jsonb, 1, ts)) $$;
grant execute on function t58.up(text, text, text, timestamptz, text) to service_role;
set role service_role;
select t58.ok('owner A saves a client with its profile', (t58.up('userA', 'client-1', 'bella.com', '2026-06-02', 'Bella')->>'client_id') = 'client-1');
select t58.ok('owner A lists it back, with the Video Pages origin marker', (select count(*) from public.personalization_business_profiles_list('userA')) = 1
  and (select saved_profile->>'origin' from public.personalization_business_profiles_list('userA')) = 'video-pages');
select t58.ok('owner B lists nothing of A''s', (select count(*) from public.personalization_business_profiles_list('userB')) = 0);
select t58.ok('an older save never replaces a newer one (last write wins)', (t58.up('userA', 'client-1', 'bella.com', '2026-06-01', 'Older')->'client'->>'businessName') = 'Bella');
select t58.ok('a newer save replaces it', (t58.up('userA', 'client-1', 'bella.com', '2026-06-03', 'Newer')->'client'->>'businessName') = 'Newer');
select t58.ok('the same client id under another owner is a separate record', (t58.up('userB', 'client-1', 'bella.com', '2026-06-03', 'B''s Bella')->>'clerk_user_id') = 'userB'
  and (select client->>'businessName' from public.personalization_business_profiles_list('userA')) = 'Newer');
select t58.ok('owner B deleting client-1 removes only B''s own record of that id, never A''s', public.personalization_business_profiles_delete('userB', 'client-1') = true
  and (select count(*) from public.personalization_business_profiles_list('userA')) = 1
  and (select count(*) from public.personalization_business_profiles_list('userB')) = 0);
select t58.fails('a missing owner id is refused', $$select * from public.personalization_business_profiles_list('')$$);
reset role;
set role authenticated; select t58.as_user('userA');
select t58.fails('a signed-in browser cannot call the account RPCs directly', $$select * from public.personalization_business_profiles_list('userA')$$);
select t58.fails('and cannot read the table directly either', $$select * from public.personalization_business_profiles$$);
reset role; set role anon;
select t58.fails('anon cannot call the account RPCs', $$select * from public.personalization_business_profiles_list('userA')$$);
reset role;

-- =============================================================== custom link names (VP-044 / VP-105: the database part)
insert into public.landing_pages (id, clerk_user_id, title, video_url, slug) values ('SlugPageA001', 'userA', 'S', 'https://cdn.test/a.mp4', 'my-offer');
select t58.fails('a link name is unique whatever its case', $$insert into public.landing_pages (id, clerk_user_id, title, video_url, slug) values ('SlugPageB001', 'userB', 'S', 'https://cdn.test/b.mp4', 'my-offer')$$);
select t58.fails('an upper-case link name is refused (the stored form is lower case)', $$insert into public.landing_pages (id, clerk_user_id, title, video_url, slug) values ('SlugPageC001', 'userB', 'S', 'https://cdn.test/b.mp4', 'My-Offer')$$);
select t58.fails('a reserved word is refused', $$insert into public.landing_pages (id, clerk_user_id, title, video_url, slug) values ('SlugPageD001', 'userB', 'S', 'https://cdn.test/b.mp4', 'admin')$$);
select t58.fails('a malformed name is refused', $$insert into public.landing_pages (id, clerk_user_id, title, video_url, slug) values ('SlugPageE001', 'userB', 'S', 'https://cdn.test/b.mp4', '-bad--name-')$$);
select t58.ok('a link name can be released', t58.n($q$update public.landing_pages set slug = null where id = 'SlugPageA001'$q$) = 1);
select t58.ok('and then claimed by another owner',
  t58.n($q$insert into public.landing_pages (id, clerk_user_id, title, video_url, slug) values ('SlugPageB001', 'userB', 'S', 'https://cdn.test/b.mp4', 'my-offer')$q$) = 1);
select 'ALL VIDEO PAGES OWNER-DATA ASSERTIONS PASSED';
