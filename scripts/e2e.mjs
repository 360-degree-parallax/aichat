import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
const url = new URL(process.env.LOAD_DATABASE_URL);
assert.ok(
  url.hostname === "127.0.0.1" &&
    /^\/lucid_load_[a-z0-9_]+$/.test(url.pathname) &&
    !url.search,
);
const db = postgres(url.href, { max: 1 });
const paid = process.argv.includes("--metered");
const authUrl = "http://127.0.0.1:55433";
let id = crypto.randomUUID();
const gotrue = process.argv.includes("--gotrue");
const auth = createServer(async (req, res) => {
  res.setHeader("content-type", "application/json");
  if (gotrue) {
    const path = req.url.split("?")[0];
    if (!["/auth/v1/signup", "/auth/v1/user", "/auth/v1/token"].includes(path))
      return res.writeHead(404).end();
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const upstream = await fetch(
        "http://127.0.0.1:55439" + req.url.slice(8),
        {
          redirect: "error",
          method: req.method,
          headers: {
            "content-type": "application/json",
            authorization: req.headers.authorization || "",
          },
          body: chunks.length ? Buffer.concat(chunks) : undefined,
        },
      );
      res.statusCode = upstream.status;
      return res.end(await upstream.text());
    } catch {
      return res.writeHead(502).end();
    }
  }
  const user = {
    id,
    email_confirmed_at: new Date().toISOString(),
    is_anonymous: false,
  };
  if (req.url.startsWith("/auth/v1/signup") && req.method === "POST") {
    await db`insert into auth.users(id) values(${id})`;
    return res.end(
      JSON.stringify({
        user,
        access_token: id,
        refresh_token: id,
        expires_in: 3600,
        token_type: "bearer",
      }),
    );
  }
  if (req.headers.authorization !== "Bearer " + id) res.statusCode = 401;
  res.end(JSON.stringify(user));
});
let web;
try {
  const [row] =
    await db`select current_database() name,not exists(select from auth.users) and not exists(select from payment_orders) and not exists(select from chats) empty`;
  assert.ok(row.empty && row.name === url.pathname.slice(1));
  auth.listen(55433, "127.0.0.1");
  await once(auth, "listening");
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const root = "http://127.0.0.1:" + port + "/api/";
  web = spawn(
    process.execPath,
    [
      "--import",
      "./scripts/e2e-provider.mjs",
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      stdio: "inherit",
      env: {
        PATH: process.env.PATH,
        DATABASE_URL: url.href,
        CHAT_MODE: paid ? "claude" : "mock",
        ANTHROPIC_MODEL: "claude-haiku-5-5",
        ANTHROPIC_API_KEY: "fixture",
        RELATION_MODE: "auto",
        WELCOME_CREDITS: "1000",
        MODEL_RATES_USD: JSON.stringify({
          "claude-haiku-5-5": { input: 1, output: 5, read: 0.1, write: 1.25 },
        }),
        MEMORY_INLINE: "on",
        LOCAL_EMBED_MODEL: "",
        TOSS_MODE: "test",
        TOSS_SECRET_KEY: "test_sk_fixture",
        TOSS_CLIENT_KEY: "test_ck_fixture",
        NEXT_PUBLIC_SUPABASE_URL: authUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "demo",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  for (let i = 0; ; i++) {
    if (i > 80 || web.exitCode !== null) throw Error("Next startup");
    if ((await fetch(root + "wallet").catch(() => null))?.status === 401) break;
    await sleep(150);
  }
  const client = createClient(authUrl, "demo", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const credentials = {
    email: "qa@example.invalid",
    password: crypto.randomUUID(),
  };
  const { data, error } = await client.auth.signUp(credentials);
  assert.ifError(error);
  id = data.user.id;
  if (gotrue) {
    const login = await client.auth.signInWithPassword(credentials);
    assert.ifError(login.error);
    assert.equal(login.data.user.id, id);
    data.session = login.data.session;
    console.log("PASS local GoTrue signup and password login");
  }
  const headers = {
    authorization: "Bearer " + data.session.access_token,
    "content-type": "application/json",
  };
  async function request(path, body) {
    const r = await fetch(root + path, {
      headers,
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    assert.ok(r.ok, path + " " + r.status);
    return r;
  }
  const api = async (...args) => (await request(...args)).json();
  const { version } = await api("safety");
  await request("safety", {
    version,
    birth: "1990-01-01",
    terms: true,
    privacy: true,
  });
  const initial = (await api("wallet")).available;
  let orderId;
  if (paid) assert.equal((await api("payments")).mode, null);
  else {
    assert.equal((await api("payments")).mode, "test");
    orderId = (
      await api("payments", {
        action: "create",
        requestId: crypto.randomUUID(),
        amount: 5000,
      })
    ).orderId;
    const confirm = {
      action: "confirm",
      orderId,
      amount: 5000,
      paymentKey: "fixture_" + orderId,
    };
    for (let i = 0; i < 2; i++)
      assert.equal((await api("payments", confirm)).state, "paid");
    assert.equal((await api("wallet")).available, initial + 5000);
  }
  const { id: chatId } = await api("chats", {
    title: "E2E",
    character: "윤슬",
    summaryEvery: 5,
  });
  for (let i = 1; i <= 5; i++) {
    const r = await request("chat", {
      chatId,
      expectedPrice: paid ? 9 + i : 0,
      requestId: crypto.randomUUID(),
      text: "서울역 " + i,
    });
    assert.match(await r.text(), /서울역/);
  }
  let history;
  for (let i = 0; i < 60; i++) {
    history = await api("chat?chatId=" + chatId);
    if (history.memory.length) break;
    await sleep(250);
  }
  assert.equal(history.turns.length, 5);
  assert.equal(history.memory[0]?.toTurn, 5);
  if (paid) {
    assert.equal(history.turnPrice, 10);
    const wallet = await api("wallet");
    assert.equal(wallet.available, initial - 60);
    assert.equal(wallet.held, 0);
    const calls =
      await db`select stage,count(*)::int n from ai_spend where owner_id=${id} and success and actual>0 and token_counts is not null group by stage`;
    assert.deepEqual(Object.fromEntries(calls.map((x) => [x.stage, x.n])), {
      chat: 5,
      relationship: 5,
      summary: 1,
    });
  } else {
    for (let i = 0; i < 2; i++)
      assert.equal(
        (await api("payments", { action: "refund", orderId })).state,
        "refunded",
      );
    const final = await api("wallet");
    assert.equal(final.available, initial);
    for (const kind of ["topup", "refund"])
      assert.equal(final.ledger.filter((x) => x.kind === kind).length, 1);
  }
  const checks = (
    await db
      .unsafe(await readFile("scripts/release-check.sql", "utf8"))
      .simple()
  ).flat();
  for (const row of checks)
    for (const [key, value] of Object.entries(row))
      assert.equal(Number(value), 0, key);
  console.log(
    paid
      ? "PASS metered fixtures: 5 streamed turns, 5 judgments, summary, 60 credits, reset and integrity"
      : "PASS local fixtures: signup, consent, +5000, 5 free turns, summary, -5000, duplicate confirm/refund, integrity",
  );
} finally {
  web?.kill();
  auth.close();
  await db.end();
}
