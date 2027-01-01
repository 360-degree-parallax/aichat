create table policy_acceptances(
 owner_id uuid references auth.users on delete cascade,
 version text not null,accepted_at timestamptz not null default now(),
 primary key(owner_id,version)
);
create table suspensions(
 id uuid primary key default gen_random_uuid(),
 target uuid references auth.users on delete cascade not null,
 actor uuid references auth.users on delete set null,
 report_id uuid not null unique,
 reason text not null,created_at timestamptz not null default now(),
 until_at timestamptz not null,
 lifted_at timestamptz,lifted_by uuid references auth.users on delete set null,lift_reason text
);
create index suspension_check on suspensions(target,until_at) where lifted_at is null;
alter table policy_acceptances enable row level security;
alter table suspensions enable row level security;
revoke all on policy_acceptances,suspensions from public,anon,authenticated;
alter table reports add column resolution text;
create function restricted_account(a uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from public.suspensions where target=a and lifted_at is null and until_at>now())
$$;
revoke execute on function restricted_account(uuid) from public;
create or replace function public.blocked(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select public.restricted_account(a) or public.restricted_account(b) or exists(select 1 from public.blocks where (owner_id=a and target=b) or (owner_id=b and target=a))
$$;
create table hidden_works(
 owner_id uuid references auth.users on delete cascade,
 work_id uuid references works on delete cascade,
 primary key(owner_id,work_id)
);
alter table hidden_works enable row level security;
revoke all on hidden_works from public,anon,authenticated;
create function work_hidden(viewer uuid,work uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from public.hidden_works where owner_id=viewer and work_id=work)
$$;
revoke execute on function work_hidden(uuid,uuid) from public;
