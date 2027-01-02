import { z } from "zod";
import { roll } from "./narrative";
import type { world } from "./world";
import { used, type possessions } from "./inventory";
import type { develop } from "./growth";
import {
  clash,
  coming,
  deed,
  hushed,
  knows,
  plain,
  skill,
  state,
  told,
  type Beat,
  type Body,
  type Order,
} from "./tactics";

const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const n = z.int().min(0).max(10000),
  pct = z.int().min(0).max(100);
const move = z.strictObject({
  power: n.default(0),
  mana: n.default(0),
  element: key.optional(),
  status: z.enum(["poison", "stun"]).optional(),
});
const fighter = z.strictObject({
  hp: n.min(1),
  mp: n.default(0),
  attack: n,
  defense: n.default(0),
  speed: n.default(1),
  // Force behind magic, and half of the guard against it.
  mind: n.optional(),
  weak: key.optional(),
  resist: key.optional(),
  tactic: z.enum(["first", "weakest", "strongest"]).default("first"),
  skill: move.optional(),
});
const npc = fighter.extend({ id: key });
export const foe = npc.extend({
  id: z
    .string()
    .trim()
    .regex(/^[\p{L}\p{N} ·-]{1,20}$/u),
  about: z.string().trim().max(200).optional(),
  // What it does and when, states it never falls into, and how often it
  // comes at the reader first. Used with tactics.
  acts: z.array(deed).max(8).optional(),
  immune: z.array(key).max(12).optional(),
  surprise: pct.optional(),
  // What the reader sees while fighting it.
  assetId: z.uuid().toLowerCase().optional(),
  boss: z.boolean().optional(),
  count: z.int().min(1).max(4).default(1),
  // Where and when it lives. No place means anywhere.
  places: z.array(key).max(20).default([]),
  fromDay: z.int().min(1).max(100000).default(1),
  toDay: z.int().min(1).max(100000).optional(),
  // Comes out after this command. Without one the story model may pick it.
  action: key.optional(),
  chance: pct.default(100),
  once: z.boolean().optional(),
  escape: pct.default(70),
  xp: n.default(20),
  gold: n.default(0),
  drops: z
    .array(
      z.strictObject({
        item: key,
        count: z.int().min(1).max(99).default(1),
        chance: pct.default(100),
      }),
    )
    .max(5)
    .default([]),
});
export type Foe = z.infer<typeof foe>;
export const combat = z.strictObject({
  foes: z.array(foe).max(50).optional(),
  // The story model may use only the foes on the list.
  foesOnly: z.boolean().optional(),
  // The fuller rules in tactics.ts.
  tactics: z.boolean().optional(),
  critical: pct.optional(),
  skills: z.array(skill).max(40).optional(),
  states: z.array(state).max(20).optional(),
  controller: key.optional(),
  formation: z.enum(["단독", "파티"]).optional(),
  leveling: z
    .strictObject({
      startLevel: z.int().min(1).max(100).default(1),
      xpPerLevel: n.min(1).default(100),
      cap: z.int().min(2).max(100).default(100),
      hp: n.default(3),
      attack: n.default(1),
      defense: n.default(1),
      recipients: z.enum(["조작 캐릭터", "참전 전원"]).default("조작 캐릭터"),
    })
    .refine((v) => v.startLevel <= v.cap, {
      path: ["startLevel"],
      message: "시작 레벨은 최고 레벨 이하여야 해요.",
    })
    .optional(),
  player: fighter,
  allies: z
    .array(npc.extend({ autoJoin: z.boolean().optional() }))
    .max(32)
    .default([]),
  gear: z
    .array(
      z.strictObject({
        item: key,
        attack: n.default(0),
        defense: n.default(0),
        speed: n.default(0),
      }),
    )
    .max(64)
    .default([]),
  encounters: z
    .array(
      z.strictObject({
        id: key,
        enemies: z.array(npc).min(1).max(6),
        escape: pct.default(70),
        xp: n.default(0),
        loot: z
          .array(z.strictObject({ item: key, count: n.min(1).default(1) }))
          .max(8)
          .default([]),
      }),
    )
    .max(64)
    .default([]),
});
export const challenge = z
  .discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("check"),
      chance: pct,
      stat: key.optional(),
      difficulty: n.default(0),
      item: key.optional(),
      bonus: pct.default(0),
      limit: z.int().min(1).max(100).default(1),
    }),
    z.strictObject({ kind: z.enum(["recruit", "dismiss"]), actor: key }),
    z.strictObject({ kind: z.literal("start"), encounter: key }),
    move.extend({ kind: z.literal("attack"), target: key.optional() }),
    z.strictObject({ kind: z.enum(["guard", "flee", "surrender"]) }),
    z.strictObject({ kind: z.enum(["use", "grow"]), item: key }),
    z.strictObject({ kind: z.literal("skill"), skill: key }),
  ])
  .optional();
export const verdict = z
  .strictObject({
    result: z.enum([
      "success",
      "failure",
      "victory",
      "defeat",
      "escape",
      "surrender",
    ]),
    encounter: key.optional(),
  })
  .optional();
type Config = z.infer<typeof combat>;
type Action = NonNullable<z.infer<typeof challenge>>;
type Verdict = NonNullable<z.infer<typeof verdict>>;
type Unit = z.infer<typeof npc> & Body;
export const roundAction = (a: Action | undefined) =>
  !!a &&
  ["attack", "guard", "flee", "surrender", "use", "skill"].includes(a.kind);
const unique = (a: string[]) => a.length === new Set(a).size;
export function validCombat(w: z.infer<typeof world>) {
  const c = w.combat;
  const wearable = (id: string) =>
    w.inventory?.items.some((x) => x.id === id && x.slot);
  const known = (id: string) => c?.encounters.some((e) => e.id === id);
  if (c) {
    const foes = c.foes ?? [];
    const dynamic =
      !!foes.length ||
      w.autonomy?.some((p) => p.feature === "전투" && p.mode !== "작가 지정");
    if (
      !unique([
        "player",
        ...w.actors.map((a) => a.id),
        ...foes.map((f) => f.id),
      ]) ||
      foes.some(
        (f) =>
          f.places.some((x) => !w.places.includes(x)) ||
          (f.toDay ?? Infinity) < f.fromDay ||
          (f.action &&
            !w.rules.some((r) => r.command === f.action && !r.challenge)) ||
          !unique(f.drops.map((x) => x.item)) ||
          f.drops.some((x) => !w.inventory?.items.some((i) => i.id === x.item)),
      )
    )
      return false;
    const skills = c.skills ?? [],
      states = c.states ?? [];
    const felt = new Set([...Object.keys(plain), ...states.map((s) => s.id)]);
    if (
      !unique(skills.map((s) => s.id)) ||
      felt.size !== states.length + 2 ||
      skills.some(
        (s) =>
          ["공격", "방어", "도주", "항복"].includes(s.id) ||
          w.rules.some((r) => r.command === s.id || r.alias === s.id) ||
          s.states.some((x) => !felt.has(x.id)) ||
          s.cures.some((x) => !felt.has(x)) ||
          s.users.some((u) => !w.actors.some((a) => a.id === u)),
      ) ||
      foes.some(
        (f) =>
          f.immune?.some((x) => !felt.has(x)) ||
          f.acts?.some(
            (a) =>
              (a.do === "skill") !== !!a.skill ||
              (a.skill && !skills.some((s) => s.id === a.skill)),
          ),
      )
    )
      return false;
    if (!dynamic && !c.encounters.length && !w.autonomy) return false;
    const ids = c.allies.map((x) => x.id);
    if (
      (c.controller &&
        (!w.actors.some((a) => a.id === c.controller && !a.hidden) ||
          ids.includes(c.controller))) ||
      c.player.skill ||
      !unique(ids) ||
      !ids.every((id) => w.actors.some((a) => a.id === id && !a.hidden)) ||
      !unique(c.gear.map((g) => g.item)) ||
      !c.gear.every((g) => wearable(g.item)) ||
      !unique(c.encounters.map((e) => e.id))
    )
      return false;
    const totals = new Map<string, number>();
    for (const e of c.encounters) {
      if (
        (e.xp && !w.growth && !c.leveling) ||
        !unique([
          "player",
          ...(c.controller ? [c.controller] : []),
          ...ids,
          ...e.enemies.map((x) => x.id),
        ]) ||
        !unique(e.loot.map((x) => x.item))
      )
        return false;
      for (const l of e.loot)
        totals.set(l.item, (totals.get(l.item) ?? 0) + l.count);
    }
    for (const [item, count] of totals)
      if (
        (w.inventory?.stock.find((x) => x.owner === "world" && x.item === item)
          ?.count ?? 0) < count
      )
        return false;
    if (
      !dynamic &&
      !!c.encounters.length &&
      !w.rules.some(
        (r) =>
          r.challenge?.kind === "surrender" &&
          !r.scene &&
          !r.at &&
          !r.needs &&
          !r.requiresGrowth &&
          !r.present &&
          !r.when.length,
      )
    )
      return false;
  }
  for (const b of w.beats ?? []) {
    const v = b.verdict;
    if (
      v &&
      ((v.encounter && !known(v.encounter)) ||
        (!c && !["success", "failure"].includes(v.result)))
    )
      return false;
  }
  return w.rules.every((r) => {
    const a = r.challenge;
    if (!a) return true;
    if (
      !r.command ||
      r.pace ||
      w.rules.filter((x) => x.command === r.command).length !== 1
    )
      return false;
    if (a.kind === "check")
      return (
        (!r.transaction || r.transaction.op === "consume") &&
        (!a.stat || w.growth?.stats.some((s) => s.id === a.stat)) &&
        (!a.item || wearable(a.item))
      );
    if (
      (a.kind === "use" || a.kind === "grow") &&
      !w.inventory?.items.some(
        (i) =>
          i.id === a.item &&
          used.some((k) => k === i.kind) &&
          (i.kind === "성장약") === (a.kind === "grow"),
      )
    )
      return false;
    if (
      !c ||
      r.transaction ||
      r.changes.length ||
      r.moves.length ||
      w.growth?.activities.some((x) => x.command === r.command)
    )
      return false;
    if (a.kind === "start") return known(a.encounter);
    if (a.kind === "recruit" || a.kind === "dismiss")
      return c.allies.some((x) => x.id === a.actor);
    if (r.minutes) return false;
    if (a.kind === "skill") return !!c.skills?.some((s) => s.id === a.skill);
    return (
      a.kind !== "attack" ||
      !a.target ||
      c.encounters.some((e) => e.enemies.some((x) => x.id === a.target))
    );
  });
}

export function referee(
  c: Config | undefined,
  seed: string,
  locations: Map<string, string>,
  bag?: ReturnType<typeof possessions>,
  training?: ReturnType<typeof develop>,
) {
  if (c) c = { ...c, encounters: [...c.encounters] };
  const attempts = new Map<string, number>(),
    won = new Set<string>(),
    beaten = new Set<string>(),
    foes = new Map<string, Foe>(),
    grown = { hp: 0, mp: 0, attack: 0, defense: 0, speed: 0 },
    party = new Set<string>();
  let fight: Config["encounters"][number] | undefined,
    spoils: { gold: number; loot: { item: string; count: number }[] } = {
      gold: 0,
      loot: [],
    },
    units: Unit[] = [],
    round = 0,
    attempt = 0,
    tries = 0,
    rolled = 0;
  let beats: Beat[] = [];
  const states = c?.states ?? [],
    skills = (c?.tactics && c.skills) || [];
  let result: Verdict | undefined;
  const lead = c?.controller ?? "player";
  const levels = c?.leveling,
    points = new Map<string, number>();
  let gains: { id: string; xp: number; levels: number; learned?: string[] }[] =
    [];
  const startLevel = (id: string) =>
    id === lead ? (levels?.startLevel ?? 1) : 1;
  function progress(id: string) {
    const xp = points.get(id) ?? 0,
      step = levels!.xpPerLevel;
    const level = Math.min(levels!.cap, startLevel(id) + Math.floor(xp / step));
    return {
      id,
      xp,
      level,
      current: xp % step,
      next: level === levels!.cap ? null : step,
    };
  }
  const rank = (id: string) => (levels ? progress(id).level : 1);
  let earned = 0;
  let log: string[] = [];
  const live = (enemy: boolean) =>
    units.filter((u) => u.enemy === enemy && u.hp > 0);
  const present = (id: string) => locations.get(id) === locations.get("player");
  const ready = (a: Action | undefined, command: string) => {
    if (!!fight !== roundAction(a)) return false;
    if (!a) return true;
    switch (a.kind) {
      case "check":
        return (attempts.get(command) ?? 0) < a.limit;
      case "recruit":
        return (
          c?.formation !== "단독" &&
          party.size < 3 &&
          !party.has(a.actor) &&
          present(a.actor)
        );
      case "dismiss":
        return party.has(a.actor);
      case "start":
        return (
          present(lead) &&
          !won.has(a.encounter) &&
          c!.encounters
            .find((e) => e.id === a.encounter)!
            .loot.every((x) => bag!.amount("world", x.item) >= x.count)
        );
      case "attack":
        return (
          units[0].hp > 0 &&
          units[0].mp >= a.mana &&
          (!a.target || live(true).some((u) => u.id === a.target))
        );
      case "skill": {
        const s = skills.find((s) => s.id === a.skill);
        return (
          !!s &&
          units[0].hp > 0 &&
          units[0].mp >= s.mana &&
          knows(s, lead, lead, rank(lead)) &&
          !hushed(units[0], states)
        );
      }
      case "use":
      case "grow":
        return !!bag?.amount("player", a.item);
      default:
        return true;
    }
  };
  function spawn(id: string, f: z.infer<typeof fighter>, enemy: boolean): Unit {
    const u: Unit = {
      ...f,
      id,
      enemy,
      hpMax: f.hp,
      mpMax: f.mp,
      poison: 0,
      stun: false,
    };
    if (!enemy && id === lead) {
      u.hpMax = u.hp += grown.hp;
      u.mpMax = u.mp += grown.mp;
      u.attack += grown.attack;
      u.defense += grown.defense;
      u.speed += grown.speed;
      // The lead wears what the reader puts on, whoever the lead is.
      for (const i of new Set([
        ...(bag?.outfit(id) ?? []),
        ...(bag?.outfit("player") ?? []),
      ])) {
        u.attack += i.attack ?? 0;
        u.defense += i.defense ?? 0;
        u.speed += i.speed ?? 0;
        if (i.element && i.kind === "무기") u.element = i.element;
        if (!c?.tactics) continue;
        if (i.mind) u.mind = (u.mind ?? 0) + i.mind;
        u.critical = (u.critical ?? 0) + (i.critical ?? 0);
        u.twice ||= i.twice;
        u.wards = [...(u.wards ?? []), ...(i.wards ?? [])];
      }
    }
    if (!enemy && levels) {
      const bonus = progress(id).level - startLevel(id);
      u.hpMax = u.hp += bonus * levels.hp;
      u.attack += bonus * levels.attack;
      u.defense += bonus * levels.defense;
    }
    if (!enemy)
      for (const g of c!.gear)
        if (bag!.worn(id, g.item)) {
          u.attack += g.attack;
          u.defense += g.defense;
          u.speed += g.speed;
        }
    return u;
  }
  function finish(outcome: Verdict["result"]) {
    const e = fight!;
    result = { encounter: e.id, result: outcome };
    if (outcome === "victory") {
      won.add(e.id);
      for (const l of e.loot) bag!.award(l.item, l.count);
      const f = foes.get(e.id);
      spoils = { gold: 0, loot: e.loot };
      if (f) {
        beaten.add(f.id);
        spoils = {
          gold: f.gold
            ? (bag?.settle(f.gold, undefined, 1, undefined, 0).paid ?? 0)
            : 0,
          loot: f.drops.flatMap(({ item, count, chance }) =>
            roll(seed, "drop:" + e.id + ":" + item, 1) < chance &&
            bag?.find(item, count)
              ? [{ item, count }]
              : [],
          ),
        };
      }
      if (levels) {
        gains = units
          .filter(
            (u) =>
              !u.enemy && (u.id === lead || levels.recipients === "참전 전원"),
          )
          .map(({ id }) => {
            const before = progress(id);
            const xp = Math.min(
              e.xp,
              (levels.cap - startLevel(id)) * levels.xpPerLevel - before.xp,
            );
            points.set(id, before.xp + xp);
            const now = progress(id).level;
            const learned = skills
              .filter((s) => s.level > before.level && knows(s, id, lead, now))
              .map((s) => s.id);
            return {
              id,
              xp,
              levels: now - before.level,
              ...(learned.length ? { learned } : {}),
            };
          });
        earned = gains[0].xp;
      } else earned = e.xp ? training!.award(e.xp) : 0;
    }
    fight = undefined;
  }
  // One round by the fuller rules. No order means the foes came first.
  function exchange(order?: Order, aim?: string) {
    if (order) round++;
    const f = fight!;
    const scene = {
      units,
      states,
      skills,
      critical: c!.critical ?? 4,
      escape: f.escape,
      tries,
      round: Math.max(1, round),
      dice: () =>
        roll(seed, JSON.stringify(["tactics", f.id, attempt]), ++rolled),
      level: rank,
      bag,
      beats,
    };
    const end = clash(scene, order, aim);
    tries = scene.tries;
    log = beats.map(told);
    if (end) finish(end);
  }
  function turn(a: Action) {
    round++;
    if (a.kind === "surrender") return finish("surrender");
    if (
      a.kind === "flee" &&
      roll(seed, JSON.stringify(["escape", fight!.id, attempt]), round) <
        fight!.escape
    )
      return finish("escape");
    const player = units[0];
    if (a.kind === "use") {
      apply(a.item, player);
      if (!live(true).length) return finish("victory");
    }
    const guarded = a.kind === "guard" && !player.stun;
    for (const u of [...units].sort((a, b) => b.speed - a.speed)) {
      if (!u.hp) continue;
      if (u.poison) {
        u.poison--;
        u.hp = Math.max(0, u.hp - Math.ceil(u.hpMax / 10));
        log.push(u.id + " 중독");
        if (!player.hp) return finish("defeat");
        if (!live(true).length) return finish("victory");
        if (!u.hp) continue;
      }
      if (u.stun) {
        u.stun = false;
        log.push(u.id + " 기절");
        continue;
      }
      if (u === player && a.kind !== "attack") continue;
      const targets = live(!u.enemy);
      if (!targets.length) break;
      const target =
        (u === player && a.kind === "attack"
          ? targets.find((t) => t.id === a.target)
          : undefined) ??
        (u.tactic === "weakest"
          ? targets.sort((a, b) => a.hp - b.hp)[0]
          : u.tactic === "strongest"
            ? targets.sort((a, b) => b.attack - a.attack)[0]
            : targets[0]);
      const skill =
        u === player && a.kind === "attack"
          ? a
          : u.skill && u.mp >= u.skill.mana
            ? u.skill
            : undefined;
      u.mp -= skill?.mana ?? 0;
      const element = skill?.element ?? u.element;
      const factor = times(element, target);
      const damage = Math.max(
        1,
        Math.floor(
          ((u.attack + (skill?.power ?? 0)) * factor - target.defense) *
            (target === player && guarded ? 0.5 : 1),
        ),
      );
      target.hp = Math.max(0, target.hp - damage);
      if (skill?.status === "poison") target.poison = 3;
      if (skill?.status === "stun") target.stun = true;
      log.push(
        [u.id, target.id, damage, ...(factor > 1 ? ["약점"] : [])].join("→"),
      );
      if (!live(true).length || !player.hp) break;
    }
    if (!player.hp) return finish("defeat");
    if (!live(true).length) return finish("victory");
  }
  const times = (element: string | undefined, target: Unit) =>
    !element
      ? 1
      : element === target.weak
        ? 2
        : element === target.resist
          ? 0.5
          : 1;
  // A remedy heals the one fighting, a thrown item hits the first foe.
  function apply(item: string, player: Unit) {
    const i = bag!.spec(item)!;
    bag!.spend(item);
    if (i.kind === "공격 도구") {
      const target = live(true)[0];
      const factor = times(i.element, target);
      const damage = Math.max(
        1,
        Math.floor((i.power ?? 0) * factor - target.defense),
      );
      target.hp = Math.max(0, target.hp - damage);
      if (i.status === "poison") target.poison = 3;
      if (i.status === "stun") target.stun = true;
      log.push(
        [item, target.id, damage, ...(factor > 1 ? ["약점"] : [])].join("→"),
      );
      return;
    }
    const hp = Math.min(player.hpMax - player.hp, i.hp ?? 0);
    const mp = Math.min(player.mpMax - player.mp, i.mp ?? 0);
    player.hp += hp;
    player.mp += mp;
    if (i.cures?.includes("poison")) player.poison = 0;
    if (i.cures?.includes("stun")) player.stun = false;
    log.push(
      [item, player.id, "회복 HP+" + hp + (mp ? " MP+" + mp : "")].join("→"),
    );
  }
  // Whom the reader named. The longest name wins: "늑대 B" over "늑대".
  const aimed = (said?: string) =>
    said &&
    units
      .filter((u) => u.hp > 0 && said.includes(u.id))
      .sort((a, b) => b.id.length - a.id.length)[0]?.id;
  function run(a: Action, command: string, said?: string) {
    log = [];
    beats = [];
    if (a.kind === "grow") {
      const i = bag!.spec(a.item)!;
      bag!.spend(a.item);
      for (const k of ["hp", "mp", "attack", "defense", "speed"] as const)
        grown[k] += i[k] ?? 0;
      return;
    }
    if (a.kind === "check") {
      const n = (attempts.get(command) ?? 0) + 1;
      attempts.set(command, n);
      const chance =
        a.chance +
        (a.stat ? training!.value(a.stat) : 0) -
        a.difficulty +
        (a.item && bag!.worn("player", a.item) ? a.bonus : 0);
      result = {
        result:
          roll(seed, "check:" + command, n) < chance ? "success" : "failure",
      };
      return;
    }
    if (a.kind === "recruit") {
      party.add(a.actor);
      return;
    }
    if (a.kind === "dismiss") {
      party.delete(a.actor);
      return;
    }
    if (a.kind === "start") {
      fight = c!.encounters.find((e) => e.id === a.encounter)!;
      round = 0;
      attempt = (attempts.get(command) ?? 0) + 1;
      attempts.set(command, attempt);
      units = [
        spawn(lead, c!.player, false),
        ...companions().map((id) =>
          spawn(
            id,
            c!.allies.find((x) => x.id === id)!,
            false,
          ),
        ),
        ...fight.enemies.map((f) => spawn(f.id, f, true)),
      ];
      if (!c!.tactics) return;
      [tries, rolled] = [0, 0];
      const f = foes.get(fight.id);
      for (const u of units)
        if (u.enemy) {
          u.acts = f?.acts;
          u.wards = f?.immune;
        }
      if (
        f?.surprise &&
        roll(seed, JSON.stringify(["surprise", f.id, attempt]), 1) < f.surprise
      )
        exchange();
      return;
    }
    if (c!.tactics) exchange(a, aimed(said));
    else turn(a);
  }
  function companions() {
    if (c?.formation === "단독") return [];
    return [
      ...new Set([
        ...party,
        ...(c?.allies.filter((a) => a.autoJoin).map((a) => a.id) ?? []),
      ]),
    ]
      .filter(present)
      .slice(0, 3);
  }
  function view() {
    const victory =
      result?.result === "victory"
        ? c?.encounters.find((x) => x.id === result?.encounter)
        : undefined;
    return {
      ...(c?.controller || c?.formation || levels
        ? {
            controller: lead,
            available: present(lead),
            formation: c?.formation ?? "파티",
          }
        : {}),
      ...(levels
        ? {
            fighters: [lead, ...c!.allies.map((x) => x.id)].map(progress),
            gains: victory ? gains : [],
          }
        : {}),
      party: c?.formation ? companions() : [...party],
      active: fight?.id,
      // Which of the listed foes this is, or was.
      foe: foes.get(fight?.id ?? result?.encounter ?? "")?.id,
      ...(fight
        ? {
            escape: c?.tactics
              ? fight.escape && Math.min(100, fight.escape + tries * 10)
              : fight.escape,
            ...(foes.get(fight.id)?.boss ? { boss: true } : {}),
          }
        : {}),
      round: fight || result?.encounter ? round : undefined,
      result,
      units:
        fight || result?.encounter
          ? units.map((u) => ({
              id: u.id,
              hp: u.hp,
              hpMax: u.hpMax,
              mp: u.mp,
              mpMax: u.mpMax,
              enemy: u.enemy,
              poison: u.poison,
              stun: u.stun,
              ...(c?.tactics
                ? {
                    states: states.flatMap((s) => {
                      const left = u.marks?.get(s.id) ?? 0;
                      return left > 0
                        ? [
                            {
                              id: s.id,
                              left,
                              ...(s.good ? { good: true } : {}),
                            },
                          ]
                        : [];
                    }),
                    ...(u.charged ? { charged: true } : {}),
                    ...(u.guard ? { guard: true } : {}),
                    ...(u.gone ? { gone: true } : {}),
                    next: fight ? coming(u, units[0], states) : 1,
                  }
                : {}),
            }))
          : undefined,
      log,
      ...(c?.tactics ? { beats } : {}),
      reward: victory
        ? {
            xp: earned,
            loot: spoils.loot,
            ...(spoils.gold ? { gold: spoils.gold } : {}),
          }
        : undefined,
    };
  }
  // The foes that can show up here today. An action calls only its own.
  function around(day: number, action?: string) {
    const place = locations.get("player")!;
    return (c?.foes ?? []).filter(
      (f) =>
        f.action === action &&
        (!f.places.length || f.places.includes(place)) &&
        day >= f.fromDay &&
        day <= (f.toDay ?? Infinity) &&
        !(f.once && beaten.has(f.id)),
    );
  }
  function face(f: Foe, id: string) {
    const body = npc.parse(
      Object.fromEntries(Object.keys(npc.shape).map((k) => [k, f[k as "id"]])),
    );
    c!.encounters.push({
      id,
      enemies: Array.from({ length: f.count }, (_, i) => ({
        ...body,
        id: f.count > 1 ? f.id + " " + "ABCD"[i] : f.id,
      })),
      xp: levels || training ? f.xp : 0,
      escape: f.escape,
      loot: [],
    });
    foes.set(id, f);
    run({ kind: "start", encounter: id }, id);
    return true;
  }
  let met = 0;
  // Starts the fight that waits behind an action, if there is one.
  // Someone the reader was sent to find is found.
  function ambush(command: string, day: number, sought: string[] = []) {
    if (!c || fight || !present(lead)) return false;
    const list = around(day, command);
    if (!list.length) return false;
    met++;
    const target = list.find((f) => sought.includes(f.id));
    if (target) return face(target, "조우-" + met);
    const ready = list.filter((f) => roll(seed, "foe:" + f.id, met) < f.chance);
    if (!ready.length) return false;
    const f = ready[Math.floor((roll(seed, "foe", met) * ready.length) / 100)];
    return face(f, "조우-" + met);
  }
  function generated(
    day: number,
    name: string,
    difficulty: string,
    xp: number,
    turn: number,
  ) {
    if (!c || fight || !present(lead) || locations.has(name)) return false;
    const id = "자율전투-" + turn;
    if (c.encounters.some((e) => e.id === id)) return false;
    const listed = around(day).find((f) => f.id === name);
    if (listed) return face(listed, id);
    if (c.foesOnly || c.foes?.some((f) => f.id === name)) return false;
    const unit = spawn(lead, c.player, false);
    const scale = difficulty === "어려움" ? 4 : difficulty === "쉬움" ? 2 : 3;
    const enemy = npc.parse({
      id: name,
      hp: Math.min(10000, Math.max(1, unit.attack * scale)),
      attack: Math.min(
        10000,
        unit.defense + Math.max(1, Math.floor((unit.hp * scale) / 13)),
      ),
    });
    c.encounters.push({
      id,
      enemies: [enemy],
      xp: levels || training ? xp : 0,
      escape: 80,
      loot: [],
    });
    run({ kind: "start", encounter: id }, id);
    return true;
  }
  return {
    generated,
    ambush,
    around,
    ready,
    run,
    view,
    active: () => !!fight,
    tactical: () => !!c?.tactics,
    art: (id: string) => skills.find((s) => s.id === id),
    off: (id: string) => {
      const s = skills.find((s) => s.id === id);
      if (!fight || !s || !knows(s, lead, lead, rank(lead))) return;
      return hushed(units[0], states)
        ? "침묵"
        : units[0].mp < s.mana
          ? "마력 부족"
          : undefined;
    },
    // What the writer said about the foe being fought, for the model alone.
    about: () => fight && foes.get(fight.id)?.about,
    begin: () => {
      result = undefined;
      log = [];
      beats = [];
    },
    failed: () => result?.result === "failure",
    beat: () =>
      result?.result === "victory" && result.encounter
        ? foes.get(result.encounter)?.id
        : undefined,
    // How the fight of this very turn ended, kept for the story's pages.
    ending: () => {
      if (!result?.encounter) return;
      const { reward } = view();
      return {
        result: result.result,
        ...(units.some((u) => u.gone) ? { ran: true } : {}),
        ...(reward ? { reward } : {}),
        ...(result.result === "victory" ? { gains } : {}),
      };
    },
    matches: (v: Verdict) =>
      result?.result === v.result &&
      (!v.encounter || result.encounter === v.encounter),
  };
}
