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
const { gamePlan } = await import("../src/lib/gamePlan.ts");
const { upgrade, fresh } = await import("../src/lib/upgrade.ts");
const { follow } = await import("../src/lib/plan.ts");
const { draft, problems } = await import("../src/lib/studio.ts");
const lead = "헬무트 애쉬본";
const doc = upgrade(fresh("vn", "폐급 용사"), () => crypto.randomUUID());
doc.cast = [{ id: "hero", name: lead, description: "용사", examples: [] }];
doc.starts = [
  {
    id: "s",
    title: "첫 출근",
    scene: "황금잔",
    prologue: "검을 뽑았다.",
    choices: firstChoices,
  },
];
const p = inspector(lead, 1);
doc.plot = p;
function play() {
  const rows = [];
  return (question = "") => {
    const r = direct(p, 0, rows, question);
    if (question) rows.push({ question, answer: "진행" });
    return r;
  };
}
test("studio import", () => {
  draft.parse(doc);
  assert(!problems(doc).includes("plot"));
  assert.deepEqual(gamePlan(doc, "# 게임 설계: 폐급 용사").plot, p);
  assert.deepEqual(gamePlan(doc, JSON.stringify({ plot: p })).plot, p);
});
test("schedule", () => {
  const x = gamePlan(
    doc,
    "# 하루 일과\n- 08:00 아침\n- 18:00 저녁\n일과: 아침|2\n장소: 항구\n행동: 아침|항구 조사|60|1|항구\n약속: 면담|2|기사|항구|08:30|30",
  );
  assert(x.plot.world.places.includes("항구"));
});
test("prologue", () => {
  for (const [i, choice] of firstChoices.entries()) {
    const go = play();
    assert.equal(go("잠깐").world.minute, 960);
    const x = go(choice);
    assert.equal(x.action.command, ["검 인계", "공동 제압", "용병 구조"][i]);
    assert.equal(x.world.minute, 990);
    if (i === 1) {
      assert(x.world.challenge.active);
      assert(go("공격").firedBeats.includes("황금잔 승리"));
    } else assert(x.firedBeats.includes(x.action.command));
    assert.equal(go(choice).action.status, "blocked");
  }
});
test("visits", () => {
  const go = play();
  go(firstChoices[1]);
  go("공격");
  go("공동 수리 합의");
  go("구간 마치기");
  const w = go("사실대로 보고").world;
  assert.equal(w.dispatch.funds, 8);
  assert.equal(w.dispatch.messages[0].channel, "방문");
  const r = go("구간 마치기");
  assert(r.world.dispatch.commands.includes("수락 · 입회"));
  go("수락 · 입회");
  assert.equal(
    go("다음 날로 변경 · 입회").world.dispatch.messages.find(
      (m) => m.id === "입회",
    ).time,
    5040,
  );
  assert.equal(go("약속 취소 · 입회").action.status, "applied");
});
test("90 days", () => {
  const go = play();
  let x = go(firstChoices[2]);
  for (let i = 0; i < 100 && !x.finalTurn && !x.ended; i++) {
    const cmd = x.world.timetable.choices.some(
      (c) => c.command === "통상 근무" && !c.blocked,
    )
      ? "통상 근무"
      : "구간 마치기";
    x = go(cmd);
  }
  assert.equal(x.world.day, 90);
  assert.equal(x.world.dispatch.reviews.length, 3);
  assert(x.firedBeats.includes("계약 만료"));
});
test("opening edits and malformed design", () => {
  const next = structuredClone(doc);
  next.starts[0].choices[0] = "검부터 내놔.";
  const edited = follow(doc, next);
  assert.equal(direct(edited, 0, [], "검부터 내놔.").action.command, "검 인계");
  assert.equal(direct(edited, 0, [], firstChoices[0]).action, undefined);
  const bad = structuredClone(p);
  bad.world.dispatch.contacts[0].actor = "없는 사람";
  assert.equal(plot.safeParse(bad).success, false);
});
test("three different repair bills, no second charge", () => {
  for (const [i, choice] of firstChoices.entries()) {
    const go = play();
    go(choice);
    if (i === 1) go("공격");
    assert.equal(go("원본 대조 후 지급").world.dispatch.funds, [5, 4, 6][i]);
    assert.equal(go("원본 대조 후 지급").action.status, "blocked");
  }
});
test("appointment during a long action", () => {
  const x = structuredClone(p);
  const card = x.world.dispatch.contacts.find((c) => c.id === "입회");
  card.minute = 480;
  card.day = 1;
  card.trigger = "검 인계";
  card.meeting = { ...card.meeting, after: 0, minute: 1020, place: "황금잔" };
  card.actor = lead;
  const rows = [{ question: firstChoices[0] }, { question: "수락 · 입회" }];
  const res = direct(plot.parse(x), 0, rows, "지급 보류");
  assert.equal(res.world.dispatch.messages[0].status, "지켰어요");
  assert.equal(res.world.variables.find((v) => v.id === "동행 신뢰").value, 12);
});
test("explicit game heading leaves plain manuscript intact", async () => {
  const { splitGame } = await import("../src/lib/divide.ts");
  const { applyDesign } = await import("../src/lib/gamePlan.ts");
  const r = splitGame([
    "# 게임 설계: 폐급 용사",
    "# 캐릭터",
    "## 헬무트 애쉬본",
    "전직 용사",
    "# 프롤로그",
    "첫날이다.",
    "전투: 황금잔 습격|천장의 마수|20|4",
  ]);
  assert.equal(r.starts[0].prologue, "첫날이다.");
  const d = structuredClone(doc);
  applyDesign(d, gamePlan(d, r.gameSource).plot);
  assert.equal(d.plot.world.combat.encounters[0].enemies[0].hp, 20);
  assert.deepEqual(d.starts[0].choices, firstChoices);
});
