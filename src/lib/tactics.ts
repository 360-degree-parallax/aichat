import { z } from "zod";
import type { possessions } from "./inventory";

// A fight in the manner of the old role playing makers: speed fills a gauge,
// skills have a reach and a price, states last for turns and foes follow a
// pattern. Only the server runs it. Works that did not turn it on keep the
// plain rules in combat.ts, so older chats replay as they were.
const name = z
  .string()
  .trim()
  .regex(/^[\p{L}\p{N} ·-]{1,20}$/u);
const n = z.int().min(0).max(10000),
  pct = z.int().min(0).max(100);
const part = z.int().min(10).max(300).default(100);
export const state = z.strictObject({
  id: name,
  turns: z.int().min(1).max(9).default(3),
  // stop: cannot move, silence: no skills, confuse: may hit its own side.
  act: z.enum(["none", "stop", "silence", "confuse"]).default("none"),
  // Lost or won each turn, in percent of full life.
  hp: z.int().min(-50).max(50).default(0),
  attack: part,
  defense: part,
  speed: part,
  // Gone as soon as it is hit.
  wakes: z.boolean().optional(),
  good: z.boolean().optional(),
});
export type State = z.infer<typeof state>;
export const scopes = ["one", "all", "self", "ally", "party"] as const;
export const skill = z.strictObject({
  id: name,
  about: z.string().trim().max(120).optional(),
  // Who knows it. Nobody means the one the reader moves.
  users: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  // Only foes use it, through their patterns.
  foes: z.boolean().optional(),
  level: z.int().min(1).max(100).default(1),
  mana: n.default(0),
  scope: z.enum(scopes).default("one"),
  effect: z.enum(["damage", "heal", "none"]).default("damage"),
  base: z.enum(["attack", "mind"]).default("attack"),
  power: n.default(0),
  element: z.string().trim().min(1).max(40).optional(),
  hit: pct.default(100),
  // Half of the harm comes back as life.
  drain: z.boolean().optional(),
  states: z
    .array(z.strictObject({ id: name, chance: pct.default(100) }))
    .max(3)
    .default([]),
  cures: z.array(name).max(6).default([]),
});
export type Skill = z.infer<typeof skill>;
export const deeds = [
  "attack",
  "double",
  "guard",
  "charge",
  "watch",
  "flee",
  "burst",
  "skill",
] as const;
export const deed = z.strictObject({
  do: z.enum(deeds).default("attack"),
  skill: name.optional(),
  // Ten below the highest never happens, as in the original.
  rate: z.int().min(1).max(10).default(5),
  from: z.int().min(1).max(50).default(1),
  every: z.int().min(1).max(20).default(1),
  // Only once its life is at or under this.
  below: pct.optional(),
  once: z.boolean().optional(),
});
export type Deed = z.infer<typeof deed>;
// The two states every work has, kept under their old fields.
export const plain = { 중독: "poison", 기절: "stun" } as const;
export const presets: State[] = [
  { id: "출혈", turns: 3, hp: -8 },
  { id: "침묵", turns: 2, act: "silence" as const },
  { id: "혼란", turns: 2, act: "confuse" as const, wakes: true },
  { id: "위축", turns: 3, attack: 70 },
  { id: "방어 붕괴", turns: 3, defense: 50 },
  { id: "감속", turns: 3, speed: 60 },
  { id: "투지", turns: 3, attack: 130, good: true },
  { id: "재생", turns: 3, hp: 8, good: true },
].map((x) => state.parse(x));

export type Body = {
  id: string;
  hp: number;
  mp: number;
  hpMax: number;
  mpMax: number;
  attack: number;
  defense: number;
  speed: number;
  mind?: number;
  weak?: string;
  resist?: string;
  tactic: "first" | "weakest" | "strongest";
  element?: string;
  skill?: {
    power: number;
    mana: number;
    element?: string;
    status?: "poison" | "stun";
  };
  poison: number;
  stun: boolean;
  enemy: boolean;
  // Only here.
  critical?: number;
  twice?: boolean;
  wards?: string[];
  marks?: Map<string, number>;
  gauge?: number;
  guard?: boolean;
  charged?: boolean;
  gone?: boolean;
  acts?: Deed[];
  spent?: Set<number>;
};
export type Beat = {
  by: string;
  to?: string;
  kind:
    | "hit"
    | "heal"
    | "miss"
    | "state"
    | "cure"
    | "tick"
    | "stuck"
    | "guard"
    | "charge"
    | "watch"
    | "flee"
    | "stay"
    | "burst"
    | "surprise";
  n?: number;
  // Life before and after it, so the screen can follow along.
  was?: number;
  left?: number;
  name?: string;
  crit?: true;
  weak?: true;
  tough?: true;
};
export type Order = {
  kind: string;
  power?: number;
  mana?: number;
  element?: string;
  status?: "poison" | "stun";
  target?: string;
  skill?: string;
  item?: string;
};
export type Scene = {
  units: Body[];
  states: State[];
  skills: Skill[];
  critical: number;
  escape: number;
  // Tries to run so far. Each one makes the next easier.
  tries: number;
  round: number;
  dice: () => number;
  level: (id: string) => number;
  bag?: ReturnType<typeof possessions>;
  beats: Beat[];
};
type End = "victory" | "defeat" | "escape" | "surrender";

export const knows = (s: Skill, id: string, lead: string, level: number) =>
  !s.foes &&
  (s.users.length ? s.users.includes(id) : id === lead) &&
  level >= s.level;
const reach: Record<Skill["scope"], string> = {
  one: "",
  all: "적 전체",
  self: "자신",
  ally: "아군 한 명",
  party: "아군 전체",
};
// What a skill does, in a few words for the menu.
export const gist = (s: Skill) =>
  [
    s.scope === "self" ? "" : reach[s.scope],
    s.element,
    s.effect === "heal" && "회복 " + s.power,
    s.states.map((x) => x.id).join("·"),
    s.cures.length && s.cures.join("·") + " 치료",
    s.drain && "흡수",
    s.hit < 100 && "명중 " + s.hit + "%",
  ]
    .filter(Boolean)
    .slice(0, 2)
    .join(" · ");

export const halted = (u: Body, states: State[]) =>
  u.stun ||
  states.some((s) => s.act === "stop" && (u.marks?.get(s.id) ?? 0) > 0);
export const hushed = (u: Body, states: State[]) =>
  states.some((s) => s.act === "silence" && (u.marks?.get(s.id) ?? 0) > 0);

// How often one comes around in the next round, next to the reader's one turn.
const fill = (u: Body, lead: Body, states: State[]) => {
  const speed = (x: Body) =>
    states
      .filter((s) => (x.marks?.get(s.id) ?? 0) > 0)
      .reduce((v, s) => (v * s.speed) / 100, x.speed);
  const part = Math.round((100 * speed(u)) / Math.max(1, speed(lead)));
  return Math.min(200, Math.max(50, part));
};
// Starts half full, so one only a little slower still gets its turn.
const gauge = (u: Body) => u.gauge ?? 50;
export const coming = (u: Body, lead: Body, states: State[]) =>
  u === lead
    ? 1
    : Math.min(2, Math.floor((gauge(u) + fill(u, lead, states)) / 100));

export function clash(x: Scene, order: Order | undefined, aim?: string) {
  const { units, states, beats, dice } = x;
  const lead = units[0];
  const live = (enemy: boolean) =>
    units.filter((u) => u.enemy === enemy && u.hp > 0);
  const over = (): End | undefined =>
    !lead.hp
      ? "defeat"
      : live(true).length
        ? undefined
        : // Nobody fell, they all ran.
          units.every((u) => !u.enemy || u.gone)
          ? "escape"
          : "victory";
  const on = (u: Body) => states.filter((s) => (u.marks?.get(s.id) ?? 0) > 0);
  const value = (u: Body, k: "attack" | "defense" | "speed") =>
    on(u).reduce((v, s) => (v * s[k]) / 100, u[k]);
  const say = (b: Beat) => void beats.push(b);
  const times = (element: string | undefined, to: Body) =>
    !element ? 1 : element === to.weak ? 2 : element === to.resist ? 0.5 : 1;
  const safe = (u: Body, id: string) => !!u.wards?.includes(id);
  function put(by: Body, to: Body, id: string, chance: number, tell = true) {
    if (!to.hp || safe(to, id) || dice() >= chance) return;
    const old = plain[id as keyof typeof plain];
    if (old === "poison") to.poison = 3;
    else if (old === "stun") to.stun = true;
    else {
      const s = states.find((s) => s.id === id);
      if (!s) return;
      (to.marks ??= new Map()).set(id, s.turns);
    }
    if (tell) say({ by: by.id, to: to.id, kind: "state", name: id });
  }
  function lift(by: Body, to: Body, ids: string[]) {
    for (const id of ids) {
      const old = plain[id as keyof typeof plain];
      const had =
        old === "poison" ? to.poison : old ? to.stun : to.marks?.get(id);
      if (!had) continue;
      if (old === "poison") to.poison = 0;
      else if (old) to.stun = false;
      else to.marks!.delete(id);
      say({ by: by.id, to: to.id, kind: "cure", name: id });
    }
  }
  function strike(
    by: Body,
    to: Body,
    how: {
      power?: number;
      base?: "attack" | "mind";
      element?: string;
      hit?: number;
      name?: string;
      // A thrown thing does not ask how strong the arm is.
      flat?: boolean;
      burst?: boolean;
    } = {},
  ) {
    if (!to.hp) return 0;
    const tag = how.name ? { name: how.name } : {};
    if (how.hit !== undefined && how.hit < 100 && dice() >= how.hit) {
      say({ by: by.id, to: to.id, kind: "miss", ...tag });
      return 0;
    }
    const factor = times(
      how.element ?? (how.flat ? undefined : by.element),
      to,
    );
    const force = how.flat
      ? 0
      : how.base === "mind"
        ? (by.mind ?? value(by, "attack"))
        : value(by, "attack");
    const shield =
      how.base === "mind"
        ? (to.mind ?? value(to, "defense")) / 2
        : value(to, "defense");
    const crit =
      !how.flat && dice() < x.critical + (by.critical ?? 0) ? 2 : undefined;
    const boost = how.flat ? 1 : (crit ?? (by.charged ? 2 : 1));
    const harm = Math.max(
      1,
      Math.floor(
        (((force + (how.power ?? 0)) * factor - shield) *
          boost *
          // A tenth more or less, so no two blows are quite the same.
          (90 + Math.floor((dice() * 21) / 100)) *
          (to.guard ? 0.5 : 1)) /
          100,
      ),
    );
    const was = to.hp;
    to.hp = Math.max(0, to.hp - harm);
    for (const s of on(to)) if (s.wakes) to.marks!.delete(s.id);
    say({
      by: by.id,
      to: to.id,
      kind: how.burst ? "burst" : "hit",
      n: harm,
      was,
      left: to.hp,
      ...tag,
      ...(crit ? { crit: true as const } : {}),
      ...(factor > 1 ? { weak: true as const } : {}),
      ...(factor < 1 ? { tough: true as const } : {}),
    });
    return harm;
  }
  function mend(by: Body, to: Body, amount: number, called?: string) {
    const won = Math.min(to.hpMax - to.hp, Math.round(amount));
    const was = to.hp;
    to.hp += won;
    say({
      by: by.id,
      to: to.id,
      kind: "heal",
      n: won,
      was,
      left: to.hp,
      ...(called ? { name: called } : {}),
    });
  }
  const wounded = (list: Body[]) =>
    [...list].sort((a, b) => a.hp / a.hpMax - b.hp / b.hpMax)[0];
  // Whom a blow falls on. Confusion may turn it against its own side.
  function mark(u: Body, wanted?: string) {
    const lost = on(u).some((s) => s.act === "confuse") && dice() < 50;
    const list = live(lost ? u.enemy : !u.enemy);
    if (lost) return list[Math.floor((dice() * list.length) / 100)];
    return (
      list.find((t) => t.id === wanted) ??
      (u.tactic === "weakest"
        ? [...list].sort((a, b) => a.hp - b.hp)[0]
        : u.tactic === "strongest"
          ? [...list].sort((a, b) => b.attack - a.attack)[0]
          : list[0])
    );
  }
  function cast(u: Body, s: Skill, wanted?: string) {
    u.mp -= s.mana;
    const ours = live(u.enemy);
    const targets =
      s.scope === "all"
        ? live(!u.enemy)
        : s.scope === "party"
          ? ours
          : s.scope === "self"
            ? [u]
            : s.scope === "ally"
              ? [ours.find((t) => t.id === wanted) ?? wounded(ours)]
              : [mark(u, wanted)];
    let drawn = 0;
    for (const t of targets) {
      if (!t) continue;
      let landed = true;
      if (s.effect === "damage") {
        const harm = strike(u, t, { ...s, name: s.id });
        landed = harm > 0;
        drawn += harm;
      } else if (s.effect === "heal")
        mend(u, t, s.power + (s.base === "mind" ? (u.mind ?? 0) : 0), s.id);
      // A skill that only changes states has to be named once.
      else if (s.states.length && dice() >= s.hit) {
        say({ by: u.id, to: t.id, kind: "miss", name: s.id });
        continue;
      }
      if (!landed) continue;
      for (const e of s.states) put(u, t, e.id, e.chance);
      lift(u, t, s.cures);
    }
    if (s.effect === "damage") u.charged = false;
    if (s.drain && drawn && u.hp) mend(u, u, drawn / 2, s.id);
  }
  function blow(u: Body, count: number, wanted?: string) {
    for (let i = 0; i < count; i++) {
      const t = mark(u, wanted);
      if (t) strike(u, t);
    }
    u.charged = false;
  }
  function foeTurn(u: Body) {
    const quiet = hushed(u, states);
    const able = (u.acts ?? []).flatMap((a, i) => {
      const s = a.do === "skill" && x.skills.find((s) => s.id === a.skill);
      const fits =
        x.round >= a.from &&
        (x.round - a.from) % a.every === 0 &&
        (a.below === undefined || u.hp * 100 <= u.hpMax * a.below) &&
        !(a.once && u.spent?.has(i)) &&
        (a.do !== "charge" || !u.charged) &&
        (a.do !== "skill" ||
          (!!s &&
            !quiet &&
            u.mp >= s.mana &&
            (s.effect !== "heal" || live(true).some((t) => t.hp < t.hpMax))));
      return fits ? [{ a, i, s }] : [];
    });
    const top = Math.max(0, ...able.map((o) => o.a.rate));
    const odds = able.map((o) => Math.max(0, o.a.rate - top + 10));
    let at = Math.floor((dice() * odds.reduce((a, b) => a + b, 0)) / 100);
    const pick = able.find((_, i) => (at -= odds[i]) < 0);
    if (!pick) {
      const own = u.skill && !quiet && u.mp >= u.skill.mana ? u.skill : null;
      if (!own) return blow(u, 1);
      u.mp -= own.mana;
      const t = mark(u);
      strike(u, t, own);
      if (own.status) put(u, t, own.status === "poison" ? "중독" : "기절", 100);
      u.charged = false;
      return;
    }
    (u.spent ??= new Set()).add(pick.i);
    switch (pick.a.do) {
      case "attack":
        return blow(u, 1);
      case "double":
        return blow(u, 2);
      case "guard":
        u.guard = true;
        return say({ by: u.id, kind: "guard" });
      case "charge":
        u.charged = true;
        return say({ by: u.id, kind: "charge" });
      case "watch":
        return say({ by: u.id, kind: "watch" });
      case "flee":
        u.hp = 0;
        u.gone = true;
        return say({ by: u.id, kind: "flee" });
      case "burst": {
        strike(u, mark(u), { power: u.attack, burst: true });
        u.hp = 0;
        return;
      }
      default:
        return cast(u, pick.s as Skill);
    }
  }
  function allyTurn(u: Body) {
    const mine = hushed(u, states)
      ? []
      : x.skills.filter(
          (s) => knows(s, u.id, lead.id, x.level(u.id)) && u.mp >= s.mana,
        );
    const hurt = wounded(live(false));
    const aid =
      hurt.hp < hurt.hpMax * 0.45 && mine.find((s) => s.effect === "heal");
    if (aid) return cast(u, aid, hurt.id);
    const arts = mine.filter((s) => s.effect !== "heal");
    if (arts.length && dice() < 50)
      return cast(u, arts[Math.floor((dice() * arts.length) / 100)]);
    blow(u, 1);
  }
  function leadTurn(o: Order | undefined) {
    if (o?.kind === "attack") {
      if (!o.power && !o.mana && !o.element && !o.status)
        return blow(lead, lead.twice ? 2 : 1, o.target ?? aim);
      lead.mp -= o.mana ?? 0;
      const t = mark(lead, o.target ?? aim);
      if (strike(lead, t, o) && o.status)
        put(lead, t, o.status === "poison" ? "중독" : "기절", 100);
      lead.charged = false;
    }
    if (o?.kind === "skill")
      cast(
        lead,
        x.skills.find((s) => s.id === o.skill)!,
        aim,
      );
  }
  function toss(id: string) {
    const i = x.bag!.spec(id)!;
    x.bag!.spend(id);
    if (i.kind === "공격 도구") {
      const t = live(true).find((u) => u.id === aim) ?? live(true)[0];
      strike(lead, t, {
        flat: true,
        power: i.power,
        element: i.element,
        name: id,
      });
      if (i.status) put(lead, t, i.status === "poison" ? "중독" : "기절", 100);
      return;
    }
    const t = live(false).find((u) => u.id === aim) ?? lead;
    t.mp = Math.min(t.mpMax, t.mp + (i.mp ?? 0));
    mend(lead, t, i.hp ?? 0, id);
    lift(
      lead,
      t,
      (i.cures ?? []).map((c) => (c === "poison" ? "중독" : "기절")),
    );
  }
  // One sweep of the field. The quick may come around twice, the slow wait.
  function sweep(o: Order | undefined, idle = false) {
    const first: Body[] = [],
      again: Body[] = [];
    for (const u of units) {
      if (!u.hp) continue;
      if (u === lead) {
        first.push(u);
        continue;
      }
      u.gauge = gauge(u) + fill(u, lead, states);
      const turns = Math.min(2, Math.floor(u.gauge / 100));
      u.gauge -= turns * 100;
      if (turns) first.push(u);
      if (turns > 1) again.push(u);
    }
    const quick = (a: Body, b: Body) => value(b, "speed") - value(a, "speed");
    for (const [i, u] of [
      ...first.sort(quick),
      ...again.sort(quick),
    ].entries()) {
      if (!u.hp) continue;
      if (i < first.length) {
        const drop = u.poison ? 10 : 0;
        if (u.poison) u.poison--;
        const stopped = halted(u, states);
        const name = u.stun ? "기절" : on(u).find((s) => s.act === "stop")?.id;
        u.stun = false;
        let change = -drop;
        const felt = drop ? ["중독"] : [];
        for (const s of on(u)) {
          if (s.hp) felt.push(s.id);
          change += s.hp;
          u.marks!.set(s.id, u.marks!.get(s.id)! - 1);
        }
        if (change) {
          const by = Math.round((u.hpMax * change) / 100) || Math.sign(change);
          const was = u.hp;
          u.hp = Math.max(0, Math.min(u.hpMax, u.hp + by));
          if (u.hp !== was)
            say({
              by: u.id,
              to: u.id,
              kind: "tick",
              n: u.hp - was,
              was,
              left: u.hp,
              name: felt.join("·"),
            });
          if (over()) return;
          if (!u.hp) continue;
        }
        if (stopped) {
          say({ by: u.id, kind: "stuck", name });
          continue;
        }
      }
      if (u.enemy) u.guard = false;
      if (u === lead) {
        if (!idle) leadTurn(o);
      } else if (u.enemy) foeTurn(u);
      else allyTurn(u);
      if (over()) return;
    }
  }
  lead.guard = order?.kind === "guard";
  if (order?.kind === "surrender") return "surrender" as const;
  if (order?.kind === "flee") {
    const chance = x.escape && Math.min(100, x.escape + x.tries * 10);
    x.tries++;
    if (dice() < chance) return "escape" as const;
    say({ by: lead.id, kind: "stay" });
  }
  if (lead.guard) say({ by: lead.id, kind: "guard" });
  if (order?.kind === "use") {
    toss(order.item!);
    if (over()) return over();
  }
  if (!order) {
    // Caught off guard: only the other side moves.
    say({ by: live(true)[0].id, kind: "surprise" });
    sweep(undefined, true);
  } else sweep(order);
  // A turn spent frozen passes by itself. The reader is not asked for it.
  for (let i = 0; i < 3 && !over() && halted(lead, states); i++)
    sweep(undefined, true);
  return over();
}

// Picks "로" after vowel or ㄹ, otherwise "으로".
export const ro = (s: string) => {
  const c = s.charCodeAt(s.length - 1) - 0xac00;
  const jong = c >= 0 && c < 11172 ? c % 28 : -1;
  return jong === 0 || jong === 8 ? "로" : "으로";
};

// What happened, for the story model. The same words the plain rules use.
export const told = (b: Beat) => {
  const what: Record<Beat["kind"], string> = {
    hit: String(b.n),
    burst: "자폭 " + b.n,
    heal: "회복 HP+" + b.n,
    miss: "빗나감",
    state: b.name + " 걸림",
    cure: b.name + " 풀림",
    tick: b.name + " HP" + (b.n! > 0 ? "+" : "") + b.n,
    stuck: b.name + ro(b.name ?? "") + " 못 움직임",
    guard: "방어 자세",
    charge: "힘을 모음(다음 공격 2배)",
    watch: "지켜봄",
    flee: "달아남",
    stay: "도망 실패",
    surprise: "기습",
  };
  return [
    b.by +
      (b.name && b.to && /^(hit|heal|miss)$/.test(b.kind)
        ? "(" + b.name + ")"
        : ""),
    ...(b.to ? [b.to] : []),
    what[b.kind],
    ...(b.weak ? ["약점"] : []),
    ...(b.crit ? ["치명타"] : []),
  ].join("→");
};
