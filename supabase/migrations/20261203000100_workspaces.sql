-- workspaces + workspace_members: team workspaces provisioned by src/lib/tenantSync.ts.
-- Both tables already exist in production (created outside this repo); this file records them so a fresh
-- database matches. Idempotent: a no-op where they exist. Server (service role) access only: RLS on, no policies.
--
-- id, tenant_id and workspace_members.id are required and have NO database default: the application supplies
-- them (workspaces.id = 'ws_<uuid>', tenant_id = a fresh uuid, members.id = 'wm_<uuid>'). Production also holds
-- one older row with a plain uuid id; ids are free-form text, so both shapes coexist.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'workspace_role') then
    create type public.workspace_role as enum ('admin', 'member', 'owner', 'viewer');
  end if;
end $$;

create table if not exists public.workspaces (
  id text primary key,
  name text not null,
  slug text not null,
  settings jsonb default '{}'::jsonb,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now(),
  owner_id text,
  plan text default 'free',
  tenant_id uuid not null,
  constraint workspaces_slug_unique unique (slug)
);
create index if not exists workspaces_owner_idx on public.workspaces (owner_id);
create index if not exists idx_workspaces_tenant on public.workspaces (tenant_id);

create table if not exists public.workspace_members (
  id text primary key,
  workspace_id text not null,
  user_id text not null,
  role public.workspace_role not null default 'member',
  created_at timestamp not null default now(),
  invited_by text,
  constraint workspace_members_workspace_id_workspaces_id_fk
    foreign key (workspace_id) references public.workspaces (id) on delete cascade
);
create unique index if not exists workspace_members_unique
  on public.workspace_members (workspace_id, user_id);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
