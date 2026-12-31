create table public.assets (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('portrait','expression','background')),
 name text not null, alt text not null,
 width integer not null, height integer not null, transparent boolean not null,
 content bytea not null check(octet_length(content) between 1 and 15728640),
 created_at timestamptz not null default now()
);
create index assets_owner on public.assets(owner_id,created_at);
alter table public.assets enable row level security;
revoke all on public.assets from anon,authenticated;
alter table public.chats add column visuals jsonb;
