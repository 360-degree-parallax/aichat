import postgres from "postgres";
import { setTimeout as sleep } from "node:timers/promises";
import { safeLog } from "../src/lib/security.ts";
import { pathToFileURL } from "node:url";

export async function sweep(db, apply, env = process.env) {
  const days = (key, min, fallback) => {
    const n = Number(env[key] || (!apply ? fallback : NaN));
    if (!Number.isInteger(n) || n < min || n > 3650)
      throw Error("retention configuration");
    return n;
  };
  const events = days("PRIVACY_EVENT_DAYS", 2, 30),
    reports = days("PRIVACY_REPORT_DAYS", 1, 90);
  return db.begin(async (tx) => {
    await tx`set local statement_timeout='30s'`;
    await tx`set local lock_timeout='2s'`;
    if (apply) await tx`select pg_advisory_xact_lock(24,1)`;
    const batch = apply ? tx`limit 5000 for update skip locked` : tx``;
    const [result] = await tx`
   with w as (select subject from api_windows where expires<now() ${batch}),
   a as (select id from ai_events where created_at<now()-make_interval(days=>${events})
     and (network is not null or (owner_id is not null and reason<>'trial')) ${batch}),
   r as (select id from reports where resolved_at<now()-make_interval(days=>${reports})
     and not retention_hold and not exists(select from suspensions s where s.report_id=reports.id) ${batch})
   ${
     apply
       ? tx`,
   dw as (delete from api_windows using w where api_windows.subject=w.subject),
   da as (update ai_events set network=null,owner_id=case when reason='trial' then owner_id end from a where ai_events.id=a.id),
   dr as (delete from reports using r where reports.id=r.id)`
       : tx``
   }
   select (select count(*) from w) windows,(select count(*) from a) events,(select count(*) from r) reports`;
    return result;
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const watch = process.argv.includes("--watch"),
    apply = process.argv.includes("--apply");
  let db;
  try {
    if (
      !process.env.DATABASE_URL ||
      (watch && !apply) ||
      (apply && process.env.PRIVACY_ENABLED !== "true")
    )
      throw Error();
    db = postgres(process.env.DATABASE_URL, {
      max: 1,
      prepare: false,
      onnotice: () => {},
    });
    do {
      const counts = await sweep(db, apply);
      console.log(JSON.stringify({ apply, ...counts }));
      if (watch)
        await sleep(
          Object.values(counts).some((n) => Number(n) >= 5000) ? 1000 : 60000,
        );
    } while (watch);
  } catch (e) {
    safeLog("maintenance_failed", e);
    process.exitCode = 1;
  } finally {
    await db?.end();
  }
}
