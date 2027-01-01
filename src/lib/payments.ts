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
};
const result = (o: Order) =>
  Response.json({
    orderId: o.id,
    orderName: "LUCID " + o.amount + " C",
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
  if (input.action === "confirm") {
    if (
      o.amount !== input.amount ||
      (o.payment_key && o.payment_key !== input.paymentKey)
    )
      return reject(409);
    if (o.state === "paid" || o.state === "refunded") return result(o);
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
        ? { cancelReason: "미사용 크레딧 전액 환불" }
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
export async function pay(user: string, input: Input) {
  const env = mode();
  if (!env) return reject(503);
  const db = database();
  const o = await db.transaction((tx) => reserve(tx, user, input, env));
  if (o instanceof Response) return o;
  const refund = input.action === "refund";
  const p = await toss(o, refund);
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
    if (!current) return reject(404);
    if (current.state !== (refund ? "refunding" : "confirming"))
      return result(current);
    if (!p) {
      await tx.execute(
        sql`update payment_orders set state='failed' where id=${o.id}`,
      );
      return reject(422);
    }
    await wallet(tx, user, true);
    const delta = refund ? -o.amount : o.amount,
      kind = refund ? "refund" : "topup";
    const [w] = await tx.execute(
      sql`update wallets set balance=balance+${delta},held=held-${refund ? o.amount : 0} where owner_id=${user} returning balance`,
    );
    await tx.execute(
      sql`insert into ledger(owner_id,external_key,kind,delta,balance_after) values(${user},${kind + ":" + o.id},${kind},${delta},${w.balance})`,
    );
    const [updated] = await tx.execute<Order>(
      refund
        ? sql`update payment_orders set state='refunded',remaining=0,refunded_at=${cancel!.canceledAt} where id=${o.id} returning *`
        : sql`update payment_orders set state='paid',remaining=amount,approved_at=${p.approvedAt},vat=${p.vat} where id=${o.id} returning *`,
    );
    return result(updated);
  });
}
