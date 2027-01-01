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
const open = (mode = "AI 자율", extra = {}) =>
  plot.parse({
    starts: ["항구"],
    bible: "항구 도시",
    scenes: [{ id: "항구", chapter: "아침", goal: "자유 활동", speaker: "민" }],
    world: {
      places: ["부두", "시장"],
      start: "부두",
      actors: [{ id: "민", place: "부두" }],
      autonomy: [
        { feature: "전투", mode, chance: 100, actor: "민" },
        { feature: "연락", mode, chance: 100 },
      ],
      combat: {
        player: { hp: 40, attack: 10 },
        leveling: {},
        controller: "민",
      },
      ...extra,
    },
  });
const seed = "분기";
const run = (p, rows, text, proposal) =>
  direct(p, 0, rows, text, undefined, seed, null, undefined, 65, proposal);
const offer = {
  feature: "전투",
  kind: "자발",
  title: "밧줄을 갉는 짐승",
  enemy: "쥐",
  evidence: "",
};
const ask = { ...offer, kind: "요청", evidence: "공격한다" };
const row = (question, proposal) => ({ question, proposal, relation: null });
test("zero events and enemies, consent, generated encounter, branch XP", () => {
  const p = open();
  const r = run(p, [], "걷는다", offer);
  assert.equal(r.offer.title, offer.title);
  assert(!r.world.challenge.active);
  const rows = [row("걷는다", r.proposal)];
  assert(!run(p, rows, "제안 거절").offer);
  const next = run(p, rows, "제안 수락");
  assert(next.world.challenge.active);
  assert.equal(next.world.challenge.units[1].id, "쥐");
  rows.push(row("제안 수락"));
  for (let i = 0; i < 3; i++) rows.push(row("공격"));
  const done = run(p, rows, "");
  assert.equal(done.world.challenge.fighters[0].xp, 20);
  assert.deepEqual(run(p, rows, "").world, done.world);
  assert.equal(p.world.combat.encounters.length, 0);
});
test("user only, scripted, bad evidence, disabled or absent", () => {
  assert(!run(open("유저 주도"), [], "걷는다", offer).offer);
  assert(run(open("유저 주도"), [], "공격한다", ask).world.challenge.active);
  assert(!run(open("유저 주도"), [], "안 할래", ask).world.challenge.active);
  assert(
    !run(
      open("AI 자율", { actors: [{ id: "민", place: "시장" }] }),
      [],
      "공격한다",
      ask,
    ).world.challenge.active,
  );
  assert(
    !run(
      open("AI 자율", {
        combat: undefined,
        autonomy: [{ feature: "연락", mode: "작가 지정" }],
      }),
      [],
      "걷는다",
      offer,
    ).offer,
  );
  assert(!run(open(), [], "걷는다", { ...offer, xp: 9999 }).offer);
});
test("noncombat offer can expire and respect fixed events", () => {
  const mail = {
    ...offer,
    feature: "연락",
    enemy: "",
    title: "길 잃은 손님의 부탁",
  };
  const p = open();
  const rows = [row("걷는다", mail)];
  assert.equal(run(p, rows, "제안 수락").offer.phase, "진행");
  assert(!run(p, [...rows, row("1"), row("2"), row("3")], "4").offer);
  const fixed = open("AI 자율", {
    beats: [{ id: "약속", title: "약속", kind: "event", cue: "기존 사건" }],
  });
  assert(!run(fixed, [], "걷는다", mail).offer);
});
test("only a link that actually matches preempts spontaneous opportunities", () => {
  const p = open();
  p.scenes[0].next = [{ to: "항구", keywords: ["약속"] }];
  const revised = plot.parse(p);
  assert.equal(run(revised, [], "약속", offer).offer, undefined);
  assert.equal(run(revised, [], "걷는다", offer).offer.title, offer.title);
});
test("location, date and server values override AI suggestions", () => {
  for (const condition of [
    { at: "시장" },
    { fromDay: 2 },
    { chance: 0 },
    { when: [{ id: "확인", equals: true }] },
  ]) {
    const p = open("AI 자율", {
      variables: [{ id: "확인", initial: false }],
      autonomy: [
        { feature: "전투", mode: "AI 자율", chance: 100, ...condition },
      ],
    });
    assert.equal(run(p, [], "걷는다", offer).offer, undefined);
  }
});
test("all narrative features use the same consent lifecycle without arbitrary rewards", () => {
  for (const feature of [
    "탐험",
    "퀘스트",
    "연락",
    "연애",
    "육성",
    "경제",
    "일정",
  ]) {
    const p = open("AI 자율", {
      combat: undefined,
      autonomy: [{ feature, mode: "AI 자율", chance: 100 }],
      variables: [{ id: "돈", initial: 10 }],
    });
    const proposal = { ...offer, feature, enemy: "", title: "작은 제안" };
    const rows = [row("걷는다", proposal), row("제안 수락")];
    const s = run(p, rows, "해냈다", {
      ...proposal,
      kind: "해결",
      evidence: "해냈다",
    });
    assert(!s.offer);
    assert.match(s.prompt, /활동 종료/);
    assert.equal(s.world.variables[0].value, 10);
  }
});
const quest = {
  feature: "퀘스트",
  mode: "유저 주도",
  actor: "민",
  cash: 25,
  affinityDelta: 3,
  rewardItem: "약초",
  followFeature: "연락",
  followTitle: "상인의 감사 편지",
};
const contact = { feature: "연락", mode: "AI 자율", chance: 0 };
const config = (policy = quest) =>
  open("AI 자율", {
    autonomy: [policy, contact],
    inventory: {
      currency: "은화",
      items: [{ id: "약초", unique: true }],
      stock: [{ owner: "world", item: "약초" }],
    },
  });
const task = {
  ...offer,
  feature: "퀘스트",
  title: "상인 돕기",
  kind: "요청",
  enemy: "",
  evidence: "돕는다",
};
const solved = { ...task, kind: "해결", evidence: "전달한다" };
const history = [row("돕는다", task), row("전달한다", solved)];
test("71 · resolve once, replay, stock and linked consent", () => {
  const p = config();
  const done = run(p, history, "");
  assert.match(done.receipt, /은화 \+25/);
  const inv = done.world.inventory;
  assert.equal(inv.balance, 25);
  assert.deepEqual(inv.gifts, [{ actor: "민", affinity: 3 }]);
  assert.equal(inv.items[0].count, 1);
  assert.deepEqual(run(p, history, "").world, done.world);
  const next = run(p, history, "걷는다");
  assert.equal(next.offer.title, quest.followTitle);
  assert.equal(next.offer.phase, "제안");
  const more = [
    ...history,
    row("걷는다"),
    row("제안 거절"),
    row("돕는다", { ...task, title: "새 의뢰" }),
    row("전달한다", solved),
  ];
  const again = run(p, more, "");
  assert.equal(again.world.inventory.balance, 50);
  assert.equal(again.world.inventory.items[0].count, 1);
  assert.match(again.receipt, /미지급/);
});
test("71 · no rewards on abandon, bogus proof, expiry or branch rewind", () => {
  const p = config();
  for (const rows of [
    [history[0]],
    [history[0], row("진행 포기"), history[1]],
    [history[0], row("생각한다", solved)],
    [history[0], row("a"), row("b"), row("c"), history[1]],
  ]) {
    const s = run(p, rows, "");
    assert.equal(s.world.inventory.balance, 0);
    assert.equal(s.receipt, undefined);
  }
  assert.throws(() => config({ ...quest, rewardItem: "없는 물건" }));
  assert.throws(() => config({ ...quest, actor: undefined }));
  assert.throws(() => config({ ...quest, followFeature: "육성" }));
});
test("71 · only generated victory pays, not surrender", () => {
  const p = config({ ...quest, feature: "전투" });
  const start = row("공격한다", ask);
  const done = run(p, [start, row("공격"), row("공격"), row("공격")], "");
  assert.equal(done.world.inventory.balance, 25);
  assert.equal(done.world.challenge.fighters[0].xp, 20);
  assert.equal(run(p, [start, row("항복")], "").world.inventory.balance, 0);
});
test("71 · AI continuation context and conditions", () => {
  const p = config({ ...quest, followTitle: undefined });
  assert.equal(run(p, history, "걷는다").eventRequest.followFrom, task.title);
  const next = run(p, history, "걷는다", {
    ...offer,
    feature: "연락",
    title: "감사 인사",
    enemy: "",
  });
  assert.equal(next.offer.title, "감사 인사");
  p.world.autonomy[1].at = "시장";
  assert(!run(p, history, "걷는다").eventRequest?.followFrom);
});
test("71 · wallet fallback, negative affinity, and no model-defined payouts", () => {
  const p = open("AI 자율", {
    autonomy: [
      {
        feature: "퀘스트",
        mode: "유저 주도",
        actor: "민",
        cash: 12,
        affinityDelta: -2,
      },
    ],
  });
  const invalid = run(p, [history[0]], "전달한다", { ...solved, cash: 999 });
  assert.equal(invalid.world.inventory.balance, 0);
  const done = run(p, history, "");
  assert.equal(done.world.inventory.balance, 12);
  assert.deepEqual(done.world.inventory.gifts, [{ actor: "민", affinity: -2 }]);
  assert.equal(
    run(p, [...history, history[1]], "").world.inventory.balance,
    12,
  );
});
