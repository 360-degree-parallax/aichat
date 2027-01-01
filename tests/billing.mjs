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
const { turnPrice, wallet, settle, recordCost } =
  await import("../src/lib/wallet.ts");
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
  delete process.env.TURN_CREDITS;
  const price = turnPrice();
  assert.equal(price, 200);
  const writer = await client.auth.signInAnonymously();
  assert.ifError(writer.error);
  const author = writer.data.user.id;
  const rollback = new Error("rollback fixture");
  await assert.rejects(
    drizzle(db).transaction(async (tx) => {
      await wallet(tx, user);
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
        assert.equal(await settle(tx, user, id, state, {}), true);
        assert.equal(await settle(tx, user, id, state, {}), false);
        const balance = await wallet(tx, user);
        assert.equal(balance.available, 800);
        assert.equal(balance.held, 0);
      }
      const entries = await tx.execute(
        sql`select delta from ledger where owner_id=${user} and kind='charge'`,
      );
      assert.equal(entries.length, 1);
      assert.equal(entries[0].delta, -200);
      throw rollback;
    }),
    (e) => e === rollback,
  );
});
