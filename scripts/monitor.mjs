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
import { setTimeout as sleep } from "node:timers/promises";
import { sql } from "drizzle-orm";
const { database } = await import("../src/lib/history.ts");
const { scan, notify } = await import("../src/lib/monitor.ts");
const db = database();
let down = false;
do {
  try {
    const pending = await db.transaction(scan);
    if (down && (await notify("monitor", false).catch(() => false)))
      down = false;
    for (const event of pending) {
      if (await notify(event.issue, event.active).catch(() => false))
        await db.execute(
          sql`update ops_alerts set delivered=true where issue=${event.issue} and retry_at=${event.stamp}::timestamptz`,
        );
      else console.error("alert_pending", event.issue);
    }
  } catch {
    console.error("monitor_failed");
    if (!down) down = await notify("monitor", true).catch(() => false);
    process.exitCode = 1;
  }
  if (process.argv.includes("--once")) break;
  await sleep(10000);
} while (true);
await db.$client.end();
