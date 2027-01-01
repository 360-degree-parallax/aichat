-- Exact KST budget counters. Use the same units as ai_spend.actual * fx.
create table public.ai_budget_daily(
 day date primary key,
 amount numeric not null check(amount>=0)
);
alter table public.ai_budget_daily enable row level security;
revoke all on public.ai_budget_daily from public,anon,authenticated;

create function public.track_ai_budget() returns trigger language plpgsql set search_path='' as $$
declare
 prev_day date; next_day date;
 prev_amount numeric; next_amount numeric;
begin
 if tg_op='INSERT' then
   insert into public.ai_budget_daily(day,amount)
    select (created_at at time zone 'Asia/Seoul')::date,sum(coalesce(actual,reserved)*fx::numeric)
    from new_costs group by 1 order by 1
    on conflict(day) do update set amount=ai_budget_daily.amount+excluded.amount;
   return null;
 end if;
 if tg_op='TRUNCATE' then
   truncate public.ai_budget_daily;
   return null;
 end if;
 if tg_op<>'INSERT' then
   prev_day:=(old.created_at at time zone 'Asia/Seoul')::date;
   prev_amount:=coalesce(old.actual,old.reserved)*old.fx::numeric;
 end if;
 if tg_op<>'DELETE' then
   next_day:=(new.created_at at time zone 'Asia/Seoul')::date;
   next_amount:=coalesce(new.actual,new.reserved)*new.fx::numeric;
 end if;
 if prev_day=next_day then
   if prev_amount=next_amount then return null; end if;
   update public.ai_budget_daily set amount=amount+next_amount-prev_amount where day=prev_day;
   if not found then raise exception 'missing budget day'; end if;
   return null;
 end if;
 if prev_day is not null then
   update public.ai_budget_daily set amount=amount-prev_amount where day=prev_day;
   if not found then raise exception 'missing budget day'; end if;
 end if;
 if next_day is not null then
   insert into public.ai_budget_daily(day,amount) values(next_day,next_amount)
    on conflict(day) do update set amount=ai_budget_daily.amount+excluded.amount;
 end if;
 return null;
end $$;
revoke execute on function public.track_ai_budget() from public,anon,authenticated;

-- Hold writers only during the initial backfill and trigger installation.
do $$
begin
 lock table public.ai_spend in share row exclusive mode;
 insert into public.ai_budget_daily
 select (created_at at time zone 'Asia/Seoul')::date,sum(coalesce(actual,reserved)*fx::numeric)
 from public.ai_spend group by 1;
 create trigger add_ai_budget after insert on public.ai_spend
 referencing new table as new_costs for each statement execute function public.track_ai_budget();
 create trigger track_ai_budget after delete or update of actual,reserved,fx,created_at
 on public.ai_spend for each row execute function public.track_ai_budget();
 create trigger reset_ai_budget after truncate on public.ai_spend
 for each statement execute function public.track_ai_budget();
end $$;
