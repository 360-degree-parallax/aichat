import { accept } from "./helpers/consent.mjs";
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
test("private characters, lore gates, version snapshots and branch relationships", async () => {
  const token = await login(),
    other = await login();
  const call = (path, method = "GET", body, user = token) =>
    fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const read = async (path, method, body) => {
    const res = await call(path, method, body);
    assert.ok(res.ok, path + " " + res.status);
    return res.json();
  };
  const entry = {
    key: "등대",
    keywords: ["등대", "LightHouse"],
    content: "열쇠는 파란 화분에 있다.",
    minTrust: 5,
    priority: 90,
  };
  const profile = {
    name: "해원",
    description: "섬의 안내인",
    lorebook: [
      entry,
      { ...entry, key: "미공개", enabled: false },
      { ...entry, key: "낮은 순위", priority: 1 },
    ],
    rules: [
      {
        keywords: ["약속"],
        affinity: 4,
        trust: 5,
        status: "친구",
        mood: "기쁨",
      },
      { keywords: ["거짓말"], affinity: -10, trust: -8, status: "경계" },
    ],
  };
  assert.equal(
    (await call("characters", "POST", { ...profile, lorebook: [entry, entry] }))
      .status,
    400,
  );
  const { id, version } = await read("characters", "POST", profile);
  assert.equal(version, 1);
  const detail = "characters?id=" + id;
  assert.ok((await read("characters")).characters.some((c) => c.id === id));
  const create = { title: "여름 섬", characterId: id };
  for (const [p, m, b] of [
    [detail, "GET"],
    ["characters", "PATCH", { id, version, changes: { name: "X" } }],
    ["characters", "DELETE", { id, version }],
    ["chats", "POST", create],
    ["lorebook", "POST", { characterId: id, text: "등대" }],
  ]) {
    assert.equal((await call(p, m, b, other)).status, 404);
  }
  const preview = (text) => read("lorebook", "POST", { characterId: id, text });
  assert.deepEqual((await preview("등대")).entries, []);
  assert.deepEqual(
    (await preview("약속 LIGHTHOUSE")).entries.map((e) => e.key),
    ["등대", "낮은 순위"],
  );
  const { id: chatId } = await read("chats", "POST", create);
  const updated = await read("characters", "PATCH", {
    id,
    version,
    changes: { description: "변경", lorebook: [] },
  });
  assert.equal(updated.version, 2);
  assert.equal(updated.profile.rules.length, 2);
  assert.equal(
    (await call("characters", "DELETE", { id, version })).status,
    409,
  );
  assert.equal(
    (await call("characters", "DELETE", { id, version: 2 })).status,
    204,
  );
  assert.equal((await call(detail)).status, 404);
  assert.equal((await call("chats", "POST", create)).status, 404);
  const state = () => read("relationships?chatId=" + chatId);
  const patch = (expectedHead, changes) =>
    call("relationships", "PATCH", { chatId, expectedHead, changes });
  assert.equal(
    (await call("relationships?chatId=" + chatId, "GET", undefined, other))
      .status,
    404,
  );
  assert.equal((await patch(null, { trust: 101 })).status, 400);
  assert.equal((await patch(null, { affinity: 99 })).status, 200);
  const send = async (opts) => {
    const requestId = crypto.randomUUID();
    const res = await call("chat", "POST", { chatId, requestId, ...opts });
    assert.equal(res.status, 200);
    return { requestId, answer: await res.text() };
  };
  const first = await send({ text: "약속 약속 등대" });
  assert.match(first.answer, /화분/);
  assert.deepEqual((await state()).relationship, {
    affinity: 100,
    trust: 5,
    status: "친구",
    mood: "기쁨",
  });
  const retry = await send({ regenerate: true });
  assert.equal((await state()).relationship.trust, 5);
  assert.equal((await patch(first.requestId, { trust: 42 })).status, 409);
  assert.equal((await patch(retry.requestId, { trust: 7 })).status, 200);
  await send({ text: "거짓말 등대" });
  assert.equal((await state()).relationship.trust, 0);
  assert.deepEqual((await read("chat?chatId=" + chatId)).activeLore, []);
  const select = (head) => call("chats", "PATCH", { chatId, head });
  await select(retry.requestId);
  assert.equal((await patch(retry.requestId, { trust: 20 })).status, 409);
  await select(first.requestId);
  const restored = await state();
  assert.equal(restored.history.length, 1);
  assert.equal(restored.relationship.trust, 5);
  assert.equal((await call("chats", "DELETE", { chatId })).status, 204);
});
