import test from "node:test";
import assert from "node:assert/strict";
import { rewardTurns, requestAdChat } from "../src/lib/adChat.ts";

test("reward respects margin, remaining funds and daily limits", () => {
  const quote = (e, funds = 3000, ads = 0, turns = 0) =>
    rewardTurns(e, 1400, funds, ads, turns);
  assert.equal(quote(1), 2);
  assert.equal(quote(8), 5);
  assert.equal(quote(8, 599), 1);
  assert.equal(quote(8, 299), 0);
  assert.equal(quote(8, 3000, 10), 0);
  assert.equal(quote(8, 3000, 9, 52), 1);
  for (const e of [NaN, Infinity, -1, 0.3]) assert.equal(quote(e), 0);
});

test("rejects oversized prompts before calling provider and never retries", async t => {
  const old = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test";
  t.after(() => {
    if (old === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = old;
  });
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  const send = n => requestAdChat([{ role: "user", content: "안녕" }], () => n);
  await assert.rejects(send(801), /budget/);
  assert.equal(mock.mock.callCount(), 0);
  await assert.rejects(send(800), /provider/);
  assert.equal(mock.mock.callCount(), 1);
  const body = JSON.parse(mock.mock.calls[0].arguments[1].body);
  assert.equal(body.max_tokens, 150);
  assert.equal(body.provider.allow_fallbacks, false);
  assert.equal(body.provider.max_price.prompt, 0.09);
});
