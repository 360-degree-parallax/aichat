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
const { approve, planRecall, letters, heard } =
  await import("../src/lib/foreshadow.ts");
const { sheet, unfold } = await import("../src/lib/sns.ts");
const who = "윤서",
  question = "성공하면 소고기 사라 ㅋㅋ",
  answer = "[대사|윤서] 좋아요.";
const n = {
  id: crypto.randomUUID(),
  who,
  after: 1,
  stage: 1,
  lines: ["저녁 비워요. 소고기 먹으러 가요."],
  recall: {
    kind: "농담",
    topic: "소고기",
    scene: "정산",
    delay: 2,
    channel: "LINK",
  },
};
const draft = sheet.parse({
  people: [{ name: who, short: who, color: "#123456", picture: null }],
  link: [n],
});
const pick = (
  rows,
  scene = "정산",
  text = "축하해",
  level = 1,
  person = who,
  deny = () => false,
) => planRecall(draft, rows, person, scene, text, level, deny);
const seed = pick([], "연습", question);
const a = {
  question,
  answer,
  request_id: "a",
  recall: approve(seed, question, true, false, "a"),
};
const b = { request_id: "b", question: "오늘은?", answer };
const ready = pick([a, b]);
const id = crypto.randomUUID();
const c = {
  ...b,
  request_id: "c",
  recall: approve(ready, "축하해", true, false, id),
};
test("명시적 농담과 판정 거절, 모의 판정", () => {
  assert.equal(heard(answer, who), true);
  assert.equal(heard(answer + "\n[대사|이담] 좋아", who), false);
  assert.equal(a.recall.seed.topic, "소고기");
  assert.equal(approve(seed, question, undefined, false, id), undefined);
  assert.deepEqual(approve(seed, question, undefined, true, id), a.recall);
  assert.equal(pick([], "연습", "소고기 싫어"), undefined);
  assert.equal(approve(ready, "", false, false, id), undefined);
});
test("인물·장면·지연·관계·비밀·중복", () => {
  assert.equal(pick([a]), undefined);
  assert.equal(pick([a, b], "연습"), undefined);
  assert.equal(pick([a, b], "정산", "", 0), undefined);
  assert.equal(pick([a, b], "정산", "", 1, "이담"), undefined);
  assert.equal(
    pick([a, b], "정산", "", 1, who, (s) => s.includes("소고기")),
    undefined,
  );
  assert.equal(c.recall.payoff.source, "a");
  assert.equal(pick([a, b, c, b, b, b]), undefined);
});
test("읽은 복선도 되돌린 분기에서 숨기고 원래 분기에서 같은 번호로 복원", () => {
  const view = (rows) =>
    unfold(
      draft,
      {
        turns: rows.length,
        met: new Map([[who, 0]]),
        bonds: new Map([[who, { level: 1 }]]),
        seen: new Set([id]),
        said: [],
        delivered: letters(draft, rows),
      },
      (s) => s,
    ).link;
  assert.deepEqual(view([a, b]), []);
  assert.deepEqual(view([b]), []);
  const msg = view([a, b, c])[0].notes[0];
  assert.equal(msg.id, id);
  assert.equal(msg.seen, true);
  assert.deepEqual(msg.lines, n.lines);
  assert.deepEqual(letters({ ...draft, link: [] }, [a, b, c]), []);
});
test("취향 행동은 문자함에 들어가지 않는다", () => {
  const s = structuredClone(draft);
  Object.assign(s.link[0].recall, { kind: "취향", channel: "행동" });
  const run = (rows, q) =>
    approve(
      planRecall(s, rows, who, "정산", q, 1, () => false),
      q,
      null,
      true,
      id,
    );
  const one = { ...a, question: "소고기 좋아", recall: run([], "소고기 좋아") };
  const two = { ...c, recall: run([one, b], "저녁") };
  assert.equal(two.recall.payoff.channel, "행동");
  assert.deepEqual(letters(s, [one, b, two]), []);
});
test("취소한 약속과 원본이 빠진 기록은 재사용하지 않는다", () => {
  assert.equal(pick([a, b], "정산", "소고기 취소"), undefined);
  assert.equal(pick([a, { ...b, question: "소고기 취소" }]), undefined);
  assert.deepEqual(letters(draft, [b, c]), []);
});
test("약속은 명시적으로 한 말만 기록한다", () => {
  const s = structuredClone(draft);
  Object.assign(s.link[0].recall, { kind: "약속", topic: "맨 뒤" });
  const record = (q) =>
    approve(
      planRecall(s, [], who, "연습", q, 1, () => false),
      q,
      null,
      true,
      id,
    );
  assert.equal(record("맨 뒤에서 볼게").seed.who, who);
  assert.equal(record("맨 뒤에서 볼게?"), undefined);
  assert.equal(record("맨 뒤에 안 갈게"), undefined);
});
test("짧은 원문 인용은 같은 분기의 실제 대화만 쓴다", () => {
  const s = structuredClone(draft);
  s.link[0].lines = ["그때 ‘{기억}’ 기억나?"];
  const build = (first) =>
    approve(
      planRecall(s, [first, b], who, "정산", "축하", 1, () => false),
      "축하",
      true,
      false,
      id,
    );
  assert.equal(
    letters(s, [a, b, { ...c, recall: build(a) }])[0].lines[0],
    "그때 ‘" + question + "’ 기억나?",
  );
  assert.equal(build({ ...a, question: question.repeat(10) }), undefined);
  assert.equal(build({ ...a, question: question + "{user}" }), undefined);
});
