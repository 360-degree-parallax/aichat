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
import { createClient } from "@supabase/supabase-js";
const { quote } = await import("../src/lib/pricing.ts");
const { wallet, settle, recordCost } = await import("../src/lib/wallet.ts");
test("credit settlement charges completed turns once and releases failed and aborted holds", async (t) => {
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
  t.after(() => db.end());
  process.env.CHAT_MODE = "claude";
  process.env.WELCOME_CREDITS = "1000";
  const price = quote(
    [{ levels: {}, summary_every: 5 }],
    "claude-sonnet-5-5",
  ).turnPrice;
  assert.equal(price, 90);
  const writer = await client.auth.signInAnonymously();
  assert.ifError(writer.error);
  const author = writer.data.user.id;
  const rollback = new Error("rollback fixture");
  await assert.rejects(
    drizzle(db).transaction(async (tx) => {
      await wallet(tx, user, true);
      const [work] = await tx.execute(
        sql`insert into works(owner_id,draft) values(${author},'{}') returning id`,
      );
      const [room] = await tx.execute(
        sql`insert into chats(owner_id,opening) values(${user},${JSON.stringify({ workId: work.id, preview: false })}::jsonb) returning id`,
      );
      await recordCost(
        tx,
        user,
        crypto.randomUUID(),
        "summary",
        "missing-price",
        null,
        room.id,
      );
      const [cost] = await tx.execute(
        sql`select * from work_model_costs where work_id=${work.id}`,
      );
      assert.equal(cost.stage, "summary");
      assert.equal(Number(cost.unknown_costs), 1);
      assert.equal(cost.known_nusd, null);
      for (const state of ["complete", "failed", "aborted"]) {
        const id = crypto.randomUUID();
        await tx.execute(
          sql`insert into generation_logs(owner_id,request_id,status,model,credits) values(${user},${id},'pending','fixture',${price})`,
        );
        await tx.execute(
          sql`update wallets set held=held+${price} where owner_id=${user}`,
        );
        if (state === "complete") {
          await tx.execute(
            sql`insert into payment_orders(owner_id,request_id,mode,state,amount,remaining,approved_at) values(${user},${crypto.randomUUID()},'live','paid',5000,40,now())`,
          );
          await tx.execute(
            sql`insert into ai_spend(owner_id,request_id,model,stage,reserved,fx) values(${user},${id},'fixture','chat',1,1400)`,
          );
        }
        assert.equal(await settle(tx, user, id, state, {}), true);
        if (state === "complete") {
          const [m] = await tx.execute(
            sql`select charged,paid_krw from ai_spend where owner_id=${user} and request_id=${id}`,
          );
          assert.equal(m.charged, 90);
          assert.equal(m.paid_krw, 40);
        }
        assert.equal(await settle(tx, user, id, state, {}), false);
        const balance = await wallet(tx, user, true);
        assert.equal(balance.available, 910);
        assert.equal(balance.held, 0);
      }
      const entries = await tx.execute(
        sql`select delta from ledger where owner_id=${user} and kind='charge'`,
      );
      assert.equal(entries.length, 1);
      assert.equal(entries[0].delta, -90);
      throw rollback;
    }),
    (e) => e === rollback,
  );
});

test("model prices reset on persisted summaries only, across cadence changes", () => {
  for (const interval of [5, 10, 20]) {
    const rows = Array.from({ length: interval }, () => ({
      summary_every: interval,
      levels: {},
    }));
    for (const [id, base, step] of [
      ["claude-haiku-5-5", 10, 1],
      ["claude-sonnet-5-5", 85, 5],
      ["claude-opus-5-5", 160, 10],
    ]) {
      const before = rows.slice(0, -1);
      assert.equal(
        quote(before, id, true).turnPrice,
        base + step * (interval - 1),
      );
      const pending = quote(rows, id, true);
      assert.equal(pending.summaryPending, true);
      assert.equal(pending.turnPrice, base + (interval - 1) * step);
      const done = [
        ...before,
        { summary_every: interval, levels: { 1: { summary: "done" } } },
      ];
      assert.equal(quote(done, id, true).turnPrice, base);
      assert.equal(
        quote([...done, { summary_every: 20, levels: {} }], id, true).turnPrice,
        base + step,
      );
      assert.equal(
        quote(done.slice(0, -1), id, true).turnPrice,
        base + step * (interval - 1),
      );
      assert.equal(quote(before, id, false).turnPrice, 0);
    }
  }
});

test("live access, trial upgrade, budget holds and emergency pause", async (t) => {
  const { gate, reserve, totals, network } =
    await import("../src/lib/guard.ts");
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const client = createClient(config.API_URL, config.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await client.auth.signInAnonymously();
  const user = data.user.id;
  const db = postgres(config.DB_URL);
  t.after(() => db.end());
  const model = "claude-haiku-5-5";
  const rollback = Error("rollback");
  const old = { ...process.env };
  t.after(() => {
    process.env = old;
  });
  Object.assign(process.env, {
    AI_DAILY_KRW: "50000",
    AI_MONTHLY_KRW: "500000",
    AI_USER_RPM: "10",
    AI_IP_RPM: "20",
    AI_USD_KRW: "1400",
    MODEL_RATES_USD: JSON.stringify({
      [model]: { input: 0.1, output: 0.5, read: 0.01, write: 0.125 },
    }),
    TRUSTED_IP_HEADER: "",
    IP_HASH_SECRET: "test",
  });
  const req = new Request("http://localhost", {
    headers: { "x-real-ip": "192.0.2.1" },
  });
  assert.equal(network(req), "shared");
  process.env.TRUSTED_IP_HEADER = "x-real-ip";
  assert.equal(network(req).length, 64);
  await assert.rejects(
    drizzle(db).transaction(async (tx) => {
      const ip = crypto.randomUUID();
      assert.equal((await wallet(tx, user, false)).available, 120);
      assert.equal(
        (await gate(tx, user, ip, "claude-sonnet-5-5", false)).status,
        403,
      );
      assert.equal(
        (await gate(tx, user, ip, "claude-opus-5-5", false)).status,
        403,
      );
      // A verified account may use every model from its first minute.
      assert.equal(
        await gate(tx, user, crypto.randomUUID(), "claude-opus-5-5", true),
        undefined,
      );
      for (let i = 0; i < 3; i++)
        assert.equal(await gate(tx, user, ip, model, false), undefined);
      assert.equal((await gate(tx, user, ip, model, false)).status, 429);
      for (let i = 0; i < 2; i++)
        assert.equal((await wallet(tx, user, true)).available, 1120);
      process.env.AI_USER_RPM = "3";
      assert.equal((await gate(tx, user, ip, model, true)).status, 429);
      process.env.AI_USER_RPM = "10";
      process.env.AI_IP_RPM = "3";
      assert.equal((await gate(tx, user, ip, model, true)).status, 429);
      const id = crypto.randomUUID();
      const endpoint = crypto.randomUUID();
      await tx.execute(
        sql`insert into generation_logs(owner_id,request_id,status,model,credits) values(${user},${endpoint},'complete','gemini-3.8-flash',55)`,
      );
      const hold = () =>
        reserve(tx, user, id, "summary", model, 1000, 200, endpoint);
      await tx.execute(sql`update ai_control set paused=true`);
      assert.equal(await hold(), false);
      await tx.execute(sql`update ai_control set paused=false`);
      process.env.AI_DAILY_KRW = "0";
      assert.equal(await hold(), false);
      process.env.AI_DAILY_KRW = "50000";
      process.env.AI_MONTHLY_KRW = "0";
      assert.equal(await hold(), false);
      process.env.AI_MONTHLY_KRW = "500000";
      assert.equal(
        await reserve(tx, user, id, "summary", "unknown", 10, 10),
        false,
      );
      const before = await totals(tx);
      assert.equal(await hold(), true);
      assert.equal(await hold(), false);
      assert.ok((await totals(tx)).daily > before.daily);
      await recordCost(
        tx,
        user,
        id,
        "summary",
        model,
        { inputTokens: 100, outputTokens: 20 },
        crypto.randomUUID(),
      );
      const [summary] = await tx.execute(
        sql`select response_model,token_counts from ai_spend where owner_id=${user} and request_id=${id}`,
      );
      assert.equal(summary.response_model, "gemini-3.8-flash");
      assert.equal(summary.token_counts.output, 20);
      assert.ok(
        Math.abs((await totals(tx)).daily - before.daily - 0.028) < 0.000001,
      );
      const fixture = crypto.randomUUID();
      await tx.execute(sql`insert into ai_spend(request_id,model,stage,fx,reserved,created_at)
        values(${fixture},'fixture','chat',1400,1000,'1999-01-31 14:59:59+00')`);
      const amounts = async () =>
        (
          await tx.execute(sql`select amount::int as value from ai_budget_daily
          where day between '1999-01-31' and '1999-02-01' order by day`)
        ).map((row) => row.value);
      assert.deepEqual(await amounts(), [1400000]);
      await tx.execute(sql`update ai_spend set actual=500,created_at='1999-01-31 15:00:00+00'
        where request_id=${fixture}`);
      assert.deepEqual(await amounts(), [0, 700000]);
      await tx.execute(sql`delete from ai_spend where request_id=${fixture}`);
      assert.deepEqual(await amounts(), [0, 0]);
      throw rollback;
    }),
    (e) => e === rollback,
  );
});

test("original tiers charge by persisted summary boundaries independent of routed model", () => {
  const rows = Array.from({ length: 5 }, () => ({
    summary_every: 5,
    levels: {},
  }));
  for (const [tier, base, step] of [
    ["light", 20, 1],
    ["standard", 35, 2],
    ["cinematic", 70, 4],
  ]) {
    const price = (r, m) => quote(r, m, true, 5, tier).turnPrice;
    assert.equal(price([], "claude-haiku-5-5"), base);
    assert.equal(price(rows, "claude-sonnet-5-5"), base + 4 * step);
    rows[4].levels[1] = { summary: "done", facts: [] };
    assert.equal(price(rows, "claude-sonnet-5-5"), base);
    delete rows[4].levels[1];
    const q = quote(rows, "claude-sonnet-5-5", true, 5, tier);
    assert.equal(q.model, "auto");
    assert.equal(q.prices[0].price, q.turnPrice);
    // A picked model costs the same in every mode.
    for (const [m, b, s] of [
      ["claude-haiku-5-5", 20, 1],
      ["claude-sonnet-5-5", 70, 4],
      ["claude-opus-5-5", 160, 10],
    ]) {
      const own = quote(rows, m, true, 5, tier, m);
      assert.equal(own.model, m);
      assert.equal(own.turnPrice, b + 4 * s);
      assert.equal(q.prices.find((p) => p.id === m).price, own.turnPrice);
    }
  }
});
