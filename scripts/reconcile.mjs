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
const { mode, recoverOne } = await import("../src/lib/payments.ts");
import { setTimeout as sleep } from "node:timers/promises";
if (!mode()) throw Error("Payment mode is disabled");
const db = database(),
  watch = process.argv.includes("--watch");
let stop = false,
  processed = 0,
  lastPulse = 0;
for (const sig of ["SIGTERM", "SIGINT"])
  process.on(sig, () => {
    stop = true;
  });
try {
  while (!stop && (watch || processed < 100)) {
    try {
      if (watch && Date.now() - lastPulse > 15000) {
        await db.execute(
          sql`insert into worker_pulse(mode,seen) values(${"payments:" + mode()},now()) on conflict(mode) do update set seen=excluded.seen`,
        );
        lastPulse = Date.now();
      }
      const state = await recoverOne();
      if (state === "idle") {
        if (!watch) break;
        await sleep(5000);
        continue;
      }
      processed++;
      if (state === "review" || state === "deferred") {
        console.error("payment recovery", state);
        if (!watch) process.exitCode = 1;
      } else console.log("payment recovery", state);
    } catch {
      console.error("payment recovery database error");
      if (!watch) {
        process.exitCode = 1;
        break;
      }
      await sleep(10000);
    }
  }
} finally {
  await db.$client.end();
}
