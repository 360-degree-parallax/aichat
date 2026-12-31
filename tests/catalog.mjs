import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import postgres from "postgres";
const config = () =>
  JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
async function login() {
  const { API_URL, ANON_KEY } = config();
  const client = createClient(API_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInAnonymously();
  assert.ifError(error);
  return data.session.access_token;
}
const base = "http://127.0.0.1:3000/api/";

test("card fields, image access and old drafts", async () => {
  const author = await login(),
    reader = await login();
  const request = (path, method = "GET", body, user = author, type) =>
    fetch(base + path, {
      method,
      headers: {
        ...(user && { authorization: "Bearer " + user }),
        "content-type": type ?? "application/json",
      },
      body: type ? body : body && JSON.stringify(body),
    });
  async function api(path, method, body, code = 200, user = author) {
    const response = await request(path, method, body, user);
    assert.equal(response.status, code, method + " " + path);
    if (response.ok && code !== 204) return response.json();
  }
  async function upload(kind, alpha, user = author) {
    const png = await sharp({
      create: {
        width: 4,
        height: 4,
        channels: 4,
        background: { r: 9, g: 9, b: 9, alpha },
      },
    })
      .png()
      .toBuffer();
    const response = await request(
      "assets?name=t&alt=t&kind=" + kind,
      "POST",
      png,
      user,
      "image/png",
    );
    assert.equal(response.status, 201);
    return (await response.json()).id;
  }
  const cover = await upload("portrait", 1),
    face = await upload("portrait", 1),
    standing = await upload("portrait", 0.5),
    back = await upload("background", 1),
    foreign = await upload("portrait", 1, reader);
  const image = async (id, user = reader) =>
    (await request("assets?id=" + id, "GET", undefined, user)).status;
  const draft = {
    title: "목록 시험",
    intro: "소개",
    world: "SECRET-WORLD",
    cast: [{ name: "윤", description: "SECRET-CAST" }],
    prologue: "아침",
    starts: [{ title: "A", scene: "SECRET-SCENE" }],
  };

  // Other people's images and wrong kinds are rejected on create and save.
  await api("works", "POST", { ...draft, cover: foreign }, 400);
  await api(
    "works",
    "POST",
    { ...draft, cast: [{ ...draft.cast[0], standing: face }] },
    400,
  );
  await api("works", "POST", { ...draft, playBackground: cover }, 400);
  await api("works", "POST", { ...draft, lucidOnly: true }, 400);
  await api("works", "POST", { ...draft, penName: "가짜" }, 400);
  await api("works", "POST", { ...draft, tagline: "x".repeat(61) }, 400);

  // A draft without any of the new fields still saves and publishes.
  const { id } = await api("works", "POST", draft, 201);
  const edit = (version, action, extra, code = 200) =>
    api("works", "PATCH", { id, version, action, ...extra }, code);
  await edit(1, "save", { draft: { ...draft, gallery: [foreign] } }, 400);
  const publish = { summary: "공개", rightsConfirmed: true };
  await edit(1, "publish", publish);
  const find = async (user = reader) =>
    (await api("works?scope=public&id=" + id, "GET", undefined, 200, user))
      .works[0];
  const old = await find();
  assert.deepEqual(old.starts, ["A"]);
  assert.equal(old.cover, null);
  assert.deepEqual(old.teaser, []);
  assert.equal(old.lucidOnly, false);

  const full = {
    ...draft,
    cover,
    playBackground: back,
    tags: ["시험"],
    cast: [{ name: "윤", description: "SECRET-CAST", image: face, standing }],
  };
  await edit(2, "save", { draft: full });
  // A draft's images stay private and cannot be deleted.
  assert.equal(await image(cover), 404);
  const remove = async (assetId, code) =>
    api("assets", "DELETE", { id: assetId }, code);
  await remove(cover, 409);
  await remove(standing, 409);

  await edit(3, "publish", publish);
  const shown = await request("assets?id=" + cover, "GET", undefined, reader);
  assert.equal(shown.status, 200);
  assert.equal(shown.headers.get("content-type"), "image/webp");
  assert.equal(shown.headers.get("cache-control"), "private, no-store");
  assert.equal(await image(cover, null), 401);
  const card = await find();
  assert.equal(card.cover, cover);
  assert.doesNotMatch(JSON.stringify(card), /SECRET|description|world|scene"/);
  assert.equal(card.plays, 0);

  // Social marks and comments show up on the card.
  const social = (body) =>
    api(
      "social",
      "POST",
      { workId: id, ...body },
      body.body ? 200 : 204,
      reader,
    );
  await social({ kind: "like" });
  await social({ kind: "bookmark" });
  await social({ kind: "comment", body: "좋아요" });
  const marked = await find();
  assert.deepEqual(
    [marked.liked, marked.likes, marked.bookmarked, marked.comments],
    [true, 1, true, 1],
  );

  // Previews do not count as plays; reader rooms do.
  const preview = await api(
    "works/play",
    "POST",
    { id, version: 4, preview: true },
    201,
  );
  const room = await api("works/play", "POST", { id, version: 3 }, 201, reader);
  assert.equal((await find()).plays, 1);
  const reply = await request(
    "chat",
    "POST",
    { chatId: room.id, requestId: crypto.randomUUID(), text: "안녕" },
    reader,
  );
  assert.equal(reply.status, 200);
  await reply.text();
  const view = await api(
    "chat?mode=vn&chatId=" + room.id,
    "GET",
    undefined,
    200,
    reader,
  );
  const [turn] = view.reader.turns;
  assert.deepEqual(turn.stage, { portrait: standing, background: back });
  assert.equal(
    turn.frames.find((f) => f.kind === "dialogue").portrait,
    standing,
  );
  assert.doesNotMatch(view.room.character_card, new RegExp(face));

  // A block in either direction hides the pictures, room pictures included.
  const owner = marked.author;
  const block = (kind, code) =>
    api("account", "PATCH", { kind, id: owner }, code, reader);
  await block("block", 204);
  assert.equal(await find(), undefined);
  for (const assetId of [cover, standing, back])
    assert.equal(await image(assetId), 404);
  await block("unblock", 204);
  assert.equal(await image(standing), 200);

  // After withdrawal only the owner of a room keeps its play images.
  await edit(4, "withdraw");
  assert.equal(await image(cover), 404);
  const asset = async (assetId, user) => image(assetId, user);
  const stranger = await login();
  for (const assetId of [standing, back]) {
    assert.equal(await asset(assetId, reader), 200);
    assert.equal(await asset(assetId, stranger), 404);
  }
  assert.equal(await asset(cover, reader), 404);

  // The work, then the rooms, hold their images.
  await api("works", "DELETE", { id, version: 5 }, 204);
  await remove(standing, 409);
  await api("chats", "DELETE", { chatId: room.id }, 204, reader);
  await api("chats", "DELETE", { chatId: preview.id }, 204);
  for (const assetId of [cover, face, standing, back])
    await remove(assetId, 204);
  await api("assets", "DELETE", { id: foreign }, 204, reader);
});

test("standing images resolve per speaker and stay with the room", async () => {
  const author = await login(),
    reader = await login(),
    stranger = await login();
  const request = (path, method, body, user, type) =>
    fetch(base + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "content-type": type ?? "application/json",
      },
      body: type ? body : body && JSON.stringify(body),
    });
  async function api(path, method = "GET", body, user = author, code) {
    const response = await request(path, method, body, user);
    assert.ok(
      code ? response.status === code : response.ok,
      method + " " + path + " " + response.status,
    );
    if (response.status !== 204 && response.ok) return response.json();
  }
  const png = await sharp({
    create: {
      width: 4,
      height: 4,
      channels: 4,
      background: { r: 1, g: 1, b: 1, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
  const upload = async () =>
    (
      await (
        await request(
          "assets?name=t&alt=t&kind=portrait",
          "POST",
          png,
          author,
          "image/png",
        )
      ).json()
    ).id;
  const first = await upload(),
    second = await upload();
  const { id } = await api("works", "POST", {
    title: "두 사람",
    world: "골목",
    cast: [
      { name: "재하", description: "경호원", standing: first },
      { name: "도윤", description: "대표", standing: second },
      { name: "은호", description: "그림 없음" },
    ],
    prologue: "밤.",
    starts: [
      {
        title: "골목",
        when: "1일차",
        where: "집 앞",
        scene:
          "[대사|재하] 기다리세요.\n[대사|도윤] 무서워?\n[대사|은호] 저기.\n[선택] 내린다",
      },
    ],
    playFocus: 62,
  });
  await api("works", "PATCH", {
    id,
    version: 1,
    action: "publish",
    summary: "공개",
    rightsConfirmed: true,
  });
  const room = await api("works/play", "POST", { id, version: 1 }, reader);
  const read = () => api("chat?mode=vn&chatId=" + room.id, "GET", null, reader);
  const view = await read();
  const { prelude } = view.reader;
  assert.deepEqual(
    prelude.frames.map((f) => [f.speaker, f.portrait]),
    [
      [null, null],
      ["재하", first],
      ["도윤", second],
      ["은호", null],
    ],
  );
  assert.deepEqual(prelude.choices, ["내린다"]);
  assert.equal(view.room.visuals.backgroundFocus, 62);
  assert.equal(view.reader.opening.scenario.where, "집 앞");
  for (const asset of [first, second]) {
    assert.equal(
      (await request("assets?id=" + asset, "GET", null, reader)).status,
      200,
    );
  }
  await api("works", "PATCH", { id, version: 2, action: "withdraw" });
  for (const asset of [first, second])
    await api("assets?id=" + asset, "GET", null, stranger, 404);
  for (const asset of [first, second])
    assert.equal(
      (await request("assets?id=" + asset, "GET", null, reader)).status,
      200,
    );
  assert.equal((await read()).reader.prelude.frames[2].portrait, second);
  await api("chats", "DELETE", { chatId: room.id }, reader);
  await api("works", "DELETE", { id, version: 3 });
  for (const asset of [first, second])
    await api("assets", "DELETE", { id: asset });
});

test("a work removed by a moderator takes its pictures with it", async () => {
  const author = await login(),
    reader = await login();
  const request = (path, method, body, user, type) =>
    fetch(base + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "content-type": type ?? "application/json",
      },
      body: type ? body : body && JSON.stringify(body),
    });
  const json = async (...args) => {
    const response = await request(...args);
    assert.ok(response.ok, args[0] + " " + response.status);
    return response.status === 204 ? null : response.json();
  };
  const png = await sharp({
    create: {
      width: 4,
      height: 4,
      channels: 4,
      background: { r: 2, g: 2, b: 2, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
  const { id: standing } = await json(
    "assets?name=t&alt=t&kind=portrait",
    "POST",
    png,
    author,
    "image/png",
  );
  const draft = {
    title: "중단 시험",
    world: "섬",
    cast: [{ name: "윤", description: "안내인", standing }],
    starts: [{ title: "A", scene: "부두" }],
  };
  const { id } = await json("works", "POST", draft, author);
  await json(
    "works",
    "PATCH",
    {
      id,
      version: 1,
      action: "publish",
      summary: "공개",
      rightsConfirmed: true,
    },
    author,
  );
  const room = await json("works/play", "POST", { id, version: 1 }, reader);
  const status = async () =>
    (await request("assets?id=" + standing, "GET", undefined, reader)).status;
  assert.equal(await status(), 200);
  // Stand in for the moderator decision, which needs an operator account.
  const db = postgres(config().DB_URL, { max: 1 });
  await db`update works set suspended=true,published=null,version=version+1 where id=${id}`;
  assert.equal(await status(), 404);
  await json("works", "DELETE", { id, version: 3 }, author);
  assert.equal(await status(), 404);
  await db.end();
  await json("chats", "DELETE", { chatId: room.id }, reader);
  await json("assets", "DELETE", { id: standing }, author);
});
