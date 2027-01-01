import { models, type Model } from "./models";
import { cover, plan } from "./hierarchy";
import type { Step } from "./rooms";

export { models, type Model };
const rates = {
  "claude-haiku-5-5": { name: "Haiku 5.5", base: 10, step: 1 },
  "claude-sonnet-5-5": { name: "Sonnet 5.5", base: 85, step: 5 },
  "claude-opus-5-5": { name: "Opus 5.5", base: 160, step: 10 },
};
export function defaultModel(): Model {
  return (
    models.safeParse(process.env.ANTHROPIC_MODEL).data ?? models.options[0]
  );
}

// Only persisted summaries on the selected path remove turns from the price.
export function quote(
  rows: Step[],
  model: Model = defaultModel(),
  paid = process.env.CHAT_MODE === "claude",
  interval = rows.at(-1)?.summary_every ?? 10,
) {
  const end = cover(rows).at(-1)?.end ?? 0;
  const ungrouped = rows.length - end;
  const prices = models.options.map((id) => {
    const { name, base, step } = rates[id];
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
