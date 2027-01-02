import { meets, type Condition, type Slot, type Values } from "./stats";
// Affection is an ordinary stat of a character. Where a work tracks it, the
// story reads that number instead of keeping a second one of its own.
const kinds = [
  ["affinity", /^호감도?$/],
  ["trust", /^신뢰도?$/],
] as const;
type Kind = (typeof kinds)[number][0];
export type Tracked = { slots: Slot[]; initial: Values };
export const kindOf = (name: string): Kind | undefined =>
  kinds.find(([, re]) => re.test(name.replace(/\s/g, "")))?.[0];
const scale = (s: Slot, v: Values[string]) => {
  const min = s.min ?? 0,
    max = s.max ?? 100;
  return typeof v !== "number" || max <= min
    ? 0
    : Math.round(Math.min(1, Math.max(0, (v - min) / (max - min))) * 100);
};
export function bonds(slots: Slot[] = []) {
  const people = new Map<string, Partial<Record<Kind, Slot>>>();
  for (const s of slots) {
    const kind = s.who && s.type === "number" && kindOf(s.name);
    if (kind) people.set(s.who!, { ...people.get(s.who!), [kind]: s });
  }
  return {
    people: [...people.keys()],
    has: (who: string) => people.has(who),
    // The stat that keeps how much someone likes the reader.
    heart: (who: string) => people.get(who)?.affinity?.id,
    // A relation with its numbers taken from the stats.
    read<T extends { affinity: number; trust: number }>(
      who: string,
      relation: T,
      values: Values,
    ): T {
      const own = people.get(who);
      return {
        ...relation,
        ...(own?.affinity && {
          affinity: scale(own.affinity, values[own.affinity.id]),
        }),
        ...(own?.trust && { trust: scale(own.trust, values[own.trust.id]) }),
      };
    },
    // Keeps one answer from moving a heart further than the work allows.
    pace(before: Values, after: Values, step: number): Values {
      const next = { ...after };
      for (const own of people.values())
        for (const s of Object.values(own)) {
          const from = before[s.id],
            to = next[s.id];
          if (typeof from === "number" && typeof to === "number")
            next[s.id] = Math.min(from + step, Math.max(from - step, to));
        }
      return next;
    },
  };
}
export const allowed = (conditions: Condition[] | undefined, values: Values) =>
  !conditions?.length || meets(conditions, values);
