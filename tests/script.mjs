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
const { blocks, bracket, lookOf, named, rewrite, spoken, stage, write } =
  await import("../src/lib/script.ts");
const { command, effect, motion } = await import("../src/lib/cue.ts");
const { upgrade, fresh } = await import("../src/lib/upgrade.ts");
const text = `[배경|골목]
차가 멈췄다.
[대사|재하|긴장] 먼저 내리지 마세요.
[독백|재하] 뒤를 보지 않는다.
[상황|정장]`;
test("a prologue survives being read and written again", () => {
  const own = blocks(text).map(write).join("\n");
  assert.equal(
    own,
    `{bg::골목}
차가 멈췄다.
재하_긴장::"먼저 내리지 마세요."
재하::'뒤를 보지 않는다.'
{media::정장}`,
  );
  // Both spellings hold the same scene.
  assert.deepEqual(blocks(own), blocks(text));
  assert.equal(spoken(own), text);
});
test("a pasted script is read line by line", () => {
  assert.deepEqual(
    blocks(
      '`{bg::17_마왕이_죽은_뒤}`\n\n{user}::"왜요?"\n{media::문} 문이 열렸다.\n이름 없는 병사::“도망쳐!”\n{user}은 시계를 봤다. 9:00::였다\n도윤_평상시_불쾌::"꺼져."',
    ).map((b) => [b.kind, b.speaker, b.mood ?? null, b.text]),
    [
      ["background", null, null, "17_마왕이_죽은_뒤"],
      ["player", "나", null, "왜요?"],
      ["media", null, null, "문"],
      ["narration", null, null, "문이 열렸다."],
      ["dialogue", "이름 없는 병사", null, "도망쳐!"],
      ["narration", null, null, "{user}은 시계를 봤다. 9:00::였다"],
      ["dialogue", "도윤", "평상시_불쾌", "꺼져."],
    ],
  );
  assert.equal(
    named('{user}::"{user}은 나야."', "민아"),
    '{user}::"민아는 나야."',
  );
});
test("a rename touches only the lines that use the name", () => {
  const before =
    '  재하_긴장::"가."\n재하는 웃었다.\n{media::문}\n`{bg::골목}`';
  assert.equal(
    rewrite(before, (b) =>
      b.speaker === "재하" ? { ...b, speaker: "도윤" } : b,
    ),
    '도윤_긴장::"가."\n재하는 웃었다.\n{media::문}\n`{bg::골목}`',
  );
  assert.equal(
    rewrite(before, (b) => (b.kind === "media" ? null : b)),
    '  재하_긴장::"가."\n재하는 웃었다.\n`{bg::골목}`',
  );
});
test("frames keep the portrait, and name the face of the mood apart", () => {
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
    frames.flatMap((f) => (f.face ? [f.face] : [])),
    ["tense"],
  );
  assert.deepEqual(
    frames.map((f) => [f.kind, f.portrait, f.background, f.media ?? null]),
    [
      ["narration", null, "alley", null],
      ["dialogue", "base", "alley", null],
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
test("commands belong to the next line, music follows the place and survives a cut", () => {
  const look = {
    expressions: [],
    scenes: [],
    places: [
      { name: "골목", assetId: "alley", music: "rain" },
      { name: "방", assetId: "room" },
    ],
    motions: { alley: { zoom: 1 } },
    sounds: [
      { name: "기본", assetId: "base", volume: 50 },
      { name: "빗소리", assetId: "rain", volume: 80 },
      { name: "문", assetId: "door", volume: 30 },
    ],
    music: "base",
  };
  const source = `시작
[배경|골목]
[효과음|문]
[효과음|천둥]
[효과음|없는 소리]
[연출|흔들기 5 6 0.5]
[연출|이동 10 -5 130 2 부드럽게]
[연출|모르는 것]
비가 온다.
[배경|방]
들어왔다.
[음악|없음]
조용하다.
[음악|기본]
[연출|암전 1.2]`;
  assert.equal(blocks(source).map(bracket).join("\n"), source);
  // Written anew, a sound is called like other media and still plays.
  assert.deepEqual(
    stage(blocks(blocks(source).map(write).join("\n")), look, null),
    stage(blocks(source), look, null),
  );
  const frames = stage(blocks(source), look, null);
  assert.deepEqual(
    frames.map((f) => [f.text, f.music && f.music.id]),
    [
      ["시작", "base"],
      ["비가 온다.", "rain"],
      ["들어왔다.", "rain"],
      ["조용하다.", null],
    ],
  );
  assert.deepEqual(
    frames[1].sounds.map((s) => s.id),
    ["door", "thunder"],
  );
  assert.deepEqual(
    frames[1].effects.map((e) => e.kind),
    ["shake", "move"],
  );
  assert.deepEqual(frames[1].effects[1].to, { x: 10, y: -5, zoom: 130 });
  assert.deepEqual(Object.keys(frames[1].motions), ["alley"]);
  assert.equal(frames[3].effects[0].kind, "dark");
});
test("commands survive being written again and stay within their limits", () => {
  for (const text of [
    "흔들기 5 6 0.5",
    "번쩍임 빨강 0.4",
    "암전 1.2",
    "세트 저주 발작 강하게",
    "이동 10 -5 130 2 천천히끝",
  ])
    assert.equal(command(effect(text)), text);
  assert.deepEqual(effect("흔들기 999 x -3"), {
    kind: "shake",
    power: 9,
    speed: 6,
    seconds: 0.1,
  });
  const spot = { x: 0, y: 0, zoom: 100 };
  const fine = {
    from: spot,
    to: spot,
    seconds: 1,
    ease: "linear",
    loop: false,
  };
  assert.ok(motion.safeParse(fine).success);
  assert.ok(
    !motion.safeParse({ ...fine, to: { ...spot, zoom: 9000 } }).success,
  );
});
test("a scene set is read by its name, and an unknown one is refused", () => {
  assert.deepEqual(effect("세트 폭발"), {
    kind: "set",
    name: "폭발",
    strength: "보통",
  });
  assert.equal(effect("세트 저주 발작").name, "저주 발작");
  for (const text of ["세트", "세트 없는것", "세트 constructor", "세트 강하게"])
    assert.equal(effect(text), null);
});
