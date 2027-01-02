import type { Tier } from "./plot";
import { models, catalog, type Model } from "./models";
import { cover, plan } from "./hierarchy";
import type { Step } from "./rooms";
export { models, type Model };
export const first: Model = "veil";
export function quote(
  rows: Step[],
  model: Model = first,
  paid = process.env.CHAT_MODE === "claude",
  _interval = 10,
  tier?: Tier,
) {
  const end = cover(rows).at(-1)?.end ?? 0;
  const prices = models.options.map((id) => {
    const { name, price } = catalog[id];
    return {
      id,
      name,
      base: price,
      step: 0,
      cap: price,
      listPrice: price,
      price: paid ? price : 0,
    };
  });
  return {
    ...(tier ? { tier } : {}),
    model,
    turnPrice: paid ? catalog[model].price : 0,
    prices,
    unsummarizedTurns: rows.length - end,
    summaryPending: plan(rows)[0].some((b) => b.end >= end),
  };
}
export type Quote = ReturnType<typeof quote>;
