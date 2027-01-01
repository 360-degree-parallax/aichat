create table public.style_library (
 id uuid primary key default gen_random_uuid(),
 environment text not null,
 scope text not null,
 work_id uuid references public.works(id) on delete cascade,
 revision integer not null default 1,
 state text not null check (state in ('pending','approved','rejected','archived')),
 fingerprint text not null,
 draft jsonb not null,
 suggestions jsonb not null,
 labels jsonb,
 updated_at timestamptz not null default now(),
 check (state <> 'approved' or labels is not null),
 check ((work_id is not null and scope = 'work:' || work_id::text) or
   (work_id is null and (scope='common' or scope like 'genre:%')))
);
create unique index style_exact on public.style_library(environment, fingerprint)
 where state in ('pending','approved');
create index style_pool on public.style_library(environment,scope,state);
create index style_queue on public.style_library(environment,updated_at desc,id);
create table public.style_reviews (
 sample_id uuid references public.style_library(id) on delete cascade,
 revision integer not null,
 actor uuid references auth.users(id) on delete set null,
 action text not null,
 reason text not null,
 created_at timestamptz not null default now(),
 primary key(sample_id,revision)
);
alter table public.style_library enable row level security;
alter table public.style_reviews enable row level security;
revoke all on public.style_library,public.style_reviews from public,anon,authenticated;
