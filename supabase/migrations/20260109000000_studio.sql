create table public.works (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 version integer not null default 1,
 draft jsonb not null,
 published integer,
 updated_at timestamptz not null default now()
);
create index works_owner on public.works(owner_id,updated_at);
create table public.editions (
 work_id uuid not null references public.works(id) on delete cascade,
 version integer not null,
 content jsonb not null,
 summary text not null,
 created_at timestamptz not null default now(),
 primary key(work_id,version)
);
alter table public.works enable row level security;
alter table public.editions enable row level security;
revoke all on public.works,public.editions from anon,authenticated;
-- Reader copies survive withdrawal and deletion.
alter table public.chats add column opening jsonb;
