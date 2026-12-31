-- Private authoring library. Rooms own frozen copies, including after deletion.
create table public.characters (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 version integer not null default 1 check (version>0),
 profile jsonb not null check (jsonb_typeof(profile)='object'),
 updated_at timestamptz not null default now()
);
create index character_library on public.characters(owner_id,updated_at desc);
alter table public.characters enable row level security;
revoke all on public.characters from anon,authenticated;
grant select on public.characters to authenticated;
create policy own_characters on public.characters for select to authenticated using (owner_id=auth.uid());

alter table public.chats
 add column character_id uuid,
 add column character_version integer,
 add column lorebook jsonb not null default '[]',
 add column initial_relation jsonb not null default '{"affinity":0,"trust":0,"status":"초면","mood":"평온"}',
 add column relation_rules jsonb not null default '[]';
alter table public.chat_turns
 add column relation jsonb,
 add column active_lore jsonb not null default '[]';
