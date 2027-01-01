// Disposable loopback database and local provider fixtures only. Never point at a running web app.
import { registerHooks } from "node:module";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
registerHooks({
  resolve(s, c, next) {
    return next(
      s.startsWith("./") &&
        c.parentURL?.includes("/src/lib/") &&
        !s.endsWith(".ts")
        ? s + ".ts"
        : s,
      c,
    );
  },
});
const url = new URL(process.env.LOAD_DATABASE_URL);
assert.ok(
  url.hostname === "127.0.0.1" &&
    /^\/lucid_load_[a-z0-9_]+$/.test(url.pathname) &&
    !url.search,
);
const pool = process.env.DB_POOL_MAX || "3";
const env = {
  DATABASE_URL: url.href,
  CHAT_MODE: "mock",
  MEMORY_INLINE: "off",
  LOCAL_EMBED_MODEL: "",
  API_IP_RPM: "600",
  API_USER_RPM: "180",
  TRUSTED_IP_HEADER: "x-fixture-ip",
  IP_HASH_SECRET: "disposable-test",
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "demo",
  TOSS_MODE: "test",
  TOSS_SECRET_KEY: "test_sk_load",
  DB_POOL_MAX: pool,
};
Object.assign(process.env, env);
const db = postgres(url.href, {
  max: 2,
  connection: { application_name: "observer" },
});
const { database } = await import("../src/lib/history.ts");
const { pay } = await import("../src/lib/payments.ts");
const { runJob } = await import("../src/lib/hierarchy.ts");
const { version } = await import("../src/lib/policy.ts");
const uuid = () => crypto.randomUUID(),
  now = () => performance.now(),
  log = (o) => console.log(JSON.stringify(o));
const percentile = (a, q = 0.95) =>
  a.length
    ? Math.round(
        a.slice().sort((a, b) => a - b)[Math.ceil(a.length * q) - 1] * 10,
      ) / 10
    : null;
const users = new Set();
const auth = createServer((req, res) => {
  const id = req.headers.authorization?.split(" ")[1];
  res.writeHead(users.has(id) ? 200 : 401, {
    "Content-Type": "application/json",
  });
  res.end(JSON.stringify({ id, email_confirmed_at: "2025-01-01T00:00:00Z" }));
});
let web;
async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}
async function measure(n, fn) {
  const samples = [],
    latency = [];
  let stop = false;
  const monitor = (async () => {
    while (!stop) {
      const t = now();
      const [r] =
        await db`select count(*)::int busy,count(*) filter(where wait_event_type='Lock')::int locks,count(*) filter(where wait_event_type in ('IO','LWLock'))::int io from pg_stat_activity where datname=current_database() and application_name<>'observer' and state<>'idle'`;
      samples.push({ ...r, ms: now() - t });
      await sleep(15);
    }
  })();
  const start = now();
  let elapsed;
  try {
    await fn(latency);
  } finally {
    elapsed = now() - start;
    stop = true;
    await monitor;
  }
  return {
    n,
    requests: latency.length,
    p50: percentile(latency, 0.5),
    p95: percentile(latency),
    p99: percentile(latency, 0.99),
    perSec: Math.round((latency.length * 1000) / elapsed),
    dbPeak: Math.max(...samples.map((r) => r.busy)),
    lockPeak: Math.max(...samples.map((r) => r.locks)),
    ioPeak: Math.max(...samples.map((r) => r.io)),
    probe95: percentile(samples.map((r) => r.ms)),
    samples: samples.length,
  };
}
async function seed(n) {
  const rows = Array.from({ length: n }, () => ({ id: uuid(), room: uuid() }));
  for (const r of rows) users.add(r.id);
  await db`insert into auth.users(id) select unnest(${rows.map((r) => r.id)}::uuid[])`;
  await db`insert into policy_acceptances(owner_id,version) select id,${version} from auth.users on conflict do nothing`;
  await db`insert into chats(id,owner_id,summary_every) select room,id,5 from jsonb_to_recordset(${db.json(rows)}) as r(id uuid,room uuid)`;
  return rows;
}
async function budget() {
  const { reserve, totals } = await import("../src/lib/guard.ts");
  const { sql } = await import("drizzle-orm");
  const model = "claude-haiku-5-5";
  Object.assign(process.env, {
    AI_DAILY_KRW: "50000",
    AI_MONTHLY_KRW: "500000",
    AI_USD_KRW: "1400",
    MODEL_RATES_USD: JSON.stringify({
      [model]: { input: 0.1, output: 0.5, read: 0.01, write: 0.125 },
    }),
  });
  const ids = (await seed(50)).map((r) => r.id);
  await db`insert into ai_spend(request_id,model,stage,fx,reserved,actual,success,finished_at) select gen_random_uuid(),'fixture','chat',1400,1000,1000,true,now() from generate_series(1,100000)`;
  await db`analyze ai_spend`;
  const before = await totals(database());
  assert.equal(before.monthly, 140);
  const result = await measure(50, (lat) =>
    Promise.all(
      ids.map(async (id) => {
        const t = now();
        assert.ok(
          await database().transaction((tx) =>
            reserve(tx, id, uuid(), "chat", model, 12000, 900),
          ),
        );
        lat.push(now() - t);
      }),
    ),
  );
  log({ stage: "budget100k", ...result });
  const after = await totals(database());
  assert.ok(after.monthly > before.monthly);
  await database().execute(
    sql`update ai_spend set actual=0,finished_at=now(),success=false where actual is null and model=${model}`,
  );
  assert.equal((await totals(database())).monthly, 140);
}

async function payments(rows, repeated) {
  const original = globalThis.fetch,
    canceled = new Set(),
    posts = { confirm: 0, refund: 0 };
  globalThis.fetch = async (target, init) => {
    const confirm = target.endsWith("/confirm"),
      cancel = target.endsWith("/cancel");
    const id = confirm
      ? JSON.parse(init.body).orderId
      : target
          .split("/")
          .at(cancel ? -2 : -1)
          .slice(8);
    if (confirm) posts.confirm++;
    if (cancel) {
      posts.refund++;
      canceled.add(id);
    }
    await sleep(20);
    const refund = canceled.has(id);
    return Response.json({
      orderId: id,
      paymentKey: "fixture_" + id,
      totalAmount: 5000,
      balanceAmount: refund ? 0 : 5000,
      vat: 455,
      currency: "KRW",
      status: refund ? "CANCELED" : "DONE",
      approvedAt: "2026-01-01T00:00:00Z",
      cancels: refund
        ? [
            {
              cancelAmount: 5000,
              cancelStatus: "DONE",
              canceledAt: "2026-01-02T00:00:00Z",
            },
          ]
        : null,
    });
  };
  try {
    const orders = await Promise.all(
      rows.map(async ({ id }) => ({
        id,
        orderId: (
          await (
            await pay(id, { action: "create", requestId: uuid(), amount: 5000 })
          ).json()
        ).orderId,
      })),
    );
    const batch = repeated ? Array(50).fill(orders[0]) : orders;
    for (const action of ["confirm", "refund"]) {
      const codes = {};
      const result = await measure(batch.length, (lat) =>
        Promise.all(
          batch.map(async ({ id, orderId }) => {
            const t = now();
            const r = await pay(id, {
              action,
              orderId,
              amount: 5000,
              paymentKey: "fixture_" + orderId,
            });
            codes[r.status] = (codes[r.status] || 0) + 1;
            lat.push(now() - t);
          }),
        ),
      );
      log({ stage: action, repeated, ...result, codes, posts: posts[action] });
      assert.equal(posts[action], orders.length);
      assert.equal(codes[200], batch.length);
      const [check] =
        await db`select count(*)::int n from ledger where kind=${action === "confirm" ? "topup" : "refund"} and owner_id=any(${rows.map((r) => r.id)}::uuid[])`;
      assert.equal(check.n, orders.length);
    }
  } finally {
    globalThis.fetch = original;
  }
}
try {
  const [empty] =
    await db`select current_database() db,not exists(select from auth.users) and not exists(select from memory_segments) and not exists(select from ai_spend) ok`;
  assert.ok(
    empty.ok && empty.db === url.pathname.slice(1),
    "Requires empty migrated load database",
  );
  const portProbe = createServer(),
    port = await listen(portProbe);
  await new Promise((r) => portProbe.close(r));
  const authPort = 55433;
  auth.listen(authPort, "127.0.0.1");
  await once(auth, "listening");
  web = spawn(
    process.execPath,
    [
      "--import",
      "./scripts/load-network.mjs",
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      env: {
        ...env,
        PATH: process.env.PATH,
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + authPort,
      },
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
  const endpoint = "http://127.0.0.1:" + port + "/api/chat";
  for (let i = 0; ; i++) {
    if (web.exitCode !== null || i >= 100)
      throw Error("test server unavailable");
    if ((await fetch(endpoint).catch(() => null))?.status === 401) break;
    await sleep(100);
  }
  log({ stage: "start", pool });
  const paced = process.argv.includes("--paced");
  for (const n of paced ? [200] : [1, 5, 10, 25, 50, 100]) {
    const rows = await seed(n),
      first = [],
      codes = {};
    const start = now();
    let done = false,
      jobs = 0;
    const worker = async () => {
      while (!done || jobs < n) {
        if (now() - start > 90000) throw Error("memory backlog timeout");
        const state = await runJob();
        if (state === "saved") jobs++;
        else if (state === "idle") await sleep(200);
        else throw Error("unexpected queue state");
      }
    };
    const result = await measure(n, async (lat) => {
      async function send({ id, room }, i) {
        const t = now();
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            authorization: "Bearer " + id,
            "content-type": "application/json",
            "x-fixture-ip": "192.0.2." + (i + 1),
          },
          body: JSON.stringify({
            requestId: uuid(),
            chatId: room,
            text: "막차가 언제 출발해요?",
          }),
          signal: AbortSignal.timeout(30000),
        });
        codes[response.status] = (codes[response.status] || 0) + 1;
        if (!response.ok) {
          await response.text();
          return;
        }
        const reader = response.body.getReader();
        assert.ok(!(await reader.read()).done);
        first.push(now() - t);
        while (!(await reader.read()).done) {}
        lat.push(now() - t);
      }
      if (paced) {
        await Promise.all([
          worker(),
          Promise.all(
            rows.map(async (row, i) => {
              for (let k = 0; k < 5; k++) {
                await sleep(Math.max(0, start + 10000 * (k + i / n) - now()));
                await send(row, i);
              }
            }),
          ).finally(() => {
            done = true;
          }),
        ]);
      } else {
        for (let round = 0; round < 5; round++)
          await Promise.all(rows.map(send));
      }
    });
    log({
      stage: paced ? "paced" : "chat",
      ...result,
      first95: percentile(first),
      codes,
      jobs,
    });
    assert.equal(result.requests, n * 5);
  }
  if (!paced) {
    for (const lanes of [1, 4]) {
      const [before] =
        await db`select count(*)::int n from memory_segments where result is null`;
      let left = lanes === 1 ? 90 : before.n;
      const result = await measure(lanes, (lat) =>
        Promise.all(
          Array.from({ length: lanes }, async () => {
            while (left-- > 0) {
              const t = now();
              assert.equal(await runJob(), "saved");
              lat.push(now() - t);
            }
          }),
        ),
      );
      log({ stage: "memory", before: before.n, ...result });
    }
    const [queue] =
      await db`select count(*)::int n from memory_segments where result is null or attempts<>1`;
    assert.equal(queue.n, 0);
    await payments(await seed(50), false);
    await payments(await seed(1), true);
    await budget();
  }
  const [completed] =
    await db`select (select count(*)::int from chat_turns where status='complete') turns,(select count(*)::int from memory_segments where result is not null and attempts=1) saved`;
  assert.equal(completed.turns, paced ? 1000 : 955);
  assert.equal(completed.saved, paced ? 200 : 191);
  const checks = (
    await db
      .unsafe(await readFile("scripts/release-check.sql", "utf8"))
      .simple()
  ).flat();
  log({ stage: "integrity", ...Object.assign({}, ...checks) });
  assert.ok(
    checks.every((row) => Object.values(row).every((v) => Number(v) === 0)),
  );
} finally {
  web?.kill();
  auth.close();
  await database().$client.end();
  await db.end();
}
