import { z } from "zod";

// USD per million tokens, with up to three decimals. Multiply by 1000
// once to get integer nano-USD per token.
const price = z.number().min(0).max(10000).multipleOf(0.001);
const rate = z.strictObject({
  input: price,
  output: price,
  read: price,
  write: price,
});
const tokens = z.int().min(0).max(10000000);
const usage = z.object({
  inputTokens: tokens,
  outputTokens: tokens,
  inputTokenDetails: z
    .object({
      cacheReadTokens: tokens.optional(),
      cacheWriteTokens: tokens.optional(),
      noCacheTokens: tokens.optional(),
    })
    .optional(),
});
export function estimate(
  model: string,
  raw: unknown,
  config = process.env.MODEL_RATES_USD,
) {
  const parsed = usage.safeParse(raw);
  const unknown = { rates: null, tokens: null, cost: null };
  if (!parsed.success) return unknown;
  const { inputTokens, outputTokens, inputTokenDetails: d } = parsed.data;
  const read = d?.cacheReadTokens ?? 0,
    write = d?.cacheWriteTokens ?? 0;
  const input = d?.noCacheTokens ?? inputTokens - read - write;
  if (input < 0 || input + read + write !== inputTokens) return unknown;
  const counts = { input, output: outputTokens, read, write };
  try {
    const defaults: Record<string, unknown> = {
      "gemini-3.8-flash": { input: 1.5, output: 7.5, read: 0.15, write: 0 },
      "gemini-4-argon": { input: 4, output: 20, read: 0.2, write: 0 },
      "gemini-3.1-pro-preview": { input: 2, output: 12, read: 0.2, write: 0 },
    };
    const rates = rate.parse(
      JSON.parse(config || "{}")[model] ??
        (config === process.env.MODEL_RATES_USD ? defaults[model] : undefined),
    );
    const cost = (Object.keys(counts) as (keyof typeof counts)[]).reduce(
      (sum, k) => sum + counts[k] * Math.round(rates[k] * 1000),
      0,
    );
    return { rates, tokens: counts, cost };
  } catch {
    return { ...unknown, tokens: counts };
  }
}
