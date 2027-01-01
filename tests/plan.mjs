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
const { assemble, outline } = await import("../src/lib/divide.ts");
const { days, follow, weave } = await import("../src/lib/plan.ts");
const { direct } = await import("../src/lib/plot.ts");
const { draft, problems } = await import("../src/lib/studio.ts");
const { initial, slots } = await import("../src/lib/stats.ts");
const { fresh, upgrade } = await import("../src/lib/upgrade.ts");
const source = `# 세계관
비가 그치지 않는 도시.
이벤트: 이 줄은 세계관의 문장이다.
# 캐릭터
## 재하
경호원이다.
## 도윤 하트
의뢰인이다.
# 캐릭터 상태값
- 호감도: 0~100, 시작 20. 다정하면 +3
# 로어북
## 낡은 시계
트리거: 시계, 태엽
멈춘 시각은 세 시다.
# 하루 일과
- 09:00 아침 점검
- 18:00 정산: 하루를 돌아본다.
# 스토리 설계
## 1장 적응 (DAY 1~30)
서로를 경계한다.
## 2장 의심: 균열 (DAY 31~60)
배신의 냄새가 난다.
# 사건
- 길고양이: 골목에서 만난다.
## 월말 심사 (DAY 30·60)
성과를 따진다.
## 도윤의 고백
조건: 도윤 호감 50 이상
비를 맞으며 말한다.
- 우산: 쓰지 않는다.
# 결말
## 홀로 남는다
아무도 없다.
## 재하와 떠난다
조건: 재하 호감 80 신뢰 60
새벽 기차를 탄다.
# 프롤로그: 골목
차가 멈췄다.`;
const lines = source.split("\n");
const read = () => assemble(lines, outline(lines));
let n = 0;
function work() {
  const d = upgrade(fresh("vn", "비"), () => "id" + n++);
  const r = read();
  d.cast = r.cast.map((c) => ({ ...c, id: "c" + n++, examples: [] }));
  d.starts = r.starts.map((s) => ({ ...s, id: "s" + n++ }));
  d.stats.cast = [
    {
      ...d.stats.player[0],
      key: "love",
      name: "호감도",
      type: "number",
      min: 0,
      max: 100,
      rule: "다정하면 +3",
      members: d.cast.map((c) => ({ id: c.id, start: "20" })),
    },
  ];
  const made = weave(d, r.plan);
  d.plot = made.plot;
  return { d, made };
}
test("a plan is divided by its headings without losing a line", () => {
  const r = read();
  assert.match(r.world, /이벤트: 이 줄은/);
  assert.deepEqual(
    r.cast.map((c) => c.name),
    ["재하", "도윤 하트"],
  );
  assert.equal(r.bonds[0].name, "호감도");
  assert.deepEqual(r.lore, [
    {
      key: "낡은 시계",
      keywords: ["시계", "태엽"],
      content: "멈춘 시각은 세 시다.",
    },
  ]);
  assert.deepEqual(
    r.plan.map((p) => [p.kind, p.title]),
    [
      ["slot", "09:00 아침 점검"],
      ["slot", "18:00 정산"],
      ["chapter", "1장 적응 (DAY 1~30)"],
      ["chapter", "2장 의심: 균열 (DAY 31~60)"],
      ["event", "길고양이"],
      ["event", "월말 심사 (DAY 30·60)"],
      ["event", "도윤의 고백"],
      ["ending", "홀로 남는다"],
      ["ending", "재하와 떠난다"],
    ],
  );
  assert.equal(r.plan[4].body, "골목에서 만난다.");
  assert.equal(r.unplaced, "");
});
test("dates are read, other numbers are not", () => {
  assert.deepEqual(days("DAY 30·60·90").list, [30, 60, 90]);
  assert.deepEqual(days("1~30일").list, [1, 30]);
  assert.deepEqual(days("30일차").list, [30]);
  assert.deepEqual(days("호감 80 신뢰 60").list, []);
});
test("a plan runs day by day and ends by affection", () => {
  const { d, made } = work();
  assert.deepEqual(made.notes, []);
  assert.ok(draft.safeParse(d).success);
  assert.deepEqual(
    problems(d).filter((x) => x === "plot"),
    [],
  );
  // Trust was only named in an ending, so it became a stat of its own.
  assert.deepEqual(
    d.stats.cast.map((s) => s.name),
    ["호감도", "신뢰도"],
  );
  const list = slots(d.stats, d.cast);
  const start = initial(list);
  const id = (stat, who) =>
    list.find((s) => s.name === stat && s.who === who).id;
  const play = (values) => {
    const stats = { ...start, ...values };
    const rows = [];
    const seen = [];
    const run = (text) =>
      direct(d.plot, 0, rows, text, undefined, "seed", undefined, {
        slots: list,
        initial: stats,
      });
    for (let i = 0; i < 200; i++) {
      const now = run("");
      if (now.ended) return { end: now.story.ending, seen, rows };
      const world = now.world;
      seen.push([world.day, now.current.id, world.timetable.title]);
      const ways = world.timetable.choices.map((c) => c.command);
      const question = ways.includes("일주일 보내기")
        ? "일주일 보내기"
        : ways.at(-1);
      assert.equal(run(question).action.status, "applied");
      rows.push({ question, relation: null, stats });
    }
    assert.fail("never ends");
  };
  const alone = play({});
  assert.equal(alone.end, "홀로 남는다");
  // A skip stops where something happens.
  assert.ok(alone.seen.some(([day]) => day === 30));
  assert.ok(
    alone.seen.some(([day, scene]) => day === 31 && scene === "2장 의심: 균열"),
  );
  const pair = { [id("호감도", "재하")]: 85 };
  assert.equal(play(pair).end, "홀로 남는다");
  assert.equal(
    play({ ...pair, [id("신뢰도", "재하")]: 60 }).end,
    "재하와 떠난다",
  );
  // Talking never moves the clock by itself.
  const talk = direct(
    d.plot,
    0,
    [{ question: "안녕", relation: null }],
    "",
    undefined,
    "s",
    undefined,
    { slots: list, initial: start },
  );
  assert.equal(talk.world.day, 1);
});
test("an ending whose condition cannot be read does not open by itself", () => {
  const { d } = work();
  const made = weave(d, [
    {
      kind: "ending",
      title: "왕이 된다",
      body: "조건: 왕좌 점수 80\n왕관을 쓴다.",
    },
    { kind: "ending", title: "끝", body: "끝난다." },
  ]);
  assert.deepEqual(
    made.plot.world.beats.map((b) => b.title),
    ["끝"],
  );
  assert.equal(made.notes.length, 2);
  assert.match(made.rest, /왕관을 쓴다/);
});
test("names, openings and removed characters are followed", () => {
  const { d: base } = work();
  const edit = (job) => {
    const d = structuredClone(base);
    job(d);
    d.plot = follow(base, d);
    assert.ok(!problems(d).includes("plot"));
    return d.plot;
  };
  assert.equal(
    edit((d) => void (d.cast[0].name = "태오")).scenes[0].speaker,
    "태오",
  );
  assert.equal(
    edit((d) => void d.starts.push({ ...d.starts[0], id: "new", title: "둘" }))
      .starts.length,
    2,
  );
  const traded = edit((d) => {
    d.cast[0].name = "도윤 하트";
    d.cast[1].name = "재하";
  });
  assert.equal(traded.scenes[0].speaker, "도윤 하트");
  const gone = edit((d) => void d.cast.splice(0, 1));
  assert.equal(gone.scenes[0].speaker, "도윤 하트");
  assert.ok(!gone.world.beats.some((b) => b.title === "재하와 떠난다"));
  // A name being typed again leaves the plan as it was.
  const d = structuredClone(base);
  d.cast[0].name = "";
  assert.deepEqual(follow(base, d), base.plot);
});
