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
const { inspector, firstChoices } = await import("../src/lib/inspector.ts");
const { direct, plot } = await import("../src/lib/plot.ts");
const { createWorld } = await import("../src/lib/world.ts");
function studio() {
  return plot.parse({
    starts: ["방과후"],
    bible: "학교 생활",
    scenes: [
      { id: "방과후", chapter: "동아리", speaker: "서현", goal: "축제 준비" },
    ],
    world: {
      start: "교실",
      places: ["교실", "무대"],
      variables: [
        { id: "실력", initial: 1, min: 0, max: 100 },
        { id: "합격", initial: false },
      ],
      rules: [
        {
          command: "연습",
          freeAction: true,
          minutes: 60,
          changes: [{ id: "실력", add: 1 }],
        },
        {
          command: "출연",
          freeAction: true,
          moves: [{ who: "player", to: "무대" }],
        },
        { command: "대화" },
      ],
      indicators: [{ name: "연습량", source: "변수", id: "실력", unit: "점" }],
      modules: [
        {
          id: "격려",
          on: "행동",
          command: "연습",
          repeat: "하루 한 번",
          conditions: [{ id: "실력", op: "≥", value: 2 }],
          effects: [{ id: "실력", op: "증감", value: 3 }],
        },
        {
          id: "발표",
          on: "장소 진입",
          place: "무대",
          effects: [{ id: "합격", op: "지정", value: true }],
        },
        { id: "공연", on: "날짜", day: 1, minute: 600, message: "공연 시작" },
      ],
      beats: [
        {
          kind: "ending",
          id: "졸업",
          title: "졸업",
          day: 365,
          cue: "졸업했다.",
        },
      ],
    },
  });
}
const row = (question, free_actions = [], parent_count = 0) => ({
  question,
  answer: "좋아",
  free_actions,
  parent_count,
});
test("standalone practice, stage, one daily reward without contract or timetable", () => {
  const p = studio(),
    rows = [row("안녕", ["연습", "연습", "출연"])];
  const r = direct(p, 0, rows, "");
  assert.equal(r.world.bars[0].value, 6);
  assert.equal(r.world.place, "무대");
  assert.equal(r.world.variables.find((v) => v.id === "합격").value, true);
  assert.deepEqual(r.world.events, ["1일 · 공연 시작"]);
  assert.deepEqual(r.world.freeCommands, ["연습", "출연"]);
  assert.equal(r.turn, 1);
  assert.equal(rows.length, 1);
});
test("later changes on an ancestor never alter an existing branch", () => {
  const p = studio(),
    rows = [row("첫 대화", ["연습", "연습", "출연"]), row("둘째", [], 1)];
  const x = direct(p, 0, rows, "");
  assert.equal(x.world.bars[0].value, 5);
  assert.equal(x.world.place, "교실");
  assert.deepEqual(x.world.events, []);
});
test("disabled and deleted features stop applying", () => {
  const p = studio();
  p.world.modules[0].enabled = false;
  p.world.modules.splice(1);
  assert.equal(
    direct(plot.parse(p), 0, [row("안녕", ["연습"])], "").world.bars[0].value,
    2,
  );
});
test("reject hidden gauges, invalid comparisons and broken references", () => {
  for (const change of [
    (w) => (w.variables[0].hidden = true),
    (w) => (w.modules[0].conditions[0].value = false),
    (w) => w.rules.shift(),
    (w) => w.modules.push(w.modules[0]),
    (w) => (w.modules[1].effects[0].op = "증감"),
  ]) {
    const p = studio();
    change(p.world);
    assert(!plot.safeParse(p).success);
  }
});
test("hero review resolves before reset, free menu excludes combat and opening", () => {
  const p = inspector("헬무트 애쉬본", 1);
  assert(!direct(p, 0, [], "").world.freeCommands.includes("공동 제압"));
  const rows = [
    row(firstChoices[0]),
    row("지급 보류"),
    row("구간 마치기"),
    row("구간 마치기"),
  ];
  const x = direct(p, 0, rows, "");
  assert(x.world.freeCommands.includes("통상 근무"));
  assert(!x.world.freeCommands.includes("공공 의뢰"));
  const w = p.world;
  w.day = 30;
  delete w.dispatch.startMinute;
  w.variables.find((v) => v.id === "월 실적").initial = 9;
  const state = createWorld(w);
  state.init();
  for (let i = 0; i < 3; i++) state.act("감시관", "구간 마치기");
  assert.deepEqual(state.view().events, ["30일 · 통과"]);
  assert.equal(state.view().bars[1].value, 0);
});
