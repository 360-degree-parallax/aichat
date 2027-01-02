import { upload } from "./fixtures/image.mjs";
import { registerHooks } from "node:module";

// Node 24 strips TypeScript but requires explicit extensions outside Next.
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
const { plot, direct, routeModel, acceptable } =
  await import("../src/lib/plot.ts");
const { createWorld } = await import("../src/lib/world.ts");
const { social } = await import("../src/lib/ensemble.ts");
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
const universe = {
  places: ["역", "열차"],
  start: "역",
  minute: 1435,
  actors: [
    { id: "진", place: "열차" },
    { id: "손님", place: "열차", hidden: true },
  ],
  variables: [
    { id: "체력", initial: 5, min: 0, max: 6 },
    { id: "암호", owner: "world", initial: "비밀코드", hidden: true },
    { id: "우정", owner: "진", initial: 0 },
    { id: "탑승", initial: false },
  ],
  rules: [
    {
      command: "탄다",
      at: "역",
      when: [{ id: "탑승", equals: false }],
      minutes: 10,
      moves: [{ who: "player", to: "열차" }],
      changes: [
        { id: "체력", add: -9 },
        { id: "탑승", set: true },
      ],
    },
    { scene: "ride", changes: [{ id: "우정", add: 1 }] },
    { command: "휴식", changes: [{ id: "체력", add: 9 }] },
  ],
};
test("world commands, privacy, midnight, replay and entry effects", () => {
  const p = plot.parse({ ...story, world: universe });
  const start = direct(p, 0, [], "");
  assert.doesNotMatch(start.prompt, /우정|비밀코드|손님/);
  assert.equal(start.privateWorld.variables[1].value, "비밀코드");
  assert.deepEqual(direct(p, 0, [], "탄다 취소").world, start.world);
  const once = plot.parse({
    ...story,
    world: { ...universe, rules: [{ command: "훈련", minutes: 1 }] },
  });
  assert.equal(direct(once, 0, [], "훈련").world.minute, 1436);
  const turn = direct(p, 0, [], "탄다");
  assert.equal(turn.world.day, 2);
  assert.equal(turn.world.minute, 5);
  assert.deepEqual(
    turn.world.variables.map((v) => v.value),
    [0, 0, true],
  );
  assert.doesNotMatch(turn.prompt, /비밀코드|손님/);
  const history = [{ question: "탄다", relation: null }];
  const next = direct(p, 0, history, "탄다");
  assert.equal(next.world.minute, 5);
  assert.equal(next.world.variables[1].value, 1);
  assert.equal(direct(p, 0, history, "휴식").world.variables[0].value, 6);
  assert.deepEqual(direct(p, 0, [], "").world, start.world);
});
test("world rejects invalid references, bounds, types and duplicate ids", () => {
  for (const bad of [
    { start: "달" },
    { places: ["역", "역"] },
    { actors: [] },
    { variables: [{ id: "체력", initial: 5, max: 1 }], rules: [] },
    { rules: [{ scene: "missing" }] },
    { rules: [{ command: "x", changes: [{ id: "탑승", add: 2 }] }] },
    { rules: [{ command: "x", moves: [{ who: "ghost", to: "역" }] }] },
  ])
    assert.equal(
      plot.safeParse({ ...story, world: { ...universe, ...bad } }).success,
      false,
    );
});
test("plot replay isolates character memories, routes and rejects bad graphs", () => {
  const p = plot.parse(story);
  const a = direct(p, 0, [], "표");
  assert.doesNotMatch(a.prompt, /종잇장/);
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
    plot: {
      ...story,
      world: {
        ...universe,
        rules: [
          ...universe.rules,
          // Only open in the last scene, so it is refused before that.
          { command: "내린다", intent: "내린다", scene: "ride" },
        ],
      },
    },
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
  const send = (text, code = 200, model) =>
    req(
      "chat",
      { chatId, text, requestId: crypto.randomUUID(), model },
      reader,
      "POST",
      code,
    );
  const preview = await (
    await req("admin/simulate", { draft, text: "탄다" }, author)
  ).json();
  assert.equal(preview.world.place, "열차");
  assert.match(JSON.stringify(preview.world), /비밀코드/);
  assert.doesNotMatch(preview.prompt, /비밀코드|손님/);
  const requestId = crypto.randomUUID();
  const refused = await req(
    "chat",
    { chatId, text: "내린다", requestId },
    reader,
    "POST",
    409,
  );
  assert.deepEqual(await refused.json(), { error: "blocked" });
  for (const table of ["generation_logs", "chat_turns"])
    assert.equal(
      (await db`select 1 from ${db(table)} where request_id=${requestId}`)
        .length,
      0,
    );
  const first = await send("탄다");
  assert.doesNotMatch(await first.text(), /열차가 섰다/);
  // The reader may pick a model for any turn.
  const opus = "eclat";
  assert.match(await (await send("안녕", 200, opus)).text(), /대사\|진/);
  const [start, picked] = await Promise.all(
    ["", "&model=" + opus].map(async (m) =>
      (await req("chat?quote=1&chatId=" + chatId + m)).json(),
    ),
  );
  assert.equal(start.model, "veil");
  assert.equal(picked.model, opus);
  await send("더", 409);
  const state = await (await req("chat?chatId=" + chatId)).json();
  assert.equal(state.progress.ended, true);
  assert.equal(state.progress.world.place, "열차");
  assert.equal(state.progress.world.minute, 5);
  const other = await (
    await req("works/play", { id, version }, reader, "POST", 201)
  ).json();
  const quote = await (await req("chat?quote=1&chatId=" + other.id)).json();
  assert.equal(quote.progress.world.place, "역");
  assert.equal(quote.progress.world.minute, 1435);
  assert.doesNotMatch(JSON.stringify(state), /비밀코드|손님/);
  assert.doesNotMatch(
    JSON.stringify(state),
    /봉인된 정체|비공개 세계|짧은 문장/,
  );
  await req("chats", { chatId, head: null }, reader, "PATCH", 204);
  assert.equal(
    (await (await req("chat?chatId=" + chatId)).json()).progress.world.place,
    "역",
  );
  await (await send("기다린다")).text();
  assert.match(await (await send("안녕")).text(), /대사\|윤/);
});

import { selectSamples, copies } from "../src/lib/references.ts";
test("sample ranking, hard eligibility, legacy migration, copy guard", () => {
  const state = { mood: "질투", status: "연인", affinity: 65, trust: 51 };
  const match = {
    text: "바람이 멈추자 그가 쥐고 있던 찻잔이 비로소 내려왔다.",
    moods: ["질투"],
    statuses: ["연인"],
    situations: ["동창"],
    minTrust: 50,
    minAffinity: 60,
    scenes: ["platform"],
    speakers: ["윤"],
  };
  const pool = [
    { text: "기본" },
    match,
    { ...match, text: "거절", minAffinity: 70 },
  ];
  const pick = (s, q) => selectSamples(pool, story.scenes[0], s, q, "", []);
  assert.deepEqual(pick(state, "동창과 약속이 있어"), [
    match.text,
    story.scenes[0].passage,
  ]);
  for (const change of [{ trust: 49 }, { mood: "슬픔" }, { status: "친구" }])
    assert.ok(!pick({ ...state, ...change }, "동창").includes(match.text));
  assert.ok(!pick(state, "산책").includes(match.text));
  assert.ok(
    copies("그 순간, 바람이 멈추자 그가 쥐고있던 찻잔이 비로소! 내려왔다", [
      match.text,
    ]),
  );
  assert.ok(copies("대답했다.\n[선택] 열차가 섰다!", ["열차가 섰다."]));
  assert.ok(!copies("그가 잠시 손을 멈췄다.", [match.text]));
  const samples = Array.from({ length: 200 }, () => ({
    text: "가".repeat(1000),
  }));
  assert.ok(plot.safeParse({ ...story, samples }).success);
  assert.ok(
    !plot.safeParse({ ...story, samples: [...samples, match] }).success,
  );
});

test("free actions check resources and presence, replay by branch, gate transitions", () => {
  const world = {
    ...universe,
    rules: [
      {
        command: "탑승",
        intent: "기차에 올라탄다",
        scene: "platform",
        at: "역",
        minutes: 10,
        moves: [{ who: "player", to: "열차" }],
        changes: [{ id: "체력", add: -3 }],
      },
      {
        command: "인사",
        intent: "진에게 인사한다",
        present: ["진"],
        changes: [{ id: "우정", add: 1 }],
      },
      {
        command: "운동",
        intent: "운동한다",
        minutes: 12,
        changes: [
          { id: "체력", add: -6 },
          { id: "탑승", set: true },
        ],
      },
      {
        command: "열쇠",
        intent: "문을 연다",
        when: [{ id: "탑승", equals: true }],
        minutes: 12,
      },
      { command: "정리", minutes: 50 },
    ],
  };
  const p = plot.parse({
    ...story,
    world,
    scenes: [
      {
        ...story.scenes[0],
        next: [
          { to: "ride", requiresAction: "탑승" },
          { to: "stay", keywords: ["남는다"] },
        ],
      },
      ...story.scenes.slice(1),
    ],
  });
  const ask = (id, text = "슬그머니 객차 안으로 들어간다") =>
    direct(p, 0, [], text, id);
  const init = ask(null);
  assert.deepEqual(
    init.actions.map((x) => x.id),
    [1, 2, 3, 4],
  );
  assert.doesNotMatch(JSON.stringify(init.actions), /비밀코드|체력/);
  for (const id of [0, -1, 999, 5, 1.5])
    assert.deepEqual(ask(id).world, init.world);
  for (const id of [2, 3, 4]) {
    const denied = ask(id);
    assert.equal(denied.action.status, "blocked");
    assert.deepEqual(denied.privateWorld, init.privateWorld);
    assert.match(denied.prompt, /실행 불가/);
  }
  const success = ask(1);
  assert.equal(success.action.status, "applied");
  assert.equal(success.world.minute, 5);
  assert.equal(success.world.variables[0].value, 2);
  assert.deepEqual(ask(3, "탑승").world, success.world);
  const row = {
    question: "슬그머니 객차 안으로 들어간다",
    relation: null,
    action_id: 1,
  };
  const next = direct(p, 0, [row], "가볍게 목례한다", 2);
  assert.equal(next.current.id, "ride");
  assert.equal(next.world.variables[1].value, 1);
  assert.doesNotMatch(next.prompt, /비밀코드/);
  assert.equal(direct(p, 0, [row], "다시", 1).action, undefined);
  assert.equal(
    direct(p, 0, [{ ...row, action_id: null }], "").current.id,
    "platform",
  );
  assert.equal(
    direct(p, 0, [{ ...row, question: "남는다", action_id: 3 }], "").turn,
    0,
  );
  assert.deepEqual(ask(null).world, init.world);
});
test("free action authoring rejects unreachable or oversized menus", () => {
  for (const rules of [
    [{ intent: "이동", scene: "platform" }],
    [{ command: "동행", present: ["미등록"] }],
    Array.from({ length: 33 }, (_, i) => ({
      command: String(i),
      intent: String(i),
    })),
  ]) {
    assert.ok(
      !plot.safeParse({ ...story, world: { ...universe, rules } }).success,
    );
  }
});

const beat = (id, kind, props = {}) => ({
  id,
  kind,
  title: id,
  cue: id + " 연출",
  ...props,
});
const saga = {
  starts: ["camp"],
  bible: "제한적 시점",
  scenes: [{ id: "camp", chapter: "1", goal: "강제 이동", speaker: "진" }],
  world: {
    places: ["야영지"],
    start: "야영지",
    actors: [{ id: "진", place: "야영지" }],
    variables: [
      { id: "보상", initial: 0 },
      { id: "내부", initial: true, hidden: true },
    ],
    rules: [
      { command: "쉬기", pace: "free" },
      { command: "출발", pace: "story" },
      { command: "구조" },
      { command: "대기", minutes: 1440 },
      { command: "마침" },
    ],
    beats: [
      beat("구조요청", "quest"),
      beat("예방", "event", {
        action: "구조",
        group: "재난",
        when: [{ id: "내부", equals: true }],
      }),
      beat("화재", "event", { day: 2, group: "재난" }),
      beat("성공", "complete", {
        quest: "구조요청",
        requires: ["예방"],
        changes: [{ id: "보상", add: 5 }],
      }),
      beat("실패", "fail", { quest: "구조요청", requires: ["화재"] }),
      beat("동료", "route", { actor: "진", trust: 60, requires: ["성공"] }),
      beat("동행", "ending", { action: "마침", requires: ["동료"] }),
      beat("작별", "ending", { action: "마침" }),
    ],
  },
};
const row36 = (question, trust = 60) => ({
  question,
  relation: { trust, affinity: 0 },
});
test("intervention, quest rewards, trust route, competing endings and rewind", () => {
  const p = plot.parse(saga);
  const history = [row36("구조"), row36("대기"), row36("구조")];
  const success = direct(p, 0, history, "마침");
  assert.deepEqual(success.story.events, ["예방"]);
  assert.equal(success.world.variables[0].value, 5);
  assert.equal(success.story.quests[0].status, "complete");
  assert.equal(success.story.ending, "동행");
  assert.equal(success.finalTurn, true);
  assert.equal(success.ended, false);
  assert.doesNotMatch(success.prompt, /내부|화재|실패|작별/);
  assert.equal(direct(p, 0, [...history, row36("마침")], "").ended, true);
  const low = direct(p, 0, [row36("구조", 59)], "마침");
  assert.equal(low.story.ending, "작별");
  const failed = direct(p, 0, [row36("대기"), row36("구조")], "마침");
  assert.deepEqual(failed.story.events, ["화재"]);
  assert.equal(failed.story.quests[0].status, "fail");
  assert.equal(failed.world.variables[0].value, 0);
  assert.equal(failed.story.routes.length, 0);
  assert.equal(failed.story.ending, "작별");
});
test("free mode defers automatic incidents, transitions and endings until exit", () => {
  const p = plot.parse({
    ...saga,
    scenes: [
      { ...saga.scenes[0], next: [{ to: "out" }] },
      { ...saga.scenes[0], id: "out", ending: true },
    ],
  });
  const rows = [row36("쉬기"), row36("대기"), row36("마침")];
  const paused = direct(p, 0, rows, "안녕");
  assert.equal(paused.story.free, true);
  assert.equal(paused.turn, 0);
  assert.equal(paused.story.ending, undefined);
  assert.deepEqual(paused.story.events, []);
  assert.doesNotMatch(paused.prompt, /강제 이동|화재/);
  const resume = direct(p, 0, rows, "출발");
  assert.deepEqual(resume.story.events, ["화재"]);
  assert.equal(direct(p, 0, [...rows, row36("출발")], "").current.id, "out");
});
test("room-seeded encounters replay deterministically and reject invalid dependencies", () => {
  const p = plot.parse({
    ...saga,
    world: {
      ...saga.world,
      beats: [
        beat("조우", "event", { chance: 50 }),
        beat("끝", "ending", { action: "마침" }),
      ],
    },
  });
  const outcomes = new Set();
  for (let i = 0; i < 30; i++) {
    const a = direct(p, 0, [], "탐험", undefined, String(i));
    const b = direct(p, 0, [row36("탐험")], "", undefined, String(i));
    assert.deepEqual(a.story, b.story);
    outcomes.add(a.story.events.length);
  }
  assert.equal(outcomes.size, 2);
  for (const bad of [
    beat("미등록", "route", { actor: "없는 인물" }),
    beat("누락", "complete"),
    beat("의존", "event", { requires: ["없음"] }),
    beat("오류", "event", { chance: 101 }),
  ])
    assert.equal(
      plot.safeParse({
        ...saga,
        world: { ...saga.world, beats: [bad, ...saga.world.beats] },
      }).success,
      false,
    );
});

const { dialogue, recallOwn, permittedSpeech, ledger, minds } =
  await import("../src/lib/minds.ts");
const secret37 = "금고의 열쇠는 서재에 있다";
const witness37 = { op: "observe", who: "진", fact: "key" };
const reveal37 = { op: "disclose", who: "진", fact: "key" };
const tell37 = { op: "tell", from: "진", to: "윤", fact: "key", minTrust: 50 };
const bond37 = { op: "bond", from: "진", to: "윤", trust: 50, status: "동료" };
const dossier = {
  facts: [
    {
      id: "key",
      text: secret37,
      aliases: ["은빛열쇠"],
      hint: "대답을 잠시 망설인다",
    },
  ],
  rules: [
    {
      on: { enter: "platform" },
      do: [
        witness37,
        { op: "believe", who: "윤", fact: "key", claim: "열쇠는 바다에 있다" },
      ],
    },
    { on: { action: "탄다" }, do: [bond37, tell37] },
    { on: { enter: "ride" }, do: [reveal37] },
  ],
};
test("sealed witness, false belief, trust gate, asymmetric hearsay and disclosure", () => {
  const run = (...ops) => ({ on: { action: String(ops.length) }, do: ops });
  const book = ledger(
    minds.parse({
      facts: dossier.facts,
      rules: [
        run(witness37, tell37),
        run(bond37, tell37, { op: "disclose", who: "윤", fact: "key" }),
        run(reveal37),
      ],
    }),
  );
  book.run({ action: "2" }, 1);
  assert.equal(book.audit().knowledge.length, 1);
  assert.equal(book.project("진").memories.length, 0);
  assert.equal(book.project("진").hints.length, 1);
  book.run({ action: "3" }, 2);
  assert.deepEqual(book.audit().disclosed, []);
  assert.equal(book.project("윤").relations.length, 0);
  assert.equal(book.project("진").relations[0].trust, 50);
  book.run({ action: "1" }, 3);
  assert.deepEqual(book.project("윤").memories, [
    {
      kind: "reported",
      turn: 2,
      origin: "진",
      source: "진",
      content: secret37,
    },
  ]);
  assert.equal(book.project("다른사람").memories.length, 0);
});
test("speaker changes isolate prior dialogue, shared summaries, aliases and knowledge on rewind", () => {
  const p = plot.parse({ ...story, minds: dossier, world: universe });
  const init = direct(p, 0, [], "");
  assert.match(init.prompt, /열쇠는 바다에 있다/);
  assert.doesNotMatch(init.prompt, /서재|은빛열쇠|망설인다/);
  assert.equal(permittedSpeech("[선택] 은 빛-열\u200b쇠", init.scope), false);
  assert.equal(permittedSpeech("[독백|진] 아무 말", init.scope), false);
  assert.equal(permittedSpeech("[대사|윤] 그래", init.scope), true);
  // A feeling after the name changes only the picture.
  assert.equal(permittedSpeech("[대사|윤|불쾌] 그래", init.scope), true);
  assert.equal(permittedSpeech("[대사|진|불쾌] 그래", init.scope), false);
  const rows = [
    {
      ...row36("탄다"),
      answer: "다른화자의편지",
      levels: { 1: { summary: "혼합요약" } },
    },
  ];
  const switched = direct(p, 0, rows, "");
  assert.match(switched.prompt, /서재/);
  assert.equal(switched.audit.relations.length, 1);
  assert.deepEqual(dialogue(rows, switched.scope), []);
  assert.deepEqual(
    dialogue(rows, { ...switched.scope, speaker: "윤" })[0].levels,
    {},
  );
  assert.equal(direct(p, 0, [], "").audit.relations.length, 0);
  assert.deepEqual(direct(p, 0, [row36("남는다")], "").audit.disclosed, []);
  assert.equal(
    recallOwn(
      [...rows, ...Array(21).fill({ question: "안녕", answer: "응" })],
      "다른화자의편지",
      20,
    ).length,
    1,
  );
});
test("a false report retains provenance and cannot replace a direct observation", () => {
  const book = ledger(
    minds.parse({
      facts: dossier.facts,
      rules: [
        {
          on: { enter: "s" },
          once: true,
          do: [
            witness37,
            bond37,
            { op: "believe", who: "윤", fact: "key", claim: "다른 열쇠" },
            { op: "tell", from: "윤", to: "진", fact: "key" },
            { op: "tell", from: "윤", to: "현", fact: "key" },
            { op: "tell", from: "현", to: "태", fact: "key" },
            reveal37,
          ],
        },
      ],
    }),
  );
  book.run({ enter: "s" }, 0);
  book.run({ enter: "s" }, 2);
  assert.equal(book.project("진").relations[0].trust, 50);
  assert.equal(book.project("진").memories[0].kind, "observed");
  assert.deepEqual(book.project("태").memories[0], {
    kind: "reported",
    source: "현",
    origin: "윤",
    turn: 0,
    content: "다른 열쇠",
  });
});
test("a personal route uses the named actor's relationship, not the active speaker's", () => {
  const p = plot.parse({
    ...saga,
    minds: {},
    scenes: [{ ...saga.scenes[0], speaker: "윤" }],
  });
  assert.equal(direct(p, 0, [row36("구조", 95)], "마침").story.ending, "작별");
  for (const bad of [
    { facts: [...dossier.facts, ...dossier.facts] },
    { rules: [{ on: { action: "없는명령" }, do: [bond37] }] },
    { rules: [{ on: { enter: "camp" }, do: [{ ...bond37, to: "진" }] }] },
  ])
    assert.ok(!plot.safeParse({ ...saga, minds: bad }).success);
});

test("a transition requires specific hearsay and directed trust, never a failed action", () => {
  const make = (kind, reverse = false) =>
    plot.parse({
      ...story,
      minds: dossier,
      world: universe,
      scenes: [
        {
          ...story.scenes[0],
          next: [
            {
              to: "ride",
              requiresMind: {
                knowledge: { who: "윤", fact: "key", kind, source: "진" },
                bond: {
                  from: reverse ? "윤" : "진",
                  to: reverse ? "진" : "윤",
                  minTrust: 50,
                },
              },
            },
            { to: "stay" },
          ],
        },
        ...story.scenes.slice(1),
      ],
    });
  const to = (p) => direct(p, 0, [row36("탄다")], "").current.id;
  assert.equal(to(make("reported")), "ride");
  assert.equal(to(make("observed")), "stay");
  assert.equal(to(make("reported", true)), "stay");
  const p = make("reported");
  const denied = plot.parse({
    ...p,
    world: {
      ...p.world,
      rules: [{ ...p.world.rules[0], intent: "기차를 타다", at: "열차" }],
    },
  });
  const failed = direct(denied, 0, [row36("탄다")], "");
  assert.equal(failed.audit.relations.length, 0);
  assert.equal(failed.current.id, "platform");
});
test("a secret unlocked by a beat is withheld from the pre-verdict model", () => {
  const p = plot.parse({
    ...saga,
    minds: {
      facts: dossier.facts,
      rules: [
        { on: { enter: "camp" }, do: [witness37] },
        { on: { beat: "예방" }, do: [reveal37] },
      ],
    },
  });
  const plan = direct(p, 0, [], "구조");
  assert.equal(plan.judgeScope.denied(secret37), true);
  assert.equal(plan.scope.denied(secret37), false);
  assert.match(plan.prompt, /서재/);
  assert.equal(direct(p, 0, [], "대기").scope.denied(secret37), true);
});

test("compact scene preserves false, zero, provenance and directed trust without hidden facts", () => {
  const p = plot.parse({
    ...story,
    world: { ...universe, minute: 5 },
    minds: {
      facts: dossier.facts,
      rules: [
        {
          on: { enter: "platform" },
          do: [
            witness37,
            reveal37,
            { op: "tell", from: "진", to: "현", fact: "key" },
            { op: "tell", from: "현", to: "윤", fact: "key" },
            { op: "bond", from: "윤", to: "진", trust: 0, affinity: 55 },
          ],
        },
      ],
    },
  });
  const guide = direct(p, 0, [], "");
  const packed = JSON.parse(guide.prompt);
  assert.deepEqual(packed["개인기억(턴,유형,내용,전달자?,원출처?)"], [
    [0, "전언", secret37, "현", "진"],
  ]);
  assert.deepEqual(packed["화자→상대(이름,호감,신뢰,상태?)"], [["진", 55, 0]]);
  assert.deepEqual(packed["행동후확정(일차,시각,장소)·임의변경✕"], [
    1,
    "0:05",
    "역",
  ]);
  assert.deepEqual(packed["확정값(소유자,항목,값)"], [
    ["player", "체력", 5],
    ["player", "탑승", false],
  ]);
  assert.equal(packed.결말, false);
  assert.doesNotMatch(guide.prompt, /비밀코드|손님|\[\]/);
  assert.equal(guide.world.minute, 5);
});

const timetable = {
  epoch: "2028-02-29",
  turnMinutes: 5,
  routines: [
    {
      who: "윤",
      minute: 0,
      weekdays: [3],
      place: "열차",
      activity: "야간근무",
      when: { id: "탑승", equals: false },
    },
  ],
  meetings: [
    { id: "비밀회동", place: "열차", participants: ["진", "윤"], minute: 0 },
  ],
  anniversaries: [{ id: "spring", date: "03-01", title: "봄맞이" }],
  appointments: [
    {
      id: "date",
      actor: "진",
      day: 2,
      minute: 0,
      grace: 5,
      place: "열차",
      title: "소풍",
    },
  ],
};
const world38 = {
  ...universe,
  actors: [...universe.actors, { id: "윤", place: "역" }],
  calendar: timetable,
  rules: [
    ...[5, 10, 11, 10080].map((minutes) => ({
      minutes,
      command: String(minutes),
      moves: [{ who: "player", to: "열차" }],
    })),
    { command: "취소", changes: [{ id: "탑승", set: true }] },
    { command: "정지", pace: "free", minutes: 30 },
    { command: "재개", pace: "story", minutes: 5 },
  ],
};
const spec38 = {
  ...story,
  world: world38,
  minds: {
    facts: dossier.facts,
    rules: [
      { on: { enter: "platform" }, do: [witness37] },
      { on: { meeting: "비밀회동" }, do: [bond37, tell37] },
      {
        on: { appointment: "date", outcome: "late" },
        do: [{ ...bond37, trust: -10 }],
      },
    ],
  },
};
test("calendar offscreen meeting, leap day and branch replay", () => {
  const p = plot.parse(spec38);
  const run = (text) => direct(p, 0, [], text);
  const r = run("대화");
  assert.equal(r.world.calendar.date, "2028-03-01");
  assert.deepEqual(r.world.calendar.anniversaries, ["봄맞이"]);
  assert.equal(r.world.calendar.season, "봄");
  assert.equal(r.world.calendar.appointments[0].status, "waiting");
  assert.equal(r.world.actors.length, 0);
  assert.equal(r.world.calendar.meetings, undefined);
  assert.equal(r.privateWorld.calendar.meetings.length, 1);
  assert.doesNotMatch(r.prompt, /비밀회동|야간근무|소풍|금고의 열쇠/);
  assert.equal(r.audit.knowledge.at(-1).kind, "reported");
  assert.deepEqual(direct(p, 0, [row36("대화")], "").audit, r.audit);
  assert.deepEqual(run("").audit.relations, []);
  assert.deepEqual(direct(p, 0, [row36("취소")], "대화").audit.relations, []);
});
test("calendar arrival at deadline, time jumps and freeze", () => {
  const p = plot.parse(spec38);
  for (const [text, status] of [
    ["5", "onTime"],
    ["10", "late"],
    ["11", "missed"],
    ["10080", "missed"],
  ]) {
    const r = direct(p, 0, [], text);
    assert.equal(r.world.calendar.appointments[0].status, status);
    assert.equal(
      r.audit.relations[0].trust,
      text === "10080" ? 100 : status === "late" ? 40 : 50,
    );
    assert.equal(
      r.world.actors.find((a) => a.id === "윤").activity,
      "야간근무",
    );
  }
  const rows = [row36("정지"), row36("대화")];
  assert.equal(direct(p, 0, rows, "").world.minute, 1435);
  assert.equal(direct(p, 0, rows, "재개").world.minute, 0);
});
test("calendar rejects phantom attendees, global disclosures and invalid dates", () => {
  for (const op of [reveal37, { ...witness37, who: "손님" }])
    assert.equal(
      plot.safeParse({
        ...spec38,
        minds: {
          facts: dossier.facts,
          rules: [{ on: { meeting: "비밀회동" }, do: [op] }],
        },
      }).success,
      false,
    );
  for (const patch of [
    { epoch: "2027-02-29" },
    { meetings: [{ ...timetable.meetings[0], participants: ["진", "진"] }] },
  ])
    assert.equal(
      plot.safeParse({
        ...spec38,
        world: { ...world38, calendar: { ...timetable, ...patch } },
      }).success,
      false,
    );
});
test("calendar restricts appointment memory and handles annual triggers once per date", () => {
  const make = (on, op) => ({
    ...spec38,
    minds: { facts: dossier.facts, rules: [{ on, do: [op] }] },
  });
  assert.equal(
    plot.safeParse(make({ appointment: "date", outcome: "late" }, tell37))
      .success,
    false,
  );
  const p = plot.parse(make({ anniversary: "spring" }, bond37));
  assert.equal(direct(p, 0, [], "10080").audit.relations[0].trust, 50);
  assert.equal(direct(p, 0, [], "정지").audit.relations.length, 0);
});

const stock39 = {
  items: [
    { id: "검", unique: true, slot: "손" },
    { id: "꽃", consumable: true },
    { id: "밀서" },
  ],
  stock: [
    { item: "검", owner: "world" },
    { item: "꽃", owner: "진", count: 3 },
    { item: "밀서", owner: "진" },
  ],
  wallets: [{ owner: "player", balance: 10 }],
  prices: [{ actor: "진", item: "꽃", buy: 8, sell: 4 }],
  tastes: [{ actor: "진", item: "꽃", affinity: 15 }],
};
const world39 = {
  ...saga.world,
  inventory: stock39,
  rules: [
    { op: "buy", item: "꽃", actor: "진" },
    { op: "sell", item: "꽃", actor: "진" },
    { op: "gift", item: "꽃", actor: "진" },
    { op: "receive", item: "꽃", actor: "진" },
    { op: "consume", item: "꽃" },
    { op: "pickup", item: "검" },
    { op: "equip", item: "검" },
    { op: "lose", item: "검" },
    { op: "swap", item: "검", take: "꽃", amount: 4, actor: "진" },
    { op: "swap", item: "검", take: "꽃", amount: 2, actor: "진" },
  ].map((transaction, i) => ({
    transaction,
    at: "야영지",
    minutes: 1,
    command: i === 9 ? "trade" : transaction.op,
    intent: "행동" + i,
  })),
  beats: [
    beat("검술", "event", { needs: [{ item: "검", equipped: true }] }),
    beat("친구", "route", { actor: "진", affinity: 15 }),
    beat("귀환", "ending", { requires: ["친구"], needs: [{ item: "밀서" }] }),
  ],
};
const work39 = plot.parse({ ...saga, world: world39 });
const run39 = (commands, text = "", id) =>
  direct(
    work39,
    0,
    commands.map((x) => row36(x)),
    text,
    id,
  );
test("inventory trades validate both wallets, natural language and replay", () => {
  const r = run39([], "꽃을 산다", 1);
  assert.equal(r.world.inventory.balance, 2);
  assert.deepEqual(r.world, run39(["buy"]).world);
  assert.equal(
    r.privateWorld.inventory.owners.find((x) => x.owner === "진").balance,
    8,
  );
  assert.doesNotMatch(JSON.stringify([r.world, r.prompt]), /밀서|owners/);
  const blocked = run39(["buy"], "buy");
  assert.equal(blocked.action.status, "blocked");
  assert.deepEqual(blocked.world, r.world);
  assert.equal(run39(["buy"], "sell").world.inventory.balance, 6);
  assert.equal(run39(["receive"], "sell").action.status, "blocked");
  assert.equal(run39(["buy"], "consume").world.inventory.items.length, 0);
});
test("inventory unique items, equipment and atomic swaps", () => {
  const rows = ["pickup", "equip"];
  assert.deepEqual(run39(rows).story.events, ["검술"]);
  for (const op of ["pickup", "swap", "equip"]) {
    const r = run39(rows, op);
    assert.equal(r.action.status, "blocked");
    assert.deepEqual(r.privateWorld, run39(rows).privateWorld);
  }
  assert.equal(run39(rows, "trade").world.inventory.items[0].count, 2);
  assert.equal(run39([...rows, "lose"], "pickup").action.status, "blocked");
  assert.equal(run39([], "pickup").world.inventory.items[0].count, 1);
});
test("inventory gifts unlock routes once and reject invalid ownership", () => {
  const r = run39(["buy", "gift", "receive"], "gift");
  assert.equal(r.world.inventory.gifts[0].affinity, 15);
  assert.equal(r.story.routes[0].actor, "진");
  assert.equal(run39([], "gift").story.routes.length, 0);
  for (const x of [
    { owner: "player", item: "검" },
    { owner: "ghost", item: "꽃" },
    { owner: "player", item: "꽃", count: -1 },
  ]) {
    assert.equal(
      plot.safeParse({
        ...saga,
        world: {
          ...world39,
          inventory: { ...stock39, stock: [...stock39.stock, x] },
        },
      }).success,
      false,
    );
  }
});
test("inventory shop visibility and handoff depend on location", () => {
  const p = plot.parse({
    ...saga,
    world: {
      ...world39,
      places: ["야영지", "마을"],
      actors: [{ id: "진", place: "마을" }],
    },
  });
  const r = direct(p, 0, [], "buy");
  assert.equal(r.action.status, "blocked");
  assert.deepEqual(r.world.inventory.offers, []);
  assert.equal(run39([]).world.inventory.offers[0].buy, 8);
  assert.equal(
    run39(["receive", "receive", "receive"]).world.inventory.offers[0]
      .available,
    false,
  );
});

const slots40 = [
  {
    title: "수업",
    minute: 480,
    points: 1,
    choices: [
      { command: "출석", cost: 1 },
      { command: "결석", finish: true },
      { command: "예약", finish: true, plan: ["훈련", "훈련", "취침"] },
    ],
  },
  {
    title: "오후",
    minute: 780,
    points: 2,
    places: ["야영지"],
    choices: [
      { command: "훈련", cost: 1 },
      { command: "선물" },
      { command: "도주", cost: 1 },
      { command: "무리", cost: 1 },
    ],
  },
  { title: "밤", minute: 1200, choices: [{ command: "취침", finish: true }] },
];
const w40 = {
  ...saga.world,
  places: ["야영지", "숲"],
  calendar: { epoch: "2028-03-03", turnMinutes: 60 },
  timetable: {
    slots: slots40,
    overrides: [
      {
        weekdays: [6, 7],
        slots: [
          {
            title: "휴일",
            minute: 480,
            choices: [{ command: "취침", finish: true }],
          },
        ],
      },
    ],
  },
  rules: [
    {
      command: "훈련",
      intent: "훈련하기",
      minutes: 30,
      changes: [{ id: "보상", add: 1 }],
    },
    { command: "출석" },
    { command: "결석", changes: [{ id: "보상", add: -1 }] },
    { command: "취침" },
    { command: "예약" },
    { command: "선물" },
    { command: "도주", moves: [{ who: "player", to: "숲" }] },
    { command: "무리", minutes: 500 },
  ],
  beats: [beat("졸업", "ending", { day: 100 })],
};
const p40 = plot.parse({ ...saga, world: w40 });
const run40 = (rows = [], text = "", id) =>
  direct(
    p40,
    0,
    rows.map((x) => row36(x)),
    text,
    id,
  );
test("timetable freezes dialogue and validates exact, semantic and zero-cost choices", () => {
  const start = run40();
  assert.deepEqual(run40(Array(30).fill("안녕")).world, start.world);
  for (const r of [
    run40([], "훈련"),
    run40([], "연습한다", 1),
    run40([], "취침"),
  ]) {
    assert.equal(r.action.status, "blocked");
    assert.deepEqual(r.world, start.world);
  }
  assert.equal(run40([], "결석").world.variables[0].value, -1);
  const after = run40(["출석", "선물"], "연습한다", 1);
  assert.equal(after.world.minute, 810);
  assert.equal(after.world.timetable.left, 1);
  for (const cmd of ["도주", "무리"]) {
    const r = run40(["출석", "훈련"], cmd);
    assert.equal(r.action.status, "blocked");
    assert.deepEqual(r.world, after.world);
  }
  assert.equal(run40(["출석", "훈련"], "훈련").world.timetable.title, "밤");
});
test("timetable rolls through weekend, resets points, replays a preset and stops at events", () => {
  const day = ["출석", "훈련", "훈련", "취침"];
  const next = run40(day);
  assert.equal(next.world.day, 2);
  assert.equal(next.world.timetable.title, "휴일");
  assert.deepEqual(next.world.timetable.previous.actions, day);
  assert.equal(run40([...day, "취침", "취침"]).world.timetable.left, 1);
  const preset = run40([], "예약");
  assert.deepEqual(preset.world, run40(["예약"]).world);
  assert.equal(preset.world.variables[0].value, 2);
  assert.equal(preset.world.day, 2);
  const p = plot.parse({
    ...saga,
    world: {
      ...w40,
      beats: [beat("야습", "event", { slot: "밤" }), ...w40.beats],
    },
  });
  const r = direct(p, 0, [], "예약");
  assert.equal(r.world.timetable.title, "밤");
  assert.deepEqual(r.story.events, ["야습"]);
});
test("timetable rejects invalid clocks, commands and missing exits", () => {
  for (const slots of [
    [{ ...slots40[0], minute: 1 }],
    [slots40[0], slots40[0]],
    [{ ...slots40[0], choices: [{ command: "선물" }] }],
    [{ ...slots40[0], choices: [{ command: "몰래", finish: true }] }],
  ]) {
    assert.equal(
      plot.safeParse({ ...saga, world: { ...w40, timetable: { slots } } })
        .success,
      false,
    );
  }
});
test("timetable enforces attendance windows and switches tomorrow's template from world state", () => {
  const slots = [
    {
      title: "등교",
      minute: 480,
      choices: [
        { command: "훈련" },
        { command: "출석", throughMinute: 500, finish: true },
        { command: "결석", fromMinute: 501, finish: true },
        { command: "취침", finish: true },
      ],
    },
  ];
  const p = plot.parse({
    ...saga,
    world: {
      ...w40,
      timetable: {
        slots,
        overrides: [
          {
            when: { id: "보상", equals: 0 },
            from: 2,
            to: 2,
            slots: [{ ...slots[0], title: "보충수업" }],
          },
        ],
      },
    },
  });
  assert.equal(direct(p, 0, [], "결석").action.status, "blocked");
  const rows = [row36("훈련")];
  const r = direct(p, 0, rows, "출석");
  assert.equal(r.action.status, "blocked");
  assert.equal(
    r.world.timetable.choices.some((x) => x.command === "출석"),
    false,
  );
  assert.equal(direct(p, 0, rows, "결석").world.timetable.title, "보충수업");
});

test("timetable spends the slot where the action leads, so an appointment there is kept", () => {
  const make = (arriveFirst) =>
    plot.parse({
      ...saga,
      world: {
        ...saga.world,
        places: ["야영지", "숲"],
        actors: [{ id: "진", place: "숲" }],
        calendar: {
          epoch: "2028-03-03",
          appointments: [
            {
              id: "만남",
              day: 1,
              minute: 510,
              place: "숲",
              actor: "진",
              title: "숲 약속",
            },
          ],
        },
        timetable: {
          arriveFirst,
          slots: [
            {
              title: "아침",
              minute: 480,
              choices: [
                { command: "숲으로", finish: true, gain: "진 호감" },
                { command: "쉬기", finish: true },
              ],
            },
            {
              title: "밤",
              minute: 1200,
              choices: [{ command: "쉬기", finish: true }],
            },
          ],
        },
        rules: [
          { command: "숲으로", moves: [{ who: "player", to: "숲" }] },
          { command: "쉬기" },
        ],
        beats: [beat("졸업", "ending", { day: 100 })],
      },
    });
  const at = (p, text) => direct(p, 0, [], text);
  const met = at(make(true), "숲으로");
  assert.equal(met.world.place, "숲");
  assert.equal(met.world.calendar.appointments[0].status, "onTime");
  assert.equal(met.action.gain, "진 호감");
  assert.match(met.prompt, /진 호감/);
  assert.match(met.prompt, /숲 약속","onTime","진"/);
  assert.equal(
    at(make(true), "쉬기").world.calendar.appointments[0].status,
    "missed",
  );
  // Without it, the reader arrives when the slot is over.
  assert.equal(
    at(make(), "숲으로").world.calendar.appointments[0].status,
    "missed",
  );
  assert.equal(at(make(true), "").world.timetable.choices[0].gain, "진 호감");
});
test("timetable marks what cannot be done now and lists the day", () => {
  const blocked = (w) =>
    w.timetable.choices.filter((c) => c.blocked).map((c) => c.command);
  const morning = run40();
  assert.deepEqual(blocked(morning.world), []);
  assert.deepEqual(morning.world.timetable.slots, ["수업", "오후", "밤"]);
  assert.equal(morning.world.timetable.index, 0);
  // A move out of the slot's places, and an action longer than the slot.
  const noon = run40(["출석", "훈련"]);
  assert.deepEqual(blocked(noon.world), ["도주", "무리"]);
  assert.equal(noon.world.timetable.index, 1);
  assert.doesNotMatch(noon.prompt, /blocked/);
});
test("timetable asks whether a trade would work without making it", () => {
  const make = (stock) =>
    createWorld(
      plot.parse({
        ...saga,
        world: {
          ...w40,
          inventory: { items: stock39.items, stock },
          rules: w40.rules.map((r) =>
            r.command === "출석"
              ? { ...r, transaction: { op: "consume", item: "꽃" } }
              : r,
          ),
        },
      }).world,
    );
  const empty = make([]);
  assert.equal(empty.view().timetable.choices[0].blocked, true);
  assert.equal(empty.apply("camp", "출석").status, "blocked");
  const held = make([{ owner: "player", item: "꽃" }]);
  const before = held.view(true, "camp");
  assert.equal(before.timetable.choices[0].blocked, undefined);
  assert.deepEqual(held.view(true, "camp"), before);
  assert.equal(held.view().inventory.items[0].count, 1);
  assert.equal(held.apply("camp", "출석").status, "applied");
});
test("calendar lists anniversaries of the next six days by day number", () => {
  const p = plot.parse({
    ...saga,
    world: {
      ...w40,
      calendar: {
        epoch: "2028-03-03",
        anniversaries: ["03-03", "03-05", "03-09", "03-10"].map((date) => ({
          id: date,
          date,
          title: date,
        })),
      },
    },
  });
  const r = direct(p, 0, [], "");
  assert.deepEqual(r.world.calendar.anniversaries, ["03-03"]);
  assert.deepEqual(r.world.calendar.soon, [
    { title: "03-05", day: 3 },
    { title: "03-09", day: 7 },
  ]);
  assert.doesNotMatch(r.prompt, /03-05|03-09/);
});
test("asking whether a love command is open writes nothing", () => {
  const love = social([
    { command: "고백", kind: "confess", who: "윤", affinity: 0, trust: 0 },
  ]);
  assert.equal(love.allowed("고백", ["윤"]), true);
  assert.deepEqual(love.audit(), []);
});

const train41 = {
  kind: "train",
  stat: "검술",
  gain: 10,
  xp: 50,
  chance: 100,
  critical: 0,
  fatigue: 0,
  stress: 0,
};
const growth41 = {
  stats: [{ id: "검술", talent: 120 }],
  traits: [{ name: "비공개재능", stat: "검술", bonus: 30 }],
  activities: [
    { command: "훈련", effect: train41 },
    {
      command: "혹사",
      effect: { ...train41, fatigue: 100, stress: 100, critical: 100 },
    },
    { command: "실패", effect: { ...train41, chance: 0 } },
    {
      command: "휴식",
      effect: { kind: "rest", treat: true, fatigue: 100, stress: 100 },
    },
    {
      command: "시험",
      effect: { kind: "exam", stat: "검술", pass: 15, promotion: "기사" },
    },
    {
      command: "시합",
      effect: { kind: "contest", stat: "검술", pass: 10, top: 1 },
    },
  ],
  rivals: [{ actor: "진", stat: "검술", initial: 15, daily: 2 }],
  unlocks: [
    {
      kind: "skill",
      name: "베기",
      ability: { stat: "검술", min: 10, mastery: 1 },
    },
    {
      kind: "job",
      name: "검사",
      ability: { stat: "검술", min: 15 },
      promotion: "기사",
    },
  ],
};
const world41 = {
  ...saga.world,
  calendar: { epoch: "2027-01-31" },
  growth: growth41,
  rules: [
    ...growth41.activities.map((x) => ({
      command: x.command,
      intent: x.command + "한다",
      minutes: 5,
    })),
    { command: "다음날", minutes: 1440 },
    { command: "졸업", requiresGrowth: { job: "검사", skill: "베기" } },
  ],
  beats: [
    beat("우승", "event", {
      action: "시합",
      requiresGrowth: { top: 1, outcome: "pass" },
    }),
    beat("기사단", "ending", {
      action: "졸업",
      requiresGrowth: { job: "검사", promotion: "기사" },
    }),
  ],
};
const p41 = plot.parse({ ...saga, world: world41 });
const run41 = (commands = [], text = "", id) =>
  direct(
    p41,
    0,
    commands.map((x) => row36(x)),
    text,
    id,
    "room41",
  );
test("growth traits, diminishing returns, level, skills and weekly/monthly boundaries", () => {
  const r = run41([], "연습할래", 1);
  assert.deepEqual(r.world.growth, run41(["훈련"]).world.growth);
  assert.deepEqual(r.world.growth.stats[0], {
    id: "검술",
    value: 15,
    mastery: 1,
  });
  assert.deepEqual(r.world.growth.skills, ["베기"]);
  assert.doesNotMatch(
    JSON.stringify([r.world, r.prompt]),
    /비공개재능|rivals|기사단/,
  );
  const next = run41(["훈련", "훈련"], "다음날").world.growth;
  assert.equal(next.level, 2);
  assert.equal(next.xp, 112);
  assert.equal(next.weekly.stats[0].gain, 22);
  assert.deepEqual(next.weekly, next.monthly);
  assert.equal(
    run41(["훈련", "훈련", "다음날"], "훈련").world.growth.last.gain,
    15,
  );
  assert.equal(run41(Array(5).fill("훈련"), "훈련").action.status, "blocked");
  assert.equal(run41().world.growth.xp, 0);
});
test("growth failure, critical, treatment and injury stop a scheduled batch", () => {
  assert.equal(run41([], "실패").world.growth.last.result, "failure");
  const h = run41(["혹사"]);
  assert.equal(h.world.growth.last.result, "critical");
  assert.ok(h.world.growth.injured && h.world.growth.sick);
  assert.deepEqual(run41(["혹사"], "훈련").world, h.world);
  assert.equal(run41(["혹사", "휴식"], "훈련").action.status, "applied");
  const p = plot.parse({
    ...saga,
    world: {
      ...w40,
      growth: {
        ...growth41,
        unlocks: [],
        activities: [{ command: "훈련", effect: { ...train41, fatigue: 100 } }],
      },
    },
  });
  const r = direct(p, 0, [], "예약");
  assert.equal(r.world.timetable.left, 1);
  assert.equal(r.world.growth.stats[0].mastery, 1);
  assert.equal(r.world.day, 1);
  assert.equal(r.world.variables[0].value, 1);
});
test("growth exams, shared ranks, independent rivals, promotion and ending", () => {
  assert.equal(run41([], "졸업").action.status, "blocked");
  assert.equal(run41([], "시험").world.growth.last.result, "fail");
  assert.equal(run41(["시험", "훈련"], "시험").action.status, "blocked");
  const r = run41(["훈련"], "시합");
  assert.deepEqual(
    r.world.growth.last.standings.map((s) => s.rank),
    [1, 1],
  );
  assert.deepEqual(r.story.events, ["우승"]);
  const later = run41(["훈련", "다음날"], "시합");
  assert.equal(later.world.growth.last.rank, 2);
  assert.equal(later.world.growth.last.result, "fail");
  assert.equal(run41(["훈련", "시험"], "졸업").story.ending, "기사단");
});
test("growth validation rejects missing stats, unknown promotions and hidden competitors", () => {
  for (const patch of [
    { stats: [{ id: "없는항목" }] },
    { rivals: [{ actor: "유령", stat: "검술", initial: 0, daily: 1 }] },
    { unlocks: [{ ...growth41.unlocks[0], promotion: "없음" }] },
  ]) {
    assert.equal(
      plot.safeParse({
        ...saga,
        world: { ...world41, growth: { ...growth41, ...patch } },
      }).success,
      false,
    );
  }
});
test("growth recovery follows calendar days and competition scores stay frozen", () => {
  const halfway = run41(["혹사", ...Array(5).fill("다음날")]).world.growth;
  assert.equal(halfway.injured, false);
  assert.equal(halfway.sick, true);
  const healed = run41(["혹사", ...Array(10).fill("다음날")], "훈련");
  assert.equal(healed.action.status, "applied");
  const rank = run41(["훈련", "시합", "다음날", "시험"]).world.growth
    .previousContest;
  assert.equal(rank.rank, 1);
  assert.equal(rank.standings.find((s) => s.actor === "진").score, 15);
});
test("growth stochastic rolls replay from branch attempts and blocked inventory never trains", () => {
  const p = plot.parse({
    ...saga,
    world: {
      ...world41,
      growth: {
        ...growth41,
        activities: growth41.activities.map((a) =>
          a.command === "훈련"
            ? { ...a, effect: { ...train41, chance: 50, critical: 50 } }
            : a,
        ),
      },
    },
  });
  const results = new Set();
  for (let i = 0; i < 32; i++) {
    const seed = "sample" + i;
    const preview = direct(p, 0, [], "훈련", undefined, seed);
    const played = direct(
      p,
      0,
      [row36("대화"), row36("훈련")],
      "",
      undefined,
      seed,
    );
    assert.deepEqual(preview.world.growth, played.world.growth);
    results.add(preview.world.growth.last.result);
  }
  assert.equal(results.size, 3);
  const trade = plot.parse({
    ...saga,
    world: {
      ...world41,
      inventory: stock39,
      rules: world41.rules.map((r) =>
        r.command === "훈련"
          ? { ...r, transaction: { op: "consume", item: "꽃" } }
          : r,
      ),
    },
  });
  const r = direct(trade, 0, [], "훈련");
  assert.equal(r.action.status, "blocked");
  assert.deepEqual(r.world, direct(trade, 0, [], "").world);
});

const actions42 = [
  ["도전", { kind: "start", encounter: "숲" }],
  ["공격", { kind: "attack" }],
  [
    "불꽃",
    { kind: "attack", power: 3, mana: 5, element: "불", status: "stun" },
  ],
  ["독", { kind: "attack", status: "poison" }],
  ["방어", { kind: "guard" }],
  ["도주", { kind: "flee" }],
  ["항복", { kind: "surrender" }],
  ["영입", { kind: "recruit", actor: "진" }],
  ["해산", { kind: "dismiss", actor: "진" }],
  ["설득", { kind: "check", chance: 0, stat: "검술", item: "검", bonus: 90 }],
  ["협상", { kind: "check", chance: 50, limit: 2 }],
];
const w42 = {
  ...world41,
  inventory: {
    ...stock39,
    items: [...stock39.items, { id: "훈장", unique: true }],
    stock: [...stock39.stock, { owner: "world", item: "훈장" }],
  },
  combat: {
    player: { hp: 20, mp: 5, attack: 4, speed: 5, defense: 1 },
    allies: [{ id: "진", hp: 8, attack: 3, speed: 2 }],
    gear: [{ item: "검", attack: 6 }],
    encounters: [
      {
        id: "숲",
        escape: 100,
        enemies: [
          {
            id: "가시",
            hp: 18,
            attack: 6,
            speed: 3,
            weak: "불",
            tactic: "weakest",
          },
        ],
        xp: 100,
        loot: [{ item: "훈장" }],
      },
    ],
  },
  rules: [
    ...actions42.map(([command, challenge]) => ({
      command,
      intent: command + "하기",
      challenge,
      ...(command === "설득"
        ? { changes: [{ id: "보상", add: 5 }], minutes: 10 }
        : {}),
    })),
    ...world41.rules,
    ...world39.rules.filter((r) => ["pickup", "equip"].includes(r.command)),
  ],
  beats: [
    beat("거절", "event", { action: "설득", verdict: { result: "failure" } }),
    beat("통과", "event", { action: "설득", verdict: { result: "success" } }),
    beat("전리품", "event", {
      verdict: { result: "victory", encounter: "숲" },
    }),
    beat("포로", "ending", { verdict: { result: "defeat" } }),
  ],
};
const p42 = plot.parse({ ...saga, world: w42 });
const run42 = (rows = [], text = "", id, p = p42, seed = "room42") =>
  direct(
    p,
    0,
    rows.map((x) => row36(x)),
    text,
    id,
    seed,
  );
test("combat natural attacks, weakness, stun, mana, turn locks and one-time loot", () => {
  const a = run42(["도전"], "불을 쏜다", 3);
  assert.equal(a.world.challenge.units[1].hp, 4);
  assert.equal(a.world.challenge.units[0].hp, 20);
  assert.equal(a.world.challenge.units[0].mp, 0);
  assert.deepEqual(a.world, run42(["도전", "불꽃"]).world);
  for (const text of ["훈련", "불꽃", "pickup", "도전", "설득"]) {
    const b = run42(["도전", "불꽃"], text);
    assert.equal(b.action.status, "blocked");
    assert.equal(b.world.challenge.round, 1);
  }
  const won = ["도전", "불꽃", "공격"];
  const r = run42(won);
  assert.equal(r.world.challenge.result.result, "victory");
  assert.equal(r.world.growth.xp, 100);
  assert.equal(r.world.inventory.items[0].item, "훈장");
  assert.deepEqual(r.story.events, ["전리품"]);
  assert.equal(run42(won, "도전").action.status, "blocked");
  assert.equal(run42(won, "공격").world.growth.xp, 100);
  assert.equal(run42(["도전"]).world.inventory.items.length, 0);
  assert.doesNotMatch(run42(["도전"]).prompt, /훈장|weakest|전리품/);
});
test("combat guards, poison, defeat branch, escape and surrender", () => {
  assert.equal(run42(["도전"], "방어").world.challenge.units[0].hp, 18);
  assert.equal(run42(["도전"], "독").world.challenge.units[1].hp, 12);
  assert.equal(
    run42(["도전", "공격", "공격", "공격"], "공격").story.ending,
    "포로",
  );
  for (const [cmd, res] of [
    ["도주", "escape"],
    ["항복", "surrender"],
  ]) {
    const r = run42(["도전"], cmd);
    assert.equal(r.world.challenge.result.result, res);
    assert.equal(r.world.growth.xp, 0);
    assert.equal(run42(["도전", cmd], "도전").world.challenge.active, "숲");
  }
});
test("combat ally priority, tactics, equipment and stat checks", () => {
  const r = run42(["영입", "도전"], "공격");
  assert.deepEqual(
    r.world.challenge.units.map((u) => u.hp),
    [20, 2, 11],
  );
  assert.equal(run42(["영입", "해산", "도전"]).world.challenge.units.length, 2);
  const rows = ["pickup", "equip", "훈련"];
  assert.equal(run42([...rows, "도전"], "공격").world.challenge.units[1].hp, 8);
  assert.deepEqual(run42(rows, "설득").story.events, ["통과"]);
  const failed = run42([], "설득");
  assert.deepEqual(failed.story.events, ["거절"]);
  assert.equal(failed.world.variables[0].value, 0);
  assert.equal(failed.world.minute, 490);
  assert.equal(run42(["설득"], "설득").action.status, "blocked");
});
test("combat checks replay and invalid encounter definitions are rejected", () => {
  for (let i = 0; i < 15; i++) {
    const seed = "room" + i;
    assert.deepEqual(
      run42([], "협상", undefined, p42, seed).world.challenge,
      run42(["잡담", "협상"], "", undefined, p42, seed).world.challenge,
    );
  }
  for (const patch of [
    { allies: [{ id: "유령", hp: 1, attack: 1 }] },
    { gear: [{ item: "꽃" }] },
    {
      encounters: [
        { ...w42.combat.encounters[0], loot: [{ item: "훈장", count: 2 }] },
      ],
    },
  ]) {
    assert.equal(
      plot.safeParse({
        ...saga,
        world: { ...w42, combat: { ...w42.combat, ...patch } },
      }).success,
      false,
    );
  }
});
test("combat freezes timetable and offers only affordable moves without spending a second point", () => {
  const p = plot.parse({
    ...saga,
    world: {
      ...w42,
      timetable: {
        slots: [
          {
            title: "모험",
            minute: 480,
            points: 2,
            choices: [
              { command: "도전", cost: 1 },
              { command: "설득", cost: 1 },
            ],
          },
        ],
      },
    },
  });
  const r = run42(["도전", "불꽃"], "대화", undefined, p);
  assert.equal(r.world.timetable.left, 1);
  assert.equal(r.world.minute, 480);
  assert.ok(!r.world.challenge.moves.some((a) => a.command === "불꽃"));
  assert.ok(r.world.challenge.moves.some((a) => a.command === "도주"));
  assert.doesNotMatch(r.prompt, /설득/);
  // The day's plans all wait while the fight lasts.
  assert.ok(r.world.timetable.choices.every((c) => c.blocked));
  const win = run42(["도전", "불꽃"], "공격", undefined, p);
  assert.equal(win.world.timetable.left, 1);
  assert.equal(win.world.challenge.reward.xp, 100);
});
test("combat checks without a combat configuration skip failure changes but consume time", () => {
  const p = plot.parse({
    ...saga,
    world: {
      ...saga.world,
      rules: [
        {
          command: "잠입",
          minutes: 20,
          challenge: { kind: "check", chance: 0 },
          changes: [{ id: "보상", add: 1 }],
        },
      ],
      beats: [
        beat("발각", "ending", {
          action: "잠입",
          verdict: { result: "failure" },
        }),
      ],
    },
  });
  const r = direct(p, 0, [], "잠입");
  assert.equal(r.world.minute, 500);
  assert.equal(r.world.variables[0].value, 0);
  assert.equal(r.story.ending, "발각");
});

const voices43 = (...names) =>
  names.map((name) => ({ name, style: name + "의 말투" }));
const romance43 = [
  { command: "호감", who: "현", kind: "crush" },
  {
    command: "고백",
    who: "진",
    kind: "confess",
    secret: true,
    affinity: 50,
    trust: 40,
  },
  { command: "이별", who: "진", kind: "breakup" },
  { command: "재회", who: "진", kind: "reconcile", affinity: 70, secret: true },
  { command: "공개", who: "진", kind: "reveal" },
  { command: "거절", who: "현", kind: "reject" },
  { command: "전달", who: "진", kind: "rumor", from: "윤", to: "현" },
];
const work43 = {
  ...saga,
  romance: romance43,
  scenes: [
    {
      id: "camp",
      chapter: "1",
      speaker: "진",
      voices: voices43("진", "윤"),
      goal: "소풍",
      next: [
        {
          to: "town",
          requiresLove: { who: "진", state: "dating" },
          requiresAction: "이동",
        },
      ],
    },
    {
      id: "town",
      chapter: "2",
      speaker: "현",
      voices: voices43("현", "윤"),
      goal: "산책",
    },
  ],
  world: {
    ...saga.world,
    rules: [
      ...romance43.map((x) => ({
        command: x.command,
        intent: x.command + "하기",
      })),
      { command: "이동" },
    ],
    beats: [beat("끝", "ending", { day: 100 })],
  },
  minds: {
    facts: dossier.facts,
    rules: [{ on: { enter: "camp" }, do: [witness37, reveal37] }],
  },
};
const p43 = plot.parse(work43);
const hist43 = (question, affinity = 65) => ({
  question,
  answer: "과거 비공개 대화",
  relation: { affinity, trust: 60, mood: "평온", status: "친구" },
});
const run43 = (qs, text = "", affinity = 65) =>
  direct(
    p43,
    0,
    qs.map((q) => hist43(q)),
    text,
    undefined,
    "room43",
    hist43("", affinity).relation,
  );
test("ensemble prioritizes mentions, alternates and validates every speaker before delivery", () => {
  const a = run43([], "@윤 안녕");
  assert.equal(a.current.speaker, "윤");
  assert.equal(run43(["안녕"], "둘이 얘기해").current.speaker, "윤");
  assert.equal(run43(["안녕"], "고백").current.speaker, "진");
  assert.ok(permittedSpeech("[대사|윤] 안녕\n[대사|진] 반가워", a.scope));
  assert.ok(
    permittedSpeech("[대사|윤|설렘] 안녕\n[대사|진|피로] 반가워", a.scope),
  );
  for (const bad of [
    "[대사|윤] 혼자",
    "[대사|진] 먼저\n[대사|윤] 안녕",
    "[대사|윤] 안녕\n[대사|현] 불청객",
    "[대사|윤] 안녕\n[독백|진] 생각",
    "[대사|윤] 안녕\n[대사|진] " + secret37,
  ])
    assert.ok(!permittedSpeech(bad, a.scope));
  assert.doesNotMatch(a.prompt, /금고의 열쇠/);
  assert.equal(a.scope.denied(secret37), true);
  const b = direct(p43, 0, [hist43("안녕", 21), hist43("얘기해", 82)], "");
  assert.deepEqual(
    JSON.parse(b.prompt)["배역(이름,말투,호감,신뢰,기분)"].map((v) => v[2]),
    [21, 82],
  );
});
test("ensemble rejection, breakup, reconciliation gates, publication and rewind", () => {
  assert.equal(run43([], "고백", 1).romance[0].state, "rejected");
  assert.equal(run43(["고백"], "이별").romance[0].state, "ex");
  assert.equal(run43(["고백", "이별"], "재회", 50).romance[0].state, "ex");
  assert.equal(run43(["고백", "이별"], "재회", 75).romance[0].state, "dating");
  assert.equal(run43(["고백"], "공개").romance[0].secret, false);
  assert.equal(run43([], "이별").action.status, "blocked");
  assert.deepEqual(run43([]).romance, []);
});
test("ensemble witnesses, rumor and jealousy stay scoped to the selected branch", () => {
  const qs = ["고백", "이동", "호감"];
  const a = run43(qs, "안녕");
  assert.equal(a.current.id, "town");
  assert.doesNotMatch(a.prompt, /dating/);
  assert.deepEqual(a.loveAudit.find((x) => x.who === "현").jealous, []);
  const visible = dialogue(
    qs.map((q) => hist43(q)),
    a.scope,
  );
  assert.ok(
    !visible.some((x) => x.question === "고백" || x.question === "이동"),
  );
  const b = run43(qs, "전달");
  assert.match(b.prompt, /dating/);
  assert.deepEqual(b.loveAudit.find((x) => x.who === "현").jealous, ["진"]);
  assert.deepEqual(run43([...qs, "전달"]).loveAudit, b.loveAudit);
  assert.equal(run43([...qs, "전달"], "전달").action.status, "blocked");
  assert.equal(run43(["고백"], "전달").action.status, "blocked");
  assert.equal(
    run43([...qs, "거절"]).romance.find((x) => x.who === "현").state,
    "rejected",
  );
});
test("ensemble refuses duplicate or missing cast, unregistered commands and invalid rumor sources", () => {
  for (const voices of [voices43("진", "진"), voices43("현", "윤")])
    assert.equal(
      plot.safeParse({
        ...work43,
        scenes: [{ ...work43.scenes[0], voices }, work43.scenes[1]],
      }).success,
      false,
    );
  for (const extra of [
    { ...romance43[0], command: "미등록" },
    { ...romance43.at(-1), command: "이동", from: "미등록" },
  ])
    assert.equal(
      plot.safeParse({ ...work43, romance: [...romance43, extra] }).success,
      false,
    );
});
test("ensemble isolates solo history and mood from newcomers", () => {
  const p = plot.parse({
    ...work43,
    scenes: [
      {
        id: "camp",
        speaker: "진",
        chapter: "1",
        goal: "비밀",
        next: [{ to: "town" }],
      },
      {
        ...work43.scenes[1],
        speaker: "진",
        voices: voices43("진", "현", "윤"),
      },
    ],
  });
  const row = hist43("단둘만의약속");
  row.relation.mood = "들키면안될기분";
  row.relation.status = "비밀관계";
  const r = direct(p, 0, [row], "@진 이제 어쩌지");
  assert.doesNotMatch(r.prompt, /들키면안될기분|단둘만의약속/);
  const rows = dialogue([row], r.judgeScope);
  assert.doesNotMatch(
    JSON.stringify(rows),
    /들키면안될기분|단둘만의약속|비밀관계|과거 비공개 대화/,
  );
  assert.equal(rows[0].relation.affinity, 65);
  assert.equal(
    permittedSpeech("[대사|진] 응\n[대사|윤] 들었어\n[대사|현] 나도", r.scope),
    true,
  );
});
test("ensemble semantic decisions and blocked actions replay identically", () => {
  const r = direct(
    p43,
    0,
    [],
    "진에게 마음을 고백한다",
    2,
    "room43",
    hist43("").relation,
  );
  assert.equal(r.romance[0].state, "dating");
  assert.deepEqual(
    direct(p43, 0, [{ ...hist43("진에게 마음을 고백한다"), action_id: 2 }], "")
      .romance,
    r.romance,
  );
  assert.equal(run43(["고백"], "고백").action.status, "blocked");
  assert.equal(run43(["안녕"], "진짜?").current.speaker, "윤");
});

const { editor, compactNarration, paceRelation } =
  await import("../src/lib/quality.ts");
const quality44 = {
  maxStep: 1,
  anchors: [{ fact: "다리는 무너졌다", contradictions: ["다리는 멀쩡하다"] }],
  voices: [{ who: "진", guide: "간결한 존댓말", avoid: ["어이 친구"] }],
  threads: [
    {
      id: "기록",
      kind: "clue",
      open: { enter: "camp" },
      close: { action: "고백" },
      after: 1,
      cue: "낡은 기록지",
    },
    {
      id: "빚",
      kind: "conflict",
      open: { action: "고백" },
      close: { enter: "town" },
      after: 0,
      cue: "미뤄 둔 빚",
    },
    {
      id: "금고",
      kind: "clue",
      open: { enter: "camp" },
      close: { action: "전달" },
      after: 0,
      cue: "개인 열쇠",
      audience: ["진"],
    },
  ],
};
const p44 = plot.parse({
  ...work43,
  quality: quality44,
  scenes: work43.scenes.map((s) => ({ ...s, tension: "build" })),
  romance: romance43.map((r) =>
    r.kind === "confess" ? { ...r, minTurns: 2 } : r,
  ),
});
const run44 = (qs, text) =>
  direct(
    p44,
    0,
    qs.map((q) => hist43(q)),
    text,
    undefined,
    "44",
    hist43("").relation,
  );
test("quality tracks scoped clues, conflicts and resolutions across rewinds", () => {
  const early = run44([], "고백");
  assert.equal(early.action.status, "blocked");
  assert.match(early.prompt, /낡은 기록지/);
  assert.doesNotMatch(early.prompt, /개인 열쇠|미뤄 둔 빚/);
  assert.ok(early.scope.denied("개인 열쇠"));
  const qs = ["@진 안녕", "@진 뭐해"];
  const open = run44(qs, "고백");
  assert.equal(open.romance[0].state, "dating");
  assert.deepEqual(JSON.parse(open.prompt).해소, ["낡은 기록지"]);
  assert.match(open.prompt, /미뤄 둔 빚|긴장 점증/);
  const resolved = run44([...qs, "고백", "이동"], "안녕");
  assert.deepEqual(JSON.parse(resolved.prompt).해소, ["미뤄 둔 빚"]);
  assert.deepEqual(resolved.threadAudit.open, [["금고", 0]]);
  assert.equal(run44(qs, "안녕").romance.length, 0);
  assert.equal(
    run44(["@윤 안녕", "@진 안녕", "고백"], "고백").action.status,
    "blocked",
  );
});
test("quality checks voice, user agency, continuity and respects choices", () => {
  const r = run44([], "안녕");
  assert.equal(r.qualityCheck("[대사|진] 어이, 친구!"), "voice");
  assert.equal(r.qualityCheck("[대사|윤] 어이 친구"), undefined);
  assert.equal(r.qualityCheck("너는 결국 고백했다."), "agency");
  assert.equal(r.qualityCheck("[대사|유저] 기다려."), "agency");
  assert.equal(r.qualityCheck("다리는 멀쩡하다."), "continuity");
  assert.equal(
    r.qualityCheck(
      "[대사|진] 당신은 고백했다면서요?\n[선택] 너는 결국 고백했다.",
    ),
    undefined,
  );
  assert.equal(r.qualityCheck("고개를 끄덕였다."), undefined);
});
test("quality limits recent repetitions, suggests alternatives and compacts only narration", () => {
  const sentence = "창가에서 기다리던 두 사람이 일제히 뒤를 돌아보았다.";
  const raw = "그는 시선을 피했다. " + sentence;
  const e = editor(
    undefined,
    ["진"],
    [{ answer: raw }, { answer: "그녀도 시선을 돌렸다." }],
  );
  assert.deepEqual(e.guide.반복금지, ["시선 회피"]);
  assert.equal(e.violation(sentence.replaceAll(" ", "")), "repetition");
  assert.equal(e.violation(sentence + " " + sentence), "repetition");
  assert.equal(
    editor(
      undefined,
      [],
      [{ answer: sentence }, ...Array(6).fill({ answer: "안녕" })],
    ).violation(sentence),
    undefined,
  );
  const repeat = (sentence + " ").repeat(4);
  assert.match(compactNarration(repeat), /×4/);
  assert.equal(compactNarration("[대사|진] " + repeat), "[대사|진] " + repeat);
});
test("quality clamps both directions, rejects unknown actors and impossible thread events", () => {
  const a = { ...hist43("").relation, affinity: 60, trust: 40 },
    b = { ...a, affinity: 80, trust: 5 };
  assert.deepEqual(paceRelation(a, b, 1), { ...a, affinity: 61, trust: 39 });
  assert.deepEqual(paceRelation(a, b, 0), a);
  assert.deepEqual(paceRelation(a, b), b);
  for (const patch of [
    { voices: [{ who: "유령", guide: "웃음" }] },
    { threads: [{ ...quality44.threads[0], close: { action: "누락" } }] },
  ])
    assert.equal(
      plot.safeParse({ ...work43, quality: { ...quality44, ...patch } })
        .success,
      false,
    );
});

const { profile: profile50, feedback: legacyFeedback } =
  await import("../src/lib/prose.ts");
const feedback50 = (answers) => legacyFeedback(answers, 54);
test("quality 50 counts visible Unicode and adjusts length and shape without echoing history", () => {
  const raw = "[대사|진] 네🌿\n[독백|진] 음\n밤\n[선택] 비공개";
  assert.deepEqual(profile50(raw), {
    chars: 4,
    dialoguePct: 50,
    range: "short",
    starts: "말",
    ends: "글",
    pattern: "말글",
  });
  for (const n of [1000, 1300])
    assert.equal(profile50("가".repeat(n), 54).range, "target");
  assert.match(feedback50([raw, raw, raw]).join(), /1250.*지문으로 시작.*교차/);
  assert.doesNotMatch(feedback50([raw, raw, raw]).join(), /비공개|진|🌿/);
  assert.match(
    feedback50(["가".repeat(1301), "가".repeat(1301)]).join(),
    /1050/,
  );
  assert.match(feedback50(Array(10).fill("「응」")).join(), /편중/);
  assert.deepEqual(feedback50([]), []);
});
test("quality 50 blocks player narration, split contradictions and locked romance", () => {
  const check = run44([], "안녕").qualityCheck;
  for (const x of [
    "나는 요상하게도 마음이 약해졌다.",
    "문이 열렸다. 당신은 기꺼이 동의했다.",
    "[독백|나] 행복해.",
    "나는 그의 손을 잡았다.",
  ])
    assert.equal(check(x), "agency", x);
  for (const x of [
    "[독백|진] 나는 행복했다.",
    "[선택] 나는 행복했다.",
    "하나는 웃었다.",
    "나는 행복했다고 말하지 않았다.",
  ])
    assert.equal(check(x), undefined, x);
  assert.equal(check("다리는\n[대사|진] 멀쩡하다."), "continuity");
  assert.equal(check("[선택] 다리는 멀쩡하다."), "continuity");
  assert.equal(check("[대사|진] 너랑 다시 만나고 싶어서."), "pace");
});
test("quality 50 pace follows speaker and selected branch, keeps explicit romance authoritative", () => {
  const base = {
    starts: ["a"],
    bible: "밤",
    scenes: [
      { id: "a", chapter: "1", speaker: "진", goal: "대화", ending: true },
    ],
  };
  const p = plot.parse({
    ...base,
    scenes: [
      { ...base.scenes[0], ending: false, next: [{ after: 20, to: "b" }] },
      { ...base.scenes[0], id: "b" },
    ],
  });
  const rows = Array.from({ length: 10 }, () => ({
    question: "네",
    answer: "[대사|진] 잠깐.",
    relation: null,
  }));
  const before = direct(p, 0, rows.slice(1), "안녕");
  assert.equal(before.paceLocked, true);
  assert.match(before.prompt, /지문으로 시작/);
  assert.equal(direct(p, 0, rows, "안녕").paceLocked, false);
  assert.equal(
    direct(
      { ...p, quality: { ...p44.quality, minRelationshipTurns: 0 } },
      0,
      [],
      "안녕",
    ).paceLocked,
    false,
  );
  assert.equal(
    plot.safeParse({ ...base, quality: { minRelationshipTurns: -1 } }).success,
    false,
  );
  assert.equal(run44([], "안녕").scriptedLove, true);
});
test("world cast without private minds permits a single present speaker", () => {
  const game = plot.parse({ ...work43, minds: undefined });
  const a = direct(game,0,[],"이름이 뭐야?");
  assert.ok(permittedSpeech("[대사|윤] 윤이야.",a.scope));
  assert.ok(permittedSpeech("[대사|진] 진이야.",a.scope));
  assert.ok(!permittedSpeech("[대사|현] 들어왔어.",a.scope));
  assert.ok(!permittedSpeech("[독백|진] 생각",a.scope));
  assert.doesNotMatch(a.prompt,/두 명 이상 각 줄/);
});
