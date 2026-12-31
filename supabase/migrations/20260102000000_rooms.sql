create table public.chats (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 title text not null default '마지막 승강장',
 character_card text not null default '윤슬, 심야 기차역의 역무원. 짧고 따뜻한 존댓말을 쓴다.',
 persona text not null default '',
 pinned text not null default '',
 is_default boolean not null default false,
 head uuid,
 created_at timestamptz not null default now(),
 unique(owner_id,id)
);
create unique index one_default on chats(owner_id) where is_default;
create index chat_list on chats(owner_id,created_at desc);

alter table demo_turns rename to chat_turns;
alter table chat_turns
 add column chat_id uuid,
 add column parent_id uuid,
 add column model text not null default 'legacy',
 add column usage jsonb not null default '{}',
 add unique(chat_id,request_id),
 add foreign key(owner_id,chat_id) references chats(owner_id,id) on delete cascade,
 add foreign key(chat_id,parent_id) references chat_turns(chat_id,request_id);
insert into chats(owner_id,is_default) select distinct owner_id,true from chat_turns;
update chat_turns t set chat_id=c.id from chats c where c.owner_id=t.owner_id;
with chain as (
 select id,lag(request_id) over(partition by chat_id order by id) as parent
 from chat_turns where status='complete'
)
update chat_turns t set parent_id=chain.parent from chain where t.id=chain.id;
update chats c set head=(select request_id from chat_turns where chat_id=c.id and status='complete' order by id desc limit 1);
alter table chat_turns alter column chat_id set not null;
alter table chats add foreign key(id,head) references chat_turns(chat_id,request_id) deferrable initially deferred;
create index turn_list on chat_turns(chat_id,id desc);

-- Immutable eight-turn segments double as durable extraction jobs.
create table public.memory_segments(
 chat_id uuid not null references chats on delete cascade,
 end_id uuid not null,
 lease uuid, expires_at timestamptz, attempts int not null default 0,
 result jsonb,
 primary key(chat_id,end_id),
 foreign key(chat_id,end_id) references chat_turns(chat_id,request_id) on delete cascade
);
alter table chats enable row level security;
alter table memory_segments enable row level security;
revoke all on chats, memory_segments from anon, authenticated;
grant select on chats to authenticated;
create policy own_rooms on chats for select to authenticated using(owner_id=auth.uid());

-- Keep usage counters independent of chat deletion. Never store dialogue here.
create table public.generation_logs(
 owner_id uuid references auth.users on delete cascade,
 request_id uuid,
 created_at timestamptz not null default now(),
 model text not null, status text not null, usage jsonb not null default '{}',
 primary key(owner_id,request_id)
);
alter table generation_logs enable row level security;
revoke all on generation_logs from anon,authenticated;
create index daily_usage on generation_logs(created_at);
insert into generation_logs select owner_id,request_id,created_at,model,status,usage from chat_turns;
