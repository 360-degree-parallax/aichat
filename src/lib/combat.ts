import { z } from "zod";
import { roll } from "./narrative";
import type { world } from "./world";
import type { possessions } from "./inventory";
import type { develop } from "./growth";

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
  weak: key.optional(),
  resist: key.optional(),
  tactic: z.enum(["first", "weakest", "strongest"]).default("first"),
  skill: move.optional(),
});
const npc = fighter.extend({ id: key });
export const combat = z.strictObject({
  controller: key.optional(),
  formation: z.enum(["단독", "파티"]).optional(),
  leveling: z
    .strictObject({
      xpPerLevel: n.min(1).default(100),
      cap: z.int().min(2).max(100).default(100),
      hp: n.default(3),
      attack: n.default(1),
      defense: n.default(1),
      recipients: z.enum(["조작 캐릭터", "참전 전원"]).default("조작 캐릭터"),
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
type Unit = z.infer<typeof npc> & {
  hpMax: number;
  poison: number;
  stun: boolean;
  enemy: boolean;
};
export const roundAction = (a: Action | undefined) =>
  !!a && ["attack", "guard", "flee", "surrender"].includes(a.kind);
const unique = (a: string[]) => a.length === new Set(a).size;
export function validCombat(w: z.infer<typeof world>) {
  const c = w.combat;
  const wearable = (id: string) =>
    w.inventory?.items.some((x) => x.id === id && x.slot);
  const known = (id: string) => c?.encounters.some((e) => e.id === id);
  if (c) {
    const dynamic = w.autonomy?.some(
      (p) => p.feature === "전투" && p.mode !== "작가 지정",
    );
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
    party = new Set<string>();
  let fight: Config["encounters"][number] | undefined,
    units: Unit[] = [],
    round = 0,
    attempt = 0;
  let result: Verdict | undefined;
  const lead = c?.controller ?? "player";
  const levels = c?.leveling,
    points = new Map<string, number>();
  let gains: { id: string; xp: number; levels: number }[] = [];
  function progress(id: string) {
    const xp = points.get(id) ?? 0,
      step = levels!.xpPerLevel;
    const level = Math.min(levels!.cap, 1 + Math.floor(xp / step));
    return {
      id,
      xp,
      level,
      current: xp % step,
      next: level === levels!.cap ? null : step,
    };
  }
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
      default:
        return true;
    }
  };
  function spawn(id: string, f: z.infer<typeof fighter>, enemy: boolean): Unit {
    const u = { ...f, id, enemy, hpMax: f.hp, poison: 0, stun: false };
    if (!enemy && levels) {
      const bonus = progress(id).level - 1;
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
              (levels.cap - 1) * levels.xpPerLevel - before.xp,
            );
            points.set(id, before.xp + xp);
            return { id, xp, levels: progress(id).level - before.level };
          });
        earned = gains[0].xp;
      } else earned = e.xp ? training!.award(e.xp) : 0;
    }
    fight = undefined;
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
      const element = skill?.element;
      const factor = !element
        ? 1
        : element === target.weak
          ? 2
          : element === target.resist
            ? 0.5
            : 1;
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
      log.push([u.id, target.id, damage].join("→"));
      if (!live(true).length || !player.hp) break;
    }
    if (!player.hp) return finish("defeat");
    if (!live(true).length) return finish("victory");
  }
  function run(a: Action, command: string) {
    log = [];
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
      return;
    }
    turn(a);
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
      round: fight || result?.encounter ? round : undefined,
      result,
      units:
        fight || result?.encounter
          ? units.map((u) => ({
              id: u.id,
              hp: u.hp,
              mp: u.mp,
              enemy: u.enemy,
              poison: u.poison,
              stun: u.stun,
            }))
          : undefined,
      log,
      reward: victory ? { xp: earned, loot: victory.loot } : undefined,
    };
  }
  function generated(
    name: string,
    difficulty: string,
    xp: number,
    turn: number,
  ) {
    if (!c || fight || !present(lead) || locations.has(name)) return false;
    const id = "자율전투-" + turn;
    if (c.encounters.some((e) => e.id === id)) return false;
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
    ready,
    run,
    view,
    active: () => !!fight,
    begin: () => {
      result = undefined;
      log = [];
    },
    failed: () => result?.result === "failure",
    matches: (v: Verdict) =>
      result?.result === v.result &&
      (!v.encounter || result.encounter === v.encounter),
  };
}
