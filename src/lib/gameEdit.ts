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
// Only what the kind uses is kept, so a sword never heals.
export function setKind(i: Item, kind: NonNullable<Item["kind"]>) {
  i.kind = kind;
  const wears = worn.some((k) => k === kind);
  if (wears) i.slot = kind;
  else delete i.slot;
  i.consumable = used.some((k) => k === kind);
  const keep: Record<string, (keyof Item)[]> = {
    회복약: ["hp", "mp", "cures"],
    "공격 도구": ["power", "element", "status"],
    성장약: ["hp", "mp", "attack", "defense", "speed"],
    무기: ["attack", "defense", "speed", "element"],
  };
  const fields = keep[kind] ?? (wears ? ["attack", "defense", "speed"] : []);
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
