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
const hero = "헬무트 애쉬본";
test("hero fights alone, refuses remote fights, retains XP after both wins", () => {
  const p = inspector(hero, 1);
  const a = createWorld(p.world);
  a.init();
  a.act("감시관", firstChoices[1]);
  assert.deepEqual(
    a
      .view()
      .challenge.units.filter((x) => !x.enemy)
      .map((x) => x.id),
    [hero],
  );
  a.act("감시관", "공격");
  assert.equal(a.view().challenge.fighters[0].xp, 60);
  for (let i = 0; i < 8; i++) a.act("감시관", "구간 마치기");
  assert.equal(a.view().day, 3);
  assert.equal(a.act("감시관", "보급 마차 방어").status, "blocked");
  a.act("감시관", "성문 이동");
  assert.equal(a.act("감시관", "보급 마차 방어").status, "applied");
  a.act("감시관", "공격");
  a.act("감시관", "공격");
  assert.equal(a.view().challenge.fighters[0].level, 2);
  assert.equal(a.view().challenge.fighters[0].current, 40);
});
test("party shares victory, absent controller blocks even on opening", () => {
  const p = inspector(hero, 1);
  p.world.actors[0].place = "성문";
  assert.equal(direct(p, 0, [], firstChoices[1]).action.status, "blocked");
  p.world.actors[0].place = "황금잔";
  p.world.actors[1].place = "황금잔";
  const c = p.world.combat;
  c.formation = "파티";
  c.leveling.recipients = "참전 전원";
  c.allies = [{ id: "기사", hp: 10, attack: 3, autoJoin: true }];
  const q = plot.parse(p);
  const a = direct(q, 0, [{ question: firstChoices[1] }], "공격");
  assert.deepEqual(
    a.world.challenge.fighters.map((f) => f.xp),
    [60, 60],
  );
  const loss = direct(q, 0, [{ question: firstChoices[1] }], "항복");
  assert.deepEqual(
    loss.world.challenge.fighters.map((f) => f.xp),
    [0, 0],
  );
});
test("random events use eligible actions and never replace scripted cues", () => {
  const p = inspector(hero, 1);
  p.world.incidents = {
    chance: 100,
    cooldownDays: 2,
    pool: [{ id: "test", fromDay: 1, when: [] }],
  };
  const first = direct(p, 0, [], firstChoices[0]);
  assert.deepEqual(first.world.incidents, []);
  const second = direct(p, 0, [{ question: firstChoices[0] }], "지급 보류");
  assert.deepEqual(second.world.incidents, ["test"]);
});
