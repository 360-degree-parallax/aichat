-- Existing rows describe eight-turn summaries. An immutable endpoint fixes
-- the whole ancestor path so two branches can safely share a common prefix.
alter table public.memory_segments
 add column level smallint not null default 1 check (level between 1 and 3),
 add column usage jsonb not null default '{}',
 drop constraint memory_segments_pkey,
 add primary key(chat_id,end_id,level);
