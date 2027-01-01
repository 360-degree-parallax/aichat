import { registerHooks } from "node:module";
async function importStudio() {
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
  return import("../src/lib/studio.ts");
}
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
const original = process.argv.includes("--original");
const creator = crypto.randomUUID();
const paid = original || process.argv.includes("--metered");
const authUrl = "http://127.0.0.1:55433";
let id = crypto.randomUUID();
const gotrue = process.argv.includes("--gotrue");
let generations = 0;
const auth = createServer(async (req, res) => {
  if (req.url === "/fixture/generation" && req.method === "POST") {
    generations++;
    return res.end();
  }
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
        ORIGINALS_OWNER_ID: creator,
        ORIGINALS_ONLY: "true",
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
  if (process.argv.includes("--library")) {
    assert.ok(!paid && !gotrue);
    const { libraryFlow } = await import("./e2e-library.mjs");
    const { draft } = await importStudio();
    await libraryFlow({ api, request, db, headers, id, creator, root, draft });
  }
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
  let play;
  if (original) {
    const { draft } = await importStudio();
    const work = draft.parse({
      title: "서울역",
      world: "역",
      starts: [{ title: "시작", scene: "밤" }],
      cast: [
        { name: "윤슬", description: "역무원전용기억" },
        { name: "진", description: "기관사전용기억" },
        { name: "현", description: "조연개인정보" },
      ],
      plot: {
        bible: "간결하게",
        quality: {
          maxStep: 0,
          anchors: [
            { fact: "역은 운영 중이다", contradictions: ["역은 폐쇄됐다"] },
          ],
        },
        minds: {
          facts: [{ id: "secret", text: "봉인한승차권" }],
          rules: [
            {
              on: { enter: "a" },
              do: [{ op: "observe", who: "윤슬", fact: "secret" }],
            },
            {
              on: { beat: "done" },
              do: [
                {
                  op: "bond",
                  from: "진",
                  to: "윤슬",
                  trust: 35,
                  status: "기관사와역무원",
                },
              ],
            },
          ],
        },
        world: {
          places: ["역"],
          growth: {
            stats: [{ id: "탐색" }],
            activities: [
              {
                command: "입장",
                effect: {
                  kind: "train",
                  stat: "탐색",
                  gain: 5,
                  chance: 100,
                  critical: 0,
                },
              },
            ],
          },
          timetable: {
            holdDialogue: false,
            slots: [
              {
                title: "개찰",
                minute: 480,
                points: 1,
                choices: [{ command: "입장", cost: 1 }],
              },
              {
                title: "탑승",
                minute: 487,
                choices: [
                  { command: "하차", finish: true },
                  { command: "서울역 5" },
                ],
              },
            ],
          },
          inventory: {
            items: [{ id: "배지", unique: true }],
            stock: [{ owner: "world", item: "배지" }],
          },
          calendar: {
            epoch: "2028-02-29",
            appointments: [
              {
                id: "meet",
                day: 1,
                minute: 487,
                actor: "윤슬",
                place: "역",
                title: "출발",
              },
            ],
          },
          actors: [{ id: "윤슬", place: "역" }],
          beats: [
            {
              id: "q",
              kind: "quest",
              title: "기차 여행",
              cue: "여행을 시작한다",
              action: "입장",
            },
            {
              id: "r",
              kind: "route",
              actor: "윤슬",
              title: "동행",
              cue: "나란히 걷는다",
              requires: ["q"],
            },
            {
              id: "done",
              kind: "complete",
              quest: "q",
              title: "도착",
              cue: "승강장에 내린다",
              scene: "b",
            },
            {
              id: "end",
              kind: "ending",
              title: "둘의 여행",
              cue: "여행을 마친다",
              requires: ["r", "done"],
            },
          ],
          start: "역",
          variables: [
            { id: "표", initial: 1, min: 0 },
            { id: "서버전용", initial: true, hidden: true },
          ],
          rules: [
            {
              command: "입장",
              at: "역",
              transaction: { op: "pickup", item: "배지" },
              intent: "개찰구를 통과한다",
              minutes: 7,
              changes: [{ id: "표", add: -1 }],
            },
            { command: "하차" },
            { command: "서울역 5", challenge: { kind: "check", chance: 100 } },
          ],
        },
        samples: [
          { text: "푸른 시계가 서서히 멈췄다", situations: ["서울역"] },
        ],
        starts: ["a"],
        scenes: [
          {
            id: "a",
            voices: [
              { name: "윤슬", style: "짧고 정중하게" },
              { name: "현", style: "장난스럽게" },
            ],
            chapter: "1",
            speaker: "윤슬",
            goal: "탑승",
            passage: "서울역의 밤",
            next: [{ after: 3, to: "b", requiresBeat: "r" }],
          },
          {
            id: "b",
            chapter: "2",
            speaker: "진",
            goal: "도착",
            passage: "서울역의 새벽",
            ending: false,
          },
        ],
      },
    });
    await db`insert into auth.users(id) values(${creator})`;
    await db`insert into admin_access(id,control) values(${creator},true)`;
    const [w] =
      await db`insert into works(owner_id,draft,published) values(${creator},${db.json(work)},1) returning id`;
    await db`insert into editions(work_id,version,content,summary) values(${w.id},1,${db.json(work)},'QA')`;
    play = await api("works/play", {
      id: w.id,
      version: 1,
      summaryEvery: 5,
      tier: "standard",
    });
  }
  const { id: chatId } =
    play ??
    (await api("chats", {
      title: "E2E",
      character: "윤슬",
      summaryEvery: 5,
    }));
  for (let i = 1; i <= 5; i++) {
    const r = await request("chat", {
      chatId,
      expectedPrice: original ? 35 + (i - 1) * 2 : paid ? 9 + i : 0,
      requestId: crypto.randomUUID(),
      text:
        "서울역 " +
        i +
        (original && i === 1
          ? " 표를 내고 안으로 들어갈게"
          : original && i === 2
            ? " 다시 개찰구로 들어갈게"
            : ""),
    });
    const reply = await r.text();
    if (paid) assert.equal(generations, i);
    assert.match(reply, /서울역/);
    if (original && i < 5) {
      assert.match(reply, /대사\|현/);
      assert.match(reply, /대사\|윤슬/);
    }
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
    assert.equal(history.turnPrice, original ? 35 : 10);
    if (original) {
      assert.equal(history.progress.ended, true);
      assert.doesNotMatch(
        JSON.stringify(history),
        /봉 인한-승차권|봉인한승차권|기관사와역무원|기관사전용기억/,
      );
      const rel =
        await db`select relation->>'affinity' as score from chat_turns where chat_id=${chatId} order by id`;
      assert.equal(rel[0].score, rel[4].score);
      assert.equal(rel[0].score, rel[2].score);
      assert.deepEqual(history.progress.world.inventory.items, [
        { item: "배지", count: 1, equipped: false },
      ]);
      assert.equal(history.progress.world.challenge.result.result, "success");
      assert.equal(history.progress.world.growth.stats[0].value, 5);
      assert.equal(history.progress.world.timetable.title, "탑승");
      assert.equal(history.progress.world.minute, 487);
      assert.equal(
        history.progress.world.calendar.appointments[0].status,
        "onTime",
      );
      assert.equal(history.progress.story.ending, "둘의 여행");
      assert.equal(history.progress.story.quests[0].status, "complete");
      assert.equal(history.progress.story.routes[0].actor, "윤슬");
      assert.deepEqual(
        history.progress.world.variables.map((v) => v.value),
        [0],
      );
      const actions =
        await db`select usage->'actionId' as picked from chat_turns where chat_id=${chatId} order by id`;
      assert.deepEqual(
        actions.map((a) => a.picked),
        [1, 1, null, null, null],
      );
      const [row] =
        await db`select count(*)::int n from ai_spend where owner_id=${id} and model='authored' and actual=0`;
      assert.equal(row.n, 0);
      assert.equal(history.turns.length, 5);
    }
    const wallet = await api("wallet");
    assert.equal(wallet.available, initial - (original ? 195 : 60));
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
  if (original) {
    const id2 = await api("works/play", {
      id: play.opening.workId,
      version: 1,
      tier: "standard",
    });
    const records =
      await db`select usage from chat_turns where chat_id=${chatId} and status='complete'`;
    assert.equal(records.length, 5);
    for (const { usage } of records) {
      assert.equal(
        usage.prose.version,
        usage.styleVersion === 57 ? "1.1" : "1.0",
      );
      assert.ok(usage.prose.chars > 0);
      assert.match(usage.prose.pattern, /^[말글]{1,8}$/u);
    }
    // Isolate failure scenarios per run so the three-failure cooldown remains active.
    const probes = process.argv.includes("--quality")
      ? ["AGENCY", "CONTINUITY", "REPETITION"]
      : ["COPY_TWICE", "LEAK_SECRET", "WRONG_CAST"];
    for (const probe of probes) {
      const before = generations;
      const requestId = crypto.randomUUID();
      const result = await fetch(root + "chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          chatId: id2.id,
          expectedPrice: 35,
          requestId,
          text: "서울역 " + probe,
        }),
      })
        .then((r) => r.text())
        .catch(() => null);
      assert.ok(!result?.includes("푸른 시계"));
      const [failed] =
        await db`select status,answer,usage from chat_turns where request_id=${requestId}`;
      assert.equal(generations, before + 1);
      assert.equal(failed.status, "failed");
      assert.equal(failed.answer, null);
      if (["AGENCY", "CONTINUITY", "REPETITION"].includes(probe))
        assert.equal(failed.usage.qualityFailure, probe.toLowerCase());
    }
    const [calls] =
      await db`select count(*)::int n from ai_spend where owner_id=${id} and stage='chat'`;
    assert.equal(calls.n, 5 + probes.length);
    const balance = await api("wallet");
    assert.equal(balance.available, initial - 195);
    assert.equal(balance.held, 0);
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
    original
      ? process.argv.includes("--quality")
        ? "PASS quality: agency, continuity and repetition rejected without retry or charge"
        : "PASS original: five single-generation turns, copy, secret and wrong cast rejected without retry, five charges, 195 credits, summary and reset"
      : paid
        ? "PASS metered fixtures: 5 streamed turns, 5 judgments, summary, 60 credits, reset and integrity"
        : "PASS local fixtures: signup, consent, +5000, 5 free turns, summary, -5000, duplicate confirm/refund, integrity",
  );
} finally {
  web?.kill();
  auth.close();
  await db.end();
}
