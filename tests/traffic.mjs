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
import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import { execFileSync } from "node:child_process";
const { admit, release } = await import("../src/lib/traffic.ts");
const { scan, notify } = await import("../src/lib/monitor.ts");
const { revenueBudget } = await import("../src/lib/guard.ts");
const uuid = () => crypto.randomUUID();
test("FIFO, throughput, provider isolation, probe fencing, alerts and net sales", async (t) => {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const db = postgres(config.DB_URL);
  t.after(() => db.end());
  process.env.AI_MODEL_LIMITS = JSON.stringify({
    fixture: { concurrent: 1, queue: 2, rpm: 2, tpm: 100 },
  });
  process.env.AI_BASE_KRW = "50000";
  process.env.AI_REVENUE_PERCENT = "70";
  process.env.AI_MONTHLY_KRW = "500000";
  const rollback = new Error("rollback");
  await assert.rejects(
    drizzle(db).transaction(async (tx) => {
      const [a, b, c] = [uuid(), uuid(), uuid()];
      const take = (id, poll = false, n = 40) =>
        admit(tx, id, "fixture", n, true, poll);
      assert.equal(await take(a), "run");
      assert.equal(await take(b), "wait");
      assert.equal(await take(c), "wait");
      assert.equal(await take(uuid()), "reject");
      await release(tx, a, "ok");
      assert.equal(await take(c, true), "wait");
      assert.equal(await take(b, true), "run");
      await release(tx, b, "ok");
      assert.equal(await take(c, true), "wait");
      await tx.execute(
        sql`update ai_slots set expires=now()-interval '1 second' where model='fixture'`,
      );
      assert.equal(await take(c, true), "reject");
      assert.equal(await take(uuid(), false, 101), "reject");
      const stale = uuid();
      assert.equal(await admit(tx, stale, "other", 1, false), "run");
      for (let i = 0; i < 3; i++) {
        const id = uuid();
        assert.equal(await admit(tx, id, "other", 1, false), "run");
        await release(tx, id, "error");
      }
      await release(tx, stale, "ok");
      assert.equal(await take(uuid()), "reject");
      assert.equal(await admit(tx, uuid(), "gemini-fixture", 1, false), "run");
      assert.ok(
        (await scan(tx)).some((x) => x.issue === "anthropic" && x.active),
      );
      assert.equal((await scan(tx)).length, 0);
      await tx.execute(
        sql`update ai_providers set retry_at=now()-interval '1 second' where provider='anthropic'`,
      );
      const probe = uuid();
      assert.equal(await take(probe), "run");
      assert.equal(await admit(tx, uuid(), "other", 1, false), "reject");
      await release(tx, probe, "ok");
      assert.ok(
        (await scan(tx)).some((x) => x.issue === "anthropic" && !x.active),
      );
      const initial = await revenueBudget(tx);
      const id = uuid();
      await tx.execute(
        sql`insert into payment_orders(id,request_id,mode,amount,state,approved_at,vat) values(${id},gen_random_uuid(),'live',11000,'paid',now(),1000)`,
      );
      const paid = await revenueBudget(tx);
      assert.equal(paid.revenue, initial.revenue + 10000);
      assert.equal(
        paid.effective,
        Math.min(500000, 50000 + Math.floor(Math.max(0, paid.revenue) * 0.7)),
      );
      await tx.execute(
        sql`update payment_orders set refunded_at=now(),state='refunded' where id=${id}`,
      );
      assert.deepEqual(await revenueBudget(tx), initial);
      throw rollback;
    }),
    (e) => e === rollback,
  );
});
test("incident webhook uses a fixed origin and contains no customer data", async (t) => {
  process.env.DISCORD_ALERT_WEBHOOK = "https://example.com/token";
  await assert.rejects(notify("vertex", true));
  process.env.DISCORD_ALERT_WEBHOOK =
    "https://discord.com/api/webhooks/123/fixture";
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    assert.equal(opts.redirect, "error");
    assert.equal(JSON.parse(opts.body).content, "[LUCID] 경고 · vertex");
    return new Response(null, { status: 204 });
  });
  assert.equal(await notify("vertex", true), true);
});
