import { accept } from "./helpers/consent.mjs";
import { upload } from "./fixtures/image.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
async function login() {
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
  if (data.session) await accept(data.session.access_token);
  assert.ifError(error);
  return data.session.access_token;
}
import postgres from "postgres";
test("admin roles, conflict detection, activation and scheduled placement", async (t) => {
  const a = await login(),
    b = await login(),
    m = await login();
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const db = postgres(config.DB_URL);
  t.after(() => db.end());
  async function api(
    token,
    path = "account",
    method = "GET",
    body,
    code = 200,
  ) {
    const res = await fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, code, path + " " + res.status);
    if (res.ok && code !== 204) return res.json();
  }
  const author = (await api(a)).id,
    reader = (await api(b)).id,
    mod = (await api(m)).id;
  const path = "admin/settings?section=";
  await api(b, path + "prompts", "GET", undefined, 403);
  await db`insert into admin_access(id,analytics) values(${mod},true)`;
  try {
    const stats = await api(
      m,
      "admin/operations?from=2025-01-01&to=2025-01-02",
    );
    assert.equal(stats.traffic.turns, 0);
    const model = "metric-" + crypto.randomUUID();
    try {
      for (const [stage, cost, charged, paid] of [
        ["chat", 10, 100, 80],
        ["chat", 10, 20, 0],
        ["relationship", 2, null, null],
        ["summary", 4, null, null],
      ]) {
        await db`insert into ai_spend(owner_id,request_id,stage,model,created_at,fx,reserved,actual,success,response_model,token_counts,charged,paid_krw)
     values(${mod},${crypto.randomUUID()},${stage},${stage === "chat" ? model : "helper"},'2025-01-01 10:00+09',1000,50000000,${cost * 1000000},true,${model},${db.json({ input: 50, read: paid === 80 ? 100 : 0, write: 10, output: 25 })},${charged},${paid})`;
      }
      const inspect = () =>
        api(m, "admin/operations?from=2025-01-01&to=2025-01-02");
      const report = await inspect();
      const row = report.economics.find((x) => x.response_model === model);
      assert.equal(Number(row.turn_cost), 13);
      assert.equal(Number(row.paid), 80);
      assert.ok(
        Math.abs(Number(row.turn_margin) - (80 / 1.1 - 2.4 - 26) / 2) < 1e-6,
      );
      const usage = report.models.find((x) => x.model === model);
      assert.equal(Number(usage.input_total), 220);
      assert.equal(Number(usage.output_total), 50);
      assert.equal(Number(usage.call_hit_pct), 50);
      assert.ok(Math.abs(Number(usage.token_hit_pct) - 10000 / 220) < 1e-6);
      await db`update ai_spend set actual=null where response_model=${model} and stage='summary'`;
      assert.equal(
        (await inspect()).economics.find((x) => x.response_model === model)
          .turn_margin,
        null,
      );
    } finally {
      await db`delete from ai_spend where response_model=${model}`;
    }

    await api(
      m,
      "admin/operations",
      "PATCH",
      { paused: true, reason: "test" },
      403,
    );
    await api(m, path + "prompts", "GET", undefined, 403);
    await api(b, "payments", "GET", undefined, 403);
    assert.equal((await api(m, "admin/settings")).env, "mock");
    await db`update admin_access set prompts=true,featured=true where id=${mod}`;
    const read = (section) => api(m, path + section);
    const write = (section, base, config, published = true, code = 200) =>
      api(
        m,
        path + section,
        "POST",
        { base, config, published, reason: "test" },
        code,
      );
    const old = await read("prompts");
    const config = {
      chat: "test",
      story: "",
      leaf: "",
      parent: "",
      relationship: "",
    };
    const draft = await write(
      "prompts",
      old.history[0]?.id ?? 0,
      config,
      false,
    );
    assert.deepEqual((await read("prompts")).active, old.active);
    const live = await write("prompts", draft.id, config);
    await write("prompts", draft.id, config, true, 409);
    assert.equal((await read("prompts")).active.id, live.id);
    const requestId = crypto.randomUUID();
    const turn = await fetch("http://127.0.0.1:3000/api/chat", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + b,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ requestId, text: "안녕하세요" }),
    });
    assert.equal(turn.status, 200);
    await turn.text();
    const [entry] =
      await db`select usage from generation_logs where request_id=${requestId}`;
    assert.equal(entry.usage.promptVersion, live.id);
    const { id } = await api(
      a,
      "works",
      "POST",
      {
        title: "마을",
        cover: await upload(a),
        intro: "눈",
        world: "눈",
        cast: [{ name: "윤", description: "약사" }],
        prologue: "아침",
        starts: [{ title: "문", scene: "마을" }],
      },
      201,
    );
    await api(a, "works", "PATCH", {
      id,
      version: 1,
      action: "publish",
      summary: "공개",
      rightsConfirmed: true,
    });
    const feature = (await read("featured")).history[0]?.id ?? 0;
    const slot = { id, slot: "banner", start: null, end: null };
    await write("featured", feature, [slot, slot], true, 400);
    const next = await write("featured", feature, [
      { ...slot, end: "2020-01-01T00:00:00.000Z" },
    ]);
    const shown = async () =>
      (await api(b, "featured")).works.find((w) => w.id === id);
    assert.equal(await shown(), undefined);
    await write("featured", next.id, [slot]);
    assert.equal((await shown()).slot, "banner");
    await api(a, "works", "PATCH", { id, version: 2, action: "withdraw" });
    assert.equal(await shown(), undefined);
  } finally {
    await db`delete from admin_versions where actor=${mod}`;
    await db`delete from admin_access where id=${mod}`;
    await db`delete from works where owner_id=${author}`;
  }
});
