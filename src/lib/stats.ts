import { z } from "zod";
const text = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit)
    .refine((s) => !s.includes("\0"));
// How many characters a work may have.
export const castLimit = 50;
const amount = z.number().min(-1_000_000_000).max(1_000_000_000);
export const stat = z.strictObject({
  key: text(36).min(1),
  name: text(10).default(""),
  type: z.enum(["text", "number", "time"]).default("text"),
  format: z.enum(["standard", "free"]).default("standard"),
  unit: text(8).default(""),
  min: amount.nullable().default(null),
  max: amount.nullable().default(null),
  rule: text(300).default(""),
  // The protagonist has one start value, a character stat one per member.
  start: text(30).default(""),
  members: z
    .array(z.strictObject({ id: text(36).min(1), start: text(30).default("") }))
    .max(castLimit)
    .default([]),
  visible: z.boolean().default(true),
  // Bad news when it rises, like a wound or a debt.
  bad: z.boolean().optional(),
  // The folder it is kept in, such as 역량.
  group: text(10).optional(),
  // An ability that uncertain choices are weighed against.
  check: z.boolean().optional(),
});
// How many values a work may follow.
export const most = { player: 40, cast: 12 };
export type Stat = z.infer<typeof stat>;
export const stats = z
  .strictObject({
    player: z.array(stat).max(most.player).default([]),
    cast: z.array(stat).max(most.cast).default([]),
    pinned: z.array(text(36)).max(5).default([]),
    lead: text(36).nullable().default(null),
  })
  .refine((s) => {
    const keys = [...s.player, ...s.cast].map((x) => x.key);
    return new Set(keys).size === keys.length;
  });
export type Stats = z.infer<typeof stats>;
export const condition = z.strictObject({
  stat: text(80).min(1),
  op: z.enum(["gte", "lte"]).default("gte"),
  value: amount.default(0),
});
export type Condition = z.infer<typeof condition>;
export const effect = z.strictObject({
  stat: text(80).min(1),
  delta: amount.default(0),
});
export type Effect = z.infer<typeof effect>;

export type Value = string | number | null;
export type Values = Record<string, Value>;
// One tracked value: a protagonist stat, or a character stat for one member.
export type Slot = Omit<Stat, "members"> & {
  id: string;
  who: string | null;
  pinned: number;
  lead: boolean;
};
export function slots(
  s: Stats | undefined,
  cast: { id?: string; name: string }[],
): Slot[] {
  if (!s) return [];
  const slot = (
    { members, ...rest }: Stat,
    id: string,
    who: string | null,
    start: string,
  ) => ({
    ...rest,
    start,
    id,
    who,
    pinned: s.pinned.indexOf(rest.key),
    lead: s.lead === rest.key,
  });
  return [
    ...s.player.map((x) => slot(x, x.key, null, x.start)),
    ...s.cast.flatMap((x) =>
      x.members.flatMap((m) => {
        const person = cast.find((c) => c.id === m.id);
        return person
          ? [slot(x, x.key + ":" + m.id, person.name, m.start)]
          : [];
      }),
    ),
  ];
}
// A large cast would send hundreds of values with every turn. Past this many
// people, only those the scene is about are sent.
const crowd = 21;
export function near(list: Slot[], present: string[], lines: string[]): Slot[] {
  const people = new Set(list.flatMap((s) => (s.who ? [s.who] : [])));
  if (people.size <= crowd) return list;
  const here = new Set(
    [...people].filter(
      (who) =>
        present.includes(who) ||
        // Prose seldom uses a full name, so one part of it is enough.
        [who, ...who.split(/\s+/).filter((part) => part.length > 1)].some(
          (part) => lines.some((line) => line.includes(part)),
        ),
    ),
  );
  return list.filter((s) => !s.who || here.has(s.who));
}
const within = (s: Slot, n: number) =>
  Math.min(s.max ?? 1_000_000_000, Math.max(s.min ?? -1_000_000_000, n));
// Dates written by the model are accepted only in the promised format.
const clock = /^\d{4}-\d{2}-\d{2} \([월화수목금토일]\) \d{2}:\d{2}$/;
export function coerce(s: Slot, value: unknown): Value {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (s.type === "number") {
    const n = Number(raw);
    return Number.isFinite(n) ? within(s, n) : null;
  }
  if (s.type === "time" && s.format === "standard" && !clock.test(raw))
    return null;
  return Array.from(raw).slice(0, 60).join("");
}
export const initial = (list: Slot[]): Values =>
  Object.fromEntries(list.map((s) => [s.id, coerce(s, s.start)]));

export type Change = {
  id: string;
  delta?: number | null;
  value?: string | null;
};
export function apply(list: Slot[], prev: Values, changes: Change[]): Values {
  const next = { ...prev };
  for (const c of changes) {
    const s = list.find((x) => x.id === c.id);
    if (!s) continue;
    if (s.type === "number" && typeof next[s.id] === "number" && c.delta)
      next[s.id] = within(s, (next[s.id] as number) + c.delta);
    else if (c.value && !(s.type === "number" && next[s.id] != null))
      next[s.id] = coerce(s, c.value) ?? next[s.id] ?? null;
  }
  return next;
}
// Effects may also move a number that has no start value yet.
export const affect = (list: Slot[], prev: Values, effects: Effect[]) =>
  effects.reduce((values, e) => {
    const s = list.find((x) => x.id === e.stat);
    return s?.type === "number"
      ? {
          ...values,
          [s.id]: within(s, Number(values[s.id] ?? s.min ?? 0) + e.delta),
        }
      : values;
  }, prev);
export const meets = (conditions: Condition[] | undefined, values: Values) =>
  (conditions ?? []).every((c) => {
    const v = values[c.stat];
    return (
      typeof v === "number" && (c.op === "lte" ? v <= c.value : v >= c.value)
    );
  });
export const diff = (list: Slot[], from: Values, to: Values) =>
  list
    .filter((s) => (from[s.id] ?? null) !== (to[s.id] ?? null))
    .map((s) => ({
      id: s.id,
      from: from[s.id] ?? null,
      to: to[s.id] ?? null,
    }));
export const label = (s: { name: string; who: string | null }) =>
  s.who ? s.who + " · " + s.name : s.name;
