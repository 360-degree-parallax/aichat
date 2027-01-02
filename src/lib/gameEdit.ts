import type { Plot } from "./plot";
import { used, worn } from "./inventory";
export type World = NonNullable<Plot["world"]>;
export type Item = NonNullable<World["inventory"]>["items"][number];
type Json = unknown;
// Renames a value wherever one of these fields names it.
function swap(x: Json, keys: string[], from: string, to: string): Json {
  if (Array.isArray(x)) return x.map((y) => swap(y, keys, from, to));
  if (!x || typeof x !== "object") return x;
  return Object.fromEntries(
    Object.entries(x).map(([k, v]) => [
      k,
      keys.includes(k)
        ? v === from
          ? to
          : Array.isArray(v)
            ? v.map((y) => (y === from ? to : swap(y, keys, from, to)))
            : swap(v, keys, from, to)
        : swap(v, keys, from, to),
    ]),
  );
}
export function renameItem(w: World, from: string, to: string): World {
  const next = swap(w, ["item", "take", "rewardItem"], from, to) as World;
  for (const i of next.inventory?.items ?? []) if (i.id === from) i.id = to;
  return next;
}
export function dropItem(w: World, id: string) {
  const bag = w.inventory!;
  bag.items = bag.items.filter((i) => i.id !== id);
  for (const k of ["stock", "prices", "tastes"] as const)
    (bag[k] as { item: string }[]) = bag[k].filter((x) => x.item !== id);
  for (const f of w.combat?.foes ?? [])
    f.drops = f.drops.filter((x) => x.item !== id);
  if (w.combat) w.combat.gear = w.combat.gear.filter((g) => g.item !== id);
  for (const r of [...w.rules, ...(w.beats ?? [])]) {
    const left = r.needs?.filter((n) => n.item !== id);
    if (left?.length) r.needs = left;
    else delete r.needs;
  }
  for (const a of w.autonomy ?? [])
    if (a.rewardItem === id) delete a.rewardItem;
}
// A skill or a state is named by others too: patterns, skills, foes and gear.
type Combat = NonNullable<World["combat"]>;
const named = (
  c: Combat,
  w: World | undefined,
  fn: (list: string[]) => string[],
) => {
  for (const s of c.skills ?? []) s.cures = fn(s.cures);
  for (const f of c.foes ?? []) if (f.immune) f.immune = fn(f.immune);
  for (const i of w?.inventory?.items ?? []) if (i.wards) i.wards = fn(i.wards);
};
export function renameArt(c: Combat, from: string, to: string, w?: World) {
  // Without the world it is a skill, and with it a state.
  if (!w) {
    for (const s of c.skills ?? []) if (s.id === from) s.id = to;
    for (const f of c.foes ?? [])
      for (const a of f.acts ?? []) if (a.skill === from) a.skill = to;
    return;
  }
  for (const s of c.states ?? []) if (s.id === from) s.id = to;
  for (const s of c.skills ?? [])
    for (const x of s.states) if (x.id === from) x.id = to;
  named(c, w, (l) => l.map((x) => (x === from ? to : x)));
}
export function dropArt(c: Combat, id: string, w?: World) {
  if (!w) {
    c.skills = c.skills?.filter((s) => s.id !== id);
    for (const f of c.foes ?? [])
      f.acts = f.acts?.filter((a) => a.skill !== id);
    return;
  }
  c.states = c.states?.filter((s) => s.id !== id);
  for (const s of c.skills ?? [])
    s.states = s.states.filter((x) => x.id !== id);
  named(c, w, (l) => l.filter((x) => x !== id));
}
// Only what the kind uses is kept, so a sword never heals.
export function setKind(i: Item, kind: NonNullable<Item["kind"]>) {
  i.kind = kind;
  const wears = worn.some((k) => k === kind);
  if (wears) i.slot = kind;
  else delete i.slot;
  i.consumable = used.some((k) => k === kind);
  const extra = ["mind", "critical", "wards"] as const;
  const keep: Record<string, (keyof Item)[]> = {
    회복약: ["hp", "mp", "cures"],
    "공격 도구": ["power", "element", "status"],
    성장약: ["hp", "mp", "attack", "defense", "speed"],
    무기: ["attack", "defense", "speed", "element", ...extra, "twice"],
  };
  const fields =
    keep[kind] ?? (wears ? ["attack", "defense", "speed", ...extra] : []);
  for (const k of [
    "hp",
    "mp",
    "cures",
    "attack",
    "defense",
    "speed",
    "power",
    "element",
    "status",
    "twice",
    ...extra,
  ] as const)
    if (!fields.includes(k)) delete i[k];
}
export function blankPlot(speaker: string, starts: number, cast: string[]) {
  return {
    bible: "작품의 설정과 확정된 결과에 따라 진행한다.",
    starts: Array.from({ length: starts }, () => "시작"),
    scenes: [
      { id: "시작", chapter: "시작", goal: "자유롭게 진행한다.", speaker },
    ],
    world: {
      places: ["시작점"],
      start: "시작점",
      actors: cast.map((id) => ({ id, place: "시작점" })),
      autonomy: [],
    },
  };
}
// How a fight against this foe would go if both only traded plain blows.
export function outlook(
  me: { hp: number; attack: number; defense: number },
  foe: { hp: number; attack: number; defense: number; count: number },
) {
  const each = Math.ceil(foe.hp / Math.max(1, me.attack - foe.defense));
  const turns = each * foe.count;
  let hurt = 0;
  for (let left = foe.count; left > 0; left--)
    hurt += each * left * Math.max(1, foe.attack - me.defense);
  const share = hurt / me.hp;
  return {
    turns,
    hurt,
    level:
      share >= 1
        ? "이기기 어려움"
        : share >= 0.6
          ? "아슬아슬함"
          : share >= 0.25
            ? "적당함"
            : "쉬움",
  };
}
// Jobs name places, people, commands, foes and things. They follow a new name,
// and what is gone is taken out of them.
export function keepErrands(before: World | null | undefined, w: World) {
  const list = w.errands;
  if (!list?.length) {
    if (w.ties)
      w.ties = w.ties.filter((t) => w.actors.some((a) => a.id === t.actor));
    return;
  }
  const lists = (x: World) => ({
    at: x.places,
    action: x.rules.map((r) => r.command ?? ""),
    foe: (x.combat?.foes ?? []).map((f) => f.id),
    actor: x.actors.map((a) => a.id),
    item: (x.inventory?.items ?? []).map((i) => i.id),
  });
  const now = lists(w);
  const was = before ? lists(before) : now;
  for (const k of Object.keys(now) as (keyof typeof now)[]) {
    const changed = now[k].flatMap((x, i) => (x === was[k][i] ? [] : [i]));
    const [i] = changed;
    const renamed =
      now[k].length === was[k].length &&
      changed.length === 1 &&
      !now[k].includes(was[k][i]);
    const fix = (name?: string) =>
      name === undefined
        ? undefined
        : renamed && name === was[k][i]
          ? now[k][i]
          : now[k].includes(name)
            ? name
            : undefined;
    const set = <O extends object>(o: O, key: keyof O) => {
      const next = fix(o[key] as string | undefined);
      if (next === undefined) delete o[key];
      else o[key] = next as O[keyof O];
    };
    for (const e of list) {
      for (const s of e.steps) set(s, k);
      if (k === "at") set(e, "place");
      if (k === "actor") set(e, "from");
      if (k === "item") set(e, "item");
    }
    if (k === "actor")
      w.ties = w.ties?.flatMap((t) => {
        const actor = fix(t.actor);
        return actor === undefined ? [] : [{ ...t, actor }];
      });
  }
  for (const e of list)
    e.steps = e.steps.filter(
      (s) =>
        s.at !== undefined ||
        s.actor !== undefined ||
        s.action !== undefined ||
        s.foe !== undefined ||
        s.item !== undefined,
    );
  w.errands = list.filter((e) => e.steps.length);
  // A job can wait only for one above it.
  const above = new Set<string>();
  for (const e of w.errands) {
    e.after = e.after.filter((id) => above.has(id));
    above.add(e.id);
  }
}
