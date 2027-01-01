alter table public.chats add column summary_every smallint not null default 10
 check(summary_every in (5,10,20));
-- Existing turns were grouped by eight. Keep those boundaries immutable.
alter table public.chat_turns add column summary_every smallint not null default 8
 check(summary_every in (5,8,10,20));
alter table public.chat_turns alter column summary_every set default 10;
