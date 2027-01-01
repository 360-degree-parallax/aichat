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
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
  ).DB_URL;
}
if (process.env.CHAT_MODE === "claude" && !process.env.ANTHROPIC_API_KEY)
  throw Error("Missing Claude key");
const { runJob } = await import("../src/lib/hierarchy.ts");
const { database } = await import("../src/lib/history.ts");
const { sql } = await import("drizzle-orm");
let lastPulse = 0;
const once = process.argv.includes("--once");
let stop = false,
  delay = 0;
for (const sig of ["SIGTERM", "SIGINT"])
  process.on(sig, () => {
    stop = true;
  });
do {
  try {
    if (!once && Date.now() - lastPulse > 15000) {
      await database().execute(
        sql`insert into worker_pulse(mode,seen) values(${process.env.CHAT_MODE === "claude" ? "claude" : "mock"},now()) on conflict(mode) do update set seen=excluded.seen`,
      );
      lastPulse = Date.now();
    }
    const state = await runJob();
    if (once && state === "failed") process.exitCode = 1;
    if (once || state !== "idle") console.log("memory", state);
    delay = state === "idle" ? 2000 : 0;
  } catch {
    console.error("memory worker transaction failed");
    if (once) process.exitCode = 1;
    delay = Math.min(30000, Math.max(1000, delay * 2));
  }
  if (!stop && !once && delay) await sleep(delay);
} while (!stop && !once);
await database().$client.end();
