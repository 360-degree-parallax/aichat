-- Pages an author codes for the world behind a work. Readers get only live.
create table public.realms(
 id uuid primary key default gen_random_uuid(),
 work_id uuid not null references public.works on delete cascade,
 version integer not null default 1,
 name text not null,
 note text not null default '',
 color text not null,
 icon text not null,
 source text not null default '',
 live jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index realms_work on public.realms(work_id,created_at);
-- What a page remembers. Every talk has a world of its own.
create table public.realm_saves(
 chat_id uuid references public.chats on delete cascade,
 realm_id uuid references public.realms on delete cascade,
 data jsonb not null check(pg_column_size(data)<=80000),
 updated_at timestamptz not null default now(),
 primary key(chat_id,realm_id)
);
alter table public.realms enable row level security;
alter table public.realm_saves enable row level security;
revoke all on public.realms,public.realm_saves from anon,authenticated;
