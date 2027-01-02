import { logoNames } from "./logo";
import { toneNames } from "./tone";
import { validMinds } from "./minds";
import { plot } from "./plot";
import { creative, prose, usage, lengthOf, leadText, mainText } from "./budget";
import { entry } from "./character";
import { models } from "./models";
import { blocks, lookOf, named, stage } from "./script";
import { motion } from "./cue";
import { castLimit, slots, stats, condition, effect } from "./stats";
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
const words = z.array(field(50).min(1)).max(10).default([]);
// A tag separates the parts of a script line, so names cannot contain one.
const name = (limit: number) => field(limit).regex(/^[^\r\n|\[\]]*$/);
const character = z.strictObject({
  id: field(36).min(1).optional(),
  name: name(40),
  // The first one is a main character without it.
  main: z.boolean().optional(),
  description: prose.default(""),
  // Shown to readers before they play. The description above never is.
  line: field(80).optional(),
  traits: z.array(field(12).min(1)).max(2).optional(),
  examples: z.array(field(300)).max(10).default([]),
  visuals: z
    .strictObject({
      portrait: asset.optional(),
      expressions: z
        .array(z.strictObject({ mood: name(40).min(1), assetId: asset }))
        .max(20)
        .default([]),
    })
    .optional(),
});
const start = z.strictObject({
  id: field(36).min(1).optional(),
  title: field(60),
  scene: field(3000).default(""),
  // Older works share one prologue and show the scene to the reader.
  prologue: field(5000).optional(),
  // Shown once the opening has been read.
  choices: z.array(field(200)).max(3).optional(),
});
// Work in progress may be incomplete. problems() stops it at publication.
const item = entry.extend({
  key: field(60),
  keywords: words,
  content: field(1000)
    .refine((s) => lengthOf(s) <= 500)
    .default(""),
  conditions: z.array(condition).max(5).default([]),
});
const event = item.extend({
  content: field(3000).default(""),
  effects: z.array(effect).max(5).default([]),
});
export const draft = z
  .strictObject({
    title: field(80),
    intro: field(400).default(""),
    // One line that sells the work on home. Without it, the intro opens.
    pitch: field(60).optional(),
    genre: field(30).default(""),
    tags: z
      .array(field(30).min(1))
      .max(10)
      .default([])
      .transform((tags) => [...new Set(tags)]),
    cover: asset.optional(),
    logo: asset.optional(),
    // Finished thumbnails with the title already drawn in. The first one leads.
    posters: z.array(asset).max(10).optional(),
    lettering: z
      .strictObject({
        style: z.enum(logoNames),
        accent: field(80).optional(),
      })
      .optional(),
    exclusive: z.boolean().optional(),
    tone: z.enum(toneNames).optional(),
    plot: plot.optional(),
    ...creative,
    lorebook: z.array(item).max(50).default([]),
    events: z.array(event).max(50).default([]),
    cast: z.array(character).max(castLimit).default([]),
    emotions: z.array(name(40).min(1)).max(19).default([]),
    backgrounds: z
      .array(
        z.strictObject({
          name: name(40),
          assetId: asset.optional(),
          keywords: words,
          music: asset.optional(),
        }),
      )
      .max(30)
      .default([]),
    media: z
      .strictObject({
        folders: z
          .array(
            z.strictObject({
              id: field(36).min(1),
              name: field(40),
              castId: field(36).optional(),
              when: field(200).default(""),
            }),
          )
          .max(40)
          .default([]),
        items: z
          .array(
            z.strictObject({
              assetId: asset,
              name: name(60),
              folder: field(36).default(""),
              use: z.enum(["ai", "scene"]).default("scene"),
              public: z.boolean().default(false),
            }),
          )
          .max(150)
          .default([]),
      })
      .optional(),
    // Where each image stands and how it moves, by image.
    motions: z
      .record(asset, motion)
      .refine((m) => Object.keys(m).length <= 300)
      .optional(),
    sounds: z
      .strictObject({
        main: asset.optional(),
        items: z
          .array(
            z.strictObject({
              assetId: asset,
              name: name(40).min(1),
              kind: z.enum(["music", "effect"]),
              volume: z.int().min(0).max(100).default(80),
              use: z.enum(["ai", "scene"]).default("scene"),
              when: field(200).default(""),
            }),
          )
          .max(60)
          .default([]),
      })
      .optional(),
    ai: z
      .strictObject({
        model: models,
        minimal: z.boolean(),
        dice: z
          .strictObject({
            min: z.int().min(1).max(10000),
            max: z.int().min(1).max(10000),
          })
          .refine((d) => d.min < d.max)
          .nullable(),
      })
      .optional(),
    direction: z
      .strictObject({
        view: z.enum(["vn", "novel"]),
        stage: z.enum(["group", "solo"]),
        announce: z.boolean(),
        effects: z.boolean().optional(),
      })
      .optional(),
    stats: stats.optional(),
    prologue: field(5000).default(""),
    starts: z.array(start).max(10).default([]),
  })
  .refine(
    (d) =>
      usage(d, mainText(d.cast)).remaining >= 0 &&
      d.cast.every((c, i) => !i || c.main || lengthOf(leadText(c)) <= 3000),
  );
export type Draft = z.infer<typeof draft>;
const repeated = (names: string[]) =>
  new Set(names.map((n) => n.normalize("NFKC").toLowerCase())).size !==
  names.length;
export function problems(d: Draft) {
  const errors: string[] = [];
  const names = new Set(d.cast.map((c) => c.name));
  const numbers = new Set(
    slots(d.stats, d.cast)
      .filter((s) => s.type === "number")
      .map((s) => s.id),
  );
  if (
    d.plot &&
    (d.plot.starts.length !== d.starts.length ||
      [
        ...d.plot.scenes.flatMap((s) => s.next),
        ...(d.plot.world?.rules ?? []),
        ...(d.plot.world?.beats ?? []).flatMap((b) => [b, { stats: b.gains }]),
        ...(d.plot.world?.errands ?? []).flatMap((e) => [
          e,
          { stats: e.gains },
          { stats: e.penalty },
        ]),
        ...(d.plot.world?.growth?.lessons ?? []).map((l) => ({
          stats: l.gains,
        })),
      ].some((x) => x.stats?.some((c) => !numbers.has(c.stat))) ||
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
    !leadText(d.cast[0]) &&
    !d.secretPrompt &&
    !d.style &&
    !d.examples?.length
  )
    errors.push("world");
  if (
    !d.cast.length ||
    d.cast.some((c) => !c.name) ||
    d.cast.slice(1).some((c) => !c.description) ||
    repeated(d.cast.map((c) => c.name))
  )
    errors.push("cast");
  if (
    !d.starts.length ||
    d.starts.some(
      (s) => !s.title || !(s.prologue === undefined ? s.scene : s.prologue),
    ) ||
    repeated(d.starts.map((s) => s.title))
  )
    errors.push("starts");
  const incomplete = (items: Draft["lorebook"]) =>
    items.some(
      (e) => e.enabled && (!e.key || !e.keywords.length || !e.content),
    ) || repeated(items.map((e) => e.key));
  if (incomplete(d.lorebook ?? [])) errors.push("lorebook");
  if (incomplete(d.events ?? [])) errors.push("events");
  const tracked = [...(d.stats?.player ?? []), ...(d.stats?.cast ?? [])];
  if (
    tracked.some(
      (s) =>
        !s.name ||
        (!s.rule && s.type !== "time") ||
        (s.min !== null && s.max !== null && s.min >= s.max),
    ) ||
    repeated(tracked.map((s) => s.name)) ||
    d.stats?.cast.some((s) => !s.members.length)
  )
    errors.push("stats");
  if (!d.title) errors.push("title");
  return errors;
}
// A cover is needed to appear in the catalog, not to test an idea.
export const unready = (d: Draft) => [
  ...problems(d),
  ...(d.cover || d.posters?.length ? [] : ["cover"]),
];
// A whole prologue, as someone reads it before they have a name.
export function prologueOf(d: Draft, start: number) {
  const look = lookOf(d);
  return stage(
    blocks(named(d.starts[start].prologue ?? d.prologue, "당신")),
    look,
    look.background ?? null,
  );
}
// The first lines of every start, shown on the work's own page.
export const teaser = 6;
export function openings(d: Draft) {
  const look = lookOf(d);
  return d.starts.map((s, i) => {
    const frames = prologueOf(d, i).slice(0, teaser);
    const background = frames.find((f) => f.background)?.background ?? null;
    return {
      title: s.title,
      place: look.places?.find((p) => p.assetId === background)?.name ?? null,
      background,
      frames,
    };
  });
}
export function places(d: Draft) {
  const seen = new Map<string, string>();
  for (const s of openings(d))
    if (s.place && s.background && !seen.has(s.place))
      seen.set(s.place, s.background);
  return [...seen].map(([name, asset]) => ({ name, asset }));
}
// Images and sounds a reader needs while playing, and those shown before that.
export function pictures(d: Draft) {
  const open = [
    d.cover,
    d.logo,
    ...(d.posters ?? []),
    ...(d.media?.items ?? []).filter((m) => m.public).map((m) => m.assetId),
    ...d.cast.map((c) => c.visuals?.portrait),
    // Everyone may read the prologue, so its pictures and sounds are open.
    ...d.starts.flatMap((_, i) =>
      prologueOf(d, i).flatMap((f) => [
        f.background,
        f.portrait,
        f.face,
        f.media,
        // Built-in sounds have no file.
        ...[f.music?.id, ...(f.sounds ?? []).map((s) => s.id)].filter((id) =>
          d.sounds?.items.some((s) => s.assetId === id),
        ),
      ]),
    ),
  ];
  const all = [
    ...open,
    ...d.cast.flatMap((c) => [
      c.visuals?.portrait,
      ...(c.visuals?.expressions ?? []).map((e) => e.assetId),
    ]),
    ...(d.backgrounds ?? []).map((b) => b.assetId),
    ...(d.media?.items ?? []).map((m) => m.assetId),
    ...(d.plot?.world?.combat?.foes ?? []).map((f) => f.assetId),
    ...(d.plot?.world?.ties ?? []).map((t) => t.assetId),
    ...(d.plot?.world?.growth?.lessons ?? []).map((l) => l.assetId),
    ...(d.plot?.world?.errands ?? []).map((e) => e.assetId),
    ...(d.sounds?.items ?? []).map((s) => s.assetId),
  ];
  const clean = (ids: (string | null | undefined)[]) => [
    ...new Set(ids.filter((x): x is string => !!x)),
  ];
  return { open: clean(open), all: clean(all) };
}
export const status = (status: number) => new Response(null, { status });
