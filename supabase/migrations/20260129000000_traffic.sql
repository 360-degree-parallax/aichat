create table public.ai_providers (
 provider text primary key,
 failures int not null default 0, retry_at timestamptz,
 epoch bigint not null default 0, probe uuid, probe_until timestamptz
);
insert into public.ai_providers(provider) values ('anthropic'),('vertex');
create table public.ai_slots (
 seq bigint generated always as identity primary key,
 ticket uuid unique not null, model text not null, provider text references public.ai_providers not null,
 epoch bigint not null, tokens int not null, started timestamptz,
 expires timestamptz not null, done boolean not null default false
);
create index slots_by_model on public.ai_slots(model,seq);
create index slots_expiration on public.ai_slots(expires);
create table public.ops_alerts (
 issue text primary key, active boolean not null, changed timestamptz not null default now(),
 delivered boolean not null default false, retry_at timestamptz not null default now()
);
alter table public.ai_providers enable row level security;
alter table public.ai_slots enable row level security;
alter table public.ops_alerts enable row level security;
revoke all on public.ai_providers,public.ai_slots,public.ops_alerts from public,anon,authenticated;
create index live_approvals_day on payment_orders (((approved_at at time zone 'Asia/Seoul')::date)) where mode='live' and approved_at is not null;
create index live_refunds_day on payment_orders (((refunded_at at time zone 'Asia/Seoul')::date)) where mode='live' and refunded_at is not null;
