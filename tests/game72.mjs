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
const goal = {
  actor: "민",
  goal: "비밀 장부 추적",
  place: "시장",
  activity: "시세 조사",
  changes: [{ id: "단서", add: 1 }],
};
const quest = {
  feature: "퀘스트",
  mode: "유저 주도",
  followDays: 2,
  followFeature: "연락",
  followTitle: "장부의 주인",
};
const contact = {
  feature: "연락",
  mode: "AI 자율",
  chance: 0,
  when: [{ id: "단서", equals: 1 }],
};
const make = (extra = {}) =>
  plot.parse({
    starts: ["항구"],
    bible: "항구 도시",
    scenes: [{ id: "항구", chapter: "아침", goal: "기다리기", speaker: "진" }],
    world: {
      places: ["시장", "부두"],
      start: "부두",
      actors: [
        { id: "민", place: "부두" },
        { id: "현", place: "시장", hidden: true },
      ],
      variables: [{ id: "단서", initial: 0 }],
      rules: [
        { command: "하루", minutes: 1440 },
        { command: "이틀", minutes: 2880 },
        { command: "한 시간", minutes: 60 },
        { command: "시장행", moves: [{ who: "player", to: "시장" }] },
      ],
      autonomy: [quest, contact],
      npcGoals: [goal],
      ...extra,
    },
  });
const row = (question, proposal, npcPicks) => ({
  question,
  proposal,
  npcPicks,
  relation: null,
});
const run = (p, rows = [], text = "", picks) =>
  direct(
    p,
    0,
    rows,
    text,
    undefined,
    "test",
    null,
    undefined,
    65,
    undefined,
    picks,
  );
const count = (s) => s.world.variables[0].value;
const proposal = {
  feature: "퀘스트",
  kind: "요청",
  title: "수색",
  enemy: "",
  evidence: "찾는다",
};
const done = [
  row("찾는다", proposal),
  row("전한다", { ...proposal, kind: "해결", evidence: "전한다" }),
];
test("72 NPCs work offscreen, no goal leaks, two days and rewind", () => {
  const p = make({
    npcGoals: [
      { ...goal, workDays: 2 },
      { ...goal, actor: "현", activity: "숨은 감시", changes: [] },
    ],
  });
  const a = run(p, [], "한 시간");
  assert.equal(count(a), 0);
  assert.equal(a.world.actors.length, 0);
  const b = run(p, [row("이틀")], "시장행");
  assert.equal(count(b), 1);
  assert.equal(b.world.actors[0].activity, "시세 조사");
  assert.doesNotMatch(b.prompt, /비밀 장부|숨은 감시/);
  assert.match(b.prompt, /시세 조사/);
  assert.equal(count(run(p, [row("하루"), row("하루")], "이틀")), 1);
  assert.equal(count(run(p)), 0);
});
test("72 feature completion unlocks NPC and delayed follow-up independent of turn count", () => {
  const p = make({
    npcGoals: [{ ...goal, afterFeature: "퀘스트", waitDays: 1 }],
  });
  assert.equal(count(run(p, [], "이틀")), 0);
  const rows = [...done, ...Array.from({ length: 8 }, () => row("대화"))];
  assert(!run(p, rows, "하루").offer);
  const s = run(p, rows, "이틀");
  assert.equal(s.offer.title, quest.followTitle);
  assert.equal(s.offer.phase, "제안");
  assert(!run(p, [...rows, row("이틀"), row("제안 거절")], "하루").offer);
  assert.deepEqual(run(p, [...rows, row("이틀")]).offer, s.offer);
});
test("72 NPC tie choice stored for next tick, invalid IDs and duplicates ignored", () => {
  const p = make({
    npcGoals: [
      goal,
      {
        ...goal,
        goal: "장비 준비",
        place: "부두",
        activity: "수리",
        changes: [],
      },
    ],
  });
  const pick = run(p, [], "대화", [999, 2, 1]);
  assert.deepEqual(pick.npcPicks, [2]);
  assert.equal(pick.eventRequest.npcOptions.length, 2);
  assert.equal(
    run(p, [row("대화", null, pick.npcPicks)], "한 시간").world.actors[0]
      .activity,
    "수리",
  );
  assert.equal(count(run(p, [row("대화")], "한 시간")), 1);
});
test("72 calendar routine wins and repeated work observes crossed days", () => {
  const p = make({
    calendar: {
      epoch: "2026-01-01",
      routines: [
        { who: "민", minute: 540, day: 1, place: "부두", activity: "근무" },
      ],
    },
    npcGoals: [{ ...goal, repeatDays: 1 }],
  });
  assert.equal(run(p, [], "한 시간").world.actors[0].activity, "근무");
  assert.equal(count(run(p, [row("이틀")], "하루")), 2);
});
test("72 invalid goals rejected", () => {
  for (const patch of [
    { actor: "player" },
    { place: "없는 곳" },
    { afterFeature: "전투" },
    { changes: [{ id: "미등록", add: 1 }] },
  ])
    assert.throws(() => make({ npcGoals: [{ ...goal, ...patch }] }));
});
test("72 ordinary dialogue progresses without player commands, clock can freeze", () => {
  const rows = Array.from({ length: 6 }, () => row("안녕"));
  assert.equal(count(run(make(), rows)), 1);
  assert.equal(count(run(make({ npcTurnMinutes: 0 }), rows)), 0);
});
test("72 separate delayed consequences survive unrelated events and branches", () => {
  const p = make({
    npcGoals: [],
    autonomy: [
      quest,
      { ...contact, when: [] },
      {
        feature: "탐험",
        mode: "유저 주도",
        followFeature: "연락",
        followDays: 1,
        followTitle: "낡은 지도",
      },
    ],
  });
  const rows = [
    ...done,
    ...done.map((r) =>
      row(r.question, { ...r.proposal, feature: "탐험", title: "동굴" }),
    ),
  ];
  assert.equal(run(p, rows, "하루").offer.title, "낡은 지도");
  assert.equal(
    run(p, [...rows, row("하루"), row("제안 거절")], "하루").offer.title,
    quest.followTitle,
  );
  assert(!run(p, done, "하루").offer);
});
