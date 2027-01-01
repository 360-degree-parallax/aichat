import { sql } from "drizzle-orm";
export { network } from "./security";
import { estimate } from "./cost";
import { database } from "./history";
import type { Tx } from "./rooms";

function setting(key: string, fallback: number) {
  const n = Number(process.env[key] ?? fallback);
  if (!Number.isSafeInteger(n) || n < 0 || n > 1e9)
    throw Error("Invalid " + key);
  return n;
}
export function limits() {
  return {
    day: setting("AI_DAILY_KRW", 50000),
    month: setting("AI_MONTHLY_KRW", 500000),
    fx: setting("AI_USD_KRW", 1400),
  };
}
export async function event(
  tx: Tx,
  user: string,
  reason: string,
  ip: string | null = null,
) {
  await tx.execute(
    sql`insert into ai_events(owner_id,reason,network) values(${user},${reason},${ip})`,
  );
}
export async function gate(
  tx: Tx,
  user: string,
  ip: string,
  model: string,
  verified: boolean,
  created: string,
) {
  const deny = async (reason: string, status = 429) => {
    await event(tx, user, reason);
    return Response.json({ error: reason }, { status });
  };
  if (!verified && model !== "claude-haiku-5-5")
    return deny("guest_haiku_only", 403);
  if (
    model === "claude-opus-5-5" &&
    !(
      Date.now() - Date.parse(created) >=
      setting("OPUS_MIN_HOURS", 24) * 3600000
    )
  )
    return deny("opus_wait", 403);
  await tx.execute(sql`select pg_advisory_xact_lock(16,hashtext(${ip}))`);
  const [row] = await tx.execute(sql`select
 count(*) filter(where network=${ip})::int as network,
 count(*) filter(where owner_id=${user})::int as account
 from ai_events where reason='admit' and created_at>clock_timestamp()-interval '1 minute'`);
  if (Number(row.network) >= setting("AI_IP_RPM", 20))
    return deny("network_rate");
  if (Number(row.account) >= setting("AI_USER_RPM", 10))
    return deny("user_rate");
  const [recent] = await tx.execute(sql`select bool_or(status='pending') busy,
 count(*) filter(where status in ('failed','aborted') and finished_at>now()-interval '1 minute')::int failures,count(*)::int n
 from generation_logs where owner_id=${user} and created_at>now()-interval '24 hours'`);
  if (recent.busy) return deny("busy", 409);
  if (Number(recent.failures) >= 3) return deny("cooldown");
  if (Number(recent.n) >= 100) return deny("daily_rate");
  if (!verified) {
    const [trial] =
      await tx.execute(sql`select count(*)::int n from ai_events where reason='trial' and
 (owner_id=${user} or (network=${ip} and created_at>now()-interval '24 hours'))`);
    if (Number(trial.n) >= 3) return deny("trial_limit");
  }
  const [control] = await tx.execute(sql`select paused from ai_control`);
  if (control.paused) return deny("paused", 503);
  await event(tx, user, "admit", ip);
  if (!verified) await event(tx, user, "trial", ip);
}
export async function totals(tx: Tx) {
  const [row] =
    await tx.execute(sql`with bounds as (select (statement_timestamp() at time zone 'Asia/Seoul')::date d)
 select coalesce(sum(amount) filter(where day>=d),0)::text daily,
 coalesce(sum(amount),0)::text monthly
 from ai_budget_daily,bounds where day>=date_trunc('month',d::timestamp)::date`);
  return { daily: Number(row.daily) / 1e9, monthly: Number(row.monthly) / 1e9 };
}
export async function revenueBudget(tx: Tx) {
  const base = setting("AI_BASE_KRW", 50000),
    percent = setting("AI_REVENUE_PERCENT", 70);
  if (percent > 100) throw Error("Invalid AI_REVENUE_PERCENT");
  const [r] = await tx.execute(
    sql`select coalesce(sum(gross-refunds-vat),0) revenue from cash_daily where day between date_trunc('month',now() at time zone 'Asia/Seoul')::date and (now() at time zone 'Asia/Seoul')::date`,
  );
  const revenue = Number(r.revenue);
  return {
    base,
    percent,
    revenue,
    effective: Math.min(
      limits().month,
      base + Math.floor((Math.max(0, revenue) * percent) / 100),
    ),
  };
}
// Each call is admitted separately. Unknown usage retains its conservative reservation.
export async function reserve(
  tx: Tx,
  user: string,
  id: string,
  stage: "chat" | "relationship" | "summary" | "import",
  model: string,
  input: number,
  output: number,
  turnId: string = id,
) {
  const [control] = await tx.execute(
    sql`select paused from ai_control for update`,
  );
  const { fx, day } = limits();
  const rates = estimate(model, { inputTokens: 0, outputTokens: 0 }).rates;
  const deny = async (reason: string) => {
    await event(tx, user, reason);
    return false;
  };
  if (!control || control.paused) return deny("paused");
  if (!fx || !rates || !rates.input || !rates.output)
    return deny("missing_rates");
  const reserved = Math.ceil(
    1000 *
      ((input + 1024) * Math.max(rates.input, rates.read, rates.write) +
        output * rates.output),
  );
  const cost = (reserved * fx) / 1e9;
  const { daily, monthly } = await totals(tx);
  const { effective: month } = await revenueBudget(tx);
  if (daily + cost > day || monthly + cost > month) return deny("budget");
  const added = await tx.execute(
    sql`insert into ai_spend(owner_id,request_id,stage,model,fx,reserved,response_model) values(${user},${id},${stage},${model},${fx},${reserved},coalesce((select model from generation_logs where owner_id=${user} and request_id=${turnId}),case when ${stage}::text='chat' then ${model}::text end)) on conflict do nothing returning id`,
  );
  if (!added.length) return false;
  for (const [period, total, limit] of [
    ["day", daily, day],
    ["month", monthly, month],
  ] as const)
    for (const percent of [50, 80, 95]) {
      const threshold = (limit * percent) / 100;
      if (total < threshold && total + cost >= threshold)
        await event(tx, user, period + "_" + percent);
    }
  return true;
}
export async function authorize(
  user: string,
  id: string,
  stage: "chat" | "relationship" | "import",
  model: string,
  input: number,
  output: number,
) {
  if (
    !(await database().transaction((tx) =>
      reserve(tx, user, id, stage, model, input, output),
    ))
  )
    throw Error("AI unavailable");
}
