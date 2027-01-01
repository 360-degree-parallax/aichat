import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { randomUUID } from "node:crypto";

test("backup guard refuses an invalid key and emits no connection details", () => {
  const result = spawnSync(process.execPath, ["scripts/backup.mjs", "once"], {
    env: {
      DATABASE_URL: "postgres://fixture-secret@localhost/db",
      BACKUP_DIR: "/tmp",
      BACKUP_KEY: "bad-key",
    },
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stderr).phase, "configuration");
  assert.doesNotMatch(result.stderr, /fixture-secret|bad-key/);
});

test("snapshot checks detect payment and conversation drift without committing fixtures", async () => {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const db = postgres(config.DB_URL, { max: 1 });
  const sql = readFileSync("scripts/release-check.sql", "utf8")
    .split("set local search_path")[1]
    .split("rollback;")[0];
  const stop = Error("discard");
  try {
    await assert.rejects(
      db.begin("isolation level repeatable read", async (tx) => {
        const inspect = async () =>
          Object.assign(
            {},
            ...(await tx.unsafe("set local search_path" + sql).simple()).flat(),
          );
        const before = await inspect();
        const user = randomUUID(),
          request = randomUUID();
        await tx`insert into auth.users(id) values(${user})`;
        const [chat] =
          await tx`insert into chats(owner_id) values(${user}) returning id`;
        await tx`insert into wallets(owner_id,balance) values(${user},50)`;
        await tx`insert into payment_orders(owner_id,request_id,mode,amount,state,approved_at,vat) values(${user},${randomUUID()},'test',5000,'paid',now(),455)`;
        await tx`insert into ledger(owner_id,external_key,kind,delta,balance_after) values(${user},'topup:missing','topup',10,50)`;
        await tx`insert into chat_turns(owner_id,request_id,chat_id,status,question) values(${user},${request},${chat.id},'complete','fixture')`;
        await tx`update chat_turns set parent_id=request_id where owner_id=${user}`;
        const after = await inspect();
        for (const name of [
          "turn_log_mismatch",
          "answer_mismatch",
          "broken_parent",
          "balance_mismatch",
          "order_mismatch",
          "ledger_chain_mismatch",
          "orphan_payment_entries",
        ])
          assert.equal(Number(after[name]), Number(before[name]) + 1, name);
        throw stop;
      }),
      (e) => e === stop,
    );
  } finally {
    await db.end();
  }
});
