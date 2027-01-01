create table public.ai_control (
 singleton boolean primary key default true check(singleton),
 paused boolean not null default false
);
insert into public.ai_control default values;
-- Keep aggregate spending when an account is erased.
create table public.ai_spend (
 id bigint generated always as identity primary key,
 owner_id uuid references auth.users on delete set null,
 request_id uuid not null, stage text not null, model text not null,
 created_at timestamptz not null default clock_timestamp(),
 fx integer not null check(fx>0),
 reserved bigint not null check(reserved>0),
 actual bigint check(actual>=0),
 finished_at timestamptz,
 success boolean,
 unique(owner_id,request_id,stage)
);
create index ai_spend_time on public.ai_spend(created_at);
create table public.ai_events(
 id bigint generated always as identity primary key,
 created_at timestamptz not null default clock_timestamp(),
 owner_id uuid references auth.users on delete set null,
 network text, reason text not null
);
create index ai_event_time on public.ai_events(created_at);
create index ai_network on public.ai_events(network,created_at) where network is not null;
alter table public.ai_control enable row level security;
alter table public.ai_spend enable row level security;
alter table public.ai_events enable row level security;
revoke all on public.ai_control,public.ai_spend,public.ai_events from public,anon,authenticated;
alter table public.generation_logs add column finished_at timestamptz;

-- Server-only cost drill-down, no message contents.
create view public.account_ai_costs with (security_invoker=true) as
 select owner_id,model,stage,count(*) calls,
 sum(coalesce(actual,0)*fx::numeric)/1e9 known_krw,
 sum(case when actual is null then reserved*fx::numeric else 0 end)/1e9 reserved_krw
 from public.ai_spend where owner_id is not null group by owner_id,model,stage;
revoke all on public.account_ai_costs from public,anon,authenticated;
