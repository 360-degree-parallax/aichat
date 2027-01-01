import {
  combat,
  challenge,
  verdict,
  validCombat,
  referee,
  roundAction,
} from "./combat";
import { growth, growthGate, validGrowth, develop } from "./growth";
import { timetable, validTable, dayPlanner } from "./timetable";
import {
  inventory,
  needs,
  transaction,
  validateStock,
  possessions,
} from "./inventory";
import { calendar, schedule, validCalendar } from "./calendar";
import { allowed } from "./bonds";
import { condition, effect, type Values } from "./stats";
import { z } from "zod";

const name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const number = z.int().min(-1_000_000).max(1_000_000);
const value = z.union([number, z.boolean(), name]);
const variable = z.strictObject({
  id: name,
  owner: name.default("player"),
  initial: value,
  min: number.optional(),
  max: number.optional(),
  hidden: z.boolean().default(false),
});
const move = z.strictObject({ who: name, to: name });
const change = z.union([
  z.strictObject({ id: name, set: value }),
  z.strictObject({ id: name, add: number }),
]);
const rule = z.strictObject({
  // Affection and other stats of the work, by id.
  stats: z.array(condition).max(5).optional(),
  challenge,
  requiresGrowth: growthGate,
  needs,
  transaction,
  scene: name.optional(),
  command: name.optional(),
  pace: z.enum(["free", "story"]).optional(),
  intent: name.optional(),
  present: z.array(name).max(8).optional(),
  at: name.optional(),
  when: z
    .array(z.strictObject({ id: name, equals: value }))
    .max(8)
    .default([]),
  minutes: z.int().min(0).max(10080).default(0),
  moves: z.array(move).max(16).default([]),
  changes: z.array(change).max(16).default([]),
});
const beat = z.strictObject({
  stats: z.array(condition).max(5).optional(),
  // What the event itself does to those stats, once.
  gains: z.array(effect).max(5).optional(),
  verdict,
  requiresGrowth: growthGate,
  slot: name.optional(),
  needs,
  id: name,
  kind: z.enum(["event", "quest", "complete", "fail", "route", "ending"]),
  title: name,
  cue: z
    .string()
    .trim()
    .min(1)
    .max(400)
    .refine((x) => !x.includes("\0")),
  scene: name.optional(),
  at: name.optional(),
  action: name.optional(),
  actor: name.optional(),
  quest: name.optional(),
  group: name.optional(),
  requires: z.array(name).max(12).default([]),
  day: z.int().min(1).max(100000).default(1),
  minute: z.int().min(0).max(1439).default(0),
  affinity: z.int().min(0).max(100).default(0),
  trust: z.int().min(0).max(100).default(0),
  chance: z.int().min(1).max(100).default(100),
  when: rule.shape.when,
  changes: rule.shape.changes,
});
export const world = z.strictObject({
  combat: combat.optional(),
  growth: growth.optional(),
  timetable: timetable.optional(),
  inventory: inventory.optional(),
  calendar: calendar.optional(),
  day: z.int().min(1).max(100000).default(1),
  minute: z.int().min(0).max(1439).default(480),
  free: z.boolean().optional(),
  beats: z.array(beat).max(120).optional(),
  places: z.array(name).min(1).max(100),
  start: name,
  actors: z
    .array(
      z.strictObject({
        id: name,
        place: name,
        hidden: z.boolean().default(false),
      }),
    )
    .max(64)
    .default([]),
  variables: z.array(variable).max(128).default([]),
  rules: z.array(rule).max(200).default([]),
});
type World = z.infer<typeof world>;
type Variable = World["variables"][number];
type Value = z.infer<typeof value>;
function valid(v: Variable, x: Value) {
  return (
    typeof v.initial === typeof x &&
    (typeof x === "number"
      ? x >= (v.min ?? -1000000) && x <= (v.max ?? 1000000)
      : v.min === undefined && v.max === undefined)
  );
}
export function validWorld(w: World, scenes: Set<string>) {
  if (!validCombat(w)) return false;
  const places = new Set(w.places);
  const actors = new Set(w.actors.map((a) => a.id));
  const vars = new Map(w.variables.map((v) => [v.id, v]));
  if (
    w.timetable &&
    (!w.calendar ||
      w.free ||
      w.rules.some(
        (r) =>
          r.pace ||
          (!r.command &&
            (r.minutes || r.moves.some((m) => m.who === "player"))),
      ) ||
      !validTable(
        w.timetable,
        w.minute,
        places,
        new Set(w.rules.flatMap((r) => (r.command ? [r.command] : []))),
        (id, x) => vars.has(id) && valid(vars.get(id)!, x),
      ))
  )
    return false;
  const beats = w.beats ?? [];
  if (
    (w.growth && !w.calendar) ||
    w.rules.some((r) => r.requiresGrowth?.outcome || r.requiresGrowth?.top) ||
    !validGrowth(
      w.growth,
      new Set(w.actors.filter((a) => !a.hidden).map((a) => a.id)),
      new Set(w.rules.flatMap((r) => (r.command ? [r.command] : []))),
      [...w.rules, ...beats].map((r) => r.requiresGrowth),
    )
  )
    return false;
  if (
    !validateStock(
      w.inventory,
      new Set(w.actors.filter((a) => !a.hidden).map((a) => a.id)),
      [...w.rules, ...beats],
    )
  )
    return false;
  const seen = new Map<string, (typeof beats)[number]>();
  for (const b of beats) {
    if (
      (b.slot &&
        (!w.timetable ||
          ![
            w.timetable.slots,
            ...w.timetable.overrides.map((o) => o.slots),
          ].some((list) => list.some((x) => x.title === b.slot)))) ||
      seen.has(b.id) ||
      b.requires.some(
        (id) => !seen.has(id) || seen.get(id).kind === "ending",
      ) ||
      !!b.quest !== (b.kind === "complete" || b.kind === "fail") ||
      (b.quest && seen.get(b.quest)?.kind !== "quest") ||
      (b.kind === "route" && !b.actor) ||
      (b.actor && !w.actors.some((a) => a.id === b.actor && !a.hidden)) ||
      (b.scene && !scenes.has(b.scene)) ||
      (b.at && !places.has(b.at)) ||
      (b.action &&
        !w.rules.some(
          (r) =>
            r.command === b.action &&
            (!b.scene || !r.scene || r.scene === b.scene),
        )) ||
      b.when.some(
        (c) => !vars.has(c.id) || !valid(vars.get(c.id)!, c.equals),
      ) ||
      new Set(b.changes.map((c) => c.id)).size !== b.changes.length ||
      b.changes.some(
        (c) =>
          !vars.has(c.id) ||
          ("add" in c
            ? typeof vars.get(c.id)!.initial !== "number"
            : !valid(vars.get(c.id)!, c.set)),
      )
    )
      return false;
    seen.set(b.id, b);
  }
  const mobile = (id: string) => id === "player" || actors.has(id);
  return (
    (!w.calendar ||
      validCalendar(
        w.calendar,
        actors,
        places,
        new Set(w.actors.filter((a) => !a.hidden).map((a) => a.id)),
        (id, x) => vars.has(id) && valid(vars.get(id)!, x),
        (w.day - 1) * 1440 + w.minute,
      )) &&
    places.size === w.places.length &&
    places.has(w.start) &&
    actors.size === w.actors.length &&
    !actors.has("player") &&
    !actors.has("world") &&
    w.actors.every((a) => places.has(a.place)) &&
    vars.size === w.variables.length &&
    w.variables.every(
      (v) => (v.owner === "world" || mobile(v.owner)) && valid(v, v.initial),
    ) &&
    [...scenes].every(
      (scene) =>
        w.rules.filter((r) => r.intent && (!r.scene || r.scene === scene))
          .length <= 32,
    ) &&
    w.rules.every(
      (r) =>
        (r.command !== undefined || r.scene !== undefined) &&
        (!(r.intent || r.pace || r.transaction) || !!r.command) &&
        (!r.present || r.present.every((id) => actors.has(id))) &&
        (!r.scene || scenes.has(r.scene)) &&
        (!r.at || places.has(r.at)) &&
        r.when.every(
          (c) => vars.has(c.id) && valid(vars.get(c.id)!, c.equals),
        ) &&
        new Set(r.moves.map((m) => m.who)).size === r.moves.length &&
        r.moves.every((m) => mobile(m.who) && places.has(m.to)) &&
        new Set(r.changes.map((c) => c.id)).size === r.changes.length &&
        r.changes.every(
          (c) =>
            vars.has(c.id) &&
            ("add" in c
              ? typeof vars.get(c.id)!.initial === "number"
              : valid(vars.get(c.id)!, c.set)),
        ),
    )
  );
}

// One fresh projection per selected branch. Never mutate the frozen work.
export function createWorld(
  w: World,
  emit: Parameters<typeof schedule>[4] = () => {},
  seed = "preview",
  canAct: (cmd: string) => boolean = () => true,
) {
  let free = w.free ?? false;
  let scores: Values = {};
  let clock = (w.day - 1) * 1440 + w.minute;
  const locations = new Map(w.actors.map((a) => [a.id, a.place]));
  locations.set("player", w.start);
  const training = w.growth
    ? develop(w.growth, seed, w.day, w.calendar!.epoch)
    : undefined;
  const bag = w.inventory ? possessions(w.inventory, locations) : undefined;
  const judge =
    w.combat || w.rules.some((r) => r.challenge)
      ? referee(w.combat, seed, locations, bag, training)
      : undefined;
  const defs = new Map(w.variables.map((v) => [v.id, v]));
  const values = new Map(w.variables.map((v) => [v.id, v.initial]));
  const scheduleDay = w.timetable
    ? dayPlanner(w.timetable, w.calendar!.epoch, w.day, values)
    : undefined;
  const agenda = w.calendar
    ? schedule(w.calendar, clock, locations, values, emit)
    : undefined;
  function advance(minutes: number, arrive = () => {}) {
    if (agenda) agenda.advance(clock + minutes, arrive);
    else arrive();
    clock += minutes;
    training?.advance(Math.floor(clock / 1440) + 1);
  }
  const groups = new Map<string | undefined, World["rules"]>();
  for (const r of w.rules) {
    const rules = groups.get(r.command) ?? [];
    rules.push(r);
    groups.set(r.command, rules);
  }
  function eligible(r: World["rules"][number], scene: string) {
    return (
      allowed(r.stats, scores) &&
      (!r.requiresGrowth || training?.allows(r.requiresGrowth)) &&
      (!r.needs || bag?.has(r.needs)) &&
      (!r.scene || scene === r.scene) &&
      (!r.present ||
        r.present.every(
          (id) => locations.get(id) === locations.get("player"),
        )) &&
      (!r.intent ||
        r.changes.every(
          (c) =>
            !("add" in c) ||
            c.add >= 0 ||
            (values.get(c.id) as number) + c.add >=
              (defs.get(c.id)!.min ?? -1000000),
        )) &&
      (!r.at || r.at === locations.get("player")) &&
      r.when.every((c) => values.get(c.id) === c.equals)
    );
  }
  // Whether an eligible rule can be carried out now. Changes nothing, so the
  // timetable can ask before the reader does.
  function ready(r: World["rules"][number]) {
    if (r.command && !canAct(r.command)) return;
    if (r.command && judge && !judge.ready(r.challenge, r.command)) return;
    const round = roundAction(r.challenge);
    const step =
      !round && scheduleDay && r.command
        ? scheduleDay.prepare(
            r.command,
            clock,
            r.minutes,
            r.moves.find((m) => m.who === "player")?.to,
          )
        : undefined;
    if (!round && scheduleDay && r.command && !step) return;
    if (r.command && training && !training.can(r.command)) return;
    if (r.transaction && !bag?.can(r.transaction)) return;
    return { step };
  }
  function timetableNow(scene: string) {
    const now = scheduleDay!.view(clock);
    return {
      ...now,
      choices: now.choices.map((c) => {
        const r = groups.get(c.command)?.find((r) => eligible(r, scene));
        return r && ready(r) ? c : { ...c, blocked: true as const };
      }),
    };
  }
  function moves(scene: string) {
    if (!judge?.active()) return undefined;
    return w.rules.flatMap((r) =>
      r.command &&
      roundAction(r.challenge) &&
      eligible(r, scene) &&
      judge.ready(r.challenge, r.command)
        ? [
            {
              command: r.command,
              mana: r.challenge?.kind === "attack" ? r.challenge.mana : 0,
            },
          ]
        : [],
    );
  }
  function candidates(scene: string, text: string) {
    if (groups.has(text.trim())) return [];
    return w.rules.flatMap((r, i) =>
      r.intent &&
      (!r.scene || r.scene === scene) &&
      roundAction(r.challenge) === !!judge?.active()
        ? [{ id: i + 1, intent: r.intent }]
        : [],
    );
  }
  function act(scene: string, text: string, id?: number) {
    judge?.begin();
    training?.begin();
    if (groups.has(text.trim())) return apply(scene, text);
    if (!id && agenda && !free && !scheduleDay && !judge?.active())
      advance(w.calendar!.turnMinutes);
    if (!Number.isInteger(id) || !id || id < 1 || id > w.rules.length) return;
    const selected = w.rules[id - 1];
    if (!selected.intent || (selected.scene && selected.scene !== scene))
      return;
    return apply(scene, selected.command, selected);
  }
  function apply(
    scene: string,
    command?: string,
    selected?: World["rules"][number],
  ) {
    const rules = groups.get(command?.trim());
    if (!rules) return;
    const r = rules.find(
      (r) => (!selected || r === selected) && eligible(r, scene),
    );
    if (!r)
      return (command && (scheduleDay || training?.has(command))) ||
        rules.some((x) => x.requiresGrowth || x.challenge || x.stats) ||
        selected ||
        rules.some((x) => x.intent || x.transaction || x.needs)
        ? { status: "blocked" as const }
        : undefined;
    const able = ready(r);
    if (!able) return { status: "blocked" as const };
    const { step } = able;
    if (r.transaction) bag!.apply(r.transaction);
    if (r.challenge) judge!.run(r.challenge, r.command!);
    const failed = !!r.challenge && judge?.failed();
    if (r.command && !failed) training?.apply(r.command);
    if (r.pace) free = r.pace === "free";
    const minutes = step?.minutes ?? (agenda && free ? 0 : r.minutes);
    const travel = () => {
      if (failed) return;
      for (const m of r.moves) {
        locations.set(m.who, m.to);
        agenda?.activities.delete(m.who);
      }
    };
    const first = !!step && !!w.timetable!.arriveFirst;
    if (first) travel();
    advance(minutes, () => {
      if (!first) travel();
      if (!failed) update(r.changes);
    });
    step?.commit();
    return {
      plan: r.challenge ? undefined : step?.plan,
      gain: failed ? undefined : step?.gain,
      failed,
      status: "applied" as const,
      command: r.command,
      intent:
        r.intent ??
        (r.challenge ||
        r.transaction ||
        step ||
        (r.command && training?.has(r.command))
          ? r.command
          : undefined),
      minutes,
    };
  }
  function update(changes: World["rules"][number]["changes"]) {
    for (const c of changes) {
      const v = defs.get(c.id)!;
      values.set(
        c.id,
        !("add" in c)
          ? c.set
          : Math.max(
              v.min ?? -1000000,
              Math.min(v.max ?? 1000000, (values.get(c.id) as number) + c.add),
            ),
      );
    }
  }
  function matches(b: NonNullable<World["beats"]>[number]) {
    return (
      allowed(b.stats, scores) &&
      (!b.verdict ? !judge?.failed() : judge?.matches(b.verdict)) &&
      (!b.requiresGrowth || training?.allows(b.requiresGrowth)) &&
      (!b.slot || scheduleDay?.title() === b.slot) &&
      (!b.needs || bag?.has(b.needs)) &&
      clock >= (b.day - 1) * 1440 + b.minute &&
      (!b.at || locations.get("player") === b.at) &&
      b.when.every((c) => values.get(c.id) === c.equals)
    );
  }
  function view(privateView = false, scene = "") {
    const place = locations.get("player")!;
    const actors = w.actors
      .filter(
        (a) => privateView || (!a.hidden && locations.get(a.id) === place),
      )
      .map((a) => ({
        id: a.id,
        place: locations.get(a.id)!,
        ...(agenda ? { activity: agenda.activities.get(a.id) } : {}),
      }));
    const visible = new Set(["player", "world", ...actors.map((a) => a.id)]);
    const variables = w.variables
      .filter((v) => privateView || (!v.hidden && visible.has(v.owner)))
      .map((v) => ({ id: v.id, owner: v.owner, value: values.get(v.id)! }));
    return {
      ...(judge ? { challenge: { ...judge.view(), moves: moves(scene) } } : {}),
      ...(training ? { growth: training.view(privateView) } : {}),
      ...(scheduleDay ? { timetable: timetableNow(scene) } : {}),
      ...(bag ? { inventory: bag.view(privateView) } : {}),
      ...(agenda ? { calendar: agenda.view(privateView) } : {}),
      day: Math.floor(clock / 1440) + 1,
      minute: clock % 1440,
      place,
      actors,
      variables,
    };
  }
  return {
    fighting: () => !!judge?.active(),
    giftAffinity: (actor?: string) => bag?.affinity(actor) ?? 0,
    init: () => advance(0),
    score: (values: Values) => void (scores = values),
    apply,
    act,
    candidates,
    view,
    matches,
    update,
    paused: () => free,
  };
}
