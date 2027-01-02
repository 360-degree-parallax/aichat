import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";
registerHooks({
  resolve(s, c, next) {
    return next(s.startsWith("./") && !/\.\w+$/.test(s) ? s + ".ts" : s, c);
  },
});
const { arrivals, split } = await import("../src/lib/scene.ts");
const { habit, sway } = await import("../src/lib/cue.ts");
const { scenery } = await import("../src/lib/scenery.ts");
const { blocks, stage } = await import("../src/lib/script.ts");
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
