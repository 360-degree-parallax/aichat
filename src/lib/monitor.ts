import { sql } from "drizzle-orm";
import type { Tx } from "./rooms";
import { capacity } from "./traffic";
import { limits, revenueBudget, totals } from "./guard";

export async function snapshot(tx: Tx) {
  const providers = await tx.execute(
    sql`select provider,failures,retry_at,case when retry_at is null then '정상' when probe_until>now() then '복구 확인 중' when retry_at>now() then '차단' else '시험 요청 대기' end state from ai_providers order by provider`,
  );
  const rows = await tx.execute(sql`select model,
 count(*) filter(where started is null)::int waiting,
 count(*) filter(where started is not null and not done)::int running,
 count(*) filter(where started>now()-interval '60 seconds')::int rpm,
 coalesce(sum(tokens) filter(where started>now()-interval '60 seconds'),0)::text tpm
 from ai_slots where expires>now() group by model order by model`);
  const models = rows.map((r) => ({
    model: String(r.model),
    running: Number(r.running),
    waiting: Number(r.waiting),
    rpm: Number(r.rpm),
    tpm: Number(r.tpm),
    cap: capacity(String(r.model)),
  }));
  const budget = await revenueBudget(tx);
  const alerts = await tx.execute(
    sql`select issue,active,changed,delivered from ops_alerts order by active desc,changed desc`,
  );
  const [pulse] = await tx.execute(
    sql`select exists(select 1 from worker_pulse where mode='monitor' and seen>now()-interval '90 seconds') online`,
  );
  return { providers, models, budget, alerts, online: !!pulse.online };
}

export async function scan(tx: Tx) {
  const [lock] = await tx.execute(
    sql`select pg_try_advisory_xact_lock(29,1) ok`,
  );
  if (!lock.ok) return [];
  await tx.execute(
    sql`insert into worker_pulse(mode,seen) values('monitor',now()) on conflict(mode) do update set seen=excluded.seen`,
  );
  const { providers, models, budget } = await snapshot(tx);
  const spend = await totals(tx);
  const [health] = await tx.execute(sql`select
 not exists(select 1 from worker_pulse where mode=${process.env.CHAT_MODE === "claude" ? "claude" : "mock"} and seen>now()-interval '90 seconds') missing,
 exists(select 1 from memory_segments where result is null and (expires_at is null or expires_at<=now()) and (attempts>=5 or next_attempt_at<now()-interval '5 minutes')) lag,
 exists(select 1 from ai_events where reason='budget' and created_at>now()-interval '1 minute') denied`);
  const checks: Record<string, boolean> = {
    memory_worker:
      process.env.MEMORY_INLINE === "off" && Boolean(health.missing),
    memory_lag: Boolean(health.lag),
    budget:
      Boolean(health.denied) ||
      spend.monthly >= budget.effective * 0.9 ||
      spend.daily >= limits().day * 0.9,
    overload: models.some(
      (m) => m.waiting > 0 && m.waiting >= m.cap.queue * 0.8,
    ),
  };
  for (const p of providers) checks[String(p.provider)] = !!p.retry_at;
  for (const [issue, active] of Object.entries(checks)) {
    if (active)
      await tx.execute(sql`insert into ops_alerts(issue,active) values(${issue},true)
 on conflict(issue) do update set active=true,changed=now(),delivered=false,retry_at=now() where not ops_alerts.active`);
    else
      await tx.execute(
        sql`update ops_alerts set active=false,changed=now(),delivered=false,retry_at=now() where issue=${issue} and active`,
      );
  }
  return tx.execute(
    sql`update ops_alerts set retry_at=clock_timestamp()+interval '1 minute' where not delivered and retry_at<=now() returning issue,active,retry_at::text stamp`,
  );
}

export async function notify(issue: string, active: boolean) {
  const url = process.env.DISCORD_ALERT_WEBHOOK;
  if (!url) return false;
  if (!/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(url))
    throw Error("Invalid alert endpoint");
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: `[FEVER] ${active ? "경고" : "복구"} · ${issue}`,
      allowed_mentions: { parse: [] },
    }),
  });
  return response.ok;
}
