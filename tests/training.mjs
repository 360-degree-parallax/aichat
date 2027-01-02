import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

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
const { direct, plot } = await import("../src/lib/plot.ts");
const edit = await import("../src/lib/gameEdit.ts");
const train = (stat, gain, more) => ({
  kind: "train",
  stat,
  gain,
  chance: 100,
  critical: 0,
  fatigue: 10,
  stress: 0,
  ...more,
});
const act = (command, to = "도장", more = {}) => ({
  command,
  intent: command,
  moves: [{ who: "player", to }],
  ...more,
});
const raw = (growth = {}, world = {}) => ({
  starts: ["아침"],
  bible: "작은 도장",
  scenes: [{ id: "아침", chapter: "아침", goal: "자유 활동", speaker: "민" }],
  world: {
    places: ["집", "도장"],
    start: "집",
    minute: 540,
    actors: [
      { id: "민", place: "집" },
      { id: "스승", place: "도장" },
    ],
    autonomy: [],
    calendar: { epoch: "2026-01-05" },
    rules: [
      act("기본기 익히기"),
      act("어려운 대련"),
      act("집에서 책 읽기", "집"),
      act("푹 쉬기", "집", { minutes: 600 }),
    ],
    growth: {
      stats: [{ id: "검술", initial: 17, max: 30 }, { id: "지식" }],
      activities: [
        { command: "기본기 익히기", effect: train("검술", 4) },
        { command: "어려운 대련", effect: train("검술", 9, { chance: 0 }) },
        { command: "집에서 책 읽기", effect: train("지식", 1) },
        { command: "푹 쉬기", effect: { kind: "rest", fatigue: 100 } },
      ],
      lessons: [
        {
          stat: "검술",
          actor: "스승",
          line: "칼을 들어라.",
          praise: "좋다.",
          regret: "다시.",
          commands: ["기본기 익히기", "어려운 대련"],
          steps: [
            { at: 20, text: "혼자 길을 나설 수 있어요" },
            { at: 30, text: "제자를 받을 수 있어요" },
          ],
          gains: [{ stat: "trust", delta: 3 }],
        },
      ],
      ...growth,
    },
    ...world,
  },
});
const names = {
  initial: { trust: 30 },
  slots: [
    {
      id: "trust",
      who: "스승",
      name: "신뢰도",
      type: "number",
      min: 0,
      max: 100,
    },
  ],
};
const play = (p, script, text = "") =>
  direct(
    p,
    0,
    script.map((question) => ({
      question,
      answer: "",
      relation: null,
      stats: { trust: 30 },
      parent_count: 0,
    })),
    text,
    undefined,
    "seed",
    undefined,
    names,
  );
const day = {
  timetable: {
    slots: [
      {
        title: "낮",
        minute: 540,
        choices: [
          { command: "기본기 익히기", finish: true },
          { command: "집에서 책 읽기", finish: true },
        ],
      },
      {
        title: "밤",
        minute: 1200,
        choices: [{ command: "푹 쉬기", finish: true }],
      },
    ],
  },
};
test("a teacher shows the ability, what comes next and honest odds", () => {
  const g = play(plot.parse(raw()), ["안녕"]).world.growth;
  const [t] = g.lessons;
  assert.equal(t.value, 17);
  assert.equal(t.max, 30);
  assert.deepEqual(t.next, { at: 20, text: "혼자 길을 나설 수 있어요" });
  assert.deepEqual(
    t.options.map((o) => [o.gain, o.chance, o.able]),
    [
      [4, 100, true],
      [9, 0, true],
    ],
  );
  assert.equal(g.lesson, undefined);
});
test("the promised gain is the gain, and the second time that day gives less", () => {
  const p = plot.parse(raw());
  const once = play(p, ["기본기 익히기"]).world.growth;
  assert.deepEqual(once.lesson, {
    command: "기본기 익히기",
    stat: "검술",
    result: "success",
    before: 17,
    after: 21,
    fatigue: 10,
    actor: "스승",
    said: "좋다.",
    opened: ["혼자 길을 나설 수 있어요"],
    gains: ["스승 신뢰도 +3"],
  });
  assert.equal(once.fatigue, 10);
  const [o] = once.lessons[0].options;
  assert.deepEqual([o.gain, o.chance], [2, 98]);
  const twice = play(p, ["기본기 익히기", "기본기 익히기"]).world.growth;
  assert.ok([21, 23].includes(twice.lessons[0].value));
  // It never grows past its end.
  const far = play(p, [
    ...Array(8).fill(["기본기 익히기", "푹 쉬기", "푹 쉬기", "푹 쉬기"]).flat(),
  ]).world.growth;
  assert.equal(far.lessons[0].value, 30);
  assert.equal(far.lessons[0].options[0].gain, 0);
  assert.equal(far.lessons[0].next, undefined);
});
test("trust moves once with the answer, and only when it went well", () => {
  const p = plot.parse(raw());
  const good = play(p, ["안녕"], "기본기 익히기");
  assert.deepEqual(good.gains, [{ stat: "trust", delta: 3 }]);
  assert.match(good.prompt, /"훈련결과"/);
  assert.match(good.prompt, /혼자 길을 나설 수 있어요/);
  const bad = play(p, ["안녕"], "어려운 대련");
  assert.deepEqual(bad.gains, []);
  assert.match(bad.prompt, /"결과":"실패"/);
  const after = play(p, ["안녕", "기본기 익히기", "안녕"]);
  assert.deepEqual(after.gains, []);
  assert.equal(after.world.growth.lesson, undefined);
  assert.deepEqual(after.lessons, [
    {
      turn: 1,
      stat: "검술",
      result: "success",
      before: 17,
      after: 21,
      opened: ["혼자 길을 나설 수 있어요"],
    },
  ]);
});
test("daily work beside the lessons does not wear them out", () => {
  const p = plot.parse(
    raw({
      stats: [{ id: "검술", initial: 17, max: 30 }],
      activities: [
        { command: "기본기 익히기", effect: train("검술", 4) },
        { command: "어려운 대련", effect: train("검술", 9) },
        { command: "집에서 책 읽기", effect: train("검술", 1) },
      ],
    }),
  );
  const g = play(p, ["집에서 책 읽기", "집에서 책 읽기"]).world.growth;
  assert.ok(g.lessons[0].value > 17);
  assert.equal(g.lessons[0].options[0].gain, 4);
});
test("lessons keep to their hour", () => {
  const p = plot.parse(raw({}, day));
  const g = play(p, ["안녕"]).world.growth;
  assert.deepEqual(g.hours, ["낮"]);
  assert.deepEqual(
    g.lessons[0].options.map((o) => o.able),
    [true, false],
  );
  const night = play(p, ["기본기 익히기"]).world.growth;
  assert.ok(night.lessons[0].options.every((o) => !o.able));
  assert.equal(night.lesson.after, 21);
});
test("a work without teachers is told and shown as before", () => {
  const plain = raw();
  delete plain.world.growth.lessons;
  const r = play(plot.parse(plain), ["기본기 익히기"], "기본기 익히기");
  assert.equal(r.world.growth.lessons, undefined);
  assert.ok(!("lesson" in r.world.growth));
  assert.deepEqual(r.lessons, []);
  assert.deepEqual(r.gains, []);
  assert.doesNotMatch(r.prompt, /훈련결과|능력으로/);
});
test("a teacher must exist and teach their own ability", () => {
  const [l] = raw().world.growth.lessons;
  for (const wrong of [
    { actor: "없는 사람" },
    { stat: "지식" },
    { commands: ["집에서 책 읽기"] },
    { commands: ["푹 쉬기"] },
    { steps: [...l.steps].reverse() },
  ])
    assert.ok(
      !plot.safeParse(raw({ lessons: [{ ...l, ...wrong }] })).success,
      JSON.stringify(wrong),
    );
});
test("the studio keeps the action, the lesson and the hours together", () => {
  const w = plot.parse(raw({}, day)).world;
  const ok = (w) => plot.safeParse({ ...raw(), world: w }).success;
  const l = w.growth.lessons[0];
  edit.addTraining(w, l, "새벽 달리기", 3);
  assert.deepEqual(edit.hoursOf(w, l), ["낮"]);
  assert.ok(
    w.timetable.slots[0].choices.some((c) => c.command === "새벽 달리기"),
  );
  assert.deepEqual(w.rules.at(-1).moves, [{ who: "player", to: "도장" }]);
  edit.setHours(w, l, ["밤"]);
  assert.deepEqual(edit.hoursOf(w, l), ["밤"]);
  edit.renameTraining(w, "새벽 달리기", "달밤 달리기");
  assert.ok(ok(w));
  edit.dropTraining(w, "달밤 달리기");
  assert.ok(ok(w));
  // New names given on another screen.
  const was = structuredClone(w);
  w.actors[1].id = "사부";
  edit.keepErrands(was, w);
  assert.equal(w.growth.lessons[0].actor, "사부");
  assert.ok(ok(w));
  edit.dropLesson(w, 0);
  assert.deepEqual(
    w.growth.stats.map((s) => s.id),
    ["지식"],
  );
  assert.ok(ok(w));
});
