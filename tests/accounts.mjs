import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import { upload } from "./fixtures/image.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
async function login(accepted = true) {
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
  if (accepted && data.session) await accept(data.session.access_token);
  assert.ifError(error);
  return data.session.access_token;
}
import postgres from "postgres";
test("private personas, inbox, blocking, report decisions and deletion", async (t) => {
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
  const fresh = await login(false);
  await api(fresh, "chat", "GET", undefined, 428);
  await api(fresh, "works", "POST", { title: "draft" }, 428);
  const { version } = await api(fresh, "safety");
  const consent = { terms: true, privacy: true, birth: "1990-01-01", version };
  await api(fresh, "safety", "POST", { ...consent, version: "stale" }, 400);
  await api(fresh, "safety", "POST", { ...consent, terms: false }, 400);
  await api(
    fresh,
    "safety",
    "POST",
    { ...consent, birth: new Date().toISOString().slice(0, 10) },
    403,
  );
  assert.equal((await api(fresh, "safety")).accepted, false);
  assert.equal((await api(fresh, "safety", "POST", consent)).accepted, true);
  await api(fresh, "chat");
  const patch = (token, data, code = 204) =>
    api(token, "account", "PATCH", data, code);
  const author = (await api(a)).id,
    reader = (await api(b)).id,
    mod = (await api(m)).id;
  const profile = { kind: "profile", nickname: "윤" + author.slice(0, 8) };
  await patch(a, profile);
  await patch(b, profile, 409);
  const { id: personaId } = await patch(
    a,
    { kind: "persona", name: "진", description: "학생" },
    200,
  );
  await patch(b, { kind: "removePersona", id: personaId }, 404);
  await patch(a, { kind: "persona", name: "이름만" }, 200);
  const room = { title: "비", character: "윤", personaId };
  await api(b, "chats", "POST", room, 404);
  const chat = await api(a, "chats", "POST", room, 201);
  assert.equal(
    (await api(a, "chat?chatId=" + chat.id)).room.persona,
    "진\n학생",
  );
  const { id } = await api(
    a,
    "works",
    "POST",
    {
      title: "섬",
      cover: await upload(a),
      world: "바다",
      cast: [{ name: "윤", description: "선장" }],
      starts: [{ title: "섬", scene: "밤" }],
    },
    201,
  );
  await api(a, "works", "PATCH", {
    id,
    version: 1,
    action: "publish",
    rightsConfirmed: true,
    summary: "시작",
  });
  const before = await api(a, "wallet");
  const grants = await Promise.all(
    [1, 2].map(
      () => db`select grant_credits(${author},7,'test-concurrent') as accepted`,
    ),
  );
  assert.equal(grants.filter(([g]) => g.accepted).length, 1);
  assert.equal((await api(a, "wallet")).available, before.available + 7);
  const pending = crypto.randomUUID();
  await db`insert into chat_turns(owner_id,chat_id,request_id,question,model) values(${author},${chat.id},${pending},'대기','mock')`;
  await api(a, "chats", "DELETE", { chatId: chat.id }, 409);
  await db`delete from chat_turns where request_id=${pending} and owner_id=${author}`;
  const follow = { kind: "follow", author };
  await api(b, "social", "POST", follow, 204);
  const notice = (await api(a)).notifications.find((n) => n.actor === reader);
  await patch(b, { kind: "read", id: notice.id }, 404);
  await patch(a, { kind: "read", id: notice.id });
  await patch(b, { kind: "hideWork", id });
  assert.deepEqual((await api(b, "works?scope=public&id=" + id)).works, []);
  assert.ok(!(await api(b, "featured")).works.some((w) => w.id === id));
  await api(b, "works/play", "POST", { id, version: 1 }, 404);
  await patch(b, { kind: "showWork", id });
  assert.equal((await api(b, "works?scope=public&id=" + id)).works.length, 1);
  await patch(a, { kind: "block", id: reader });
  await api(b, "social", "POST", follow, 404);
  await api(b, "works/play", "POST", { id, version: 1 }, 404);
  assert.deepEqual((await api(b, "works?scope=public&id=" + id)).works, []);
  await patch(a, { kind: "unblock", id: reader });
  await api(
    b,
    "social",
    "POST",
    { kind: "report", workId: id, reason: "테스트" },
    204,
  );
  await api(b, "admin", "GET", undefined, 403);
  await api(b, "admin/operations", "GET", undefined, 403);
  await api(b, "admin/operations", "PATCH", { paused: true }, 403);
  await db`insert into moderators(id) values(${mod})`;
  try {
    const ops = await api(m, "admin/operations");
    assert.equal(typeof ops.paused, "boolean");
    assert.ok(ops.spend.daily >= 0);
    await api(m, "admin/operations", "PATCH", { paused: "true" }, 400);
    const previous = (await api(m, "admin")).reports.find(
      (r) => r.work_id === id,
    );
    await api(
      m,
      "admin",
      "PATCH",
      { id: previous.id, decision: "dismiss" },
      204,
    );
    await api(
      b,
      "social",
      "POST",
      { kind: "report", workId: id, reason: "새 사유" },
      204,
    );
    const target = (await api(m, "admin")).reports.find(
      (r) => r.work_id === id,
    );
    const sanction = {
      id: target.id,
      decision: "suspend",
      days: 7,
      reason: "test",
    };
    await api(b, "admin", "PATCH", sanction, 403);
    await api(m, "admin", "PATCH", sanction, 204);
    await api(m, "admin", "PATCH", sanction, 409);
    await api(a, "chat", "GET", undefined, 403);
    await api(a, "works", "POST", { title: "new" }, 403);
    assert.equal((await api(a, "safety")).suspension.reason, "test");
    assert.deepEqual((await api(b, "works?scope=public&id=" + id)).works, []);
    const suspension = (await api(m, "admin")).suspensions.find(
      (x) => x.target === author,
    );
    await api(
      m,
      "admin",
      "PATCH",
      { id: suspension.id, decision: "lift", reason: "reviewed" },
      204,
    );
    assert.equal((await api(a, "safety")).suspension, null);
    await api(a, "chat");
    await api(
      b,
      "social",
      "POST",
      { kind: "report", workId: id, reason: "재검토" },
      204,
    );
    const report = (await api(m, "admin")).reports.find(
      (r) => r.work_id === id,
    );
    await api(m, "admin", "PATCH", { id: report.id, decision: "remove" }, 204);
    await api(
      a,
      "works",
      "PATCH",
      { id, version: 3, action: "rollback", edition: 1 },
      403,
    );
    assert.ok(
      (await api(b)).notifications.some((n) => n.kind === "report_remove"),
    );
  } finally {
    await db`delete from moderators where id=${mod}`;
  }
  await api(a, "account", "DELETE", { confirm: reader }, 400);
  await api(a, "account", "DELETE", { confirm: author }, 204);
  const remaining =
    await db`select id from profiles where id=${author} union all select id from chats where owner_id=${author} union all select id from personas where owner_id=${author} union all select id from works where owner_id=${author}`;
  assert.equal(remaining.length, 0);
});
