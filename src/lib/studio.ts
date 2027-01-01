import { validMinds } from "./minds";
import { plot } from "./plot";
import { creative, prose, usage, lengthOf } from "./budget";
import { lorebook, entry } from "./character";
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
  description: prose.default(""),
});
const start = z.strictObject({ title: field(60).min(1), scene: field(3000) });
export const draft = z
  .strictObject({
    title: field(80).min(1),
    intro: field(400).default(""),
    genre: field(30).default(""),
    tags: z
      .array(field(30).min(1))
      .max(10)
      .default([])
      .transform((tags) => [...new Set(tags)]),
    plot: plot.optional(),
    ...creative,
    lorebook: lorebook.default([]),
    events: z
      .array(
        entry.extend({
          content: field(3000).min(1),
          keywords: z.array(field(50).min(1)).min(1).max(10),
        }),
      )
      .max(50)
      .default([])
      .refine((es) => new Set(es.map((e) => e.key)).size === es.length),
    cast: z.array(character).max(21).default([]),
    prologue: field(5000).default(""),
    starts: z.array(start).max(10).default([]),
  })
  .refine(
    (d) =>
      usage(d, d.cast[0]?.description ?? "").remaining >= 0 &&
      d.cast.slice(1).every((c) => lengthOf(c.description) <= 3000),
  );
export type Draft = z.infer<typeof draft>;
export function problems(d: Draft) {
  const errors: string[] = [];
  const names = new Set(d.cast.map((c) => c.name));
  if (
    d.plot &&
    (d.plot.starts.length !== d.starts.length ||
      (d.plot.minds &&
        !validMinds(
          d.plot.minds,
          new Set(d.plot.scenes.map((s) => s.id)),
          new Set(d.plot.world?.rules.map((r) => r.command)),
          new Set(d.plot.world?.beats?.map((b) => b.id)),
          names,
          d.plot.world?.calendar,
        )) ||
      d.plot.scenes.some(
        (s) =>
          !names.has(s.speaker) ||
          s.voices?.some((v) => !names.has(v.name)) ||
          s.next.some(
            ({ requiresMind: g }) =>
              g &&
              [
                g.knowledge?.who,
                g.knowledge?.source,
                g.bond?.from,
                g.bond?.to,
              ].some((n) => n && !names.has(n)),
          ) ||
          s.bonds.some((b) => !names.has(b.who)) ||
          s.memories.some((m) => !names.has(m.who)),
      ))
  )
    errors.push("plot");
  if (
    !d.world &&
    !d.cast[0]?.description &&
    !d.secretPrompt &&
    !d.style &&
    !d.examples?.length
  )
    errors.push("world");
  if (
    !d.cast.length ||
    d.cast.slice(1).some((c) => !c.description) ||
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
