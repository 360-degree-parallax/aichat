-- Each page of a world opens at its own turn. Flares open one early, once for
-- an account, in every talk of that work.
alter table public.realms
 add column opens_at integer not null default 0 check(opens_at in (0,100,200)),
 add column picture uuid;
with places as (
 select id,least(2,row_number() over(partition by work_id order by created_at,id)-1)*100 as turn from public.realms
)
update public.realms r set opens_at=p.turn,
 live=case when r.live is not null then r.live||jsonb_build_object('opensAt',p.turn,'picture',null) end
 from places p where p.id=r.id;
create table public.realm_unlocks(
 owner_id uuid references auth.users on delete cascade,
 realm_id uuid references public.realms on delete cascade,
 price integer not null check(price>0),
 created_at timestamptz not null default now(),
 primary key(owner_id,realm_id)
);
alter table public.realm_unlocks enable row level security;
revoke all on public.realm_unlocks from public,anon,authenticated;
alter table public.ledger drop constraint ledger_kind_direction,
 add constraint ledger_kind_direction check (
 (kind='charge' and request_id is not null and delta<0) or
 (kind in ('refund','unlock') and request_id is null and delta<0) or
 (kind in ('welcome','grant','topup') and request_id is null and delta>=0));
