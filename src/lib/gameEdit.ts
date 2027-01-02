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
// A lesson is an action, what it trains, and the hours it is given in. The
// three are kept together here so the author only sees one.
const everySlot = (w: World) => [
  ...(w.timetable?.slots ?? []),
  ...(w.timetable?.overrides ?? []).flatMap((o) => o.slots),
];
export const slotTitles = (w: World) => [
  ...new Set(everySlot(w).map((s) => s.title)),
];
type Lesson = NonNullable<NonNullable<World["growth"]>["lessons"]>[number];
export function addTraining(w: World, l: Lesson, command: string, gain = 2) {
  const like = w.rules.find((r) => r.command && l.commands.includes(r.command));
  w.rules.push({
    // Chosen on its page. Only so many actions can be told from free words.
    command,
    minutes: like?.minutes ?? (w.timetable ? 0 : 60),
    changes: [],
    when: [],
    moves: structuredClone(like?.moves ?? []),
  });
  w.growth!.activities.push({
    command,
    effect: {
      kind: "train",
      stat: l.stat,
      gain,
      xp: 0,
      chance: 90,
      critical: 10,
      fatigue: 10,
      stress: 0,
    },
  });
  const hours = like ? hoursOf(w, l) : slotTitles(w).slice(0, 1);
  l.commands.push(command);
  setHours(w, l, hours);
}
export const hoursOf = (w: World, l: Lesson) => [
  ...new Set(
    everySlot(w)
      .filter((s) => s.choices.some((c) => l.commands.includes(c.command)))
      .map((s) => s.title),
  ),
];
export function setHours(w: World, l: Lesson, hours: string[]) {
  for (const s of everySlot(w)) {
    const on = hours.includes(s.title);
    if (!on) {
      const rest = s.choices.filter((c) => !l.commands.includes(c.command));
      if (rest.length) s.choices = rest;
      continue;
    }
    for (const command of l.commands)
      if (!s.choices.some((c) => c.command === command))
        s.choices.push({
          command,
          cost: s.points ? 1 : 0,
          finish: !s.points,
          gain: l.stat,
        });
  }
}
export function renameTraining(w: World, from: string, to: string) {
  for (const r of w.rules)
    if (r.command === from) {
      if (r.intent === from) r.intent = to;
      r.command = to;
    }
  for (const a of w.growth?.activities ?? [])
    if (a.command === from) a.command = to;
  for (const l of w.growth?.lessons ?? [])
    l.commands = l.commands.map((c) => (c === from ? to : c));
  for (const s of everySlot(w))
    for (const c of s.choices) {
      if (c.command === from) c.command = to;
      c.plan = c.plan?.map((k) => (k === from ? to : k));
      if (!c.plan) delete c.plan;
    }
}
export function dropTraining(w: World, command: string) {
  w.rules = w.rules.filter((r) => r.command !== command);
  const g = w.growth!;
  g.activities = g.activities.filter((a) => a.command !== command);
  for (const l of g.lessons ?? [])
    l.commands = l.commands.filter((c) => c !== command);
  for (const s of everySlot(w))
    s.choices = s.choices.filter((c) => c.command !== command);
}
// The ability goes with its last teacher, unless something else still uses it.
export function dropLesson(w: World, at: number) {
  const g = w.growth!;
  const [l] = g.lessons!.splice(at, 1);
  for (const c of l.commands) dropTraining(w, c);
  const used =
    g.lessons!.some((x) => x.stat === l.stat) ||
    g.activities.some((a) => "stat" in a.effect && a.effect.stat === l.stat) ||
    [...g.traits, ...g.rivals].some((x) => x.stat === l.stat) ||
    g.unlocks.some((u) => u.ability.stat === l.stat);
  if (!used) g.stats = g.stats.filter((s) => s.id !== l.stat);
  if (!g.stats.length || !g.activities.length) delete w.growth;
}
// Jobs name places, people, commands, foes and things. They follow a new name,
// and what is gone is taken out of them.
// A teacher or a lesson that got a new name elsewhere keeps its page.
function keepLessons(before: World, w: World) {
  const g = w.growth;
  if (!g?.lessons) return;
  const follow = (was: string[], now: string[]) => {
    const i = was.findIndex((x, i) => x !== now[i]);
    const renamed =
      was.length === now.length &&
      i >= 0 &&
      !now.includes(was[i]) &&
      was.every((x, n) => n === i || x === now[n]);
    return (name: string) =>
      renamed && name === was[i]
        ? now[i]
        : now.includes(name)
          ? name
          : undefined;
  };
  const names = (x: World) => x.actors.map((a) => a.id);
  const acts = (x: World) => x.rules.map((r) => r.command ?? "");
  const who = follow(names(before), names(w));
  const act = follow(acts(before), acts(w));
  g.activities = g.activities.flatMap((a) => {
    const command = act(a.command);
    return command ? [{ ...a, command }] : [];
  });
  for (const l of g.lessons) {
    l.actor = who(l.actor) ?? "";
    l.commands = l.commands.flatMap((c) => act(c) ?? []);
  }
  for (let i = g.lessons.length - 1; i >= 0; i--)
    if (!g.lessons[i].actor || !g.lessons[i].commands.length) dropLesson(w, i);
}
export function keepErrands(before: World | null | undefined, w: World) {
  if (before) keepLessons(before, w);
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
