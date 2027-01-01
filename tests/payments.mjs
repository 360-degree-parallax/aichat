import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

// Node 24 strips TypeScript but requires explicit extensions outside Next.
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      context.parentURL?.includes("/src/lib/") &&
      !specifier.endsWith(".ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
test("payment retries, holds, paid consumption and confirmed cash margin", async (t) => {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const client = createClient(config.API_URL, config.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInAnonymously();
  assert.ifError(error);
  const user = data.user.id;
  const db = postgres(config.DB_URL);
  const { database } = await import("../src/lib/history.ts");
  const { pay, action, syncPayment } = await import("../src/lib/payments.ts");
  const { settle } = await import("../src/lib/wallet.ts");
  const { finance } = await import("../src/lib/finance.ts");
  Object.assign(process.env, {
    DATABASE_URL: config.DB_URL,
    TOSS_MODE: "test",
    TOSS_SECRET_KEY: "test_sk_fixture",
    CHAT_MODE: "mock",
    WELCOME_CREDITS: "1000",
  });
  const original = global.fetch;
  t.after(async () => {
    global.fetch = original;
    await database().$client.end();
    await db`delete from payment_orders where owner_id=${user}`;
    await db.end();
  });
  assert.equal(
    action.safeParse({
      action: "create",
      requestId: crypto.randomUUID(),
      amount: 1,
    }).success,
    false,
  );
  const create = {
    action: "create",
    requestId: crypto.randomUUID(),
    amount: 5000,
  };
  const { orderId } = await (await pay(user, create)).json();
  assert.equal((await (await pay(user, create)).json()).orderId, orderId);
  const abandoned = await (
    await pay(user, { ...create, requestId: crypto.randomUUID() })
  ).json();
  assert.equal(
    (
      await (
        await pay(user, { action: "abandon", orderId: abandoned.orderId })
      ).json()
    ).state,
    "failed",
  );
  const confirm = {
    action: "confirm",
    orderId,
    paymentKey: "fixture_" + orderId,
    amount: 5000,
  };
  const refund = { action: "refund", orderId };
  assert.equal((await pay(user, { ...confirm, amount: 10000 })).status, 409);
  assert.equal((await pay(crypto.randomUUID(), confirm)).status, 404);
  let canceled = false;
  let wrong = true,
    timeout = false;
  global.fetch = async (url, init) => {
    const lookup = !init.body;
    const cancel = lookup ? canceled : url.endsWith("/cancel");
    if (timeout) throw Error("timeout");
    const input = lookup ? {} : JSON.parse(init.body);
    if (!lookup)
      assert.equal(
        init.headers["Idempotency-Key"],
        (cancel ? "refund-" : "confirm-") + (input.orderId ?? orderId),
      );
    return Response.json({
      paymentKey: input.paymentKey ?? confirm.paymentKey,
      orderId: input.orderId ?? orderId,
      totalAmount: wrong ? 1 : 5000,
      balanceAmount: cancel ? 0 : 5000,
      vat: 455,
      currency: "KRW",
      status: cancel ? "CANCELED" : "DONE",
      approvedAt: "2025-03-01T01:00:00+09:00",
      cancels: cancel
        ? [
            {
              cancelAmount: 5000,
              canceledAt: "2025-03-02T00:15:00+09:00",
              cancelStatus: "DONE",
            },
          ]
        : null,
    });
  };
  assert.equal((await pay(user, confirm)).status, 502);
  assert.equal((await syncPayment(orderId, "invalid")).status, 204);
  assert.equal((await syncPayment(orderId, confirm.paymentKey)).status, 502);
  wrong = false;
  await Promise.all([
    pay(user, confirm),
    pay(user, confirm),
    syncPayment(orderId, confirm.paymentKey),
  ]);
  const balance = async () => {
    const [w] =
      await db`select balance,held from wallets where owner_id=${user}`;
    return [w.balance, w.held];
  };
  assert.deepEqual(await balance(), [6000, 0]);
  assert.equal((await pay(user, { action: "abandon", orderId })).status, 409);
  timeout = true;
  await assert.rejects(pay(user, refund));
  assert.deepEqual(await balance(), [6000, 5000]);
  timeout = false;
  canceled = true;
  await Promise.all([
    pay(user, refund),
    pay(user, refund),
    syncPayment(orderId, confirm.paymentKey),
  ]);
  assert.equal((await syncPayment(orderId, confirm.paymentKey)).status, 204);
  assert.deepEqual(await balance(), [1000, 0]);
  assert.equal(
    (
      await db`select id from ledger where owner_id=${user} and kind in ('refund','topup')`
    ).length,
    2,
  );
  const other = await (
    await pay(user, { ...create, requestId: crypto.randomUUID() })
  ).json();
  await pay(user, {
    ...confirm,
    orderId: other.orderId,
    paymentKey: "fixture_" + other.orderId,
  });
  const req = crypto.randomUUID();
  await database().transaction(async (tx) => {
    await tx.execute(sql`update wallets set held=10 where owner_id=${user}`);
    await tx.execute(
      sql`insert into generation_logs(owner_id,request_id,status,model,credits) values(${user},${req},'pending','mock',10)`,
    );
    await settle(tx, user, req, "complete", {});
  });
  assert.equal(
    (await pay(user, { ...refund, orderId: other.orderId })).status,
    409,
  );
  const otherKey = "fixture_" + other.orderId;
  global.fetch = async () =>
    Response.json({
      paymentKey: otherKey,
      orderId: other.orderId,
      totalAmount: 5000,
      currency: "KRW",
      status: "PARTIAL_CANCELED",
    });
  assert.equal((await syncPayment(other.orderId, otherKey)).status, 204);
  const [review] =
    await db`select review_at from payment_orders where id=${other.orderId}`;
  assert.ok(review.review_at);
  assert.deepEqual(await balance(), [5990, 0]);
  const period = { from: "2025-03-01", to: "2025-03-01" };
  const rollback = Error("rollback");
  await assert.rejects(
    database().transaction(async (tx) => {
      assert.equal(Number((await finance(tx, period)).gross), 0);
      await tx.execute(
        sql`update payment_orders set mode='live' where id=${orderId}`,
      );
      const open = await finance(tx, period);
      assert.equal(Number(open.net), 5000);
      assert.equal(open.margin, null);
      await tx.execute(
        sql`insert into finance_closings(day,gross,refunds,vat,fee,ai,reference) values('2025-03-01',5000,0,455,150,1200,'fixture')`,
      );
      assert.equal(Number((await finance(tx, period)).margin), 3195);
      assert.equal(
        Number((await finance(tx, { ...period, to: "2025-03-02" })).net),
        0,
      );
      throw rollback;
    }),
    (e) => e === rollback,
  );
});
