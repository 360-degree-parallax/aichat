import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";
registerHooks({
  resolve(s, c, next) {
    return next(s.startsWith("./") && !/\.\w+$/.test(s) ? s + ".ts" : s, c);
  },
});
const { arrivals, split } = await import("../src/lib/scene.ts");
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
const seen = (frames) =>
  split(frames).map(({ scene: s }) =>
    [
      s.cg ?? s.back,
      ...(s.cg
        ? []
        : s.cast.map(
            (p) => p.id + (s.speaking && p.name === s.lead ? "!" : ""),
          )),
    ].join(" "),
  );
test("a full picture stays until someone speaks, and speakers stay in the place", () => {
  assert.deepEqual(
    seen(
      show(
        '{bg::역}\n밤이다.\n{media::그림}\n불이 켜졌다.\n조용하다.\n윤_불쾌::"누구야."\n진::"나야."\n윤::"그래."\n둘은 웃었다.\n{bg::집}\n집이다.\n진::"왔어."',
      ),
    ),
    [
      "역",
      "그림",
      "그림",
      "역 윤불쾌!",
      "역 윤불쾌 진기본!",
      "역 윤기본! 진기본",
      "역 윤기본 진기본",
      "집",
      "집 진기본!",
    ],
  );
});
test("a picture written right before a line is seen with that line", () => {
  assert.deepEqual(
    seen(show('{bg::역}\n{media::그림}\n윤::"봐."\n윤::"봤지."')),
    ["그림", "역 윤기본!"],
  );
});
test("an answer goes on in the same place with the same people", () => {
  const frames = [
    ...show('{bg::역}\n윤::"가자."\n{media::그림}\n기차다.'),
    ...show('진::"늦었어."', 0),
  ];
  assert.deepEqual(seen(frames), ["역 윤기본!", "그림", "역 윤기본 진기본!"]);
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
