-- Only server transactions may move internal credits. No cash value.
create table public.wallets (
 owner_id uuid primary key references auth.users on delete cascade,
 balance integer not null default 0,
 held integer not null default 0,
 check (balance >= held and held >= 0)
);
create table public.ledger (
 id bigint generated always as identity primary key,
 owner_id uuid not null references wallets on delete cascade,
 request_id uuid,
 external_key text not null,
 kind text not null check (kind in ('welcome','grant','charge')),
 delta integer not null,
 balance_after integer not null check (balance_after >= 0),
 created_at timestamptz not null default now(),
 unique(owner_id,external_key),
 unique(owner_id,request_id),
 check ((kind='charge' and request_id is not null and delta<0)
 or (kind<>'charge' and request_id is null and delta>=0))
);
alter table generation_logs add column credits integer not null default 0 check(credits>=0);
create index open_reservations on generation_logs(owner_id,created_at) where status='pending';

create table public.model_attempts (
 owner_id uuid not null references auth.users on delete cascade,
 request_id uuid not null,
 stage text not null check (stage in ('chat','relationship','summary')),
 model text not null,
 tokens jsonb,
 rates jsonb,
 cost_nusd bigint check(cost_nusd>=0),
 created_at timestamptz not null default now(),
 primary key(owner_id,request_id,stage)
);
create index recent_ledger on ledger(owner_id,id desc);
create index model_costs on model_attempts(owner_id,created_at);
alter table wallets enable row level security;
alter table ledger enable row level security;
alter table model_attempts enable row level security;
revoke all on wallets,ledger,model_attempts from anon,authenticated;

-- Server-only manual grant. The same key can never credit a wallet twice.
create function public.grant_credits(account uuid, amount integer, reference text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare remaining integer;
begin
  if amount is null or amount not between 1 and 1000000
     or reference is null or length(trim(reference)) not between 1 and 120 then
    raise exception 'invalid grant';
  end if;
  perform pg_advisory_xact_lock(hashtext(account::text));
  select balance into strict remaining from public.wallets where owner_id=account for update;
  insert into public.ledger(owner_id,external_key,kind,delta,balance_after)
    values(account,'grant:'||trim(reference),'grant',amount,remaining+amount)
    on conflict(owner_id,external_key) do nothing;
  if not found then return false; end if;
  update public.wallets set balance=balance+amount where owner_id=account;
  return true;
end;
$$;
revoke all on function public.grant_credits(uuid,integer,text) from public,anon,authenticated;
