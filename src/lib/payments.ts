import { sql } from "drizzle-orm";
import { z } from "zod";
import { database } from "./history";
import { lock, type Tx } from "./rooms";
import { wallet } from "./wallet";

export const packages = [5000, 10000, 30000, 50000] as const;
export const action = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    requestId: z.uuid(),
    amount: z.literal(packages),
  }),
  z.strictObject({
    action: z.literal("confirm"),
    orderId: z.uuid(),
    paymentKey: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
    amount: z.int().positive(),
  }),
  z.strictObject({ action: z.literal("abandon"), orderId: z.uuid() }),
  z.strictObject({ action: z.literal("refund"), orderId: z.uuid() }),
]);
type Input = z.infer<typeof action>;
type Order = {
  id: string;
  amount: number;
  remaining: number;
  state: string;
  payment_key: string | null;
  mode: string;
  review_at: string | null;
  review_reason: string | null;
};
const result = (o: Order) =>
  Response.json({
    orderId: o.id,
    orderName: "FEVER 플레어 " + o.amount.toLocaleString("ko-KR"),
    amount: o.amount,
    state: o.state,
    remaining: o.remaining,
  });
const reject = (status: number) => new Response(null, { status });
export function mode() {
  const key = process.env.TOSS_SECRET_KEY;
  if (
    key?.startsWith("live_sk_") &&
    process.env.TOSS_MODE === "live" &&
    process.env.CHAT_MODE === "claude"
  )
    return "live";
  if (
    key?.startsWith("test_sk_") &&
    process.env.TOSS_MODE === "test" &&
    process.env.CHAT_MODE !== "claude"
  )
    return "test";
  return null;
}
async function reserve(tx: Tx, user: string, input: Input, env: string) {
  await lock(tx, user);
  if (input.action === "create") {
    const [o] = await tx.execute<Order>(
      sql`insert into payment_orders(owner_id,request_id,amount,mode) values(${user},${input.requestId},${input.amount},${env}) on conflict(owner_id,request_id) do update set request_id=excluded.request_id returning *`,
    );
    return o.amount === input.amount && o.mode === env
      ? result(o)
      : reject(409);
  }
  const [o] = await tx.execute<Order>(
    sql`select * from payment_orders where owner_id=${user} and id=${input.orderId} and mode=${env} for update`,
  );
  if (!o) return reject(404);
  if (input.action === "abandon") {
    // A browser can close its own unsubmitted checkout but never undo an approval.
    if (o.state === "failed") return result(o);
    if (o.state !== "created") return reject(409);
    await tx.execute(
      sql`update payment_orders set state='failed',review_at=null where id=${o.id}`,
    );
    return result({ ...o, state: "failed" });
  }
  if (o.review_at) return reject(409);
  if (input.action === "confirm") {
    if (
      o.amount !== input.amount ||
      (o.payment_key && o.payment_key !== input.paymentKey)
    )
      return reject(409);
    if (o.state === "paid" || o.state === "refunded" || o.state === "failed")
      return result(o);
    if (o.state === "created") {
      await tx.execute(
        sql`update payment_orders set state='confirming',payment_key=${input.paymentKey} where id=${o.id}`,
      );
      o.payment_key = input.paymentKey;
    } else if (o.state !== "confirming") return reject(409);
  } else {
    if (o.state === "refunded") return result(o);
    if (o.state === "paid") {
      const w = await wallet(tx, user, true);
      if (o.remaining !== o.amount || w.available < o.amount)
        return reject(409);
      await tx.execute(
        sql`update wallets set held=held+${o.amount} where owner_id=${user}`,
      );
      await tx.execute(
        sql`update payment_orders set state='refunding' where id=${o.id}`,
      );
    } else if (o.state !== "refunding") return reject(409);
  }
  return o;
}
const receipt = z.object({
  paymentKey: z.string(),
  orderId: z.string(),
  currency: z.literal("KRW"),
  totalAmount: z.int(),
  balanceAmount: z.int(),
  status: z.string(),
  approvedAt: z.iso.datetime({ offset: true }),
  vat: z.int().nonnegative(),
  cancels: z
    .array(
      z.object({
        cancelAmount: z.int(),
        canceledAt: z.iso.datetime({ offset: true }),
        cancelStatus: z.literal("DONE"),
      }),
    )
    .nullish(),
});
async function toss(o: Order, refund: boolean) {
  const root = "https://api.tosspayments.com/v1/payments/";
  const headers = {
    Authorization:
      "Basic " +
      Buffer.from(process.env.TOSS_SECRET_KEY + ":").toString("base64"),
    "Content-Type": "application/json",
  };
  const key = encodeURIComponent(o.payment_key!);
  const r = await fetch(root + (refund ? key + "/cancel" : "confirm"), {
    method: "POST",
    headers: {
      ...headers,
      "Idempotency-Key": (refund ? "refund-" : "confirm-") + o.id,
    },
    body: JSON.stringify(
      refund
        ? { cancelReason: "미사용 플레어 전액 환불" }
        : { orderId: o.id, paymentKey: o.payment_key, amount: o.amount },
    ),
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  const data = await r.json();
  if (!r.ok) {
    // Only terminal authorization failures may close a pending order.
    if (
      !refund &&
      r.status === 400 &&
      [
        "REJECT_CARD_PAYMENT",
        "EXPIRED_PAYMENT",
        "INVALID_CARD_NUMBER",
      ].includes(data.code)
    )
      return null;
    const lookup = await fetch(root + key, {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
    if (!lookup.ok) throw Error();
    return receipt.parse(await lookup.json());
  }
  return receipt.parse(data);
}
// Share only identical in-flight submissions. The DB and PG idempotency keys
// remain authoritative across processes, crashes and later retries.
const pending = new Map<string, Promise<Response>>();
export async function pay(user: string, input: Input) {
  if (input.action !== "confirm" && input.action !== "refund")
    return submit(user, input);
  const key = JSON.stringify([mode(), user, input]);
  const existing = pending.get(key);
  if (existing) return (await existing).clone();
  const task = submit(user, input);
  pending.set(key, task);
  try {
    return (await task).clone();
  } finally {
    pending.delete(key);
  }
}
async function submit(user: string, input: Input) {
  const env = mode();
  if (!env) return reject(503);
  const db = database();
  const o = await db.transaction((tx) => reserve(tx, user, input, env));
  if (o instanceof Response) return o;
  // Repeated browser submissions only reconcile. The worker owns retries.
  if (o.state === "confirming" || o.state === "refunding") {
    const checked = await syncPayment(o.id, o.payment_key!);
    if (!checked.ok) return reject(502);
    const [fresh] = await db.execute<Order>(
      sql`select * from payment_orders where id=${o.id} and owner_id=${user}`,
    );
    if (!fresh || fresh.review_at) return reject(409);
    if (fresh.state === o.state) return reject(502);
    return result(fresh);
  }
  const refund = input.action === "refund";
  return applyReceipt(user, o, refund, await toss(o, refund));
}
async function applyReceipt(
  user: string,
  o: Order,
  refund: boolean,
  p: z.infer<typeof receipt> | null,
) {
  const db = database();
  if (
    p &&
    (p.paymentKey !== o.payment_key ||
      p.orderId !== o.id ||
      p.totalAmount !== o.amount ||
      p.vat > o.amount)
  )
    return reject(502);
  const cancel = p?.cancels?.[0];
  if (
    p &&
    (refund
      ? p.status !== "CANCELED" ||
        p.balanceAmount !== 0 ||
        cancel?.cancelAmount !== o.amount ||
        p.cancels?.length !== 1
      : p.status !== "DONE" || p.balanceAmount !== o.amount)
  )
    return reject(502);
  return db.transaction(async (tx) => {
    await lock(tx, user);
    const [current] = await tx.execute<Order>(
      sql`select * from payment_orders where id=${o.id} and owner_id=${user} for update`,
    );
    if (!current) {
      // The account may have been detached while the provider lookup was in flight.
      if (refund)
        await tx.execute(
          sql`update payment_orders set review_at=coalesce(review_at,now()),review_reason='detached_cancel' where id=${o.id} and state='paid' and owner_id is null`,
        );
      return reject(404);
    }
    if (current.review_at && current.review_reason !== "retry_limit")
      return reject(409);
    // A full cancellation can originate in the merchant dashboard without a local hold.
    const external = refund && current.state === "paid";
    if (external) {
      const w = await wallet(tx, user, true);
      if (
        current.remaining !== current.amount ||
        w.available < current.amount
      ) {
        await tx.execute(
          sql`update payment_orders set review_at=coalesce(review_at,now()),review_reason='provider_review' where id=${o.id}`,
        );
        return reject(409);
      }
    }
    if (!external && current.state !== (refund ? "refunding" : "confirming"))
      return result(current);
    if (!p) {
      await tx.execute(
        sql`update payment_orders set state='failed',review_at=null where id=${o.id}`,
      );
      return reject(422);
    }
    await wallet(tx, user, true);
    const delta = refund ? -o.amount : o.amount,
      kind = refund ? "refund" : "topup";
    const [w] = await tx.execute(
      sql`update wallets set balance=balance+${delta},held=held-${refund && !external ? o.amount : 0} where owner_id=${user} returning balance`,
    );
    await tx.execute(
      sql`insert into ledger(owner_id,external_key,kind,delta,balance_after) values(${user},${kind + ":" + o.id},${kind},${delta},${w.balance})`,
    );
    const [updated] = await tx.execute<Order>(
      refund
        ? sql`update payment_orders set state='refunded',review_at=null,remaining=0,refunded_at=${cancel!.canceledAt} where id=${o.id} returning *`
        : sql`update payment_orders set state='paid',review_at=null,remaining=amount,approved_at=${p.approvedAt},vat=${p.vat} where id=${o.id} returning *`,
    );
    return result(updated);
  });
}

// Webhooks are hints only. Never issue confirm or cancel from an inbound event.
export async function syncPayment(orderId: string, paymentKey: string) {
  return lookup(orderId, paymentKey);
}
async function lookup(orderId: string, paymentKey: string, lease?: string) {
  const env = mode();
  if (!env) return reject(503);
  const db = database();
  const [o] = await db.execute<Order & { owner_id: string | null }>(
    sql`select * from payment_orders where id=${orderId} and payment_key=${paymentKey} and mode=${env} and state in ('confirming','paid','refunding')`,
  );
  if (!o) return reject(204);
  const response = await fetch(
    "https://api.tosspayments.com/v1/payments/" +
      encodeURIComponent(o.payment_key!),
    {
      headers: {
        Authorization:
          "Basic " +
          Buffer.from(process.env.TOSS_SECRET_KEY + ":").toString("base64"),
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    },
  );
  if (!response.ok) return reject(502);
  const raw = await response.json();
  if (
    raw.orderId !== o.id ||
    raw.paymentKey !== o.payment_key ||
    raw.totalAmount !== o.amount ||
    raw.currency !== "KRW"
  )
    return reject(502);
  if (!o.owner_id) {
    if (["CANCELED", "PARTIAL_CANCELED"].includes(raw.status))
      await db.execute(
        sql`update payment_orders set review_at=coalesce(review_at,now()),review_reason='detached_cancel' where id=${o.id} and state='paid'`,
      );
    return reject(204);
  }
  if (["ABORTED", "EXPIRED"].includes(raw.status) && o.state === "confirming") {
    await applyReceipt(o.owner_id, o, false, null);
    return reject(204);
  }
  if (
    raw.status === "PARTIAL_CANCELED" ||
    (raw.status === "CANCELED" &&
      (o.state === "confirming" ||
        raw.cancels?.length !== 1 ||
        raw.cancels[0]?.cancelAmount !== o.amount))
  ) {
    await db.execute(
      sql`update payment_orders set review_at=coalesce(review_at,now()),review_reason='provider_review' where id=${o.id} and state<>'refunded'`,
    );
    return reject(204);
  }
  if (
    lease &&
    ((o.state === "confirming" &&
      ["READY", "IN_PROGRESS"].includes(raw.status)) ||
      (o.state === "refunding" &&
        raw.status === "DONE" &&
        raw.balanceAmount === o.amount))
  ) {
    const [valid] = await db.execute(
      sql`select 1 from payment_orders where id=${o.id} and recovery_lease=${lease} and recovery_due>now() and state=${o.state} and review_at is null`,
    );
    if (!valid) return reject(409);
    const refund = o.state === "refunding";
    return applyReceipt(o.owner_id, o, refund, await toss(o, refund));
  }
  if (raw.status !== "CANCELED" && raw.status !== "DONE") return reject(204);
  const r = await applyReceipt(
    o.owner_id,
    o,
    raw.status === "CANCELED",
    receipt.parse(raw),
  );
  return reject(r.ok || r.status === 409 ? 204 : 502);
}

// The due time doubles as the lease expiry, including after process death.
export async function recoverOne(owner?: string) {
  const env = mode();
  if (!env) throw Error("Payment mode is disabled");
  const db = database(),
    lease = crypto.randomUUID();
  const [job] = await db.execute<{
    id: string;
    payment_key: string;
    review_at: string | null;
    recovery_attempts: number;
  }>(sql`
 with due as (
 select id from payment_orders where mode=${env} and state in ('confirming','refunding')
 and review_at is null and recovery_due<=now()
 ${owner ? sql`and owner_id=${owner}` : sql``}
 order by recovery_due,id limit 1 for update skip locked
 )
 update payment_orders p set
 review_at=case when recovery_attempts>=5 then now() end,
 review_reason=case when recovery_attempts>=5 then 'retry_limit' end,
 recovery_due=now()+interval '2 minutes', recovery_lease=${lease},
 recovery_attempts=least(5,recovery_attempts+1)
 from due where p.id=due.id returning p.id,p.payment_key,p.recovery_attempts,p.review_at`);
  if (!job) return "idle";
  if (job.review_at) return "review";
  try {
    await lookup(job.id, job.payment_key, lease);
  } catch {
    /* Only store fixed categories. */
  }
  const delay = [60, 300, 900, 3600, 3600][job.recovery_attempts - 1];
  const [next] =
    await db.execute(sql`update payment_orders set recovery_lease=null,
 recovery_due=now()+make_interval(secs=>${delay}),
 review_at=case when recovery_attempts>=5 then now() end,
 review_reason=case when recovery_attempts>=5 then 'retry_limit' end
 where id=${job.id} and recovery_lease=${lease} and state in ('confirming','refunding') and review_at is null
 returning id`);
  if (next) return job.recovery_attempts >= 5 ? "review" : "deferred";
  const [current] = await db.execute(
    sql`select review_at from payment_orders where id=${job.id}`,
  );
  return current?.review_at ? "review" : "settled";
}
