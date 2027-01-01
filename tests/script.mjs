import test from "node:test";
import assert from "node:assert/strict";
import { blocks, lookOf, named, stage, write } from "../src/lib/script.ts";
import { upgrade, fresh } from "../src/lib/upgrade.ts";

const text = `[배경|골목]
차가 멈췄다.
[대사|재하|긴장] 먼저 내리지 마세요.
[독백|재하] 뒤를 보지 않는다.
[상황|정장]`;
test("a prologue survives being read and written again", () => {
  assert.equal(blocks(text).map(write).join("\n"), text);
});
test("frames take the picture of the mood and fall back to the portrait", () => {
  const d = {
    cast: [
      {
        name: "재하",
        visuals: {
          portrait: "base",
          expressions: [{ mood: "긴장", assetId: "tense" }],
        },
      },
    ],
    backgrounds: [{ name: "골목", assetId: "alley", keywords: [] }],
    media: { folders: [], items: [{ name: "정장", assetId: "suit" }] },
  };
  const frames = stage(blocks(text), lookOf(d), null);
  assert.deepEqual(
    frames.map((f) => [f.kind, f.portrait, f.background, f.media ?? null]),
    [
      ["narration", null, "alley", null],
      ["dialogue", "tense", "alley", null],
      ["monologue", "base", "alley", null],
      ["media", null, "alley", "suit"],
    ],
  );
});
test("the reader's name replaces {user} with the right particle", () => {
  assert.equal(named("{user}은 웃었다", "민아"), "민아는 웃었다");
  assert.equal(named("{user}은 웃었다", "당신"), "당신은 웃었다");
});
test("an old draft opens in the studio without losing text", () => {
  let n = 0;
  const old = {
    ...fresh("novel", "옛 작품"),
    cast: [{ name: "재하", description: "경호원", examples: [] }],
    starts: [{ title: "골목", scene: "밤", prologue: "안녕" }],
  };
  const d = upgrade(old, () => "id" + n++);
  assert.ok(d.cast[0].id);
  assert.ok(d.starts[0].id);
  assert.equal(d.cast[0].description, "경호원");
  assert.equal(d.starts[0].prologue, "안녕");
  assert.deepEqual(
    upgrade(d, () => "new"),
    d,
  );
});
