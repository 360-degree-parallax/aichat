import { z } from "zod";
export const baseLimit = 20000;
export const lengthOf = (s: string) => Array.from(s).length;
export const prose = z
  .string()
  .trim()
  .refine((s) => !s.includes("\0") && lengthOf(s) <= baseLimit);
export const creative = {
  world: prose.default(""),
  secretPrompt: prose.default(""),
  style: prose.default(""),
  examples: z.array(prose.min(1)).max(10).default([]),
};
type Base = {
  world: string;
  secretPrompt: string;
  style: string;
  examples: string[];
};
export function usage(base: Base, lead: string) {
  const used = [
    base.world ?? "",
    base.secretPrompt ?? "",
    base.style ?? "",
    ...(base.examples ?? []),
    lead,
  ].reduce((n, s) => n + lengthOf(s), 0);
  return { used, limit: baseLimit, remaining: baseLimit - used };
}
