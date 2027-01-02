-- The two apps of a story: LINK, where its people write to the reader, and
-- PULSE, where they post for everyone. Readers get only live.
create table public.sns(
 work_id uuid primary key references public.works on delete cascade,
 version integer not null default 1,
 draft jsonb not null,
 live jsonb,
 -- Every picture live may show.
 pictures jsonb not null default '[]',
 updated_at timestamptz not null default now()
);
-- What one talk has read, answered and liked. An item once seen stays open.
create table public.sns_marks(
 chat_id uuid references public.chats on delete cascade,
 item uuid not null,
 reply smallint check(reply in (0,1)),
 liked boolean not null default false,
 seen_at timestamptz not null default now(),
 primary key(chat_id,item)
);
alter table public.sns enable row level security;
alter table public.sns_marks enable row level security;
revoke all on public.sns,public.sns_marks from public,anon,authenticated;
