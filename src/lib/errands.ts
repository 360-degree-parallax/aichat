import { z } from "zod";
import { condition, effect, type Condition } from "./stats";

// Jobs the people of a story hand out. Everything here follows from what the
// reader did, so a chat replays to the same page of the same paper.
const name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((x) => !x.includes("\0"));
// All that is set must be true in the same turn.
const step = z
  .strictObject({
    text: line(60).min(1),
    at: name.optional(),
    actor: name.optional(),
    action: name.optional(),
    foe: name.optional(),
    item: name.optional(),
    count: z.int().min(1).max(100).default(1),
    // The things are handed over, not only shown.
    give: z.boolean().optional(),
  })
  .refine((s) => s.at || s.actor || s.action || s.foe || s.item);
const errand = z.strictObject({
  id: name,
  from: name.optional(),
  place: name.optional(),
  // Clipped to the paper. Without one the picture of the place is used.
  assetId: z.uuid().toLowerCase().optional(),
  about: line(300).default(""),
  day: z.int().min(1).max(100000).default(1),
  until: z.int().min(1).max(100000).optional(),
  // Days to finish it in, counted from the day it was taken.
  days: z.int().min(1).max(1000).optional(),
  after: z.array(name).max(5).default([]),
  stats: z.array(condition).max(5).optional(),
  steps: z.array(step).min(1).max(6),
  gold: z.int().min(0).max(1_000_000).default(0),
  item: name.optional(),
  count: z.int().min(1).max(100).default(1),
  gains: z.array(effect).max(5).optional(),
  penalty: z.array(effect).max(5).optional(),
});
export const errands = z.array(errand).max(60);
export type Errand = z.infer<typeof errand>;
// How someone stands to the reader, told in words the author chose.
export const ties = z
  .array(
    z.strictObject({
      actor: name,
      assetId: z.uuid().toLowerCase().optional(),
      stages: z
        .array(
          z.strictObject({
            title: line(30).min(1),
            affinity: z.int().min(0).max(100).default(0),
            trust: z.int().min(0).max(100).default(0),
            // What opens here, shown while it is the next one.
            hint: line(60).optional(),
          }),
        )
        .max(8)
        .default([]),
    }),
  )
  .max(64);
export type Tie = z.infer<typeof ties>[number];

type Parts = {
  places: string[];
  actors: string[];
  commands: Set<string>;
  foes: string[];
  items: Map<string, { unique: boolean }>;
};
export function validErrands(list: Errand[], ties: Tie[], p: Parts) {
  const ids = new Set<string>();
  for (const e of list) {
    if (
      ids.has(e.id) ||
      e.after.some((id) => !ids.has(id)) ||
      (e.from && !p.actors.includes(e.from)) ||
      (e.place && !p.places.includes(e.place)) ||
      e.day > (e.until ?? Infinity) ||
      (e.item &&
        (!p.items.has(e.item) ||
          (p.items.get(e.item)!.unique && e.count > 1))) ||
      e.steps.some(
        (s) =>
          (s.at && !p.places.includes(s.at)) ||
          (s.actor && !p.actors.includes(s.actor)) ||
          (s.action && !p.commands.has(s.action)) ||
          (s.foe && !p.foes.includes(s.foe)) ||
          (s.item && !p.items.has(s.item)),
      )
    )
      return false;
    ids.add(e.id);
  }
  return (
    new Set(ties.map((t) => t.actor)).size === ties.length &&
    ties.every((t) => p.actors.includes(t.actor))
  );
}
type Held = {
  status: "active" | "complete" | "fail" | "drop";
  step: number;
  taken: number;
  ended?: number;
  owed?: boolean;
};
// What one turn did to the papers, for the story and the model.
export type News = {
  id: string;
  status: "step" | "complete" | "fail" | "drop";
  step?: string;
  gold?: number;
  item?: string;
  count?: number;
};
export type Scene = {
  day: number;
  at: string;
  here: (who: string) => boolean;
  has: (item: string, count: number) => boolean;
  take: (item: string, count: number) => void;
  pay: (
    gold: number,
    item: string | undefined,
    count: number,
  ) => { paid: number; gained: number };
  action?: string;
  beat?: string;
};
const most = 3;
export function board(list: Errand[], wage: string) {
  const held = new Map<string, Held>();
  const gains: NonNullable<Errand["gains"]> = [];
  const news: News[] = [];
  const active = () => list.filter((e) => held.get(e.id)?.status === "active");
  const due = (e: Errand, h: Held) =>
    e.days === undefined ? undefined : h.taken + e.days;
  const open = (e: Errand, day: number, ok: (c?: Condition[]) => boolean) =>
    !held.has(e.id) &&
    day >= e.day &&
    day <= (e.until ?? Infinity) &&
    e.after.every((id) => held.get(id)?.status === "complete") &&
    ok(e.stats);
  const words = (e: Errand) => ({
    take: "의뢰 맡기 · " + e.id,
    drop: "의뢰 포기 · " + e.id,
  });
  function commands(day: number, ok: (c?: Condition[]) => boolean) {
    const room = active().length < most;
    return list.flatMap((e) =>
      held.get(e.id)?.status === "active"
        ? [words(e).drop]
        : room && open(e, day, ok)
          ? [words(e).take]
          : [],
    );
  }
  function act(text: string, day: number, ok: (c?: Condition[]) => boolean) {
    const said = text.trim();
    if (!commands(day, ok).includes(said)) return false;
    const e = list.find((e) => Object.values(words(e)).includes(said))!;
    const h = held.get(e.id);
    if (h) Object.assign(h, { status: "drop", ended: day, owed: true });
    else held.set(e.id, { status: "active", step: 0, taken: day });
    return true;
  }
  // After a real turn. What was taken or dropped in the notebook waits for it.
  function tick(s: Scene) {
    for (const e of list) {
      const h = held.get(e.id);
      if (!h) continue;
      if (h.owed) {
        delete h.owed;
        gains.push(...(e.penalty ?? []));
        news.push({ id: e.id, status: "drop" });
      }
      if (h.status !== "active") continue;
      if (s.day > (due(e, h) ?? Infinity)) {
        Object.assign(h, { status: "fail", ended: s.day });
        gains.push(...(e.penalty ?? []));
        news.push({ id: e.id, status: "fail" });
        continue;
      }
      // One act or one win counts for one step only.
      let fresh = true;
      for (; h.step < e.steps.length; h.step++) {
        const x = e.steps[h.step];
        const once = !!(x.action || x.foe);
        if (
          (once && !fresh) ||
          (x.at && x.at !== s.at) ||
          (x.actor && !s.here(x.actor)) ||
          (x.action && x.action !== s.action) ||
          (x.foe && x.foe !== s.beat) ||
          (x.item && !s.has(x.item, x.count))
        )
          break;
        if (once) fresh = false;
        if (x.item && x.give) s.take(x.item, x.count);
        if (h.step < e.steps.length - 1)
          news.push({ id: e.id, status: "step", step: x.text });
      }
      if (h.step < e.steps.length) continue;
      Object.assign(h, { status: "complete", ended: s.day });
      const { paid, gained } = s.pay(e.gold, e.item, e.count);
      gains.push(...(e.gains ?? []));
      news.push({
        id: e.id,
        status: "complete",
        ...(paid ? { gold: paid } : {}),
        ...(gained ? { item: e.item, count: gained } : {}),
      });
    }
  }
  function view(
    day: number,
    ok: (c?: Condition[]) => boolean,
    label: (stat: string) => string | undefined = () => undefined,
  ) {
    const able = commands(day, ok);
    const rank = { active: 0, offer: 1, complete: 2, fail: 3, drop: 4 };
    return list
      .flatMap((e, i) => {
        const h = held.get(e.id);
        if (!h && !open(e, day, ok)) return [];
        const status = h?.status ?? ("offer" as const);
        const last = h && due(e, h);
        return [
          {
            id: e.id,
            no: i + 1,
            status,
            from: e.from,
            place: e.place,
            ...(e.assetId ? { picture: e.assetId } : {}),
            about: e.about,
            steps: e.steps.map((s) => s.text),
            step: h?.step ?? 0,
            days: e.days,
            ...(last === undefined ? {} : { due: last, left: last - day }),
            ...(h?.ended === undefined ? {} : { ended: h.ended }),
            reward: [
              ...(e.gold ? [e.gold.toLocaleString("ko") + " " + wage] : []),
              ...(e.item
                ? [e.item + (e.count > 1 ? " " + e.count + "개" : "")]
                : []),
              ...(e.gains ?? []).flatMap((g) => {
                const name = label(g.stat);
                return name
                  ? [name + " " + (g.delta > 0 ? "+" : "−") + Math.abs(g.delta)]
                  : [];
              }),
            ],
            command: Object.values(words(e)).find((c) => able.includes(c)),
          },
        ];
      })
      .sort(
        (a, b) =>
          rank[a.status] - rank[b.status] ||
          (b.ended ?? 0) - (a.ended ?? 0) ||
          a.no - b.no,
      );
  }
  return {
    commands,
    act,
    tick,
    view,
    // The next foe of each job. Going there and meeting it may be one turn.
    sought: () =>
      active().flatMap(
        (e) =>
          e.steps.slice(held.get(e.id)!.step).find((s) => s.foe)?.foe ?? [],
      ),
    told: () =>
      active().map((e) => {
        const h = held.get(e.id)!;
        return [e.id, e.steps[h.step].text, due(e, h)] as const;
      }),
    drain: () => ({ news: news.splice(0), gains: gains.splice(0) }),
  };
}
// Where they stand now, and the next thing that waits.
export function stand(
  t: Tie,
  now: { affinity: number; trust: number } | null | undefined,
) {
  const has = { affinity: now?.affinity ?? 0, trust: now?.trust ?? 0 };
  const met = (s: Tie["stages"][number]) =>
    has.affinity >= s.affinity && has.trust >= s.trust;
  const at = t.stages.findLastIndex(met);
  const next = t.stages.slice(at + 1).find((s) => !met(s));
  return {
    who: t.actor,
    ...(t.assetId ? { picture: t.assetId } : {}),
    ...(at < 0 ? {} : { title: t.stages[at].title }),
    ...(next?.hint
      ? {
          next: {
            hint: next.hint,
            ...(next.affinity > has.affinity
              ? { affinity: next.affinity }
              : {}),
            ...(next.trust > has.trust ? { trust: next.trust } : {}),
          },
        }
      : {}),
  };
}
