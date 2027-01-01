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
const { bonds } = await import("../src/lib/bonds.ts");
const { direct, plot } = await import("../src/lib/plot.ts");
const { initial, slots } = await import("../src/lib/stats.ts");
const cast = [
  { id: "a", name: "재하" },
  { id: "b", name: "도윤" },
];
const gauge = (key, name, max = 100) => ({
  key,
  name,
  type: "number",
  min: 0,
  max,
  rule: "다정하면 오른다",
  members: cast.map((c) => ({ id: c.id, start: "10" })),
});
const list = slots(
  {
    player: [],
    cast: [gauge("love", "호감도"), gauge("faith", "신뢰", 20)],
    pinned: [],
    lead: null,
  },
  cast,
);
const tracked = { slots: list, initial: initial(list) };
const at = (values) => ({ ...tracked.initial, ...values });
test("affection is read from the stats of each character on one scale", () => {
  const felt = bonds(list);
  const none = { affinity: 3, trust: 3 };
  assert.deepEqual(felt.read("재하", none, tracked.initial), {
    affinity: 10,
    trust: 50,
  });
  assert.deepEqual(felt.read("없는 사람", none, tracked.initial), none);
  assert.equal(
    felt.pace(tracked.initial, at({ "love:a": 90 }), 3)["love:a"],
    13,
  );
});
const scene = (id, rest = {}) => ({
  id,
  chapter: id,
  goal: id,
  speaker: "재하",
  ...rest,
});
const p = plot.parse({
  starts: ["만남"],
  bible: "담담하게",
  scenes: [
    scene("만남", { next: [{ to: "고백", affinity: 50 }] }),
    scene("고백"),
  ],
  world: {
    places: ["마을"],
    start: "마을",
    actors: cast.map((c) => ({ id: c.name, place: "마을" })),
    rules: [
      { command: "잔다", minutes: 600 },
      { command: "고백한다", stats: [{ stat: "love:b", value: 40 }] },
    ],
    beats: [
      {
        id: "선물",
        kind: "event",
        title: "선물",
        cue: "선물을 준다",
        actor: "도윤",
        affinity: 30,
        gains: [{ stat: "love:b", delta: 5 }],
      },
      {
        id: "도윤 결말",
        kind: "ending",
        title: "도윤과 떠난다",
        cue: "떠난다",
        day: 2,
        stats: [{ stat: "love:b", value: 80 }],
      },
      {
        id: "혼자",
        kind: "ending",
        title: "혼자 남는다",
        cue: "남는다",
        day: 2,
      },
    ],
  },
});
const row = (question, stats) => ({
  question,
  relation: { affinity: 99, trust: 99 },
  stats,
});
const run = (rows, text = "") =>
  direct(p, 0, rows, text, undefined, "seed", undefined, tracked);
test("scenes, events, actions and endings all follow the stats", () => {
  // The older single score says 99, the stat says 10. The stat wins.
  assert.equal(run([row("안녕", at({}))]).current.id, "만남");
  assert.equal(
    run([row("안녕", at({ "love:a": 60 })), row("또 왔어", at({}))]).current.id,
    "고백",
  );
  const gift = run([row("안녕", at({ "love:b": 35 }))], "반가워");
  assert.deepEqual(gift.gains, [{ stat: "love:b", delta: 5 }]);
  assert.equal(run([], "반가워").gains.length, 0);
  assert.equal(run([], "고백한다").action.status, "blocked");
  assert.equal(
    run([row("안녕", at({ "love:b": 45 }))], "고백한다").action.status,
    "applied",
  );
  const end = (love) =>
    run(
      [
        row("안녕", at({ "love:b": love })),
        row("잔다", at({ "love:b": love })),
      ],
      "잔다",
    ).story.ending;
  assert.equal(end(20), "혼자 남는다");
  assert.equal(end(85), "도윤과 떠난다");
});
test("a replay decides exactly what the live turn decided", () => {
  const first = row("안녕", at({ "love:b": 85 }));
  const live = run([first], "잔다");
  const replay = run([first, row("잔다", at({ "love:b": 0 }))]);
  assert.deepEqual(replay.firedBeats, live.firedBeats);
});
test("a work without these stats keeps its single score", () => {
  const plain = direct(p, 0, [row("안녕", null)], "");
  assert.equal(plain.current.id, "고백");
});
