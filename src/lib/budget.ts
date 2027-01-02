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
// Sample lines of the lead travel with every turn, like the description.
export const leadText = (c?: { description: string; examples?: string[] }) =>
  (c?.description ?? "") + (c?.examples ?? []).join("");
// The first of the cast is always a main character. The author may name any
// number of others.
export const mains = <T extends { main?: boolean }>(cast: T[]) =>
  cast.filter((c, i) => !i || c.main);
export const mainText = (
  cast: { main?: boolean; description: string; examples?: string[] }[],
) => mains(cast).map(leadText).join("");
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
