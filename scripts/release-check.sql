-- Run with psql -X -v ON_ERROR_STOP=1 -f scripts/release-check.sql
-- Read-only aggregate checks. Use a privileged reporting role on a recent
-- snapshot with complete rows (RLS-filtered results are not meaningful).
begin transaction isolation level repeatable read read only;
set local statement_timeout='60s';
set local lock_timeout='2s';
set local search_path=pg_catalog,public;
set local row_security=off;

with ledger_totals as (
 select owner_id,sum(delta) amount from ledger group by owner_id
), holds as (
 select owner_id,sum(credits) amount from (
 select owner_id,credits from generation_logs where status='pending'
 union all select owner_id,amount from payment_orders where state='refunding'
 ) q group by owner_id
), lots as (
 select owner_id,sum(remaining) amount from payment_orders
 where state in ('paid','refunding') group by owner_id
)
select count(*) filter(where w.balance<>coalesce(l.amount,0)) balance_mismatch,
 count(*) filter(where w.held<>coalesce(h.amount,0)) held_mismatch,
 count(*) filter(where w.balance<coalesce(p.amount,0)) paid_lot_shortfall
 from wallets w left join ledger_totals l using(owner_id)
 left join holds h using(owner_id) left join lots p using(owner_id);

select count(*) filter(where
 (o.approved_at is not null)<>(t.id is not null)
 or (o.refunded_at is not null)<>(r.id is not null)
 or t.delta<>o.amount or r.delta<>-o.amount
 or (o.state in ('paid','refunding','refunded'))<>(o.approved_at is not null)
 or (o.state='refunded')<>(o.refunded_at is not null)
 or (o.state='refunded' and o.remaining<>0)
 or (o.state='refunding' and o.remaining<>o.amount)
 or (o.approved_at is not null and o.vat is null)) order_mismatch,
 count(*) filter(where o.review_at is not null) needs_review,
 count(*) filter(where o.state in ('confirming','refunding')) in_flight
from payment_orders o
left join ledger t on t.owner_id=o.owner_id and t.external_key='topup:'||o.id and t.kind='topup'
left join ledger r on r.owner_id=o.owner_id and r.external_key='refund:'||o.id and r.kind='refund'
where o.owner_id is not null;

select count(*) filter(where owner_id is null and review_at is not null) orphan_reviews,
 count(*) filter(where owner_id is null and approved_at is not null) detached_orders
from payment_orders;

select count(*) as charge_mismatch from generation_logs g
full join (select * from ledger where kind='charge') l using(owner_id,request_id)
where (coalesce(g.status='complete' and g.credits>0,false)<>(l.id is not null))
 or l.delta<>-g.credits;

select count(*) as closing_mismatch from finance_closings f left join cash_daily c using(day)
where f.gross<>coalesce(c.gross,0) or f.refunds<>coalesce(c.refunds,0) or f.vat<>coalesce(c.vat,0);

select
 (select count(*) from generation_logs where status='pending' and created_at<=now()-interval '2 minutes') stale_generations,
 (select count(*) from chat_turns where status='pending' and created_at<=now()-interval '2 minutes') stale_turns,
 (select count(*) from chats c where head is not null and not exists(select from chat_turns t where t.chat_id=c.id and t.request_id=c.head and t.status='complete')) bad_heads,
 (select count(*) from memory_segments where result is null and attempts>=5 and (lease is null or expires_at<=now())) exhausted,
 (select count(*) from ai_spend where actual is null and created_at<now()-interval '5 minutes') unknown_costs;

select count(*) filter(where not relrowsecurity) tables_without_rls
from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p');
select count(*) filter(where recovery_due<=now()) recovery_due,
 count(*) filter(where review_at is null and recovery_due is null) unscheduled,
 count(*) filter(where review_reason='retry_limit') retry_exhausted
 from payment_orders where state in ('confirming','refunding');
select count(*) as blocked_closings from finance_closings where cash_blocked(day);

-- A deleted room can legitimately leave generation/accounting logs behind.
-- Check from retained turns to logs only. Parent ids must precede children.
select count(*) filter(where g.request_id is null or g.model<>t.model or
  (g.status<>t.status and not (t.status='pending' and g.status='aborted'))) turn_log_mismatch,
 count(*) filter(where (t.status='complete' and nullif(btrim(t.answer),'') is null)
  or (t.status<>'complete' and t.answer is not null)) answer_mismatch,
 count(*) filter(where t.parent_id is not null and
   (p.id is null or p.id>=t.id or p.status<>'complete')) broken_parent
from chat_turns t left join generation_logs g using(owner_id,request_id)
 left join chat_turns p on p.chat_id=t.chat_id and p.request_id=t.parent_id;
select count(*) as broken_memory from memory_segments m
 left join chat_turns t on t.chat_id=m.chat_id and t.request_id=m.end_id
 where t.status is distinct from 'complete';
select count(*) as ledger_chain_mismatch from (
 select balance_after,sum(delta) over(partition by owner_id order by id) expected from ledger
) entries where balance_after<>expected;
select count(*) unpaid_unlocks from realm_unlocks u
 left join ledger l on l.owner_id=u.owner_id and l.external_key='unlock:'||u.realm_id and l.kind='unlock'
 where l.delta is distinct from -u.price;
select count(*) orphan_payment_entries from ledger l where kind in ('topup','refund')
 and not exists(select from payment_orders o where o.owner_id=l.owner_id and l.external_key=l.kind||':'||o.id);
select count(*) missing_payment_evidence from payment_orders o
 where (o.approved_at is not null or o.review_at is not null)
 and not exists(select from payment_evidence e where e.order_id=o.id and e.amount=o.amount
  and e.mode=o.mode and e.state=o.state and e.detached=(o.owner_id is null));
select count(*) paid_charge_mismatch from ai_spend s
 left join generation_logs g using(owner_id,request_id)
 where s.paid_krw is not null and (s.stage<>'chat' or s.charged is null or
 (s.owner_id is not null and (g.status is distinct from 'complete' or g.credits is distinct from s.charged)));
with expected as (
 select (created_at at time zone 'Asia/Seoul')::date as day,sum(coalesce(actual,reserved)*fx::numeric) amount from ai_spend group by 1
)
select count(*) budget_drift from expected e full join ai_budget_daily d using(day)
 where coalesce(e.amount,0)<>coalesce(d.amount,0);
rollback;
