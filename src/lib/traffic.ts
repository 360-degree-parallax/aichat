import { sql } from "drizzle-orm";
import { z } from "zod";
import { setTimeout as sleep } from "node:timers/promises";
import { database } from "./history";
import type { Tx } from "./rooms";

const settings = z.record(
  z.string(),
  z.strictObject({
    concurrent: z.int().min(1).max(500).default(8),
    queue: z.int().min(0).max(200).default(20),
    rpm: z.int().positive().default(120),
    tpm: z.int().positive().default(1000000),
  }),
);
export function capacity(model: string) {
  const cfg = settings.parse(JSON.parse(process.env.AI_MODEL_LIMITS || "{}"));
  return (
    cfg[model] ??
    cfg["*"] ?? { concurrent: 8, queue: 20, rpm: 120, tpm: 1000000 }
  );
}
export class Overload extends Error {}
// Serialize short admission transitions per provider. Never sleep or call AI inside a transaction.
export async function admit(
  tx: Tx,
  ticket: string,
  model: string,
  tokens: number,
  queue: boolean,
  polling = false,
) {
  const provider = model.startsWith("gemini-") ? "vertex" : "anthropic";
  const cap = capacity(model);
  const [p] = await tx.execute(sql`select epoch,retry_at is not null recovering,
 retry_at>clock_timestamp() or probe_until>clock_timestamp() blocked
 from ai_providers where provider=${provider} for update`);
  if (p.blocked || tokens > cap.tpm) return "reject";
  await tx.execute(
    sql`delete from ai_slots where provider=${provider} and expires<=clock_timestamp()`,
  );
  const [s] = await tx.execute(sql`select
 count(*) filter(where started is not null and not done)::int running,
 count(*) filter(where started is null)::int waiting,
 min(seq) filter(where started is null)=max(seq) filter(where ticket=${ticket}) first,
 count(*) filter(where started>clock_timestamp()-interval '60 seconds')::int rpm,
 coalesce(sum(tokens) filter(where started>clock_timestamp()-interval '60 seconds'),0) tpm
 from ai_slots where model=${model}`);
  if (polling && s.first == null) return "reject";
  if (
    Number(s.running) >= cap.concurrent ||
    Number(s.rpm) >= cap.rpm ||
    Number(s.tpm) + tokens > cap.tpm ||
    (s.waiting && !s.first)
  ) {
    if (!queue || (!polling && Number(s.waiting) >= cap.queue)) return "reject";
    if (!polling)
      await tx.execute(
        sql`insert into ai_slots(ticket,model,provider,epoch,tokens,expires) values(${ticket},${model},${provider},${p.epoch},${tokens},clock_timestamp()+interval '12 seconds')`,
      );
    return "wait";
  }
  await tx.execute(sql`insert into ai_slots(ticket,model,provider,epoch,tokens,started,expires)
 values(${ticket},${model},${provider},${p.epoch},${tokens},clock_timestamp(),clock_timestamp()+interval '110 seconds')
 on conflict(ticket) do update set started=excluded.started,expires=excluded.expires,epoch=excluded.epoch`);
  if (p.recovering)
    await tx.execute(
      sql`update ai_providers set probe=${ticket},probe_until=clock_timestamp()+interval '110 seconds' where provider=${provider}`,
    );
  return "run";
}
export async function release(
  tx: Tx,
  ticket: string,
  outcome: "ok" | "error" | "cancel" | "unused",
) {
  const [slot] = await tx.execute(
    sql`select provider,epoch from ai_slots where ticket=${ticket} and not done`,
  );
  if (!slot) return;
  const [p] = await tx.execute(
    sql`select failures,probe=${ticket} testing,retry_at is not null recovering from ai_providers where provider=${slot.provider} and epoch=${slot.epoch} for update`,
  );
  const changed = await tx.execute(
    outcome === "unused"
      ? sql`delete from ai_slots where ticket=${ticket} and not done returning ticket`
      : sql`update ai_slots set done=true where ticket=${ticket} and not done returning ticket`,
  );
  if (!p || !changed.length || (p.recovering && !p.testing)) return;
  if (outcome === "ok")
    await tx.execute(
      sql`update ai_providers set failures=0,retry_at=null,probe=null,probe_until=null where provider=${slot.provider}`,
    );
  else if (outcome === "error") {
    const trip = p.testing || Number(p.failures) >= 2;
    await tx.execute(sql`update ai_providers set failures=failures+1,probe=null,probe_until=null,
 retry_at=case when ${trip} then now()+interval '30 seconds' end,epoch=epoch+${trip ? 1 : 0} where provider=${slot.provider}`);
    if (trip)
      await tx.execute(
        sql`insert into ai_events(reason) values(${"outage_" + slot.provider})`,
      );
  } else if (p.testing)
    await tx.execute(
      sql`update ai_providers set probe=null,probe_until=null where provider=${slot.provider}`,
    );
}
export async function acquire(
  model: string,
  tokens: number,
  signal: AbortSignal,
) {
  const ticket = crypto.randomUUID(),
    db = database();
  let polling = false;
  try {
    for (;;) {
      signal.throwIfAborted();
      const state = await db.transaction((tx) =>
        admit(tx, ticket, model, tokens, true, polling),
      );
      if (state === "run") return ticket;
      if (state === "reject") throw new Overload();
      polling = true;
      await sleep(400 + Math.random() * 200, undefined, { signal });
    }
  } catch (error) {
    if (polling)
      await db.execute(
        sql`delete from ai_slots where ticket=${ticket} and started is null`,
      );
    throw error;
  }
}
export async function complete(
  ticket: string | undefined,
  outcome: Parameters<typeof release>[2],
) {
  if (ticket)
    await database()
      .transaction((tx) => release(tx, ticket, outcome))
      .catch(() => console.error("traffic_release_failed"));
}
