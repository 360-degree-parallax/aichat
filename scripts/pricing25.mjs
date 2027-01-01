// Deterministic sensitivity analysis. No provider calls or production credentials.
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
registerHooks({
  resolve(s, c, next) {
    return next(
      s.startsWith("./") &&
        c.parentURL?.includes("/src/lib/") &&
        !s.endsWith(".ts")
        ? s + ".ts"
        : s,
      c,
    );
  },
});
Object.assign(process.env, parseEnv(readFileSync(".env.example", "utf8")), {
  GOOGLE_VERTEX_PROJECT: "fixture",
});
delete process.env.GOOGLE_VERTEX_API_KEY;
const { quote } = await import("../src/lib/pricing.ts");
const { estimate } = await import("../src/lib/cost.ts");
const fx = Number(process.env.AI_USD_KRW);
const prices = quote([], undefined, true).prices;
assert.equal(prices.length, 11);
const refs = {
  "claude-opus-5-5": 180,
  "gemini-4-argon": 72,
  "gemini-3.8-flash": 60,
  "gemini-3.5-flash": 60,
};
const cost = (id, i, o, read = 0, write = 0) => {
  const n = estimate(id, {
    inputTokens: i,
    outputTokens: o,
    inputTokenDetails: { cacheReadTokens: read, cacheWriteTokens: write },
  }).cost;
  assert.ok(n > 0);
  return (n * fx) / 1e9;
};
const h = (i, o) => cost("claude-haiku-5-5", i, o);
const net = 1 / 1.1 - 0.03;
const f = (n) => n.toFixed(1);
const line = (...cols) => "| " + cols.join(" | ") + " |\n";
let doc = readFileSync("scripts/pricing25-header.md", "utf8");
for (const n of [10, 5, 20]) {
  const aux = h(3000, 120) + (h(500 + n * 1000, 600) + 0.5 * h(2000, 500)) / n;
  doc +=
    "\n## " + n + "턴 요약 · 판정과 요약 평균 " + aux.toFixed(3) + "원/턴\n\n";
  doc +=
    line(
      "모델",
      "기본 + 증가",
      "첫 → 끝 원가",
      "평균 원가",
      "평균 판매",
      "끝 판매",
      "평균 마진",
      "마진율",
      "평균 손익분기",
      "시장가 판매 시 마진",
      "캐시 활용 시 원가",
      "장문 마진",
    ) + line(...Array(12).fill("---"));
  for (const { id, name, base, step } of prices) {
    const series = Array.from({ length: n }, (_, k) => {
      const price = quote(
        Array.from({ length: k }, () => ({ levels: {}, summary_every: n })),
        id,
        true,
        n,
      ).turnPrice;
      assert.equal(price, base + step * k);
      const input = 12000 + 1000 * k,
        claude = id.startsWith("claude");
      const cold = cost(id, input, 900, 0, claude ? input - 2000 : 0) + aux;
      const warm =
        (claude
          ? k === 0
            ? cold - aux
            : cost(id, input, 900, input - 3000, 1000)
          : cost(id, input, 900, k ? 10000 : 0)) + aux;
      const long =
        cost(id, input + 8000, 1024, 0, claude ? input + 6000 : 0) + aux;
      return { price, cold, warm, long };
    });
    const avg = (key) => series.reduce((a, v) => a + v[key], 0) / n;
    const p = avg("price"),
      c = avg("cold"),
      m = p * net - c;
    const market = (refs[id] * 36000) / 31500;
    doc += line(
      name,
      base + " + " + step,
      f(series[0].cold) + " → " + f(series.at(-1).cold),
      f(c),
      f(p),
      series.at(-1).price,
      f(m),
      f((100 * m) / p) + "%",
      Math.ceil(c / net),
      market ? f(market * net - c) : "—",
      f(avg("warm")),
      f(p * net - avg("long")),
    );
  }
}
if (process.argv.includes("--check"))
  assert.equal(doc, readFileSync("PRICING.md", "utf8"));
else writeFileSync("PRICING.md", doc);
