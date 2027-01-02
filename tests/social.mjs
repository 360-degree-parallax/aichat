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
    pitch: "섬에서 맞는 첫 봄",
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
  assert.equal(card.pitch, draft.pitch);
  assert.deepEqual(
    [card.exclusive, card.mine, card.plays, card.comments],
    [true, false, 0, 0],
  );
  for (const sort of ["latest", "new", "played"])
    assert.equal((await catalog("&exclusive=1&sort=" + sort)).length, 1);
  const { tags } = await call("works/topics?q=" + encodeURIComponent("바"));
  assert.ok(tags.some((t) => t.name === "바다"));
  assert.ok(tags.every((t) => t.name.includes("바")));
  for (const period of ["day", "week", "month", "all"])
    assert.equal((await catalog("&sort=played&period=" + period)).length, 1);
  await call(
    "works?scope=public&sort=played&period=year",
    "GET",
    undefined,
    400,
  );
  assert.equal((await catalog("&rookie=1")).length, 1);
  assert.deepEqual(await catalog("&sort=rising"), []);
  assert.deepEqual(await catalog("&sort=foryou"), []);
  await post("like", {}, 403, author);
  await post("like");
  await post("like");
  await post("bookmark");
  const follow = { kind: "follow", author: card.author };
  await call("social", "POST", follow, 204);
  const about = await call("writers?id=" + card.author);
  assert.equal(about.followers, 1);
  assert.deepEqual(
    about.news.map((n) => [n.id, n.summary, n.first]),
    [[id, "개학", true]],
  );
  const pen = "pen" + crypto.randomUUID().slice(0, 8);
  const name = { kind: "profile", nickname: pen };
  const named = await fetch("http://127.0.0.1:3000/api/account", {
    method: "PATCH",
    headers: {
      authorization: "Bearer " + author,
      "content-type": "application/json",
    },
    body: JSON.stringify(name),
  });
  assert.ok(named.ok);
  const { writers } = await call("writers?q=@" + pen);
  assert.deepEqual(
    writers.map((w) => [w.id, w.works, w.followers]),
    [[card.author, 1, 1]],
  );
  await call("writers", "GET", undefined, 400);
  // The list under the search box: people by name, works, writers and tags.
  const found = async (q) => call("search?q=" + encodeURIComponent(q));
  const person = await found("윤");
  assert.ok(
    person.people.every((p) => p.name.includes("윤")) &&
      person.people.length > 0,
  );
  const by = await found("@" + pen);
  assert.deepEqual(
    [by.people, by.works.map((w) => w.id), by.writers.map((w) => w.nickname)],
    [[], [id], [pen]],
  );
  assert.ok((await found("#바다")).tags.includes("바다"));
  const none = await found(secret);
  assert.deepEqual(
    [none.people, none.works, none.writers, none.tags],
    [[], [], [], []],
  );
  assert.equal((await catalog("&q=윤")).length, 1);
  await call("search?q=", "GET", undefined, 400);
  // A second work with a shared tag is what the reader might like next.
  const other = await call(
    "works",
    "POST",
    { ...draft, title: "가을" },
    201,
    author,
  );
  await call(
    "works",
    "PATCH",
    {
      id: other.id,
      version: 1,
      action: "publish",
      rightsConfirmed: true,
      summary: "새 글",
    },
    200,
    author,
  );
  const next = await call("works?scope=public&sort=foryou&id=" + other.id);
  assert.deepEqual([next.works.length, next.total], [1, 1]);
  assert.deepEqual(await catalog("&sort=foryou"), []);
  await call(
    "works",
    "PATCH",
    { id: other.id, version: 2, action: "withdraw" },
    200,
    author,
  );
  assert.equal((await call("writers?id=" + card.author)).news.length, 1);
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
  // The author's notices carry the words and the stars.
  const inbox = async () =>
    (await call("account", "GET", undefined, 200, author)).notifications;
  const written = (await inbox()).filter((n) => n.body);
  assert.deepEqual(written.map((n) => [n.kind, n.body, n.rating]).sort(), [
    ["comment", "안녕하세요", null],
    ["review", "최고", 5],
  ]);
  assert.ok(
    written.every((n) => n.cover === draft.cover && n.title === "봄날"),
  );
  await call("account", "PATCH", { kind: "readAll" }, 204, author);
  assert.ok((await inbox()).every((n) => n.read_at));
  const list = async () => (await call("social?workId=" + id)).feedback;
  assert.equal((await list()).length, 2);
  const own = await post("comment", { body: "고마워요" }, 200, author);
  const sorted = async (sort) =>
    (await call("social?workId=" + id + "&sort=" + sort)).feedback;
  assert.equal((await sorted("rating"))[0].id, review.id);
  assert.equal((await sorted("old")).at(-1).id, own.id);
  assert.deepEqual(
    (await list()).map((p) => p.writer),
    [true, false, false],
  );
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
  const [up] = await catalog("&sort=rising");
  // Every line of the answer counts once, and the author's own test does not.
  const { reader: seen } = await call("chat?mode=vn&chatId=" + room.id);
  const lines = seen.turns[0].frames.length - 1;
  assert.ok(lines > 1);
  assert.deepEqual([up.plays, up.playing, up.before], [lines, lines, 0]);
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
