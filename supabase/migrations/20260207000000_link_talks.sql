-- What a reader wrote in their own words on LINK, and what came back. A row is
-- there only once it was answered and paid for. item is the message it follows.
create table public.sns_talks(
 id uuid primary key,
 chat_id uuid not null references public.chats on delete cascade,
 who text not null,
 item uuid not null,
 text text not null,
 lines jsonb not null,
 created_at timestamptz not null default now()
);
create index sns_talks_chat on public.sns_talks(chat_id,created_at);
alter table public.sns_talks enable row level security;
revoke all on public.sns_talks from public,anon,authenticated;
-- The reader always answers in their own words. The two set answers are gone.
create function pg_temp.no_replies(s jsonb) returns jsonb language sql as $$
 select jsonb_set(s,'{link}',(
  select coalesce(jsonb_agg(x-'replies' order by n),'[]')
  from jsonb_array_elements(s->'link') with ordinality as t(x,n)))
$$;
update public.sns set draft=pg_temp.no_replies(draft),live=pg_temp.no_replies(live);
alter table public.sns_marks drop column reply;
