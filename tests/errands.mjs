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
const { stand } = await import("../src/lib/errands.ts");
const job = {
  id: "등대의 불",
  from: "민",
  place: "등대",
  days: 2,
  gold: 300,
  item: "등유",
  count: 2,
  gains: [{ stat: "trust", delta: 5 }],
  penalty: [{ stat: "trust", delta: -4 }],
  steps: [
    { text: "등대로 간다", at: "등대" },
    { text: "도둑을 쫓아낸다", foe: "도둑" },
    { text: "민에게 알린다", at: "부두", actor: "민" },
  ],
};
const raw = (errands = [job], world = {}) => ({
  starts: ["항구"],
  bible: "항구 도시",
  scenes: [{ id: "항구", chapter: "아침", goal: "자유 활동", speaker: "민" }],
  world: {
    places: ["부두", "등대"],
    start: "부두",
    actors: [{ id: "민", place: "부두" }],
    autonomy: [],
    rules: [
      {
        command: "등대로",
        intent: "등대로",
        moves: [{ who: "player", to: "등대" }],
      },
      {
        command: "부두로",
        intent: "부두로",
        moves: [{ who: "player", to: "부두" }],
      },
      { command: "하루 쉬기", intent: "하루 쉬기", minutes: 1440 },
    ],
    inventory: {
      items: [{ id: "등유", kind: "중요한 물건" }],
      stock: [],
    },
    combat: {
      player: { hp: 50, attack: 90 },
      foes: [
        { id: "갈매기", hp: 5, attack: 0, places: ["등대"], action: "등대로" },
        {
          id: "도둑",
          hp: 5,
          attack: 0,
          places: ["등대"],
          action: "등대로",
          chance: 1,
        },
      ],
    },
    errands,
    ...world,
  },
});
const tracked = {
  initial: { trust: 30 },
  slots: [
    {
      id: "trust",
      who: "민",
      name: "신뢰도",
      type: "number",
      min: 0,
      max: 100,
    },
  ],
};
// Each row is one turn; "+" in front means it happened in the notebook.
function play(p, script, text = "", at = {}) {
  const rows = [];
  for (const line of script)
    if (line.startsWith("+"))
      (rows.at(-1).free_actions ??= []).push(line.slice(1));
    else
      rows.push({
        question: line,
        answer: "",
        relation: null,
        stats: at,
        parent_count: rows.at(-1)?.free_actions?.length ?? 0,
      });
  return direct(p, 0, rows, text, undefined, "seed", undefined, {
    ...tracked,
    initial: { ...tracked.initial, ...at },
  });
}
const take = "+의뢰 맡기 · 등대의 불";
const sheet = (r, id = job.id) => r.world.errands.find((e) => e.id === id);
test("a job is offered, taken in the notebook and shown with its pay", () => {
  const p = plot.parse(raw());
  const before = play(p, ["안녕"]);
  assert.equal(sheet(before).status, "offer");
  assert.deepEqual(sheet(before).reward, [
    "300 골드",
    "등유 2개",
    "민 신뢰도 +5",
  ]);
  assert.ok(before.world.freeCommands.includes("의뢰 맡기 · 등대의 불"));
  const after = play(p, ["안녕", take]);
  assert.equal(after.freeApplied, 1);
  assert.equal(sheet(after).status, "active");
  assert.equal(sheet(after).left, 2);
  assert.equal(sheet(after).command, "의뢰 포기 · 등대의 불");
});
test("steps follow what really happened and pay exactly once", () => {
  const p = plot.parse(raw());
  const there = play(p, ["안녕", take, "등대로"]);
  // The one the job is about is met, however rare.
  assert.equal(there.world.challenge.foe, "도둑");
  assert.equal(sheet(there).step, 1);
  const won = play(p, ["안녕", take, "등대로", "공격"]);
  assert.equal(won.endings.at(-1).result, "victory");
  assert.equal(sheet(won).step, 2);
  const now = play(p, ["안녕", take, "등대로", "공격"], "부두로");
  assert.deepEqual(now.gains, [{ stat: "trust", delta: 5 }]);
  assert.match(now.prompt, /의뢰결과/);
  const done = play(p, ["안녕", take, "등대로", "공격", "부두로", "안녕"]);
  assert.equal(sheet(done).status, "complete");
  assert.equal(done.world.inventory.balance, 300);
  assert.equal(done.world.inventory.items[0].count, 2);
  const filed = done.papers.filter((n) => n.status === "complete");
  assert.deepEqual(filed, [
    {
      turn: 3,
      id: job.id,
      status: "complete",
      gold: 300,
      item: "등유",
      count: 2,
    },
  ]);
  assert.deepEqual(done.gains, []);
});
test("a missed day and giving up both cost what the author said", () => {
  const p = plot.parse(raw());
  const late = play(p, ["안녕", take, "하루 쉬기", "하루 쉬기"], "하루 쉬기");
  assert.deepEqual(late.gains, [{ stat: "trust", delta: -4 }]);
  const failed = play(p, ["안녕", take, ...Array(3).fill("하루 쉬기")]);
  assert.equal(sheet(failed).status, "fail");
  const drop = ["안녕", take, "안녕", "+의뢰 포기 · 등대의 불"];
  assert.equal(sheet(play(p, drop)).status, "drop");
  assert.deepEqual(play(p, drop, "안녕").gains, [{ stat: "trust", delta: -4 }]);
  // It is not offered again.
  assert.equal(play(p, [...drop, "안녕", take]).freeApplied, 0);
});
test("later jobs wait for a day, a feeling and the job before", () => {
  const p = plot.parse(
    raw([
      job,
      {
        id: "두 번째",
        after: ["등대의 불"],
        steps: [{ text: "쉰다", action: "하루 쉬기" }],
      },
      {
        id: "친한 부탁",
        stats: [{ stat: "trust", op: "gte", value: 50 }],
        steps: [{ text: "쉰다", action: "하루 쉬기" }],
      },
      { id: "내일", day: 2, steps: [{ text: "쉰다", action: "하루 쉬기" }] },
    ]),
  );
  const ids = (r) => r.world.errands.map((e) => e.id);
  assert.deepEqual(ids(play(p, ["안녕"])), ["등대의 불"]);
  assert.deepEqual(ids(play(p, ["안녕"], "", { trust: 50 })), [
    "등대의 불",
    "친한 부탁",
  ]);
  assert.deepEqual(ids(play(p, ["하루 쉬기"])), ["등대의 불", "내일"]);
  const all = play(p, ["안녕", take, "등대로", "공격", "부두로"]);
  assert.equal(sheet(all, "두 번째").status, "offer");
});
test("one act moves one step, and at most three jobs are held", () => {
  const two = (id) => ({
    id,
    steps: [
      { text: "하루", action: "하루 쉬기" },
      { text: "또 하루", action: "하루 쉬기" },
    ],
  });
  const p = plot.parse(raw(["가", "나", "다", "라"].map(two)));
  const r = play(p, [
    "안녕",
    "+의뢰 맡기 · 가",
    "+의뢰 맡기 · 나",
    "+의뢰 맡기 · 다",
    "하루 쉬기",
  ]);
  assert.equal(sheet(r, "가").step, 1);
  assert.equal(sheet(r, "라").command, undefined);
});
test("papers that point at nothing are refused", () => {
  for (const bad of [
    { from: "없는 사람" },
    { place: "없는 곳" },
    { item: "없는 물건" },
    { after: ["등대의 불"] },
    { steps: [{ text: "그냥" }] },
    { steps: [{ text: "잡는다", foe: "없는 적" }] },
  ])
    assert.equal(plot.safeParse(raw([{ ...job, ...bad }])).success, false);
});
test("a work without jobs keeps the same record", () => {
  const p = plot.parse(raw(undefined, { errands: undefined }));
  const r = play(p, ["안녕", "등대로"]);
  assert.equal(r.world.errands, undefined);
  assert.equal(r.world.freeCommands, undefined);
  assert.deepEqual(r.papers, []);
});
test("a bond is told in the author's words with the next one waiting", () => {
  const tie = {
    actor: "민",
    stages: [
      { title: "낯선 사이", affinity: 0, trust: 0 },
      { title: "말을 튼 사이", affinity: 20, trust: 0, hint: "먼저 말을 건다" },
      { title: "믿는 사이", affinity: 20, trust: 40, hint: "옛일을 말한다" },
    ],
  };
  assert.deepEqual(stand(tie, { affinity: 25, trust: 30 }), {
    who: "민",
    title: "말을 튼 사이",
    next: { hint: "옛일을 말한다", trust: 40 },
  });
  const p = plot.parse(raw(undefined, { ties: [tie] }));
  assert.equal(play(p, ["안녕"]).ties[0].title, "낯선 사이");
});
test("an edit elsewhere carries the jobs along", async () => {
  const { keepErrands } = await import("../src/lib/gameEdit.ts");
  const w = plot.parse(
    raw([
      job,
      { id: "다음", after: [job.id], steps: [{ text: "간다", at: "등대" }] },
    ]),
  ).world;
  const renamed = structuredClone(w);
  renamed.combat.foes[1].id = "좀도둑";
  renamed.places[1] = "낡은 등대";
  keepErrands(w, renamed);
  assert.equal(renamed.errands[0].steps[1].foe, "좀도둑");
  assert.equal(renamed.errands[0].steps[0].at, "낡은 등대");
  assert.equal(renamed.errands[0].place, "낡은 등대");
  const gone = structuredClone(w);
  gone.places.pop();
  gone.combat.foes.pop();
  keepErrands(w, gone);
  assert.deepEqual(
    gone.errands.map((e) => [e.id, e.steps.length, e.place]),
    [[job.id, 1, undefined]],
  );
});
