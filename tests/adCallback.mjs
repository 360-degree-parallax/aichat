import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";

test("local Postgres credits a signed AppLixir transaction only once under concurrent retries", async (t) => {
  const { DB_URL } = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(DB_URL).hostname));
  const key = randomUUID(),
    game = "42",
    secret = randomUUID();
  Object.assign(process.env, {
    DATABASE_URL: DB_URL,
    APPLIXIR_KEY: key,
    APPLIXIR_GAME_ID: game,
    APPLIXIR_SECRET: secret,
  });
  const hooks = registerHooks({
    resolve(name, ctx, next) {
      if (
        name.startsWith(".") &&
        ctx.parentURL?.startsWith(new URL("../src/", import.meta.url).href) &&
        !name.endsWith(".ts")
      )
        return next(name + ".ts", ctx);
      return next(name, ctx);
    },
  });
  t.after(() => hooks.deregister());
  const { GET } = await import("../src/app/api/chat/ad/reward/route.ts");
  const { database } = await import("../src/lib/history.ts");
  const db = database().$client;
  const a = randomUUID(),
    b = randomUUID(),
    tid = randomUUID();
  t.after(async () => {
    try {
      await db`delete from ad_offers where id in (${a},${b})`;
    } finally {
      await db.end();
    }
  });
  await db`insert into ad_offers(id,turns) values(${a},3),(${b},3)`;
  function callback(userId, signingKey = secret) {
    const signature = createHash("md5")
      .update(key + game + userId + tid + signingKey)
      .digest("hex");
    const params = new URLSearchParams({
      gameApiKey: key,
      gameId: game,
      userId,
      tid,
      signature,
    });
    return GET(
      new Request("http://localhost/api/chat/ad/reward?" + params),
    ).then((r) => r.status);
  }
  assert.equal(await callback(a, "invalid"), 403);
  const results = await Promise.all([callback(a), callback(b)]);
  assert.deepEqual(results.sort(), [200, 409]);
  const [winner] = await db`select id from ad_offers where tid=${tid}`;
  assert.ok([a, b].includes(winner.id));
  assert.deepEqual(
    await Promise.all([callback(winner.id), callback(winner.id)]),
    [200, 200],
  );
  const [total] =
    await db`select sum(turns)::int as turns from ad_offers where id in (${a},${b}) and tid is not null`;
  assert.equal(total.turns, 3);
});
