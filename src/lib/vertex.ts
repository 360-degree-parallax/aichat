import { createVertex } from "@ai-sdk/google-vertex";
import { estimate } from "./cost";
import { z } from "zod";
export const vertexIds = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-4-argon",
  "gemini-4-neon",
  "gemini-4-hydrogen",
  "gemini-4-carbon",
] as const;
const price = z.strictObject({
  base: z.int().min(1).max(10000),
  step: z.int().min(0).max(1000),
});
export function vertexPricing(id: string) {
  if (
    !vertexIds.some((v) => v === id) ||
    !process.env.GOOGLE_VERTEX_PROJECT ||
    process.env.GOOGLE_VERTEX_API_KEY ||
    !["global", "us", "eu"].includes(
      process.env.GOOGLE_VERTEX_LOCATION || "global",
    )
  )
    return;
  try {
    const rates = estimate(id, { inputTokens: 0, outputTokens: 0 }).rates;
    if (!rates?.input || !rates.output || !rates.read) return;
    const config = price.parse(
      JSON.parse(process.env.VERTEX_PRICES || "{}")[id],
    );
    return {
      ...config,
      name: id
        .split("-")
        .map((s) => s[0].toUpperCase() + s.slice(1))
        .join(" "),
    };
  } catch {
    return;
  }
}
let provider: ReturnType<typeof createVertex> | undefined;
export function vertexModel(id: string) {
  if (!vertexPricing(id)) throw Error("Vertex model unavailable");
  provider ??= createVertex({
    project: process.env.GOOGLE_VERTEX_PROJECT,
    location: process.env.GOOGLE_VERTEX_LOCATION || "global",
  });
  return provider(id);
}
