import { modes, type Tier } from "./plot";
import { z } from "zod";
import { cover, plan } from "./hierarchy";
import type { Step } from "./rooms";

const claude = z.enum([
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
  "claude-opus-5-5",
]);
import { vertexIds, vertexPricing } from "./vertex";
export const models = z
  .enum([...claude.options, ...vertexIds])
  .refine((id) => claude.safeParse(id).success || !!vertexPricing(id));
export type Model = z.infer<typeof models>;
const rates = {
  "claude-haiku-5-5": { name: "Haiku 5.5", base: 10, step: 1 },
  "claude-sonnet-5-5": { name: "Sonnet 5.5", base: 85, step: 5 },
  "claude-opus-5-5": { name: "Opus 5.5", base: 160, step: 10 },
};
export function defaultModel(): Model {
  return (
    claude.safeParse(process.env.ANTHROPIC_MODEL).data ?? claude.options[0]
  );
}

// Only persisted summaries on the selected path remove turns from the price.
export function quote(
  rows: Step[],
  model: Model = defaultModel(),
  paid = process.env.CHAT_MODE === "claude",
  interval = rows.at(-1)?.summary_every ?? 10,
  tier?: Tier,
) {
  const end = cover(rows).at(-1)?.end ?? 0;
  const ungrouped = rows.length - end;
  if (tier) {
    const { base, step } = modes[tier];
    const cap = base + step * (interval - 1),
      listPrice = Math.min(cap, base + step * ungrouped);
    const price = paid ? listPrice : 0;
    return {
      tier,
      model: tier,
      turnPrice: price,
      prices: [{ id: tier, name: tier, base, step, cap, listPrice, price }],
      unsummarizedTurns: ungrouped,
      summaryPending: plan(rows)[0].some((b) => b.end >= end),
    };
  }
  const prices = [...claude.options, ...vertexIds].flatMap((id) => {
    const config =
      id in rates ? rates[id as keyof typeof rates] : vertexPricing(id);
    if (!config) return [];
    const { name, base, step } = config;
    const cap = base + step * (interval - 1);
    const listPrice = Math.min(cap, base + step * ungrouped);
    return {
      id,
      name,
      base,
      step,
      cap,
      listPrice,
      price: paid ? listPrice : 0,
    };
  });
  const selected = prices.find((p) => p.id === model)!;
  return {
    model,
    turnPrice: selected.price,
    prices,
    unsummarizedTurns: ungrouped,
    summaryPending: plan(rows)[0].some((b) => b.end >= end),
  };
}
export type Quote = ReturnType<typeof quote>;
