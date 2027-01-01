import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import { upload } from "./fixtures/image.mjs";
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
test("studio isolates previews, preserves reader copies and supports rollback", async () => {
  const author = await login(),
    reader = await login();
  async function api(path, method, body, code = 200, user = author) {
    const res = await fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, code, path + " " + res.status);
    if (res.ok && code !== 204) return res.json();
  }
  const { id } = await api("works", "POST", { title: "초안" }, 201);
  const edit = (version, action, extra = {}, code = 200, user) =>
    api("works", "PATCH", { id, version, action, ...extra }, code, user);
  const play = (version, preview, code = 201, user = reader) =>
    api("works/play", "POST", { id, version, preview, start: 1 }, code, user);
  const catalog = () =>
    api("works?scope=public&id=" + id, "GET", undefined, 200, reader);
  const publish = { summary: "첫 공개", rightsConfirmed: true };
  await edit(1, "publish", publish, 422);
  await edit(1, "publish", { summary: "확인 전" }, 400);
  await api("works?id=" + id, "GET", undefined, 404, reader);
  await edit(1, "withdraw", {}, 404, reader);
  const draft = {
    title: "바다",
    intro: "여름",
    cover: await upload(author),
    world: "섬".repeat(19997),
    lorebook: [{ key: "잠금", keywords: ["안녕"], content: "숨겨진 문" }],
    events: [{ key: "입장", keywords: ["안녕"], content: "숨겨진 사건" }],
    cast: [
      { name: "윤", description: "안내인" },
      { name: "진", description: "선장" },
    ],
    prologue: "아침",
    starts: [
      { title: "A", scene: "등대" },
      { title: "B", scene: "부두" },
    ],
  };
  await edit(1, "save", { draft: { ...draft, style: "가" } }, 400);
  await edit(1, "save", { draft });
  const budget = (await api("works?id=" + id, "GET")).budget;
  assert.equal(budget.remaining, 0);
  const query = { workId: id, text: "안녕" };
  await api("lorebook", "POST", query, 404, reader);
  const active = await api("lorebook", "POST", query);
  assert.equal(active.entries[0].key, "잠금");
  assert.equal(active.event, "입장");
  await edit(1, "save", { draft }, 409);
  await play(2, true, 404);
  await play(2, false, 404);
  const preview = await play(2, true, 201, author);
  assert.equal(preview.opening.scenario.scene, "부두");
  assert.equal((await edit(2, "publish", publish)).published, 2);
  const room = await play(2, false);
  await edit(3, "save", { draft: { ...draft, title: "밤", prologue: "저녁" } });
  assert.equal((await catalog()).works[0].title, "바다");
  assert.equal((await api("works?id=" + id, "GET")).draft.title, "밤");
  await edit(4, "publish", publish);
  await play(2, false, 409);
  assert.equal((await catalog()).works[0].title, "밤");
  await edit(5, "rollback", { edition: 2 });
  assert.equal((await catalog()).works[0].version, 2);
  await api("works", "DELETE", { id, version: 6 }, 409);
  await edit(6, "withdraw");
  assert.equal((await catalog()).works.length, 0);
  await play(2, false, 404);
  await api("works", "DELETE", { id, version: 7 }, 204);
  const chat = await api(
    "chat?chatId=" + room.id,
    "GET",
    undefined,
    200,
    reader,
  );
  assert.equal(chat.reader.opening.prologue, "아침");
  assert.equal(chat.room.character_card, "윤");
  assert.ok(!("lorebook" in chat.room) && !("relation_rules" in chat.room));
  assert.doesNotMatch(JSON.stringify(chat), /섬섬|안내인|선장/);
  assert.doesNotMatch(JSON.stringify(chat), /숨겨진|잠금/);
  // The table must not offer a way around the API.
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const direct = await fetch(
    config.API_URL + "/rest/v1/chats?select=character_card&id=eq." + room.id,
    { headers: { apikey: config.ANON_KEY, authorization: "Bearer " + reader } },
  );
  assert.equal(direct.status, 403);
  const reply = await fetch("http://127.0.0.1:3000/api/chat", {
    method: "POST",
    headers: {
      authorization: "Bearer " + reader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      chatId: room.id,
      requestId: crypto.randomUUID(),
      text: "안녕".repeat(1000),
    }),
  });
  assert.equal(reply.status, 200);
  await reply.text();
  const continued = await api(
    "chat?chatId=" + room.id,
    "GET",
    undefined,
    200,
    reader,
  );
  assert.equal(continued.reader.turns.length, 1);
  assert.deepEqual(continued.reader.opening, chat.reader.opening);
  await api("chats", "DELETE", { chatId: room.id }, 204, reader);
  await api("chats", "DELETE", { chatId: preview.id }, 204);
});
