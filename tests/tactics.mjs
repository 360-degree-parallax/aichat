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
const raw = (foe = {}, combat = {}, player = {}) => ({
  starts: ["항구"],
  bible: "항구 도시",
  scenes: [{ id: "항구", chapter: "아침", goal: "자유 활동", speaker: "민" }],
  world: {
    places: ["부두"],
    start: "부두",
    actors: [{ id: "민", place: "부두" }],
    autonomy: [],
    rules: [{ command: "의뢰 나가기", intent: "의뢰 나가기" }],
    inventory: {
      items: [
        { id: "약초", kind: "회복약", consumable: true, hp: 15 },
        { id: "쌍검", kind: "무기", slot: "무기", attack: 1, twice: true },
      ],
      stock: [
        { owner: "player", item: "약초", count: 1 },
        { owner: "player", item: "쌍검", count: 1 },
      ],
    },
    combat: {
      tactics: true,
      critical: 0,
      controller: "민",
      player: { hp: 100, mp: 20, attack: 20, speed: 10, ...player },
      leveling: {},
      states: [
        { id: "빙결", act: "stop", turns: 2 },
        { id: "침묵", act: "silence", turns: 3 },
        { id: "출혈", hp: -10, turns: 2 },
      ],
      skills: [
        { id: "베기", mana: 5, power: 10, element: "불" },
        { id: "회오리", mana: 4, scope: "all" },
        { id: "응급 처치", mana: 3, scope: "self", effect: "heal", power: 30 },
        { id: "출혈 베기", mana: 2, states: [{ id: "출혈" }] },
        { id: "비기", level: 2, mana: 1, power: 99 },
        {
          id: "얼음 숨",
          users: ["민"],
          scope: "one",
          states: [{ id: "빙결" }],
        },
      ],
      foes: [
        {
          id: "늑대",
          hp: 200,
          attack: 10,
          speed: 10,
          action: "의뢰 나가기",
          xp: 100,
          ...foe,
        },
      ],
      ...combat,
    },
  },
});
const play = (p, said, seed = "s") => {
  const rows = ["의뢰 나가기", ...said].map((question) => ({ question }));
  const last = rows.pop();
  const d = direct(plot.parse(p), 0, rows, last.question, undefined, seed);
  return { ...d.world.challenge, status: d.action?.status, prompt: d.prompt };
};
const beats = (v, by) => v.beats.filter((b) => !by || b.by === by);

test("works that did not turn it on keep the plain rules", () => {
  const v = play(raw({}, { tactics: undefined, skills: undefined }), ["공격"]);
  assert.equal(v.beats, undefined);
  assert.equal(v.units[1].states, undefined);
  assert.deepEqual(v.log.sort(), ["늑대→민→10", "민→늑대→20"]);
});
test("speed decides how often a foe moves", () => {
  const moves = (speed) =>
    [1, 2].map(
      (n) => beats(play(raw({ speed }), Array(n).fill("방어")), "늑대").length,
    );
  assert.deepEqual(moves(10), [1, 1]);
  assert.deepEqual(moves(20), [2, 2]);
  assert.deepEqual(moves(5), [1, 0]);
});
test("a named foe is the one that is hit, in a command or in plain words", () => {
  const p = raw({ count: 3 });
  const hit = (said) =>
    beats(play(p, [said]), "민").find((b) => b.kind === "hit").to;
  assert.equal(hit("공격"), "늑대 A");
  assert.equal(hit("공격 → 늑대 C"), "늑대 C");
  assert.equal(hit("베기 → 늑대 B"), "늑대 B");
  const all = beats(play(p, ["회오리"]), "민").filter((b) => b.kind === "hit");
  assert.deepEqual(
    all.map((b) => b.to),
    ["늑대 A", "늑대 B", "늑대 C"],
  );
});
test("skills cost mana, wait for their level and can heal", () => {
  const start = play(raw(), []);
  const names = start.moves.map((m) => m.command);
  assert.ok(names.includes("베기") && !names.includes("비기"));
  assert.equal(start.moves.find((m) => m.command === "회오리").scope, "all");
  const v = play(raw({ weak: "불" }), ["베기"]);
  assert.equal(v.units[0].mp, 15);
  assert.ok(beats(v, "민")[0].weak);
  const healed = play(raw({ attack: 40 }), ["공격", "응급 처치"]);
  assert.ok(beats(healed, "민").some((b) => b.kind === "heal" && b.n > 0));
  const won = play(raw({ hp: 5 }), ["공격"]);
  assert.equal(won.result.result, "victory");
  assert.deepEqual(won.gains[0].learned, ["비기"]);
});
test("states last, stop a foe, bleed, and respect immunity", () => {
  const frozen = play(raw({ speed: 9 }), ["얼음 숨"]);
  assert.ok(beats(frozen, "늑대").every((b) => b.kind === "stuck"));
  const bled = play(raw({ speed: 9 }), ["출혈 베기"]);
  const tick = beats(bled, "늑대").find((b) => b.kind === "tick");
  assert.equal(tick.n, -20);
  assert.equal(bled.units[1].states[0].left, 1);
  assert.match(bled.prompt, /출혈/);
  const safe = play(raw({ speed: 9, immune: ["빙결"] }), ["얼음 숨"]);
  assert.ok(beats(safe, "늑대").some((b) => b.kind === "hit"));
});
test("foes follow their pattern", () => {
  const acts = [
    { do: "charge", from: 1, every: 2 },
    { do: "attack", from: 2, every: 2 },
  ];
  const one = play(raw({ acts }), ["방어"]);
  assert.ok(one.units[1].charged);
  const two = play(raw({ acts }), ["공격", "공격"]);
  assert.ok(beats(two, "늑대")[0].n >= 18, "gathered force lands double");
  const ran = play(raw({ acts: [{ do: "flee" }] }), ["방어"]);
  assert.equal(ran.result.result, "escape");
  assert.equal(ran.reward, undefined);
  const late = raw({ hp: 30, acts: [{ do: "burst", below: 50 }] });
  assert.equal(beats(play(late, ["방어"]), "늑대")[0].kind, "hit");
  const boom = play(late, ["공격"]);
  assert.ok(boom.beats.some((b) => b.kind === "burst"));
  assert.equal(boom.result.result, "victory");
});
test("a frozen reader loses the turn without being asked, and can be surprised", () => {
  const acts = [{ do: "skill", skill: "얼음 숨", once: true }];
  const v = play(raw({ acts, speed: 9 }), ["공격"]);
  assert.ok(beats(v, "민").some((b) => b.kind === "stuck"));
  assert.ok(v.active && !v.units[0].states.length);
  const ambush = play(raw({ surprise: 100 }), []);
  assert.equal(ambush.beats[0].kind, "surprise");
  assert.ok(ambush.units[0].hp < 100);
  const quiet = raw({
    acts: [{ do: "skill", skill: "저주" }],
    speed: 9,
  });
  quiet.world.combat.skills.push({
    id: "저주",
    users: ["민"],
    level: 9,
    effect: "none",
    states: [{ id: "침묵" }],
  });
  const { moves } = play(quiet, ["공격"]);
  assert.equal(moves.find((m) => m.command === "베기").off, "침묵");
  assert.equal(moves.find((m) => m.command === "공격").off, undefined);
});
test("running gets easier each time, two blades strike twice, and replays agree", () => {
  const p = raw({ escape: 1 });
  let v = play(p, ["방어"]);
  assert.equal(v.escape, 1);
  v = play(p, ["도주"]);
  if (v.active) assert.equal(v.escape, 11);
  const worn = plot.parse(p);
  const d = direct(
    worn,
    0,
    [{ question: "장착 · 쌍검" }, { question: "의뢰 나가기" }],
    "공격",
    undefined,
    "s",
  );
  const own = d.world.challenge.beats.filter((b) => b.by === "민");
  assert.equal(own.length, 2);
  assert.deepEqual(play(p, ["공격", "베기"]), play(p, ["공격", "베기"]));
});
test("broken skills, states and patterns are refused", () => {
  const bad = (foe, combat) => plot.safeParse(raw(foe, combat)).success;
  assert.ok(bad({}, {}));
  assert.ok(!bad({ acts: [{ do: "skill", skill: "없음" }] }, {}));
  assert.ok(!bad({ acts: [{ do: "attack", skill: "베기" }] }, {}));
  assert.ok(!bad({ immune: ["없음"] }, {}));
  assert.ok(!bad({}, { skills: [{ id: "공격" }] }));
  assert.ok(!bad({}, { skills: [{ id: "의뢰 나가기" }] }));
  assert.ok(!bad({}, { skills: [{ id: "가", states: [{ id: "없음" }] }] }));
  assert.ok(!bad({}, { states: [{ id: "기절" }], skills: [] }));
});
test("starting rank unlocks skills without multiplying starting stats", () => {
  const p = raw({}, { leveling: { startLevel: 75, cap: 80 } });
  const v = play(p, []);
  assert.ok(v.moves.some((m) => m.command === "비기"));
  assert.equal(v.units[0].hp, 100);
  assert.equal(
    plot.safeParse(raw({}, { leveling: { startLevel: 75, cap: 74 } })).success,
    false,
  );
});
test("level 75 stops accumulating XP at 76 and leaves allies at level 1", () => {
  const p = raw(
    { hp: 1, xp: 300 },
    {
      leveling: { startLevel: 75, cap: 76 },
      allies: [{ id: "별", hp: 25, attack: 1 }],
    },
  );
  p.world.actors.push({ id: "별", place: "부두" });
  const v = play(p, []);
  assert.deepEqual(
    v.fighters.map((f) => f.level),
    [75, 1],
  );
  const won = play(p, ["공격"]);
  assert.equal(won.fighters[0].level, 76);
  assert.equal(won.fighters[0].xp, 100);
  assert.equal(won.fighters[0].next, null);
});
