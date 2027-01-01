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
test("catalog, feedback, private instructions and resume after withdrawal", async () => {
  const author = await login(),
    reader = await login();
  const secret = "hidden-" + crypto.randomUUID();
  async function call(path, method = "GET", body, code = 200, user = reader) {
    const response = await fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, code, path + " " + response.status);
    const text = await response.text();
    if (user === reader) assert.equal(text.includes(secret), false);
    if (response.ok && text) return JSON.parse(text);
  }
  const draft = {
    title: "봄날",
    exclusive: true,
    genre: "판타지",
    tags: ["바다"],
    secretPrompt: secret,
    world: "섬",
    cast: [{ name: "윤", description: "학생" }],
    starts: [{ title: "학교", scene: "교실" }],
    cover: await upload(author),
  };
  const { id } = await call("works", "POST", draft, 201, author);
  const catalog = async (extra = "") =>
    (await call("works?scope=public&id=" + id + extra)).works;
  const edit = (version, action, extra = {}) =>
    call("works", "PATCH", { id, version, action, ...extra }, 200, author);
  const post = (kind, extra = {}, code = 204, user = reader) =>
    call("social", "POST", { kind, workId: id, ...extra }, code, user);
  await post("like", {}, 404);
  await edit(1, "publish", { rightsConfirmed: true, summary: "개학" });
  assert.deepEqual(await catalog("&q=" + secret), []);
  const [card] = await catalog("&q=봄&tag=바다&genre=판타지");
  assert.ok(card);
  assert.deepEqual(
    [card.exclusive, card.mine, card.plays, card.comments],
    [true, false, 0, 0],
  );
  for (const sort of ["latest", "new", "played"])
    assert.equal((await catalog("&exclusive=1&sort=" + sort)).length, 1);
  const { tags } = await call("works/topics");
  assert.ok(Array.isArray(tags));
  await post("like", {}, 403, author);
  await post("like");
  await post("like");
  await post("bookmark");
  const follow = { kind: "follow", author: card.author };
  await call("social", "POST", follow, 204);
  const [rank] = await catalog("&sort=trending&shelf=following");
  assert.equal(rank.likes, 1);
  assert.equal(rank.recent, 1);
  assert.equal(rank.bookmarked, true);
  const review = await post("review", { rating: 3, body: "좋음" }, 200);
  assert.equal(
    (await post("review", { rating: 5, body: "최고" }, 200)).id,
    review.id,
  );
  assert.equal((await catalog("&sort=popular&shelf=bookmarked"))[0].rating, 5);
  const comment = await post("comment", { body: "안녕하세요" }, 200);
  const list = async () => (await call("social?workId=" + id)).feedback;
  assert.equal((await list()).length, 2);
  await post(
    "report",
    { feedbackId: comment.id, reason: "확인 요청" },
    204,
    author,
  );
  await post(
    "report",
    { feedbackId: crypto.randomUUID(), reason: "확인" },
    404,
  );
  const remove = { kind: "feedback", id: comment.id };
  await call("social", "DELETE", remove, 404, author);
  await call("social", "DELETE", remove, 204);
  const room = await call("works/play", "POST", { id, version: 1 }, 201);
  await call("chat?chatId=" + room.id);
  const insights = (path = "", code = 200, user = author) =>
    call("creator?days=7" + path, "GET", undefined, code, user);
  const filter = "&workId=" + id;
  await insights(filter, 404, reader);
  await insights("&days=8", 400);
  const send = async (chatId, user) => {
    const r = await fetch("http://127.0.0.1:3000/api/chat", {
      method: "POST",
      headers: {
        authorization: "Bearer " + user,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        chatId,
        requestId: crypto.randomUUID(),
        text: "private-question",
      }),
    });
    assert.equal(r.status, 200);
    await r.text();
  };
  const preview = await call(
    "works/play",
    "POST",
    { id, version: 2, preview: true },
    201,
    author,
  );
  await send(preview.id, author);
  await send(room.id, reader);
  const report = await insights(filter);
  const work = report.works.find((w) => w.id === id);
  assert.equal(work.turns, 1);
  assert.equal(work.readers, 1);
  assert.equal(work.single, 1);
  assert.equal(work.newcomers, 1);
  assert.equal(report.followers, 1);
  assert.equal(report.daily.length, 7);
  assert.equal(report.models[0].n, 1);
  for (const key of ["likes", "follows", "turns"])
    assert.equal(
      report.daily.reduce((sum, d) => sum + d[key], 0),
      1,
    );
  for (const key of [secret, "private-question", "cost_nusd", room.id])
    assert.ok(!JSON.stringify(report).includes(key));
  await edit(2, "withdraw");
  assert.deepEqual(await catalog(), []);
  assert.deepEqual(await list(), []);
  assert.ok((await call("library")).sessions.some((s) => s.id === room.id));
  await call("social", "DELETE", follow, 204);
  await call("works", "DELETE", { id, version: 3 }, 204, author);
  await call("chats", "DELETE", { chatId: room.id }, 204);
});
