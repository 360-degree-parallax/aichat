alter table payment_orders
 add column recovery_due timestamptz,
 add column recovery_lease uuid,
 add column recovery_attempts integer not null default 0 check(recovery_attempts between 0 and 5),
 add column review_reason text;
update payment_orders set recovery_due=now()+interval '1 minute'
 where state in ('confirming','refunding') and review_at is null;
create index payment_recovery_due on payment_orders(mode,recovery_due,id)
 where review_at is null and state in ('confirming','refunding');
create index payment_unsettled on payment_orders(mode,created_at)
 where review_at is not null or state in ('confirming','refunding');

-- Retain financial facts only. Do not copy identity, provider keys or chat data.
create table payment_evidence(
 seq bigint generated always as identity primary key,
 order_id uuid not null, mode text not null, state text not null,
 amount int not null, remaining int not null, vat int,
 approved_at timestamptz, refunded_at timestamptz,review_at timestamptz,
 review_reason text, detached boolean not null,
 recorded_at timestamptz not null default clock_timestamp()
);
create index evidence_order on payment_evidence(order_id,seq);
create table closing_history(
 seq bigint generated always as identity primary key,
 day date not null, previous jsonb, replacement jsonb,
 operator_name text not null, db_actor text not null default session_user,
 recorded_at timestamptz not null default clock_timestamp()
);
alter table payment_evidence enable row level security;
alter table closing_history enable row level security;
revoke all on payment_evidence,closing_history from public,anon,authenticated;

create function payment_transition() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and old.owner_id is not null and new.owner_id is null and
 (old.review_at is not null or new.review_at is not null) then
   raise exception 'unresolved payment review' using errcode='23514';
 end if;
 if tg_op='INSERT' or old.state is distinct from new.state then
   new.recovery_due:=case when new.state in ('confirming','refunding') then now()+interval '1 minute' end;
   new.recovery_attempts:=0;
   new.recovery_lease:=null;
 end if;
 if new.review_at is not null then
   new.recovery_due:=null;
   new.recovery_lease:=null;
   new.review_reason:=coalesce(new.review_reason,'provider_review');
 else
   new.review_reason:=null;
 end if;
 return new;
end $$;
create trigger payment_transition before insert or update on payment_orders
 for each row execute function payment_transition();

create function capture_payment() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and (old.state,old.owner_id,old.review_at,old.review_reason)
 is not distinct from (new.state,new.owner_id,new.review_at,new.review_reason) then return new; end if;
 if new.state in ('paid','refunded','refunding','confirming') or new.review_at is not null or new.state='failed' and new.payment_key is not null then
 insert into public.payment_evidence(order_id,mode,state,amount,remaining,vat,approved_at,refunded_at,review_at,review_reason,detached)
 values(new.id,new.mode,new.state,new.amount,new.remaining,new.vat,new.approved_at,new.refunded_at,new.review_at,new.review_reason,new.owner_id is null);
 end if;
 return new;
end $$;
create trigger capture_payment after insert or update on payment_orders
 for each row execute function capture_payment();
insert into payment_evidence(order_id,mode,state,amount,remaining,vat,approved_at,refunded_at,review_at,review_reason,detached)
select id,mode,state,amount,remaining,vat,approved_at,refunded_at,review_at,review_reason,owner_id is null
from payment_orders where approved_at is not null or review_at is not null or state in ('confirming','refunding');

create function cash_blocked(d date) returns boolean language sql stable set search_path='' as $$
 select exists(select from public.payment_orders where mode='live' and
 (review_at is not null or (state in ('confirming','refunding') and created_at<((d+1)::timestamp at time zone 'Asia/Seoul'))))
$$;
create function guard_closing() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op<>'DELETE' and public.cash_blocked(new.day) then
  raise exception 'unresolved live payments' using errcode='23514';
 end if;
 insert into public.closing_history(day,previous,replacement,operator_name)
 values(coalesce(new.day,old.day),to_jsonb(old),to_jsonb(new),coalesce(nullif(current_setting('lucid.operator',true),''),session_user));
 return coalesce(new,old);
end $$;
create trigger guard_closing after insert or update or delete on finance_closings
 for each row execute function guard_closing();
revoke execute on function payment_transition(),capture_payment(),guard_closing(),cash_blocked(date) from public,anon,authenticated;
