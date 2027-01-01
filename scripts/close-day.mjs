import postgres from "postgres";
import { z } from "zod";
import { readFileSync } from "node:fs";
const entry = z.strictObject({
  day: z.iso.date(),
  gross: z.int().nonnegative(),
  refunds: z.int().nonnegative(),
  vat: z.int(),
  fee: z.int(),
  ai: z.int().nonnegative(),
  reference: z.string().trim().min(1).max(150),
});
if (!process.env.DATABASE_URL || !process.argv[2])
  throw Error("DATABASE_URL and settlement JSON file required");
const rows = z
  .array(entry)
  .min(1)
  .parse(JSON.parse(readFileSync(process.argv[2], "utf8")));
const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  await db.begin(async (tx) => {
    const operator = z
      .string()
      .trim()
      .min(1)
      .max(100)
      .parse(process.env.FINANCE_OPERATOR);
    await tx`set local lock_timeout='5s'`;
    await tx`lock table payment_orders in share mode`;
    await tx`select set_config('lucid.operator',${operator},true)`;
    for (const r of rows) {
      const posted =
        await tx`insert into finance_closings(day,gross,refunds,vat,fee,ai,reference)
 select ${r.day}::date,${r.gross},${r.refunds},${r.vat},${r.fee},${r.ai},${r.reference}
 from (select ${r.day}::date as day) d left join cash_daily c using(day)
 where d.day<(now() at time zone 'Asia/Seoul')::date and coalesce(c.gross,0)=${r.gross} and coalesce(c.refunds,0)=${r.refunds} and coalesce(c.vat,0)=${r.vat}
 on conflict(day) do update set gross=excluded.gross,refunds=excluded.refunds,vat=excluded.vat,fee=excluded.fee,ai=excluded.ai,reference=excluded.reference,recorded_at=now()
 returning day`;
      if (!posted.length)
        throw Error("Unfinished day or settlement mismatch: " + r.day);
    }
  });
  console.log("Closed days", rows.length);
} finally {
  await db.end();
}
