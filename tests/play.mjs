import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { upload, wav } from "./fixtures/image.mjs";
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
  assert.ifError(error);
  await accept(data.session.access_token);
  return data.session.access_token;
}
async function setup() {
  const author = await login(),
    reader = await login();
  async function api(path, method = "GET", body, code = 200, user = author) {
    const res = await fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + user,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, code, method + " " + path + " " + res.status);
    return res.headers.get("content-type")?.includes("json")
      ? res.json()
      : res.arrayBuffer();
  }
  return { author, reader, api };
}
const number = (key, name, extra) => ({
  key,
  name,
  type: "number",
  min: 0,
  max: 100,
  rule: "믿으면 +3",
  ...extra,
});
test("author-defined stats gate events once, stay editable in tests and hide rules from readers", async () => {
  const { author, reader, api } = await setup();
  const [cover, face, tense, alley, photo] = await Promise.all(
    ["cover", "portrait", "expression", "background", "media"].map((k) =>
      upload(author, k),
    ),
  );
  const song = await upload(author, "audio", wav);
  const draft = {
    sounds: {
      main: song,
      items: [
        { assetId: song, name: "밤비", kind: "music", use: "ai", when: "비" },
      ],
    },
    motions: {
      [alley]: {
        from: { x: 10, y: 0, zoom: 130 },
        to: { x: -10, y: 0, zoom: 130 },
        seconds: 4,
        ease: "linear",
        loop: false,
      },
    },
    title: "목적지 미정",
    cover,
    world: "비밀 세계",
    cast: [
      {
        id: "j",
        name: "재하",
        description: "경호원 {user}를 지킨다",
        line: "묻는 말에만 답한다",
        traits: ["존댓말"],
        examples: ["숨은 말투"],
        visuals: {
          portrait: face,
          expressions: [{ mood: "긴장", assetId: tense }],
        },
      },
      { id: "d", name: "도윤", description: "의뢰인" },
    ],
    emotions: ["긴장"],
    backgrounds: [{ name: "밤 골목", assetId: alley, keywords: [] }],
    media: {
      folders: [{ id: "f", name: "소품", when: "사진을 볼 때" }],
      items: [{ assetId: photo, name: "사진", folder: "f", use: "ai" }],
    },
    ai: { model: "claude-haiku-5-5", minimal: true, dice: { min: 1, max: 6 } },
    direction: { view: "novel", stage: "group", announce: true },
    stats: {
      player: [
        { key: "time", name: "시간", type: "time", start: "" },
        number("hp", "체력", { start: "50", visible: false }),
      ],
      cast: [
        number("trust", "신뢰도", {
          members: [
            { id: "j", start: "50" },
            { id: "d", start: "5" },
          ],
        }),
      ],
      pinned: ["trust"],
      lead: "trust",
    },
    events: [
      {
        key: "전화",
        keywords: ["전화"],
        content: "숨은 이벤트",
        conditions: [{ stat: "trust:j", op: "gte", value: 50 }],
        effects: [
          { stat: "trust:j", delta: 60 },
          { stat: "hp", delta: -10 },
        ],
      },
    ],
    lorebook: [
      {
        key: "검은 차",
        keywords: ["차"],
        content: "숨은 키워드",
        conditions: [{ stat: "trust:j", op: "lte", value: 60 }],
      },
    ],
    starts: [
      {
        id: "s",
        title: "집 앞",
        scene: "숨은 가이드",
        prologue:
          "[배경|밤 골목]\n[효과음|천둥]\n[연출|흔들기]\n차가 멈췄다.\n[대사|재하|긴장] {user}은 내리지 마세요.",
      },
    ],
  };
  const { id } = await api("works", "POST", draft, 201);
  await api("works", "POST", draft, 400, reader);
  const room = await api(
    "works/play",
    "POST",
    { id, version: 1, preview: true },
    201,
  );
  const read = (user = author, chatId = room.id) =>
    api("chat?mode=vn&chatId=" + chatId, "GET", undefined, 200, user);
  const send = async (data, user = author, chatId = room.id) => {
    const r = await fetch("http://127.0.0.1:3000/api/chat", {
      method: "POST",
      headers: {
        authorization: "Bearer " + user,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        chatId,
        requestId: crypto.randomUUID(),
        ...data,
      }),
    });
    assert.equal(r.status, 200);
    await r.text();
  };
  const value = (c, key) => c.play.stats.find((s) => s.id === key)?.value;
  let chat = await read();
  assert.equal(chat.model, "claude-haiku-5-5");
  assert.equal(chat.play.view, "novel");
  const [line, talk] = chat.reader.openingFrames;
  assert.deepEqual([line.text, line.background], ["차가 멈췄다.", alley]);
  assert.deepEqual(
    [talk.portrait, talk.text],
    [tense, "당신은 내리지 마세요."],
  );
  assert.equal(value(chat, "trust:j"), 50);
  assert.equal(value(chat, "time"), null);

  await send({ text: "전화가 온 차" });
  chat = await read();
  assert.equal(value(chat, "trust:j"), 100);
  assert.equal(value(chat, "hp"), 40);
  assert.deepEqual(chat.play.used.event, { key: "전화", word: "전화" });
  assert.deepEqual(chat.play.used.lore, [{ key: "검은 차", word: "차" }]);
  assert.ok(chat.play.used.dice >= 1 && chat.play.used.dice <= 6);
  assert.deepEqual(
    chat.play.changes.map((c) => c.id),
    ["trust:j"],
  );
  assert.deepEqual(
    chat.play.history.map((h) => [h.turn, h.moves.map((m) => m.id)]),
    [[1, ["trust:j"]]],
  );
  const first = chat.room.head;
  await send({ text: "전화" });
  chat = await read();
  assert.equal(value(chat, "hp"), 40);
  assert.deepEqual(chat.play.used.lore, []);

  // Go back, try another value, and the event no longer fires.
  await api("chats", "PATCH", { chatId: room.id, head: first }, 204);
  const edit = (stats, code = 200, user) =>
    api(
      "relationships",
      "PATCH",
      { chatId: room.id, expectedHead: first, stats },
      code,
      user,
    );
  await edit({ unknown: 1 }, 400);
  await edit({ hp: 1 }, 404, reader);
  assert.equal((await edit({ hp: 900 })).stats.hp, 100);
  assert.deepEqual((await api("works?id=" + id)).played, ["집 앞"]);

  await api("works", "PATCH", {
    id,
    version: 1,
    action: "publish",
    summary: "시작",
    rightsConfirmed: true,
  });
  // The introduction shows faces and the first lines, never the writer's notes.
  const intro = await api(
    "works/intro?id=" + id,
    "GET",
    undefined,
    200,
    reader,
  );
  assert.equal(intro.version, 1);
  assert.deepEqual(intro.cast[0], {
    name: "재하",
    line: "묻는 말에만 답한다",
    traits: ["존댓말"],
    portrait: face,
  });
  assert.equal(intro.scenes[0].place, "밤 골목");
  assert.equal(intro.scenes[0].background, alley);
  assert.equal(intro.scenes[0].frames[1].speaker, "재하");
  assert.ok(intro.locked > 0);
  assert.ok(!intro.gallery.includes(photo));
  // The prologue plays it, and a prologue is open to everyone.
  await api("assets?id=" + song, "GET", undefined, 200, reader);
  assert.doesNotMatch(
    JSON.stringify(intro),
    /숨은|믿으면|비밀 세계|검은 차|의뢰인|경호원/,
  );
  for (const open of [cover, face, alley])
    await api("assets?id=" + open, "GET", undefined, 200, reader);
  await api("assets?id=" + photo, "GET", undefined, 404, reader);
  await api("works/intro?id=" + crypto.randomUUID(), "GET", undefined, 404);
  await api("works/intro?id=x", "GET", undefined, 400);
  const { places } = await api("works/topics", "GET", undefined, 200, reader);
  assert.ok(places.some((p) => p.name === "밤 골목" && p.n > 0));
  const at = async (place) =>
    (
      await api(
        "works?scope=public&id=" + id + "&place=" + encodeURIComponent(place),
        "GET",
        undefined,
        200,
        reader,
      )
    ).works.length;
  assert.deepEqual([await at("밤 골목"), await at("바다")], [1, 0]);

  const named = (name, personaId) => ({ id, version: 1, name, personaId });
  await api("works/play", "POST", named("가".repeat(41)), 400, reader);
  await api(
    "works/play",
    "POST",
    named("서윤", crypto.randomUUID()),
    400,
    reader,
  );
  const open = await api("works/play", "POST", named("서윤"), 201, reader);
  assert.match(JSON.stringify(await read(reader, open.id)), /서윤은 내리지/);
  assert.ok(!JSON.stringify(open).includes("숨은"));
  const [scene] = (await read(reader, open.id)).reader.openingFrames;
  assert.deepEqual(scene.music, { id: song, volume: 80 });
  assert.deepEqual(scene.sounds, [{ id: "thunder", volume: 80 }]);
  assert.equal(scene.effects[0].kind, "shake");
  assert.equal(scene.motions[alley].to.x, -10);
  await api("assets?id=" + song, "GET", undefined, 200, reader);
  await api("assets?id=" + face, "GET", undefined, 200, reader);
  await send({ text: "전화가 온 차" }, reader, open.id);
  const seen = await read(reader, open.id);
  assert.doesNotMatch(
    JSON.stringify([seen, await api("chats", "GET", undefined, 200, reader)]),
    /숨은|믿으면|비밀 세계|검은 차|체력|의뢰인/,
  );
  assert.ok(!("used" in seen.play));
  const { sessions } = await api("library", "GET", undefined, 200, reader);
  const kept = sessions.find((s) => s.id === open.id);
  assert.deepEqual(
    [kept.start, kept.turns, kept.round, kept.cover, kept.open],
    ["집 앞", 1, 1, cover, true],
  );
  assert.ok(kept.last.text);
  assert.doesNotMatch(JSON.stringify(sessions), /숨은|믿으면|비밀 세계/);
  assert.equal(value(seen, "trust:j"), 100);
  await api(
    "relationships",
    "PATCH",
    { chatId: open.id, expectedHead: seen.room.head, stats: { "trust:j": 1 } },
    404,
    reader,
  );
  for (const id of [face, song]) await api("assets", "DELETE", { id }, 409);
  await api("assets/cutout", "POST", { id: song }, 404);
});

test("unfinished drafts save, block publication by topic and import keeps every line", async () => {
  const { api } = await setup();
  const { id } = await api(
    "works",
    "POST",
    {
      title: "",
      cast: [{ name: "윤", description: "역무원" }],
      lorebook: [{ key: "" }],
      events: [{ key: "빈 이벤트" }],
      stats: { player: [{ key: "a", name: "체력" }] },
      starts: [{ title: "밤", prologue: "" }],
    },
    201,
  );
  const { problems } = await api(
    "works",
    "PATCH",
    {
      id,
      version: 1,
      action: "publish",
      summary: "시작",
      rightsConfirmed: true,
    },
    422,
  );
  assert.deepEqual(problems, [
    "starts",
    "lorebook",
    "events",
    "stats",
    "title",
    "cover",
  ]);
  const text =
    "비가 오는 도시.\n\n# 캐릭터\n## 재하\n경호원이다.\n이름: 도윤\n의뢰인이다.\n# 상태값\n- 호감도: 웃으면 +1\n# 프롤로그: 골목\n차가 멈췄다.\n상황: 밤이다.\n비밀:\n재하는 첩자다.";
  const d = await api("works/import", "POST", { text });
  assert.equal(d.world, "비가 오는 도시.");
  assert.deepEqual(d.cast, [
    { name: "재하", description: "경호원이다." },
    { name: "도윤", description: "의뢰인이다." },
  ]);
  assert.deepEqual(d.stats, [{ name: "호감도", rule: "웃으면 +1" }]);
  assert.equal(d.starts[0].title, "골목");
  assert.equal(d.starts[0].prologue, "차가 멈췄다.");
  assert.match(d.starts[0].scene, /밤이다/);
  assert.equal(d.secretPrompt, "재하는 첩자다.");
});

test("plain backdrops are cut out and busy pictures are refused", async () => {
  const { author, reader, api } = await setup();
  const figure = await sharp({
    create: { width: 40, height: 40, channels: 3, background: "#f2f2f2" },
  })
    .composite([
      {
        input: await sharp({
          create: { width: 16, height: 30, channels: 3, background: "#222" },
        })
          .png()
          .toBuffer(),
        left: 12,
        top: 10,
      },
    ])
    .png()
    .toBuffer();
  const id = await upload(author, "portrait", figure);
  await api("assets/cutout", "POST", { id }, 404, reader);
  const cut = await api("assets/cutout", "POST", { id }, 201);
  assert.equal(cut.transparent, true);
  const { data, info } = await sharp(
    Buffer.from(await api("assets?id=" + cut.id)),
  )
    .raw()
    .toBuffer({ resolveWithObject: true });
  const alpha = (x, y) => data[(y * info.width + x) * info.channels + 3];
  assert.equal(alpha(1, 1), 0);
  assert.equal(alpha(20, 25), 255);
  const noise = await sharp({
    create: {
      width: 40,
      height: 40,
      channels: 3,
      background: "#888",
      noise: { type: "gaussian", mean: 128, sigma: 90 },
    },
  })
    .png()
    .toBuffer();
  const busy = await upload(author, "portrait", noise);
  await api("assets/cutout", "POST", { id: busy }, 422);
});
