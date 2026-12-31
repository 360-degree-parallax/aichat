import { z } from "zod";
export const field = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit)
    .refine((s) => !s.includes("\0"));
export const identity = z.strictObject({
  id: z.uuid(),
  version: z.int().positive(),
});
const character = z.strictObject({
  name: field(40).regex(/^[^\r\n|\[\]]+$/),
  description: field(600),
});
const start = z.strictObject({ title: field(60).min(1), scene: field(1000) });
export const draft = z.strictObject({
  title: field(80).min(1),
  intro: field(400).default(""),
  genre: field(30).default(""),
  tags: z
    .array(field(30).min(1))
    .max(10)
    .default([])
    .transform((tags) => [...new Set(tags)]),
  secretPrompt: field(1200).default(""),
  world: field(2000).default(""),
  cast: z.array(character).max(10).default([]),
  prologue: field(1500).default(""),
  starts: z.array(start).max(5).default([]),
});
export type Draft = z.infer<typeof draft>;
export function problems(d: Draft) {
  const errors: string[] = [];
  if (!d.world) errors.push("world");
  if (
    !d.cast.length ||
    d.cast.some((c) => !c.description) ||
    new Set(d.cast.map((c) => c.name.normalize("NFKC").toLowerCase())).size !==
      d.cast.length
  )
    errors.push("cast");
  if (
    !d.starts.length ||
    d.starts.some((s) => !s.scene) ||
    new Set(d.starts.map((s) => s.title)).size !== d.starts.length
  )
    errors.push("starts");
  return errors;
}
export const status = (status: number) => new Response(null, { status });
