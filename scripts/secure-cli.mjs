// Do not print thrown validation input, URLs, SQL or provider errors.
import { safeLog } from "../src/lib/security.ts";
try {
  const task = process.argv.splice(2, 1)[0];
  if (task === "close") await import("./close-day.mjs");
  else if (task === "memory") await import("./worker.mjs");
  else if (task === "payments") await import("./reconcile.mjs");
  else throw Error();
} catch (error) {
  safeLog("maintenance_failed", error);
  process.exitCode = 1;
}
