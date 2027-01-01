import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { author, review, compile } from "../scripts/author/engine.mjs";
const sample = (id) =>
  JSON.parse(
    readFileSync(
      new URL("../scripts/author/samples/" + id + ".json", import.meta.url),
    ),
  );
const { direct } = await import("../src/lib/plot.ts");
test("ten unedited designs pass studio, exploration and all 23 targeted replays", () => {
  let endings = 0;
  for (const id of "abcdefghij") {
    const b = sample(id);
    const r = review(b);
    assert.deepEqual(r.issues, []);
    assert.deepEqual(r.warnings, []);
    assert.equal(r.report.paths.length, 3);
    assert.equal(r.report.traps.length, 0);
    r.witnesses.forEach((path, i) => {
      assert.equal(path.at(-1), b.endings[i].choice);
      assert.equal(path.includes("도전"), b.endings[i].victory);
      assert.ok(path.includes(b.investigate));
      endings++;
    });
  }
  assert.equal(endings, 23);
});
test("surgical repair preserves siblings and input, ignores unsolicited extra keys", async () => {
  const b = sample("b");
  const raw = structuredClone(b);
  raw.cast[1].name = raw.cast[0].name;
  raw.endings[0].level = 7;
  raw.endings[0].victory = true;
  raw.arbitrary = "ignore";
  const paths = [];
  const r = await author(raw, async ({ path, blueprint }) => {
    paths.push(path);
    blueprint.world = "rewritten";
    return b.cast[1].name;
  });
  assert.deepEqual(paths, [["cast", 1, "name"]]);
  assert.deepEqual(r.blueprint, b);
  assert.equal(raw.endings[0].level, 7);
  assert.equal(r.changes.length, 4);
});
test("non-combat, maximum day and growth gates, no winner on premature choice", () => {
  const b = sample("e");
  b.day = 5;
  b.enemy = null;
  b.endings[1].victory = false;
  b.endings[1].level = 10;
  const r = review(b);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.work.plot.world.combat, undefined);
  assert.equal(r.witnesses[1].length, 15);
  const play = (qs, q) =>
    direct(
      r.work.plot,
      0,
      qs.map((question) => ({ question, relation: null })),
      q,
    );
  assert.equal(play([b.train], b.investigate).action.status, "blocked");
  assert.equal(
    play([b.train, "대기"], b.endings[0].choice).action.status,
    "blocked",
  );
  assert.ok(!play([], b.train).prompt.includes(b.reveal));
  assert.equal(
    r.work.plot.minds.rules[0].do.filter((x) => x.op === "bond").length,
    b.cast.length,
  );
});
test("reject unresolved errors, cap replacement attempts and protect prototype", async () => {
  const b = sample("a");
  b.train = "취침";
  assert.throws(() => compile(b));
  let count = 0;
  await assert.rejects(
    author(b, async () => {
      count++;
      return "취침";
    }),
  );
  assert.equal(count, 4);
  const r = await author(
    JSON.parse(
      JSON.stringify(sample("c")).replace("{", '{"__proto__":{"bad":true},'),
    ),
  );
  assert.equal({}.bad, undefined);
  assert.deepEqual(r.blueprint, sample("c"));
});
