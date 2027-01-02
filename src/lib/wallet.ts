import { sql } from "drizzle-orm";
import { estimate } from "./cost";
import type { Tx } from "./rooms";
import { z } from "zod";
const credits = z.coerce.number().int().min(0).max(1000000);
// Call under the same per-account advisory lock used for turn submission.
export async function wallet(tx: Tx, user: string, eligible: boolean) {
  // Everyone gets the same gift, once, with or without an address.
  const initial = credits.parse(process.env.WELCOME_CREDITS ?? 450);
  const created = await tx.execute(
    sql`insert into wallets(owner_id,balance) values(${user},0) on conflict do nothing returning owner_id`,
  );
  if (eligible || created.length) {
    const posted =
      await tx.execute(sql`insert into ledger(owner_id,external_key,kind,delta,balance_after)
    select owner_id,${eligible ? "welcome" : "trial"},${eligible ? "welcome" : "grant"},${initial},balance+${initial}
    from wallets where owner_id=${user} and not exists(select 1 from ledger where owner_id=${user} and external_key in ('trial','welcome')) on conflict do nothing returning owner_id`);
    if (posted.length)
      await tx.execute(
        sql`update wallets set balance=balance+${initial} where owner_id=${user}`,
      );
  }
  const expired = await tx.execute<{ credits: number }>(
    sql`update generation_logs set finished_at=now(),status='aborted' where owner_id=${user} and status='pending' and created_at<=now()-interval '2 minutes' returning credits`,
  );
  const release = expired.reduce((sum, x) => sum + x.credits, 0);
  if (release)
    await tx.execute(
      sql`update wallets set held=held-${release} where owner_id=${user}`,
    );
  const [row] = await tx.execute<{ balance: number; held: number }>(
    sql`select balance,held from wallets where owner_id=${user} for update`,
  );
  const available = row.balance - row.held;
  // Flares were bought, embers were given. Every talk burns embers first, so
  // what is on hold for one takes flares only once the embers run out.
  const flare = Math.min(available, await bought(tx, user));
  return { ...row, available, flare, ember: available - flare };
}
async function bought(tx: Tx, user: string) {
  const [row] = await tx.execute<{ n: number }>(
    sql`select coalesce(sum(remaining),0)::int n from payment_orders where owner_id=${user} and state='paid'`,
  );
  return row.n;
}
// Takes flares from the oldest order on. Returns what real money had paid for.
export async function spend(tx: Tx, user: string, amount: number) {
  let due = amount,
    paid = 0;
  if (due <= 0) return paid;
  const lots = await tx.execute<{
    id: string;
    remaining: number;
    mode: string;
  }>(
    sql`select id,remaining,mode from payment_orders where owner_id=${user} and state='paid' and remaining>0 order by approved_at,id for update`,
  );
  for (const lot of lots) {
    const used = Math.min(due, lot.remaining);
    await tx.execute(
      sql`update payment_orders set remaining=remaining-${used} where id=${lot.id}`,
    );
    if (lot.mode === "live") paid += used;
    due -= used;
    if (!due) break;
  }
  return paid;
}

export async function settle(
  tx: Tx,
  user: string,
  id: string,
  state: string,
  usage: unknown,
) {
  const [reservation] = await tx.execute<{
    credits: number;
  }>(sql`update generation_logs set finished_at=clock_timestamp(),status=${state},usage=${JSON.stringify(usage)}::jsonb
 where owner_id=${user} and request_id=${id} and status='pending' returning credits`);
  if (!reservation) return false;
  const amount = reservation.credits;
  let paid = 0;
  if (amount) {
    const charge = state === "complete" ? amount : 0;
    const [row] = await tx.execute<{ balance: number }>(
      sql`update wallets set held=held-${amount},balance=balance-${charge} where owner_id=${user} returning balance`,
    );
    if (charge) {
      // Embers go first. A pending cancellation has its own hold.
      const [held] = await tx.execute<{ n: number }>(
        sql`select coalesce(sum(remaining),0)::int n from payment_orders where owner_id=${user} and state in ('paid','refunding')`,
      );
      const ember = Math.max(0, row.balance + charge - held.n);
      paid = await spend(tx, user, charge - ember);
      await tx.execute(sql`insert into ledger(owner_id,request_id,external_key,kind,delta,balance_after)
 values(${user},${id},${"charge:" + id},'charge',${-charge},${row.balance})`);
    }
  }
  if (state === "complete")
    await tx.execute(sql`update ai_spend set charged=${amount},paid_krw=${paid}
 where owner_id=${user} and request_id=${id} and stage='chat'`);
  return true;
}

export async function recordCost(
  tx: Tx,
  user: string,
  id: string,
  stage: "relationship" | "chat" | "summary" | "import",
  model: string,
  raw: unknown,
  chatId: string | null,
  success = true,
) {
  const { tokens, rates, cost } = estimate(model, raw);
  await tx.execute(
    sql`update ai_spend set actual=${cost},token_counts=${tokens ? JSON.stringify(tokens) : null}::jsonb,finished_at=clock_timestamp(),success=${success} where owner_id=${user} and request_id=${id} and stage=${stage} and finished_at is null`,
  );
  await tx.execute(sql`insert into model_attempts(owner_id,request_id,stage,model,tokens,rates,cost_nusd,work_id)
 values(${user},${id},${stage},${model},${tokens ? JSON.stringify(tokens) : null}::jsonb,${rates ? JSON.stringify(rates) : null}::jsonb,${cost},
 (select w.id from chats c join works w on lower(c.opening->>'workId')=w.id::text
 where c.id=${chatId}::uuid and c.owner_id=${user} and c.owner_id<>w.owner_id and c.opening->>'preview'='false'))
 on conflict do nothing`);
}
