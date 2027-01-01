import { sql } from "drizzle-orm";
import { z } from "zod";
import { database, owner } from "../../../../lib/history";
import { event, limits, totals } from "../../../../lib/guard";
import { status } from "../../../../lib/studio";

async function operations(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const input =
    req.method === "PATCH"
      ? z
          .strictObject({ paused: z.boolean() })
          .safeParse(await req.json().catch(() => null))
      : null;
  return database().transaction(async (tx) => {
    if (
      !(
        await tx.execute(
          sql`select 1 from moderators where id=${user} for share`,
        )
      ).length
    )
      return status(403);
    if (input) {
      if (!input.success) return status(400);
      await tx.execute(sql`update ai_control set paused=${input.data.paused}`);
      await event(tx, user, input.data.paused ? "pause" : "resume");
      return status(204);
    }
    const [memoryQueue] = await tx.execute(
      sql`select count(*) filter(where lease is not null and expires_at>now())::int running, count(*) filter(where attempts>=5 and (lease is null or expires_at<=now()))::int exhausted, count(*) filter(where attempts<5 and (lease is null or expires_at<=now()) and next_attempt_at<=now())::int ready, count(*) filter(where attempts<5 and (lease is null or expires_at<=now()) and next_attempt_at>now())::int waiting from memory_segments where result is null`,
    );
    const [control] = await tx.execute(sql`select paused from ai_control`);
    const spend = await totals(tx);
    const cap = limits();
    const models = await tx.execute(sql`with usage as (
 select model,stage,count(*) calls,count(*) filter(where success) successes,
 count(*) filter(where actual is null) unknown,
 sum(coalesce(actual,0)*fx::numeric)/1e9 known_krw,
 sum(case when actual is null then reserved*fx::numeric else 0 end)/1e9 reserved_krw,
 avg(extract(epoch from (finished_at-created_at))*1000)::int average_ms
 from ai_spend where created_at>now()-interval '24 hours' group by model,stage
 ), credits as (
 select model,sum(credits) charged from generation_logs where status='complete' and created_at>now()-interval '24 hours' group by model
 ), cache as (
 select model,stage,sum((tokens->>'read')::bigint) cache_read,sum((tokens->>'input')::bigint+(tokens->>'write')::bigint+(tokens->>'read')::bigint) input_total from model_attempts where created_at>now()-interval '24 hours' group by model,stage
 )
 select usage.*,coalesce(charged,0) credits,cache_read,input_total
 from usage left join credits on credits.model=usage.model and usage.stage='chat'
 left join cache on cache.model=usage.model and cache.stage=usage.stage order by usage.model,usage.stage`);
    // Credits are not cash receipts. Include all auxiliary costs once in the scenario.
    const credits = models.reduce((sum, m) => sum + Number(m.credits), 0);
    const cost = models.reduce(
      (sum, m) => sum + Number(m.known_krw) + Number(m.reserved_krw),
      0,
    );
    const scenario = {
      credits,
      estimatedMarginKrw: credits / 1.1 - credits * 0.03 - cost,
    };
    const events = await tx.execute(
      sql`select reason,count(*)::int n,max(created_at) latest from ai_events where created_at>now()-interval '24 hours' group by reason order by latest desc`,
    );
    const [reservations] = await tx.execute(
      sql`select count(*) filter(where status='pending') pending,coalesce(sum(credits) filter(where status='pending'),0) held,coalesce(sum(credits) filter(where status in ('aborted','failed')),0) released from generation_logs where created_at>now()-interval '24 hours'`,
    );
    return Response.json(
      {
        ...control,
        limits: cap,
        spend,
        models,
        scenario,
        events,
        reservations,
        memoryQueue,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}
export { operations as GET, operations as PATCH };
