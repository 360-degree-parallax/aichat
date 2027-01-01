-- Existing follows have no known start date.
alter table public.follows add column created_at timestamptz;
alter table public.follows alter column created_at set default now();
create index reader_work on public.chats(lower(opening->>'workId'))
 where opening->>'preview'='false';

alter table public.model_attempts add column work_id uuid references public.works on delete set null;
update public.model_attempts a set work_id=w.id
from public.works w join public.chats c on lower(c.opening->>'workId')=w.id::text
join public.chat_turns t on t.chat_id=c.id and t.owner_id=c.owner_id
where c.opening->>'preview'='false' and c.owner_id<>w.owner_id
 and a.stage<>'summary' and a.owner_id=t.owner_id and a.request_id=t.request_id;
create index work_costs on public.model_attempts(work_id,created_at) where work_id is not null;

-- Operations only. Missing prices are counted separately.
create view public.work_model_costs with (security_invoker=true) as
select w.id as work_id,(a.created_at at time zone 'Asia/Seoul')::date as day,
 a.stage,a.model,count(*) as attempts,sum(a.cost_nusd) as known_nusd,
 count(*) filter(where a.cost_nusd is null) as unknown_costs
from public.model_attempts a join public.works w on w.id=a.work_id
group by 1,2,3,4;
revoke all on public.work_model_costs from public,anon,authenticated;
