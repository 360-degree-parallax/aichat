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
const actor = { id: "린", place: "시장", npcMode: "AI 자율" };
const make = (extra = {}) =>
  plot.parse({
    starts: ["마을"],
    bible: "항구 도시",
    scenes: [{ id: "마을", chapter: "아침", goal: "장보기", speaker: "민" }],
    world: {
      places: ["시장", "부두"],
      start: "시장",
      actors: [actor, { id: "민", place: "시장", npcMode: "작가 지정" }],
      rules: [
        { command: "한 시간", minutes: 60 },
        { command: "하루", minutes: 1440 },
        { command: "부두행", moves: [{ who: "player", to: "부두" }] },
      ],
      ...extra,
    },
  });
const draft = {
  actor: "린",
  goal: "밀수 경로 추적",
  activity: "그물 손질",
  place: "부두",
};
const next = {
  ...draft,
  goal: "선원 찾기",
  activity: "벽보 읽기",
  place: "시장",
};
const row = (question, npcDrafts) => ({ question, npcDrafts, relation: null });
const run = (p, rows = [], text = "", input) =>
  direct(
    p,
    0,
    rows,
    text,
    undefined,
    "seed",
    null,
    undefined,
    65,
    undefined,
    undefined,
    input,
  );
test("73 AI creates, changes and replays plans with no authored goals or incidents", () => {
  const p = make();
  const first = run(p, [], "안녕", [draft]);
  assert.deepEqual(first.npcDrafts, [draft]);
  assert.deepEqual(
    first.eventRequest.npcLife.actors.map((a) => a.actor),
    ["린"],
  );
  const rows = [row("안녕", first.npcDrafts)];
  const away = run(p, rows, "한 시간");
  assert.equal(away.eventRequest.npcLife.actors[0].previous.goal, draft.goal);
  assert.doesNotMatch(away.prompt, /밀수 경로|그물 손질/);
  assert.equal(away.world.actors.length, 1);
  const there = run(p, [...rows, row("한 시간")], "부두행");
  assert.match(there.prompt, /그물 손질/);
  assert.doesNotMatch(there.prompt, /밀수 경로/);
  const changed = run(p, rows, "한 시간", [next]);
  const branch = [...rows, row("한 시간", changed.npcDrafts)];
  assert.equal(run(p, branch, "한 시간").world.actors.length, 1);
  assert.equal(run(p, branch, "하루").world.actors[0].activity, next.activity);
  assert.deepEqual(
    run(p, branch, "하루").world,
    run(p, [...branch, row("하루")]).world,
  );
  assert.equal(run(p, [], "한 시간").world.actors.length, 2);
});
test("73 pending revision, no invalid actors, arbitrary effects or locations", () => {
  const p = make();
  const rows = [row("안녕", [draft])];
  const revised = run(p, rows, "다시", [next, draft]);
  assert.deepEqual(revised.npcDrafts, [next]);
  assert.equal(revised.eventRequest.npcLife.actors[0].planned.goal, draft.goal);
  for (const invalid of [
    { actor: "민" },
    { actor: "player" },
    { place: "궁전" },
    { cash: 999 },
    { activity: draft.goal },
    { goal: "<tag>" },
  ]) {
    assert.equal(
      run(p, [], "말", [{ ...draft, ...invalid }]).npcDrafts,
      undefined,
    );
  }
  assert.equal(
    run(p, [...rows, row("다시", revised.npcDrafts)], "한 시간").world.actors[0]
      .activity,
    next.activity,
  );
});
test("73 authored goals preserved and inactive in autonomous mode, calendar wins", () => {
  const p = make({
    npcGoals: [{ actor: "린", goal: "출항", place: "부두", activity: "항해" }],
    calendar: {
      epoch: "2026-01-01",
      routines: [{ who: "린", place: "시장", activity: "당번", minute: 540 }],
    },
  });
  const rows = [row("대화", [draft])];
  assert.equal(run(p, rows, "한 시간").world.actors[0].activity, "당번");
  assert.equal(
    run(p, [...rows, row("한 시간")], "한 시간").world.actors.length,
    1,
  );
  assert.equal(
    run(make({ npcGoals: p.world.npcGoals }), [], "한 시간").world.actors
      .length,
    2,
  );
  const manual = make({
    actors: [{ id: "린", place: "시장" }],
    npcGoals: p.world.npcGoals,
  });
  assert.equal(run(manual, rows, "한 시간").eventRequest?.npcLife, undefined);
  assert.equal(run(manual, rows, "한 시간").world.actors.length, 0);
});
test("73 bounded rotation for several offscreen characters", () => {
  const p = make({
    actors: ["린", "민", "진", "윤"].map((id) => ({
      ...actor,
      id,
      hidden: true,
    })),
  });
  const r = run(p, [row("안녕")], "대화");
  assert.deepEqual(
    r.eventRequest.npcLife.actors.map((a) => a.actor),
    ["진", "윤"],
  );
  assert.deepEqual(r.world.actors, []);
});
