import { snapshot } from "../../../../lib/monitor";
import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { finance } from "../../../../lib/finance";
import { mode } from "../../../../lib/payments";
import { access, environment } from "../../../../lib/admin";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { database, owner } from "../../../../lib/history";
import { event, limits, totals } from "../../../../lib/guard";
import { status } from "../../../../lib/studio";

async function operations(req: Request) {
  const user = await owner(req, true);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const input =
    req.method === "PATCH"
      ? z
          .strictObject({
            paused: z.boolean(),
            reason: z.string().trim().min(1).max(200),
          })
          .safeParse(await req.json().catch(() => null))
      : null;
  return database().transaction(async (tx) => {
    const roles = await access(tx, user);
    if (!roles.analytics && !roles.control) return status(403);
    if (input) {
      if (!input.success) return status(400);
      if (!roles.control) return status(403);
      await tx.execute(
        sql`insert into admin_versions(environment,section,published,config,actor,reason) values(${environment()},'control',true,${JSON.stringify({ paused: input.data.paused })}::jsonb,${user},${input.data.reason})`,
      );
      await tx.execute(sql`update ai_control set paused=${input.data.paused}`);
      await event(tx, user, input.data.paused ? "pause" : "resume");
      return status(204);
    }
    const [control] = await tx.execute(sql`select paused from ai_control`);
    if (!roles.analytics) return Response.json(control);
    const params = new URL(req.url).searchParams;
    const dates = z
      .object({ from: z.iso.date(), to: z.iso.date() })
      .safeParse(Object.fromEntries(params));
    if (
      (params.has("from") || params.has("to")) &&
      (!dates.success ||
        dates.data.from > dates.data.to ||
        Date.parse(dates.data.to) - Date.parse(dates.data.from) >
          365 * 86400000)
    )
      return status(400);
    const period = dates.success
      ? sql`created_at>=(${dates.data.from}::date::timestamp at time zone 'Asia/Seoul') and created_at<((${dates.data.to}::date+1)::timestamp at time zone 'Asia/Seoul')`
      : sql`created_at>now()-interval '24 hours'`;
    const [traffic] = await tx.execute(
      sql`select count(distinct owner_id)::int users,count(*)::int turns,count(*) filter(where usage->>'trial'='true')::int trials,coalesce(sum(credits),0) charged from generation_logs where status='complete' and ${period}`,
    );
    const daily = await tx.execute(
      sql`select to_char(created_at at time zone 'Asia/Seoul','YYYY-MM-DD') as day,count(*)::int turns,sum(credits) credits from generation_logs where status='complete' and ${period} group by 1 order by 1`,
    );
    const works =
      await tx.execute(sql`with readers as (select chat_id,count(*) n from chat_turns where status='complete' and ${period} group by chat_id)
 select e.content->>'title' title,sum(n) turns,count(distinct c.owner_id) users,count(*) rooms,count(*) filter(where n>=10) reach10,count(*) filter(where n>=30) reach30,count(*) filter(where n>=100) reach100
 from readers join chats c on c.id=chat_id join works w on w.id::text=c.opening->>'workId' join editions e on e.work_id=w.id and e.version=w.published where c.opening->>'preview'='false' group by w.id,e.content->>'title' order by turns desc limit 20`);
    const [pulse] = await tx.execute(
      sql`select seen,seen>now()-interval '90 seconds' online from worker_pulse where mode=${process.env.CHAT_MODE === "claude" ? "claude" : "mock"}`,
    );
    const [memoryQueue] = await tx.execute(
      sql`select count(*) filter(where attempts>1)::int retries,extract(epoch from now()-min(next_attempt_at) filter(where next_attempt_at<=now() and attempts<5 and (lease is null or expires_at<=now())))::int lag_seconds,count(*) filter(where lease is not null and expires_at>now())::int running, count(*) filter(where attempts>=5 and (lease is null or expires_at<=now()))::int exhausted, count(*) filter(where attempts<5 and (lease is null or expires_at<=now()) and next_attempt_at<=now())::int ready, count(*) filter(where attempts<5 and (lease is null or expires_at<=now()) and next_attempt_at>now())::int waiting from memory_segments where result is null`,
    );
    const spend = await totals(tx);
    const cap = limits();
    const summary = await tx.execute(sql`
    with calls as (
      select model,stage,response_model,actual,fx,reserved,success,charged,paid_krw,
        (finished_at is null and actual is null and success is null and created_at>now()-interval '2 minutes') inflight,
        extract(epoch from (finished_at-created_at))*1000 ms,
        (token_counts->>'input')::bigint normal,
        (token_counts->>'read')::bigint cached,
        (token_counts->>'write')::bigint written,
        (token_counts->>'output')::bigint emitted
      from ai_spend where ${period}
    ), grouped as (
      select grouping(stage) as by_response,model,stage,response_model,
        count(*) filter(where success=false) failures,count(*) calls,count(*) filter(where success) successes,
        count(*) filter(where actual is null) unknown,count(*) filter(where inflight) running,
        count(*) filter(where charged is not null) turns,
        count(*) filter(where charged is not null and paid_krw is null) legacy,
        coalesce(sum(charged),0) credits, sum(paid_krw) paid,
        sum(coalesce(actual,0)*fx::numeric)/1e9 known_krw,
        sum(case when actual is null then reserved*fx::numeric else 0 end)/1e9 reserved_krw,
        avg(ms)::int average_ms,
        count(cached) measured,count(*) filter(where cached>0) hits,
        sum(cached) cache_read,sum(written) cache_write,sum(emitted) output_total,
        sum(normal+cached+written) input_total
      from calls group by grouping sets ((model,stage),(response_model))
    )
    select *,
      100.0*cache_read/nullif(input_total,0) token_hit_pct,
      100.0*hits/nullif(measured,0) call_hit_pct,
      case when unknown=running then known_krw/nullif(turns,0) end turn_cost,
      case when legacy=0 and unknown=running then (paid/1.1-paid*0.03-known_krw)/nullif(turns,0) end turn_margin,
      case when legacy=0 and unknown=running then 100*(paid/1.1-paid*0.03-known_krw)/nullif(paid,0) end margin_pct
      from grouped order by response_model,model,stage`);
    const models = summary.filter((m) => !m.by_response);
    const economics = summary.filter((m) => m.by_response);
    // Credits are not cash receipts. Include all auxiliary costs once in the scenario.
    const credits = Number(traffic.charged);
    const cost = models.reduce(
      (sum, m) => sum + Number(m.known_krw) + Number(m.reserved_krw),
      0,
    );
    const scenario = {
      credits,
      estimatedMarginKrw: credits / 1.1 - credits * 0.03 - cost,
    };
    const events = await tx.execute(
      sql`select reason,count(*)::int n,max(created_at) latest from ai_events where ${period} group by reason order by latest desc`,
    );
    const [reservations] = await tx.execute(
      sql`select count(*) filter(where status='pending') pending,coalesce(sum(credits) filter(where status='pending'),0) held,coalesce(sum(credits) filter(where status in ('aborted','failed')),0) released from generation_logs where ${period}`,
    );
    const [reviews] = await tx.execute(
      sql`select count(*) filter(where review_at is not null)::int n,
 count(*) filter(where recovery_due<=now() and review_at is null)::int due,
 coalesce((select seen>now()-interval '90 seconds' from worker_pulse where mode=${"payments:" + mode()}),false) online
 from payment_orders where mode=${mode() ?? "live"} and (review_at is not null or state in ('confirming','refunding'))`,
    );
    return Response.json(
      {
        ...control,
        limits: cap,
        protection: await snapshot(tx),
        spend,
        models,
        economics,
        sampledAt: new Date().toISOString(),
        scenario,
        events,
        reservations,
        memoryQueue,
        cash: {
          ...(await finance(tx, dates.success ? dates.data : undefined)),
          mode: mode(),
          reviews: reviews.n,
          recoveryDue: reviews.due,
          recoveryOnline: reviews.online,
        },
        traffic,
        daily,
        works,
        pulse: pulse ?? null,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}

export const GET = protectedRoute(operations);
export const PATCH = protectedRoute(operations);
