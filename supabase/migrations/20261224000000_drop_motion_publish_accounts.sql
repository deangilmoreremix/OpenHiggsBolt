-- Motion Director no longer publishes through Upload-Post (social posting is handled by a separate app),
-- so the per-account Upload-Post key table from 20261216000000 is dropped. It never held a key.
drop table if exists public.motion_publish_accounts;
