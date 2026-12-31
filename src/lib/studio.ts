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
const asset = z.uuid().toLowerCase();
const word = (limit: number) => field(limit).min(1);
export const ageRatings = ["전체", "12세", "15세", "19세"] as const;
// Everything a reader card shows is optional, so older drafts stay valid.
const character = z.strictObject({
  name: field(40).regex(/^[^\r\n|\[\]]+$/),
  description: field(600),
  age: z.int().min(1).max(999).optional(),
  job: field(30).optional(),
  line: field(120).optional(),
  traits: z.array(word(20)).max(4).optional(),
  image: asset.optional(),
  standing: asset.optional(),
});
const start = z.strictObject({
  title: word(60),
  scene: field(1000),
  when: field(30).optional(),
  where: field(30).optional(),
  role: field(60).optional(),
  image: asset.optional(),
});
const percent = z.int().min(0).max(100);
export const draft = z.strictObject({
  title: word(80),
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
  tagline: field(60).optional(),
  ageRating: z.enum(ageRatings).optional(),
  cover: asset.optional(),
  gallery: z.array(asset).max(5).optional(),
  teaser: z
    .array(
      z.strictObject({
        speaker: field(40).optional(),
        text: word(200),
        asset: asset.optional(),
      }),
    )
    .max(10)
    .optional(),
  // Where to keep the face when an image is cropped, in percent.
  focus: z
    .array(z.strictObject({ asset, x: percent, y: percent }))
    .max(40)
    .optional(),
  playBackground: asset.optional(),
  playFocus: percent.optional(),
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

// Images a draft refers to, with the kind the play screen requires.
export function assetRefs(d: Draft) {
  const any = (id?: string) => (id ? [{ id }] : []);
  return [
    ...any(d.cover),
    ...(d.gallery ?? []).flatMap(any),
    ...(d.teaser ?? []).flatMap((t) => any(t.asset)),
    ...(d.focus ?? []).flatMap((f) => any(f.asset)),
    ...d.cast.flatMap((c) => any(c.image)),
    ...d.starts.flatMap((s) => any(s.image)),
    ...(d.playBackground ? [{ id: d.playBackground, kind: "background" }] : []),
    ...d.cast.flatMap((c) =>
      c.standing
        ? [{ id: c.standing, kind: "portrait", transparent: true }]
        : [],
    ),
  ] as { id: string; kind?: string; transparent?: boolean }[];
}
