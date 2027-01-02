import { accept } from "./helpers/consent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { upload } from "./fixtures/image.mjs";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      context.parentURL?.includes("/src/lib/") &&
      !specifier.endsWith(".ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { meetings, sheet, unfold } = await import("../src/lib/sns.ts");
const config = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  }),
);
async function login() {
  const client = createClient(config.API_URL, config.ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInAnonymously();
  assert.ifError(error);
  await accept(data.session.access_token);
  return { token: data.session.access_token, id: data.user.id };
}
async function api(who, path, method = "GET", body, code = 200) {
  const r = await fetch("http://127.0.0.1:3000/api/" + path, {
    method,
    headers: {
      authorization: "Bearer " + who.token,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  assert.equal(r.status, code, method + " " + path + " " + text.slice(0, 200));
  return text ? JSON.parse(text) : undefined;
}
const ids = Array.from({ length: 9 }, () => crypto.randomUUID());
const person = (name, picture = null) => ({
  name,
  short: name.split(" ")[0],
  handle: "a_1",
  color: "#FF8FA8",
  picture,
});
const note = (id, who, after, stage, replies = []) => ({
  id,
  who,
  after,
  stage,
  lines: ["안녕, {user}는 자?"],
  replies,
});
const post = (id, who, after, stage, picture = null) => ({
  id,
  who,
  after,
  stage,
  picture,
  text: "비 온다",
  likes: 10,
  talks: 1,
  shares: 1,
  comments: [{ who: "행인", text: "그러게" }],
});
const pair = [
  { text: "아니요", then: ["그래"] },
  { text: "네", then: [] },
];
test("someone is met when they first speak, by either part of their name", () => {
  const met = meetings(
    ["윤 하나", "민 둘"],
    ['비가 왔다.\n[대사|윤 하나] "왔네"', '민::"어"\n윤::"응"', "민이 웃었다."],
  );
  assert.deepEqual(
    [...met],
    [
      ["윤 하나", 0],
      ["민 둘", 1],
    ],
  );
});
test("messages wait for a meeting, for turns, for closeness and for an answer", () => {
  const s = sheet.parse({
    people: [person("윤"), person("민")],
    link: [
      note(ids[0], "윤", 0, 0, pair),
      note(ids[1], "윤", 3, 0),
      note(ids[2], "윤", 0, 2),
      note(ids[3], "민", 0, 0),
    ],
    pulse: [
      post(ids[4], "민", 0, 0),
      post(ids[5], "윤", 5, 0),
      post(ids[6], "윤", 0, 1),
    ],
  });
  const look = (turns, level = 0, marks = []) => {
    const r = unfold(
      s,
      {
        turns,
        met: new Map([["윤", 2]]),
        bonds: new Map([["윤", { level, title: "친구" }]]),
        marks: new Map(
          marks.map(([item, reply = null]) => [
            item,
            { item, reply, liked: false },
          ]),
        ),
      },
      (t) => t.replace("{user}", "하루"),
    );
    return [
      r.link.map((t) => t.name + t.notes.length).join(),
      r.pulse.map((p) => ids.indexOf(p.id)).join(),
      r,
    ];
  };
  assert.deepEqual(look(2).slice(0, 2), ["윤1", "4"]);
  // The unanswered one holds back what follows it.
  assert.equal(look(9)[0], "윤1");
  assert.equal(look(9, 0, [[ids[0]]])[0], "윤1");
  assert.equal(look(4, 0, [[ids[0], 0]])[0], "윤1");
  assert.equal(look(5, 0, [[ids[0], 0]])[0], "윤2");
  const all = look(5, 2, [[ids[0], 0]]);
  assert.deepEqual(all.slice(0, 2), ["윤3", "5,6,4"]);
  const [first] = all[2].link[0].notes;
  assert.deepEqual(
    [first.lines[0], first.replies, first.then],
    ["안녕, 하루는 자?", [], ["아니요", "그래"]],
  );
  // What was read once stays, even after the story is turned back.
  assert.deepEqual(look(2, 0, [[ids[0], 1], [ids[2]], [ids[5]]]).slice(0, 2), [
    "윤2",
    "5,4",
  ]);
  assert.deepEqual(
    look(5)[2].pulse.map((p) => p.met),
    [true, false],
  );
});
test("an author opens LINK and PULSE, and each talk keeps its own", async (t) => {
  const db = postgres(config.DB_URL, { max: 1 });
  const [author, reader, other] = await Promise.all([
    login(),
    login(),
    login(),
  ]);
  t.after(async () => {
    await db`delete from admin_access where id=${author.id}`;
    await db.end();
  });
  const [cover, secret, stray] = [
    await upload(author.token),
    await upload(author.token, "portrait"),
    await upload(other.token, "portrait"),
  ];
  const { id } = await api(
    author,
    "works",
    "POST",
    {
      title: "섬",
      world: "섬",
      cover,
      cast: [{ name: "윤", description: "학생" }],
      starts: [{ title: "학교", scene: "교실" }],
    },
    201,
  );
  await api(author, "works", "PATCH", {
    id,
    version: 1,
    action: "publish",
    rightsConfirmed: true,
    summary: "처음",
  });
  const talk = async () =>
    (
      await api(
        reader,
        "works/play",
        "POST",
        { id, version: 1, name: "하루" },
        201,
      )
    ).id;
  const [first, second] = [await talk(), await talk()];
  const look = (chat, code = 200, who = reader) =>
    api(who, "sns?chatId=" + chat, "GET", undefined, code);
  const book = {
    people: [person("윤", secret)],
    link: [note(ids[0], "윤", 0, 0, pair), note(ids[1], "윤", 0, 0)],
    pulse: [post(ids[4], "윤", 0, 0, cover), post(ids[5], "윤", 50, 0)],
  };
  const edit = (version, more, code = 200, who = author) =>
    api(who, "sns", "PATCH", { workId: id, version, ...more }, code);
  await look(first, 404);
  await api(other, "sns?workId=" + id, "GET", undefined, 404);
  await edit(0, { action: "save", sheet: book }, 404, other);
  await edit(
    0,
    { action: "save", sheet: { ...book, people: [person("민")] } },
    400,
  );
  await edit(0, { action: "release", checked: true }, 403);
  const made = await edit(0, { action: "save", sheet: book });
  assert.deepEqual([made.version, made.live], [1, false]);
  await edit(0, { action: "save", sheet: book }, 409);
  await look(first, 404);
  await db`insert into admin_access(id,control) values(${author.id},true)`;
  const release = { action: "release", checked: true };
  await edit(1, {
    action: "save",
    sheet: { ...book, people: [person("윤", stray)] },
  });
  await edit(2, release, 422);
  await edit(2, { action: "save", sheet: book });
  await api(reader, "assets?id=" + secret, "GET", undefined, 404);
  const live = await edit(3, release);
  assert.deepEqual([live.live, live.changed], [true, false]);
  const picture = (who) =>
    fetch("http://127.0.0.1:3000/api/assets?id=" + secret, {
      headers: { authorization: "Bearer " + who.token },
    }).then((r) => r.status);
  assert.deepEqual([await picture(reader), await picture(other)], [200, 404]);
  // Nobody has spoken yet, so only the feed is there.
  const quiet = await look(first);
  assert.deepEqual(
    [quiet.people, quiet.link.length, quiet.pulse.length],
    [1, 0, 1],
  );
  assert.ok(!JSON.stringify(quiet).includes(ids[5]));
  await look(first, 404, other);
  const turn = crypto.randomUUID();
  await db`insert into chat_turns(chat_id,owner_id,request_id,question,answer,status) values(${first},${reader.id},${turn},'안녕','[대사|윤] "어서 와"','complete')`;
  await db`update chats set head=${turn} where id=${first}`;
  const now = await look(first);
  assert.deepEqual(
    now.link[0].notes.map((n) => n.replies),
    [["아니요", "네"]],
  );
  assert.equal(now.link[0].notes[0].lines[0], "안녕, 하루는 자?");
  const put = (body, code = 200, who = reader, chatId = first) =>
    api(who, "sns", "PUT", { chatId, ...body }, code);
  await put({ reply: { id: ids[0], pick: 1 } }, 404, other);
  await put({ reply: { id: ids[1], pick: 1 } }, 404);
  await put({ like: { id: ids[5], on: true } }, 404);
  // Two taps at once: one answer stands, and the next message comes.
  await Promise.all([0, 0].map((pick) => put({ reply: { id: ids[0], pick } })));
  await put({ reply: { id: ids[0], pick: 1 } });
  const said = await put({
    seen: [ids[1], ids[5]],
    like: { id: ids[4], on: true },
  });
  assert.deepEqual(
    said.link[0].notes.map((n) => [n.reply, n.then, n.seen]),
    [
      [0, ["아니요", "그래"], true],
      [null, [], true],
    ],
  );
  assert.deepEqual([said.pulse[0].likes, said.pulse[0].liked], [11, true]);
  assert.equal(
    (await db`select 1 from sns_marks where item=${ids[5]}`).length,
    0,
  );
  assert.equal((await look(second)).pulse[0].liked, false);
  const { sessions } = await api(reader, "library");
  assert.deepEqual(
    sessions.map((s) => s.sns),
    [true, true],
  );
  await edit(4, { action: "close" });
  await look(first, 404);
  assert.equal(await picture(reader), 404);
});
