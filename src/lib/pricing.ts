import { modes, type Tier } from "./plot";
import { z } from "zod";
import { models as claude } from "./models";
import { vertexIds, vertexPricing } from "./vertex";
import { cover, plan } from "./hierarchy";
import type { Step } from "./rooms";

export const models = z
  .enum([...claude.options, ...vertexIds])
  .refine((id) => claude.safeParse(id).success || !!vertexPricing(id));
export type Model = z.infer<typeof models>;
const rates = {
  "claude-haiku-5-5": { name: "Haiku 5.5", base: 10, step: 1 },
  "claude-sonnet-5-5": { name: "Sonnet 5.5", base: 85, step: 5 },
  "claude-opus-5-5": { name: "Opus 5.5", base: 160, step: 10 },
};
// In a plotted work a picked model costs the same as the mode that always uses it.
const same: Partial<Record<Model, Tier>> = {
  "claude-haiku-5-5": "light",
  "claude-sonnet-5-5": "cinematic",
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
  picked?: Model,
) {
  const end = cover(rows).at(-1)?.end ?? 0;
  const ungrouped = rows.length - end;
  const entry = (
    id: string,
    { name, base, step }: { name: string; base: number; step: number },
  ) => {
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
  };
  const prices = [...claude.options, ...vertexIds].flatMap((id) => {
    const config =
      id in rates ? rates[id as keyof typeof rates] : vertexPricing(id);
    if (!config) return [];
    const mode = tier && same[id];
    return entry(id, mode ? { ...config, ...modes[mode] } : config);
  });
  if (tier) prices.unshift(entry("auto", { name: "자동", ...modes[tier] }));
  const now = tier ? (picked ?? "auto") : model;
  const selected = prices.find((p) => p.id === now)!;
  return {
    ...(tier ? { tier } : {}),
    model: now,
    turnPrice: selected.price,
    prices,
    unsummarizedTurns: ungrouped,
    summaryPending: plan(rows)[0].some((b) => b.end >= end),
  };
}
export type Quote = ReturnType<typeof quote>;
