import test from "node:test";
import assert from "node:assert/strict";
import { estimate } from "../src/lib/cost.ts";

const config = JSON.stringify({
  demo: { input: 3, output: 15, read: 0.3, write: 3.75 },
});
const usage = {
  inputTokens: 2020,
  outputTokens: 2,
  inputTokenDetails: { cacheReadTokens: 2000, cacheWriteTokens: 10 },
};
test("cache tokens are not counted twice and rates are fixed per call", () => {
  const charge = estimate("demo", usage, config);
  assert.deepEqual(charge.tokens, {
    input: 10,
    output: 2,
    read: 2000,
    write: 10,
  });
  assert.equal(charge.cost, 697500);
  assert.equal(
    estimate("demo", { inputTokens: 1, outputTokens: 0 }, config).cost,
    3000,
  );
});
test("missing rates and inconsistent counters are not free calls", () => {
  assert.equal(estimate("unpriced", usage, config).cost, null);
  assert.equal(estimate("demo", usage, "bad JSON").cost, null);
  assert.equal(estimate("demo", {}, config).cost, null);
  assert.equal(
    estimate("demo", { ...usage, inputTokens: 4 }, config).cost,
    null,
  );
});

test("Opus 5.5 five minute cache write and hit in nano-USD", () => {
  const model = "claude-opus-5-5";
  const rates = JSON.stringify({
    [model]: { input: 4, output: 20, read: 0.2, write: 5 },
  });
  const charge = (inputTokenDetails) =>
    estimate(
      model,
      { inputTokens: 24000, outputTokens: 1024, inputTokenDetails },
      rates,
    ).cost;
  assert.equal(charge({ cacheWriteTokens: 20000 }), 136480000);
  assert.equal(charge({ cacheReadTokens: 20000 }), 40480000);
  assert.equal(charge({}), 116480000);
});
