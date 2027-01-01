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
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
test("memory retries, concurrent claims, stale leases and exhaustion", async (t) => {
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
  process.env.CHAT_MODE = "mock";
  process.env.DATABASE_URL = config.DB_URL;
  const { runJob } = await import("../src/lib/hierarchy.ts");
  const { database } = await import("../src/lib/history.ts");
  const id = crypto.randomUUID();
  t.after(async () => {
    await database().$client.end();
    await db`delete from chats where id=${id}`;
    await db.end();
  });
  await db`insert into chats(id,owner_id) values(${id},${user})`;
  let head = null;
  for (let i = 0; i < 5; i++) {
    const request = crypto.randomUUID();
    await db`insert into chat_turns(chat_id,owner_id,request_id,parent_id,summary_every,question,answer,status,model) values(${id},${user},${request},${head},5,'hello','hi','complete','mock')`;
    head = request;
  }
  await db`insert into memory_segments(chat_id,end_id) values(${id},${head})`;
  const due = () =>
    db`update memory_segments set next_attempt_at=now() where chat_id=${id}`;
  assert.equal(await runJob(id), "deferred");
  await db`update chats set head=${head} where id=${id}`;
  await due();
  const fail = async () => {
    throw Error("private");
  };
  assert.equal(await runJob(id, fail), "failed");
  assert.equal(await runJob(id), "idle");
  const [row] =
    await db`select attempts,last_error from memory_segments where chat_id=${id}`;
  assert.deepEqual({ ...row }, { attempts: 1, last_error: "summary_failed" });
  await due();
  assert.equal(
    await runJob(id, async () => {
      assert.equal(await runJob(id), "idle");
      await db`update memory_segments set expires_at=now()-interval '1 second' where chat_id=${id}`;
      assert.deepEqual((await Promise.all([runJob(id), runJob(id)])).sort(), [
        "idle",
        "saved",
      ]);
      return {
        result: { summary: "stale", facts: [] },
        usage: { model: "mock" },
      };
    }),
    "stale",
  );
  const [saved] =
    await db`select attempts,result from memory_segments where chat_id=${id}`;
  assert.equal(saved.attempts, 3);
  assert.match(saved.result.summary, /hello/);
  await db`update memory_segments set result=null,attempts=4 where chat_id=${id}`;
  assert.equal(await runJob(id, fail), "failed");
  await due();
  assert.equal(await runJob(id), "idle");
});
