import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";
registerHooks({
  resolve(s, c, next) {
    return next(s.startsWith("./") && !/\.\w+$/.test(s) ? s + ".ts" : s, c);
  },
});
const { arrivals, split } = await import("../src/lib/scene.ts");
const { filling, habit, sway } = await import("../src/lib/cue.ts");
const { scenery } = await import("../src/lib/scenery.ts");
const { blocks, stage, write } = await import("../src/lib/script.ts");
const look = {
  cast: [
    {
      name: "윤",
      portrait: "윤기본",
      expressions: [{ mood: "불쾌", assetId: "윤불쾌" }],
    },
    { name: "진", portrait: "진기본", expressions: [] },
  ],
  places: [
    { name: "역", assetId: "역" },
    { name: "집", assetId: "집" },
  ],
  media: [{ name: "그림", assetId: "그림" }],
};
const show = (text, turn = -1) =>
  stage(blocks(text), look, null).map((f) => ({ ...f, turn }));
const seen = (frames) => split(frames).map((l) => l.cg ?? l.back);
test("a full picture stays until someone speaks, over the place behind it", () => {
  const list = split(
    show(
      '{bg::역}\n밤이다.\n{media::그림}\n불이 켜졌다.\n조용하다.\n윤_불쾌::"누구야."\n둘은 웃었다.\n{bg::집}\n집이다.\n진::"왔어."',
    ),
  );
  assert.deepEqual(
    list.map((l) => l.cg ?? l.back),
    ["역", "그림", "그림", "역", "역", "집", "집"],
  );
  assert.deepEqual(
    list.map((l) => l.back),
    ["역", "역", "역", "역", "역", "집", "집"],
  );
});
test("a picture written right before a line is seen with that line", () => {
  assert.deepEqual(
    seen(show('{bg::역}\n{media::그림}\n윤::"봐."\n윤::"봤지."')),
    ["그림", "역"],
  );
});
test("an answer goes on in the same place, without the last picture", () => {
  const frames = [
    ...show('{bg::역}\n윤::"가자."\n{media::그림}\n기차다.'),
    ...show('진::"늦었어."', 0),
  ];
  assert.deepEqual(seen(frames), ["역", "그림", "역"]);
});
test("pictures left alone never move alike twice, nor show their edge", () => {
  for (let n = 0; n < 16; n++) {
    const m = habit(n);
    assert.notDeepEqual(m, habit(n + 1));
    for (const s of [m.from, m.to, sway("a" + n).from, sway("a" + n).to])
      for (const by of [s.x, s.y])
        assert.ok(Math.abs(by) <= (s.zoom - 100) / 2, n + " " + by);
  }
});
test("the picture of a place is found by its own name first", () => {
  const look = {
    cast: [{ name: "윤", portrait: "윤기본", expressions: [] }],
    places: [
      { name: "01-여관", assetId: "여관" },
      { name: "04-1f 여관 로비", assetId: "로비" },
      { name: "15-폐요새", assetId: "요새" },
    ],
    scenes: [
      { keywords: ["여관"], assetId: "여관" },
      { keywords: ["의뢰 현장"], assetId: "요새" },
    ],
  };
  assert.equal(scenery(look, "1F 여관 로비").place, "로비");
  assert.equal(scenery(look, "의뢰 현장").place, "요새");
  assert.equal(scenery(look, "여관 뒷마당").place, "여관");
  assert.equal(scenery(look, "바다").place, undefined);
  assert.deepEqual(scenery(look, "바다", "쥐"), {
    foe: "쥐",
    people: { 윤: "윤기본" },
  });
});
test("without a stage each full picture comes once, where it first comes on", () => {
  const text =
    '{bg::역}\n밤이다.\n{media::그림}\n불이 켜졌다.\n조용하다.\n윤::"봐."\n{media::그림}\n윤::"또."';
  assert.deepEqual(arrivals(split(show(text))), [
    null,
    "그림",
    null,
    null,
    null,
  ]);
  // An answer that asks for it again gets it again.
  const later = show("{media::그림}\n다시 켜졌다.", 0);
  assert.equal(arrivals(split([...show(text), ...later])).at(-1), "그림");
});
test("the one who speaks stands in the place, with the face of that line", () => {
  const list = split(
    show(
      '{bg::역}\n밤이다.\n윤_불쾌::"누구야."\n바람이 분다.\n행인::"실례."\n윤::"그래."\n{media::그림}\n기차다.\n진::"나야."\n{bg::집}\n집이다.',
    ),
  );
  assert.deepEqual(
    list.map((l) => l.cg ?? (l.who ? l.who.id + (l.who.shade ? "~" : "") : "")),
    ["", "윤불쾌", "윤불쾌", "윤불쾌~", "윤기본", "그림", "진기본", ""],
  );
});
test("a person keeps their own movement while only the face changes", () => {
  const sway = {
    from: { x: 0, y: 0, zoom: 100 },
    to: { x: 5, y: 0, zoom: 110 },
  };
  const list = split(
    stage(
      blocks('윤::"가자."\n윤_불쾌::"싫어."\n진::"왜."'),
      { ...look, motions: { 윤기본: sway } },
      null,
    ).map((f) => ({ ...f, turn: 0 })),
  );
  assert.deepEqual(
    list.map((l) => [l.first, l.spot.x]),
    [
      [true, 5],
      [false, 5],
      [true, 0],
    ],
  );
});
test("a picture stays for the turns or the lines its author gave it", () => {
  const talk = '윤::"하나."\n진::"둘."\n윤::"셋."';
  const ids = (list) => list.map((l) => l.cg ?? "-").join("");
  const two = split([
    ...show("{bg::역}\n{media::그림|2턴}\n" + talk),
    ...show(talk, 0),
    ...show(talk, 1),
  ]);
  assert.equal(ids(two), "그림".repeat(6) + "---");
  // In a story it is set between the lines once, not again with every answer.
  assert.equal(arrivals(two).filter(Boolean).length, 1);
  assert.equal(
    ids(split(show("{bg::역}\n{media::그림|2줄}\n" + talk))),
    "그림그림-",
  );
  assert.equal(
    ids(
      split(show("{bg::역}\n{media::그림|3턴}\n" + talk + "\n{bg::집}\n집.")),
    ),
    "그림그림그림-",
  );
  assert.equal(write(blocks("{media::그림| 3 턴}")[0]), "{media::그림|3턴}");
  assert.deepEqual(blocks("[상황|그림|3턴]"), blocks("{media::그림|3턴}"));
});
test("naming the same place again brings the story back to it", () => {
  const list = split([
    ...show("{bg::역}\n하나.", 0),
    ...show("둘.", 1),
    ...show("{bg::역}\n셋.", 2),
  ]);
  assert.deepEqual(
    list.map((l) => l.named),
    [0, 0, 2],
  );
});
test("the song of a place comes with its picture", () => {
  const look = {
    places: [
      { name: "항구", assetId: "h", music: "s" },
      { name: "숲", assetId: "f" },
    ],
    sounds: [{ name: "파도", assetId: "s", volume: 40 }],
  };
  assert.deepEqual(scenery(look, "항구").music, { id: "s", volume: 40 });
  assert.equal(scenery(look, "숲").music, undefined);
  // How a place or a foe was placed comes along, and nothing else does.
  const at = scenery(look, "항구").place;
  const way = { zoom: 1 };
  assert.deepEqual(
    scenery({ ...look, motions: { [at]: way, other: way } }, "항구", "foe")
      .motions,
    { [at]: way },
  );
  assert.equal(scenery(look, "항구").motions, undefined);
});

test("a moved picture grows only as far as its edges would show", () => {
  const wide = [{ shape: 0.8, at: 12 }];
  assert.equal(filling({ x: 0, y: 0 }, 0.8, wide), 100);
  // Nothing to spare at the sides of a tall picture, plenty below.
  assert.equal(filling({ x: -18, y: 0 }, 0.5, wide), 136);
  assert.equal(filling({ x: 0, y: -30 }, 0.5, wide), 100);
  // A wide one has room at its sides.
  assert.equal(filling({ x: 18, y: 0 }, 1.6, wide), 100);
  assert.equal(filling({ x: 100, y: 100 }, 0.8, wide), 300);
});
