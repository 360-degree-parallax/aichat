import { sql } from "drizzle-orm";
import type { Tx } from "./rooms";

// Cash basis, Korean calendar days. Recheck signed totals on every read so
// a late confirmation invalidates an earlier close instead of hiding the gap.
export async function finance(tx: Tx, dates?: { from: string; to: string }) {
  const today = sql`(now() at time zone 'Asia/Seoul')::date`;
  const start = dates ? sql`${dates.from}::date` : today;
  const end = dates ? sql`${dates.to}::date` : today;
  const [row] = await tx.execute(sql`with days as (
 select ${start}+i as day from generate_series(0,${end}-${start}) i
 ), totals as (
 select d.day,coalesce(c.gross,0) gross,coalesce(c.refunds,0) refunds,coalesce(c.vat,0) vat,
 f.fee,f.ai,not cash_blocked(d.day) and f.day is not null and d.day<${today} and f.gross=coalesce(c.gross,0)
 and f.refunds=coalesce(c.refunds,0) and f.vat=coalesce(c.vat,0) as closed
 from days d left join cash_daily c using(day) left join finance_closings f using(day))
 select sum(gross) gross,sum(refunds) refunds,sum(vat) vat,sum(gross-refunds) net,
 count(*) filter(where not closed)::int pending,
 case when bool_and(closed) then sum(fee) end fee,
 case when bool_and(closed) then sum(ai) end ai,
 case when bool_and(closed) then sum(gross-refunds-vat-fee-ai) end margin
 from totals`);
  return row;
}
