import { registerHooks } from "node:module";
// Node 24 strips TypeScript but requires explicit extensions outside Next.
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      context.parentURL?.includes("/src/lib/") &&
      !specifier.endsWith(".ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
import { sql } from "drizzle-orm";
const { database } = await import("../src/lib/history.ts");
const { mode, pay } = await import("../src/lib/payments.ts");
if (!mode()) throw Error("Payment mode is disabled");
const db = database();
try {
  const jobs = await db.execute(
    sql`select id,owner_id,state,payment_key,amount from payment_orders where mode=${mode()} and state in ('confirming','refunding') order by created_at limit 100`,
  );
  for (const j of jobs) {
    try {
      const r = await pay(
        j.owner_id,
        j.state === "confirming"
          ? {
              action: "confirm",
              orderId: j.id,
              paymentKey: j.payment_key,
              amount: j.amount,
            }
          : { action: "refund", orderId: j.id },
      );
      if (!r.ok) throw Error();
    } catch {
      console.error("Review order", j.id);
      process.exitCode = 1;
    }
  }
} finally {
  await db.$client.end();
}
