-- Thousandths of KRW. Fund only from settled proceeds after overhead.
create table public.ad_pool(
 singleton boolean primary key default true check(singleton),
 funded bigint not null default 0,
 reserved bigint not null default 0 check(reserved>=0),
 spent bigint not null default 0 check(spent>=0),
 check(funded>=reserved+spent)
);
insert into public.ad_pool default values;
create table public.ad_offers(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid references auth.users on delete set null,
 created_at timestamptz not null default now(),
 turns int not null check(turns between 1 and 5),
 tid text unique,
 expired boolean not null default false,
 check(not expired or tid is null)
);
create index ad_owner on public.ad_offers(owner_id,created_at);
create index ad_pending on public.ad_offers(created_at) where tid is null and not expired;
create table public.ad_attempts(
 id uuid primary key,
 owner_id uuid references auth.users on delete set null,
 created_at timestamptz not null default now(),
 state text not null default 'pending' check(state in ('pending','complete','failed')),
 metering jsonb
);
create index ad_usage on public.ad_attempts(owner_id,created_at);
create unique index ad_busy on public.ad_attempts(owner_id) where state='pending';
-- Keep financial records independent of deletable story data.
create table public.ad_messages(
 id uuid primary key references public.ad_attempts,
 chat_id uuid not null references public.chats on delete cascade,
 created_at timestamptz not null default now(),
 question text not null, answer text not null
);
create index ad_history on public.ad_messages(chat_id,created_at);
alter table public.ad_pool enable row level security;
alter table public.ad_attempts enable row level security;
alter table public.ad_offers enable row level security;
alter table public.ad_messages enable row level security;
revoke all on public.ad_pool,public.ad_attempts,public.ad_offers,public.ad_messages from public,anon,authenticated;
