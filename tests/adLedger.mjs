import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import * as adChat from "../src/lib/adChat.ts";
import * as adSignature from "../src/lib/adSignature.ts";
import * as chatGuard from "../src/lib/chatGuard.ts";

// Run the real handlers against isolated PostgreSQL with auth and external I/O stubbed.
test("ad ledger: signed grant, replay, atomic spend, failure and expiry", async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const user = randomUUID(),
    chatId = randomUUID();
  await pg.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key);insert into auth.users values('${user}');
 create table chats(id uuid primary key);insert into chats values('${chatId}');
 create table chat_turns(chat_id uuid,request_id uuid,status text,answer text);`);
  await pg.exec(
    readFileSync("supabase/migrations/20260209000000_ad_chat.sql", "utf8"),
  );
  await pg.exec("update ad_pool set funded=3300");
  const dialect = new PgDialect();
  const wrap = (client) => ({
    execute: async (q) => {
      const { sql, params } = dialect.sqlToQuery(q);
      return (await client.query(sql, params)).rows;
    },
    transaction: (fn) => pg.transaction((tx) => fn(wrap(tx))),
  });
  const libs = {
    adChat,
    adSignature,
    chatGuard,
    history: {
      database: () => wrap(pg),
      identity: () => ({ id: user }),
      verified: () => true,
    },
    rooms: { lock: () => {}, room: () => ({ head: null }) },
    security: { protectedRoute: (f) => f },
    guard: {
      gate: () => null,
      limits: () => ({ fx: 1400 }),
      network: () => "",
    },
    safety: { gatePolicy: () => null },
  };
  const env = {
    AD_CHAT_ENABLED: "true",
    OPENROUTER_API_KEY: "test",
    APPLIXIR_KEY: "key",
    APPLIXIR_GAME_ID: "game",
    APPLIXIR_SECRET: "secret",
    AD_ECPM_USD: "5",
  };
  const require = createRequire(import.meta.url);
  function load(path) {
    const out = {};
    const code = ts.transpileModule(
      readFileSync("src/app/api/chat/ad/" + path + "route.ts", "utf8"),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
        },
      },
    ).outputText;
    new Function("exports", "require", "process", code)(
      out,
      (name) => libs[name.split("/").at(-1)] ?? require(name),
      { env },
    );
    return out;
  }
  const { POST } = load(""),
    { GET } = load("reward/");
  const post = (action, data = {}) =>
    POST({ json: async () => ({ chatId, action, ...data }) });
  const status = async () => (await post("status")).json();
  const offer = async () => (await post("offer", { expected: 5 })).json();
  const callback = (id, tid, secret = "secret") =>
    GET({
      url:
        "https://example.org/?" +
        new URLSearchParams({
          gameApiKey: "key",
          gameId: "game",
          userId: id,
          tid,
          signature: createHash("md5")
            .update("keygame" + id + tid + secret)
            .digest("hex"),
        }),
    });
  const { offer: first } = await offer();
  assert.equal((await callback(first, "1", "bad")).status, 403);
  assert.equal((await status()).balance, 0);
  for (let i = 0; i < 2; i++)
    assert.equal((await callback(first, "1")).status, 200);
  assert.equal((await status()).balance, 5);
  const { offer: second } = await offer();
  assert.equal((await callback(second, "1")).status, 409);
  assert.equal((await status()).turns, 0);
  await pg.exec(
    "update ad_offers set created_at=now()-interval '25 hours' where tid is null",
  );
  assert.equal((await status()).turns, 5);
  assert.equal((await callback(second, "2")).status, 409);
  const send = (id) => post("send", { text: "안녕", id });
  const id = randomUUID();
  const provider = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [{ finish_reason: "stop", message: { content: "반가워요" } }],
    }),
  );
  process.env.OPENROUTER_API_KEY = "test";
  assert.equal((await send(id)).status, 200);
  assert.equal((await send(id)).status, 409);
  provider.mock.mockImplementation(
    async () => new Response(null, { status: 429 }),
  );
  assert.equal((await send(randomUUID())).status, 503);
  assert.equal((await status()).balance, 4);
  assert.equal((await status()).history.length, 1);
  assert.deepEqual(
    (await pg.query("select reserved,spent from ad_pool")).rows,
    [{ reserved: 1200, spent: 600 }],
  );
});
