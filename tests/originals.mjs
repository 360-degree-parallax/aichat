import { upload } from "./fixtures/image.mjs";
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
import postgres from "postgres";
import { plot, direct, routeModel, acceptable } from "../src/lib/plot.ts";
const story = {
  starts: ["platform"],
  bible: "짧은 문장",
  avoid: ["상투어"],
  samples: [{ tags: ["표"], text: "종잇장이 떨렸다." }],
  scenes: [
    {
      id: "platform",
      chapter: "1",
      speaker: "윤",
      goal: "표를 건넨다",
      plant: ["표"],
      passage: "열차가 섰다.",
      memories: [{ who: "진", fact: "봉인된 정체" }],
      next: [
        { keywords: ["탄다"], requires: ["표"], to: "ride" },
        { to: "stay" },
      ],
    },
    {
      id: "ride",
      chapter: "2",
      speaker: "진",
      important: true,
      goal: "출발",
      resolve: ["표"],
      ending: true,
      passage: "바다가 펼쳐졌다.",
    },
    {
      id: "stay",
      chapter: "2",
      speaker: "윤",
      goal: "재회",
      ending: true,
      passage: "역에 남았다.",
    },
  ],
};
test("plot replay isolates character memories, routes and rejects bad graphs", () => {
  const p = plot.parse(story);
  const a = direct(p, 0, [], "표");
  assert.match(a.prompt, /종잇장/);
  assert.doesNotMatch(a.prompt, /봉인된 정체/);
  assert.ok(!acceptable("봉인된 정체", undefined, a.hidden));
  assert.ok(!acceptable("반복 문장입니다.\n반복 문장입니다.", undefined, []));
  assert.match(direct(p, 0, [{ question: "탄다" }], "").prompt, /봉인된 정체/);
  assert.equal(direct(p, 0, [{ question: "인사" }], "").current.id, "stay");
  assert.equal(routeModel("standard", true, false, true), "claude-sonnet-5-5");
  assert.equal(routeModel("standard", false, false, true), "gemini-3.8-flash");
  assert.equal(routeModel("cinematic", true, true, true), "claude-haiku-5-5");
  assert.equal(
    plot.safeParse({ ...story, scenes: story.scenes.slice(0, 2) }).success,
    false,
  );
});
test("directed edition, private simulation, conditional ending and rewind", async (t) => {
  const author = await login(),
    reader = await login();
  const cfg = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
  );
  const db = postgres(cfg.DB_URL);
  const who = await createClient(cfg.API_URL, cfg.ANON_KEY).auth.getUser(
    author,
  );
  const uid = who.data.user.id;
  await db`insert into admin_access(id,control) values(${uid},true)`;
  t.after(async () => {
    await db`delete from admin_access where id=${uid}`;
    await db.end();
  });
  const req = async (
    path,
    body,
    token = reader,
    method = body ? "POST" : "GET",
    status = 200,
  ) => {
    const r = await fetch("http://127.0.0.1:3000/api/" + path, {
      method,
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status, path + " " + r.status);
    return r;
  };
  const draft = {
    title: "야간 열차",
    cover: await upload(author),
    world: "비공개 세계",
    starts: [{ title: "역", scene: "밤" }],
    cast: [
      { name: "윤", description: "승객" },
      { name: "진", description: "기관사" },
    ],
    plot: story,
  };
  await req("works", draft, reader, "POST", 403);
  if (process.env.ORIGINALS_ONLY === "true") {
    await req("works", { title: "not allowed" }, reader, "POST", 403);
    await req("creator", undefined, reader, "GET", 403);
  }
  await req("admin/simulate", { draft }, reader, "POST", 403);
  assert.equal(
    (await (await req("admin/simulate", { draft }, author)).json()).scene,
    "platform",
  );
  const { id, version } = await (
    await req("works", draft, author, "POST", 201)
  ).json();
  await req(
    "works",
    { id, version, action: "publish", summary: "첫 판", rightsConfirmed: true },
    author,
    "PATCH",
  );
  const detail = await (await req("works?scope=public&id=" + id)).json();
  assert.equal(detail.works[0].tiers.standard.base, 35);
  const { id: chatId } = await (
    await req("works/play", { id, version }, reader, "POST", 201)
  ).json();
  const send = (text, code = 200) =>
    req(
      "chat",
      { chatId, text, requestId: crypto.randomUUID() },
      reader,
      "POST",
      code,
    );
  const first = await send("탄다");
  assert.match(await first.text(), /열차가 섰다/);
  assert.equal(await (await send("안녕")).text(), "바다가 펼쳐졌다.");
  await send("더", 409);
  const state = await (await req("chat?chatId=" + chatId)).json();
  assert.equal(state.progress.ended, true);
  assert.doesNotMatch(
    JSON.stringify(state),
    /봉인된 정체|비공개 세계|짧은 문장/,
  );
  await req("chats", { chatId, head: null }, reader, "PATCH", 204);
  await (await send("기다린다")).text();
  assert.equal(await (await send("안녕")).text(), "역에 남았다.");
});
