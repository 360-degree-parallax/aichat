alter table ledger drop constraint ledger_kind_check, drop constraint ledger_check,
 add constraint ledger_kind_direction check (
 (kind='charge' and request_id is not null and delta<0) or
 (kind='refund' and request_id is null and delta<0) or
 (kind in ('welcome','grant','topup') and request_id is null and delta>=0));

create table payment_orders(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid references auth.users on delete set null,
 request_id uuid not null, unique(owner_id,request_id),
 mode text not null check(mode in ('live','test')),
 amount int not null check(amount>0),
 remaining int not null default 0 check(remaining between 0 and amount),
 state text not null default 'created' check(state in ('created','confirming','paid','refunding','refunded','failed')),
 payment_key text unique,
 created_at timestamptz not null default now(),
 approved_at timestamptz, refunded_at timestamptz,
 vat int check(vat between 0 and amount),
 check(owner_id is not null or (state not in ('confirming','refunding') and remaining=0))
);
create index paid_credit_fifo on payment_orders(owner_id,approved_at,id) where state='paid' and remaining>0;
create index payments_approved on payment_orders(approved_at);
create index payments_refunded on payment_orders(refunded_at);
create table finance_closings(
 day date primary key, gross bigint not null check(gross>=0), refunds bigint not null check(refunds>=0),
 vat bigint not null, fee bigint not null, ai bigint not null check(ai>=0),
 reference text not null check(length(trim(reference)) between 1 and 150),
 recorded_at timestamptz not null default now()
);
alter table payment_orders enable row level security;
alter table finance_closings enable row level security;
revoke all on payment_orders,finance_closings from public,anon,authenticated;

-- Signed payment movements survive account deletion. Exclude sandbox keys.
create view cash_daily with (security_invoker=true) as
select day,sum(gross) gross,sum(refunds) refunds,sum(vat) vat from (
 select (approved_at at time zone 'Asia/Seoul')::date as day,amount gross,0 refunds,vat
 from payment_orders where mode='live' and approved_at is not null
 union all
 select (refunded_at at time zone 'Asia/Seoul')::date,0,amount,-vat
 from payment_orders where mode='live' and refunded_at is not null
) movements group by day;
revoke all on cash_daily from public,anon,authenticated;
