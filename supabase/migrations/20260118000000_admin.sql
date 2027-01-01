create table public.admin_access(
 id uuid primary key references auth.users on delete cascade,
 analytics boolean not null default false, prompts boolean not null default false,
 featured boolean not null default false, control boolean not null default false
);
create table public.admin_versions(
 id serial primary key, environment text not null, section text not null,
 published boolean not null, config jsonb not null, reason text not null,
 actor uuid references auth.users on delete set null, created_at timestamptz not null default now()
);
create index admin_history on admin_versions(environment,section,id desc);
create table public.worker_pulse(mode text primary key, seen timestamptz not null);
alter table admin_access enable row level security;
alter table admin_versions enable row level security;
alter table worker_pulse enable row level security;
revoke all on admin_access,admin_versions,worker_pulse from public,anon,authenticated;
