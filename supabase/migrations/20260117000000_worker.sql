alter table public.memory_segments
 add column next_attempt_at timestamptz not null default now(),
 add column last_error text;
create index memory_due on public.memory_segments(next_attempt_at,level,chat_id,end_id)
 where result is null and attempts < 5;
