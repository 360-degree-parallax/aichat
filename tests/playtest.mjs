import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { playtest } from "../scripts/playtest.mjs";
const example = JSON.parse(
  readFileSync(new URL("../scripts/playtest-example.json", import.meta.url)),
);
const scene = (id, extra = {}) => ({
  id,
  speaker: "진",
  chapter: "1",
  goal: "만남",
  ...extra,
});
const base = {
  starts: ["a"],
  bible: "만남",
  scenes: [
    scene("a", { next: [{ to: "a" }, { to: "b", keywords: ["출발"] }] }),
    scene("b", { ending: true }),
  ],
};
const run = { runs: 1 };
test("structural trap, shadowed ending, repeated-state warning and 1000-turn limit", () => {
  const r = playtest(base, { ...run, turns: 1000 });
  assert.deepEqual(r.traps, ["a"]);
  assert.equal(r.scenes[1].status, "unreachable");
  assert.equal(r.paths[0].turns, 1000);
  assert.equal(r.paths[0].stall.reason, "repeated-state");
  assert.throws(() => playtest(base, { turns: 99 }));
  assert.throws(() => playtest(base, { turns: 1001 }));
});
test("missing clues, immutable flags and dependent beats vs unobserved late ending", () => {
  const p = structuredClone(example);
  delete p.romance;
  p.world.variables = [{ id: "열쇠", initial: false }];
  p.world.beats[0].when = [{ id: "열쇠", equals: true }];
  p.world.beats.push({ ...p.world.beats[1], id: "비밀", requires: ["별"] });
  p.world.beats[1].day = 500;
  p.scenes[0].next = [{ to: "b", requires: ["단서"] }];
  p.scenes.push(scene("b", { ending: true }));
  const r = playtest(p, run);
  assert.deepEqual(
    r.beats.map((b) => b.status),
    ["unreachable", "unobserved", "unreachable"],
  );
  assert.equal(r.scenes[1].status, "unreachable");
  assert.deepEqual(r.traps, []);
});
test("targeted runs replay deterministic romance thresholds and early ending", () => {
  const r = playtest(example, { ...run, trace: true });
  assert.deepEqual(r, playtest(example, { ...run, trace: true }));
  assert.equal(r.paths.length, 3);
  assert.ok(
    r.paths.every(
      (x) =>
        x.ending === "졸업식" && x.turns === x.trace.length && x.turns < 100,
    ),
  );
  assert.ok(r.routes[0].median >= 10 && r.routes[1].median >= 20);
  assert.ok(r.medianGapTurns > 0);
  assert.equal(
    playtest({ ...example, quality: { maxStep: 0 } }, run).routes[0].success,
    0,
  );
});
test("5/10/20 cadence resets, tier routing, hierarchical summaries, taxes and absent rates", (t) => {
  const prev = process.env.MODEL_RATES_USD;
  t.after(() => {
    if (prev === undefined) delete process.env.MODEL_RATES_USD;
    else process.env.MODEL_RATES_USD = prev;
  });
  delete process.env.MODEL_RATES_USD;
  const p = {
    ...base,
    scenes: [
      scene("a", { next: [{ to: "b", after: 9 }] }),
      scene("b", { ending: true, important: true }),
    ],
  };
  assert.equal(playtest(p, run).economicsKRW[0].margin, null);
  const rate = { input: 1, output: 1, write: 1, read: 1 };
  process.env.MODEL_RATES_USD = JSON.stringify({
    "claude-haiku-5-5": rate,
    "claude-sonnet-5-5": rate,
    [process.env.ANTHROPIC_RELATION_MODEL || "claude-haiku-5-5"]: rate,
    [process.env.ANTHROPIC_SUMMARY_MODEL || "claude-haiku-5-5"]: rate,
  });
  const r = playtest(p, { ...run, fx: 1000 }).economicsKRW;
  assert.equal(r.length, 9);
  assert.deepEqual(
    r.slice(0, 3).map((x) => x.gross),
    [220, 245, 245],
  );
  assert.equal(r[3].calls["claude-sonnet-5-5"], 1);
  const x = r[0];
  assert.equal(x.cost, (x.inputTokens + x.outputTokens) / 1000);
  assert.equal(x.margin, Math.round((220 / 1.1 - 6.6 - x.cost) * 100) / 100);
  const long = playtest(base, run).economicsKRW[0];
  assert.equal(
    Object.values(long.calls).reduce((a, b) => a + b),
    200 + 20 + 6 + 2,
  );
});
