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
  // The thousand embers go first, and only then ten of the flares.
  const req = crypto.randomUUID();
  await database().transaction(async (tx) => {
    await tx.execute(sql`update wallets set held=1010 where owner_id=${user}`);
    await tx.execute(
      sql`insert into generation_logs(owner_id,request_id,status,model,credits) values(${user},${req},'pending','mock',1010)`,
    );
    await settle(tx, user, req, "complete", {});
  });
  const [lot] =
    await db`select remaining from payment_orders where id=${other.orderId}`;
  assert.equal(lot.remaining, 4990);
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
  assert.deepEqual(await balance(), [4990, 0]);
  const { recoverOne } = await import("../src/lib/payments.ts");
  const recover = () => recoverOne(user);
  const old =
    await db`insert into payment_orders(owner_id,request_id,amount,mode,state,payment_key)
 select ${user},gen_random_uuid(),5000,'test','confirming',gen_random_uuid()::text from generate_series(1,101) returning id`;
  await db`update payment_orders set recovery_due=now()-interval '1 day',recovery_attempts=4 where owner_id=${user} and state='confirming'`;
  const [newest] =
    await db`insert into payment_orders(owner_id,request_id,amount,mode,state,payment_key) values(${user},gen_random_uuid(),5000,'test','confirming',gen_random_uuid()::text) returning id,payment_key`;
  await db`update payment_orders set recovery_due=now() where id=${newest.id}`;
  let lookups = 0,
    posts = 0;
  global.fetch = async (url, opts) => {
    if (!opts.body) {
      lookups++;
      if (!url.endsWith(newest.payment_key)) throw Error("offline");
    } else {
      posts++;
      assert.equal(opts.headers["Idempotency-Key"], "confirm-" + newest.id);
    }
    return Response.json({
      orderId: newest.id,
      paymentKey: newest.payment_key,
      totalAmount: 5000,
      balanceAmount: 5000,
      currency: "KRW",
      status: opts.body ? "DONE" : "IN_PROGRESS",
      approvedAt: "2025-03-01T01:00:00+09:00",
      vat: 455,
    });
  };
  for (const job of old) assert.equal(await recover(), "review", job.id);
  assert.deepEqual((await Promise.all([recover(), recover()])).sort(), [
    "idle",
    "settled",
  ]);
  assert.equal(lookups, 102);
  assert.equal(posts, 1);
  assert.deepEqual(await balance(), [9990, 0]);
  const [evidence] =
    await db`select count(*)::int n from payment_evidence where order_id=${newest.id}`;
  assert.equal(evidence.n, 2);
  // Refund response lost. Only retry the POST after an authenticated DONE lookup.
  global.fetch = async () => {
    throw Error("offline");
  };
  await assert.rejects(pay(user, { action: "refund", orderId: newest.id }));
  assert.deepEqual(await balance(), [9990, 5000]);
  await db`update payment_orders set recovery_due=now() where id=${newest.id}`;
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push(opts.body ? "cancel" : "lookup");
    if (opts.body)
      assert.equal(opts.headers["Idempotency-Key"], "refund-" + newest.id);
    return Response.json({
      orderId: newest.id,
      paymentKey: newest.payment_key,
      totalAmount: 5000,
      balanceAmount: opts.body ? 0 : 5000,
      vat: 455,
      currency: "KRW",
      status: opts.body ? "CANCELED" : "DONE",
      approvedAt: "2025-03-01T01:00:00+09:00",
      cancels: opts.body
        ? [
            {
              cancelAmount: 5000,
              canceledAt: "2025-03-02T00:00:00+09:00",
              cancelStatus: "DONE",
            },
          ]
        : null,
    });
  };
  assert.equal(await recover(), "settled");
  assert.deepEqual(calls, ["lookup", "cancel"]);
  assert.deepEqual(await balance(), [4990, 0]);
  global.fetch = async () => {
    throw Error("offline");
  };
  const [pending] =
    await db`insert into payment_orders(owner_id,request_id,amount,mode,state,payment_key) values(${user},gen_random_uuid(),5000,'test','confirming',gen_random_uuid()::text) returning id,payment_key`;
  await db`update payment_orders set recovery_due=now(),recovery_lease=gen_random_uuid() where id=${pending.id}`;
  assert.equal(await recover(), "deferred");
  assert.equal(await recover(), "idle");
  const [delayed] =
    await db`select recovery_attempts,recovery_due>now() as delayed from payment_orders where id=${pending.id}`;
  assert.equal(delayed.recovery_attempts, 1);
  assert.ok(delayed.delayed);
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
      await tx.execute(
        sql`update payment_orders set review_at=now() where id=${orderId}`,
      );
      const held = await finance(tx, period);
      assert.equal(held.margin, null);
      assert.equal(held.pending, 1);
      await assert.rejects(
        tx.transaction((t) =>
          t.execute(
            sql`update finance_closings set fee=300 where day='2025-03-01'`,
          ),
        ),
        (e) => e.cause?.code === "23514",
      );
      await tx.execute(
        sql`update payment_orders set review_at=null where id=${orderId}`,
      );
      await tx.execute(
        sql`select set_config('lucid.operator','finance-test',true)`,
      );
      await tx.execute(
        sql`update finance_closings set fee=200 where day='2025-03-01'`,
      );
      const [changed] = await tx.execute(
        sql`select previous,replacement,operator_name from closing_history where day='2025-03-01' order by seq desc limit 1`,
      );
      assert.equal(changed.previous.fee, 150);
      assert.equal(changed.replacement.fee, 200);
      assert.equal(changed.operator_name, "finance-test");
      await tx.execute(
        sql`update payment_orders set remaining=0,review_at=now() where id=${other.orderId}`,
      );
      await assert.rejects(
        tx.transaction((t) =>
          t.execute(
            sql`update payment_orders set owner_id=null where id=${other.orderId}`,
          ),
        ),
        (e) => e.cause?.code === "23514",
      );
      await tx.execute(
        sql`update payment_orders set owner_id=null where id=${orderId}`,
      );
      const [detached] = await tx.execute(
        sql`select detached,amount from payment_evidence where order_id=${orderId} order by seq desc limit 1`,
      );
      assert.ok(detached.detached);
      assert.equal(detached.amount, 5000);
      throw rollback;
    }),
    (e) => e === rollback,
  );
});
