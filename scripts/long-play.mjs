// Deterministic sensitivity analysis. No provider calls or production credentials.
import { readFileSync } from "node:fs";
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
// Expected value assuming authored turns evenly distributed by cycle position.
// Every completed turn is judged and summarized. Each generated turn has 5% extra calls.
const { plan } = await import("../src/lib/hierarchy.ts");
console.log(
  "turns,input,interval,authored_pct,mode,price,cost,margin,margin_pct,total_cost,leaf,parent,root",
);
for (const turns of [100, 500, 1000])
  for (const n of [5, 10, 20]) {
    const rows = Array.from({ length: turns }, () => ({
      summary_every: n,
      levels: {},
    }));
    const [leaf, parent, root] = plan(rows).map((items) => items.length);
    const aux =
      h(3000, 120) +
      (leaf * h(500 + 1000 * n, 600) + (parent + root) * h(2000, 500)) / turns;
    for (const input of [12000, 8000])
      for (const mode of [
        "light",
        "standard",
        "standard-no-vertex",
        "cinematic",
      ]) {
        const tier = mode.split("-")[0];
        let price = 0,
          body = 0;
        for (let k = 0; k < n; k++) {
          price +=
            quote(rows.slice(0, k), undefined, true, n, tier).turnPrice / n;
          const i = input + 1000 * k;
          const haiku = cost("claude-haiku-5-5", i, 900, 0, i - 2000);
          const sonnet = cost("claude-sonnet-5-5", i, 900, 0, i - 2000);
          const flash = cost("gemini-3.8-flash", i, 900);
          body +=
            (tier === "light"
              ? haiku
              : tier === "cinematic"
                ? sonnet
                : 0.2 * sonnet + 0.8 * (mode === tier ? flash : haiku)) / n;
        }
        for (const pct of [0, 10, 20, 40, 60, 80, 90, 100]) {
          const avg = aux + body * 1.05 * (1 - pct / 100);
          const margin = price / 1.1 - price * 0.03 - avg;
          console.log(
            [
              turns,
              input,
              n,
              pct,
              mode,
              ...[price, avg, margin, (100 * margin) / price, turns * avg].map(
                (x) => x.toFixed(2),
              ),
              leaf,
              parent,
              root,
            ].join(","),
          );
        }
      }
  }
