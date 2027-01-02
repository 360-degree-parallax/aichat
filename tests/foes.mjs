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
const raw = (extra = {}, combat = {}, items) => ({
  starts: ["항구"],
  bible: "항구 도시",
  scenes: [{ id: "항구", chapter: "아침", goal: "자유 활동", speaker: "민" }],
  world: {
    places: ["부두", "하수로"],
    start: "부두",
    actors: [{ id: "민", place: "부두" }],
    autonomy: [],
    rules: [
      {
        command: "의뢰 나가기",
        intent: "의뢰 나가기",
        moves: [
          { who: "player", to: "하수로" },
          { who: "민", to: "하수로" },
        ],
      },
    ],
    inventory: {
      items: items ?? [
        { id: "약초", kind: "회복약", consumable: true, hp: 15 },
        { id: "화염병", kind: "공격 도구", consumable: true, power: 30 },
        { id: "철검", kind: "무기", slot: "무기", attack: 20 },
        { id: "단련의 씨앗", kind: "성장약", consumable: true, attack: 5 },
        { id: "송곳니", kind: "중요한 물건", unique: true },
        { id: "꽃", kind: "선물" },
      ],
      stock: [
        { owner: "player", item: "약초", count: 2 },
        { owner: "player", item: "화염병", count: 1 },
        { owner: "player", item: "철검", count: 1 },
        { owner: "player", item: "단련의 씨앗", count: 1 },
        { owner: "민", item: "꽃", count: 1 },
      ],
      wallets: [{ owner: "player", balance: 50 }],
      prices: [{ actor: "민", item: "꽃", buy: 30, sell: 10 }],
      tastes: [{ actor: "민", item: "꽃", affinity: 8 }],
    },
    combat: {
      controller: "민",
      player: { hp: 40, attack: 10 },
      leveling: {},
      foes: [
        {
          id: "하수로 쥐",
          about: "꼬리가 셋인 쥐",
          hp: 20,
          attack: 8,
          places: ["하수로"],
          action: "의뢰 나가기",
          once: true,
          gold: 7,
          xp: 30,
          drops: [
            { item: "송곳니" },
            { item: "약초", count: 2, chance: 100 },
            { item: "꽃", chance: 0 },
          ],
        },
      ],
      ...combat,
    },
    ...extra,
  },
});
const run = (p, asked, text = "", proposal, drafts = []) =>
  direct(
    p,
    0,
    asked.map((question, i) => ({
      question,
      relation: null,
      proposal: drafts[i],
    })),
    text,
    undefined,
    "분기",
    null,
    undefined,
    65,
    proposal,
  );
const bag = (s, id) =>
  s.world.inventory.items.find((x) => x.item === id)?.count ?? 0;

test("an action brings its foe out once and the win pays what was written", () => {
  const p = plot.parse(raw());
  const met = run(p, ["의뢰 나가기"]);
  assert.equal(met.world.challenge.units[1].id, "하수로 쥐");
  assert.equal(met.world.challenge.units[1].hpMax, 20);
  assert(met.prompt.includes("꼬리가 셋인 쥐"));
  assert.deepEqual(
    met.world.challenge.moves.map((m) => m.command),
    ["공격", "방어", "도주", "항복", "사용 · 약초", "사용 · 화염병"],
  );
  const won = run(p, ["의뢰 나가기", "공격", "공격"]);
  assert.deepEqual(won.world.challenge.reward, {
    xp: 30,
    loot: [
      { item: "송곳니", count: 1 },
      { item: "약초", count: 2 },
    ],
    gold: 7,
  });
  assert.equal(won.world.inventory.balance, 57);
  assert.equal(bag(won, "약초"), 4);
  assert(
    !run(p, ["의뢰 나가기", "공격", "공격", "의뢰 나가기"]).world.challenge
      .active,
  );
  assert.deepEqual(run(p, ["의뢰 나가기", "공격", "공격"]).world, won.world);
});
test("items heal, burn, strengthen and are used up", () => {
  const p = plot.parse(raw());
  const hurt = run(p, ["의뢰 나가기", "방어"]);
  const hp = hurt.world.challenge.units[0].hp;
  const healed = run(p, ["의뢰 나가기", "방어", "사용 · 약초"]);
  assert(hp < 40);
  assert(healed.world.challenge.log[0].startsWith("약초→민→회복"));
  assert.equal(bag(healed, "약초"), 1);
  const burnt = run(p, ["의뢰 나가기", "사용 · 화염병"]);
  assert.equal(burnt.world.challenge.result.result, "victory");
  assert.equal(bag(burnt, "화염병"), 0);
  // Worn by the reader, used by whoever fights.
  const armed = run(p, ["장착 · 철검", "의뢰 나가기", "공격"]);
  assert.equal(armed.world.challenge.result.result, "victory");
  const strong = run(p, ["사용 · 단련의 씨앗", "의뢰 나가기", "공격"]);
  assert.equal(strong.world.challenge.units[1].hp, 5);
  assert.equal(
    run(p, ["사용 · 약초"]).world.inventory.items[0].count,
    2,
    "a remedy waits for a fight",
  );
});
test("buying and giving follow the seller, the price and the taste", () => {
  const p = plot.parse(raw());
  const bought = run(p, ["구매 · 꽃 · 민"]);
  assert.equal(bought.world.inventory.balance, 20);
  assert.equal(bag(bought, "꽃"), 1);
  const given = run(p, ["구매 · 꽃 · 민", "선물 · 꽃 · 민"]);
  assert.deepEqual(given.world.inventory.gifts, [{ actor: "민", affinity: 8 }]);
  assert.equal(run(p, [], "구매 · 꽃 · 민").action.status, "applied");
  assert.equal(run(p, [], "판매 · 꽃 · 민").action.status, "blocked");
});
test("the bag lists what can be done here, and keeps tastes to itself", () => {
  const p = plot.parse(raw());
  const fresh = run(p, []).world.inventory;
  const find = (v, op, item) =>
    v.deals.find((d) => d.op === op && d.item === item);
  assert.deepEqual(find(fresh, "buy", "꽃"), {
    command: "구매 · 꽃 · 민",
    op: "buy",
    item: "꽃",
    actor: "민",
    free: true,
    able: true,
  });
  // Nothing to sell or give yet, and a worn thing is only taken off.
  assert.equal(find(fresh, "sell", "꽃"), undefined);
  assert.equal(find(fresh, "gift", "꽃"), undefined);
  assert.ok(find(fresh, "equip", "철검"));
  const armed = run(p, ["장착 · 철검"]).world.inventory;
  assert.equal(find(armed, "equip", "철검"), undefined);
  assert.ok(find(armed, "unequip", "철검").free);
  // The price is known before the present, the reaction only after it.
  const held = run(p, ["구매 · 꽃 · 민"]).world.inventory;
  assert.equal(find(held, "buy", "꽃").able, false);
  assert.equal(find(held, "gift", "꽃").command, "민에게 꽃 선물하기");
  assert.deepEqual(held.goods.find((g) => g.id === "꽃").given, []);
  const given = run(p, ["구매 · 꽃 · 민", "민에게 꽃 선물하기"]);
  assert.deepEqual(
    given.world.inventory.goods.find((g) => g.id === "꽃").given,
    [{ actor: "민", affinity: 8 }],
  );
  const fighting = run(p, ["의뢰 나가기"]).world.inventory;
  assert.equal(fighting.deals, undefined);
});
test("anyone can be given a present, and indifference is not told before", () => {
  const plain = raw();
  plain.world.inventory.tastes = [];
  const p = plot.parse(plain);
  const held = run(p, ["구매 · 꽃 · 민"]).world.inventory;
  assert.ok(held.deals.some((d) => d.op === "gift" && d.actor === "민"));
  const given = run(p, ["구매 · 꽃 · 민", "민에게 꽃 선물하기"]).world
    .inventory;
  assert.deepEqual(given.goods.find((g) => g.id === "꽃").given, [
    { actor: "민", affinity: 0 },
  ]);
});
test("the story model picks from the list and the list decides the numbers", () => {
  const foe = { id: "가로등 도깨비", hp: 99, attack: 3, places: ["부두"] };
  const p = (only) =>
    plot.parse(
      raw(
        { autonomy: [{ feature: "전투", mode: "AI 자율", chance: 100 }] },
        { foes: [foe], foesOnly: only },
      ),
    );
  const ask = (enemy) => ({
    feature: "전투",
    kind: "요청",
    title: "골목의 그림자",
    enemy,
    evidence: "공격한다",
  });
  const s = run(p(true), [], "공격한다", ask(foe.id));
  assert.equal(s.world.challenge.units[1].hp, 99);
  assert.deepEqual(run(p(true), [], "걷는다").eventRequest.options[0].enemies, [
    [foe.id, undefined],
  ]);
  assert(!run(p(true), [], "공격한다", ask("쥐")).world.challenge.active);
  assert(run(p(false), [], "공격한다", ask("쥐")).world.challenge.active);
});
test("several of a kind stand apart and broken lists are refused", () => {
  const two = plot.parse(
    raw(
      {},
      {
        foes: [{ id: "쥐", hp: 1, attack: 1, count: 2, action: "의뢰 나가기" }],
      },
    ),
  );
  assert.deepEqual(
    run(two, ["의뢰 나가기"]).world.challenge.units.map((u) => u.id),
    ["민", "쥐 A", "쥐 B"],
  );
  const foe = { id: "쥐", hp: 1, attack: 1 };
  for (const bad of [
    { ...foe, id: "민" },
    { ...foe, places: ["없는 곳"] },
    { ...foe, action: "없는 행동" },
    { ...foe, drops: [{ item: "없는 물건" }] },
    { ...foe, fromDay: 5, toDay: 2 },
  ])
    assert(!plot.safeParse(raw({}, { foes: [bad] })).success);
  assert(!plot.safeParse(raw({}, {}, [{ id: "칼", kind: "무기" }])).success);
});
test("an item without a kind adds no commands", () => {
  const p = plot.parse(
    raw(
      {
        inventory: {
          items: [{ id: "칼", slot: "손" }],
          stock: [{ owner: "player", item: "칼" }],
        },
      },
      { foes: [] },
    ),
  );
  assert.equal(run(p, [], "장착 · 칼").action, undefined);
});

test("renaming and removing an item reaches everything that names it", async () => {
  const { renameItem, dropItem, setKind, outlook } =
    await import("../src/lib/gameEdit.ts");
  const p = plot.parse(raw());
  const w = renameItem(p.world, "약초", "붉은 약초");
  assert.equal(w.combat.foes[0].drops[1].item, "붉은 약초");
  assert.equal(w.inventory.stock[0].item, "붉은 약초");
  assert(plot.safeParse({ ...p, world: w }).success);
  dropItem(w, "붉은 약초");
  dropItem(w, "꽃");
  assert(!JSON.stringify(w).includes("약초"));
  assert(plot.safeParse({ ...p, world: w }).success);
  const sword = { id: "칼", kind: "회복약", hp: 5, consumable: true };
  setKind(sword, "무기");
  assert.deepEqual(sword, {
    id: "칼",
    kind: "무기",
    slot: "무기",
    consumable: false,
  });
  assert.deepEqual(
    outlook(
      { hp: 40, attack: 10, defense: 0 },
      { hp: 20, attack: 5, defense: 0, count: 2 },
    ),
    { turns: 4, hurt: 30, level: "아슬아슬함" },
  );
});
test("finishing an errand can hand over a made item", () => {
  const p = plot.parse(
    raw({
      autonomy: [
        {
          feature: "퀘스트",
          mode: "유저 주도",
          rewardItem: "송곳니",
        },
      ],
    }),
  );
  const ask = (kind, evidence) => ({
    feature: "퀘스트",
    kind,
    title: "잃어버린 열쇠",
    enemy: "",
    evidence,
  });
  const s = run(p, ["열쇠를 찾는다", "열쇠를 건넨다"], "", undefined, [
    ask("요청", "열쇠를 찾는다"),
    ask("해결", "열쇠를 건넨다"),
  ]);
  assert.equal(bag(s, "송곳니"), 1);
});

test("the screen gets moves, chances and weak hits, not the writer's notes", () => {
  const p = plot.parse(raw());
  p.world.combat.foes[0].weak = "불";
  p.world.inventory.items[1].element = "불";
  const met = run(p, ["의뢰 나가기"]);
  const { challenge } = met.world;
  assert.equal(challenge.escape, 70);
  assert.deepEqual(
    challenge.moves.map((m) => m.kind),
    ["attack", "guard", "flee", "surrender", "use", "use"],
  );
  assert.equal(challenge.moves[4].note, "체력 +15");
  assert.equal(challenge.moves[4].left, 2);
  assert.equal(challenge.moves[5].note, "불 피해 30");
  assert(!JSON.stringify(met.world).includes("꼬리가 셋인 쥐"));
  const burnt = run(p, ["의뢰 나가기", "사용 · 화염병"]);
  assert(burnt.world.challenge.log[0].endsWith("→약점"));
});

test("money kept as a stat of the same name is one purse", () => {
  const p = plot.parse(raw());
  const slots = [
    { id: "g", name: "골드", type: "number", who: null, min: 0, max: 1000 },
  ];
  const go = (rows, text, initial = { g: 500 }) =>
    direct(p, 0, rows, text, undefined, "x", null, { slots, initial });
  const still = go([], "안녕");
  assert.equal(still.world.inventory.balance, 500);
  assert.equal(still.coin, undefined);
  // What the judge wrote down last turn is what can be spent now.
  const row = (question, g) => ({
    question,
    relation: null,
    ...(g === undefined ? {} : { stats: { g } }),
  });
  const met = [row("의뢰 나가기", 620)];
  assert.equal(go(met, "안녕").world.inventory.balance, 620);
  const won = go(met, "사용 · 화염병");
  assert.equal(won.world.challenge.result.result, "victory");
  assert.deepEqual(won.coin, { stat: "g", delta: 7 });
  assert.equal(won.world.inventory.balance, 627);
  // Replaying the same turn with its saved stat does not pay twice.
  assert.equal(
    go([...met, row("사용 · 화염병", 627)], "안녕").world.inventory.balance,
    627,
  );
  // The studio's test talk saves no stats, so the purse just carries on.
  assert.equal(
    go([row("의뢰 나가기"), row("사용 · 화염병")], "안녕").world.inventory
      .balance,
    507,
  );
  // Another name stays apart.
  slots[0].name = "용돈";
  assert.equal(go([], "안녕").world.inventory.balance, 50);
});
