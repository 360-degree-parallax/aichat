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
