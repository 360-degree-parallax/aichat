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
  scene: name.optional(),
  command: name.optional(),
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
export const world = z.strictObject({
  day: z.int().min(1).max(100000).default(1),
  minute: z.int().min(0).max(1439).default(480),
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
  const places = new Set(w.places);
  const actors = new Set(w.actors.map((a) => a.id));
  const vars = new Map(w.variables.map((v) => [v.id, v]));
  const mobile = (id: string) => id === "player" || actors.has(id);
  return (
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
        (!r.intent || !!r.command) &&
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
export function createWorld(w: World) {
  let clock = (w.day - 1) * 1440 + w.minute;
  const locations = new Map(w.actors.map((a) => [a.id, a.place]));
  locations.set("player", w.start);
  const defs = new Map(w.variables.map((v) => [v.id, v]));
  const values = new Map(w.variables.map((v) => [v.id, v.initial]));
  const groups = new Map<string | undefined, World["rules"]>();
  for (const r of w.rules) {
    const rules = groups.get(r.command) ?? [];
    rules.push(r);
    groups.set(r.command, rules);
  }
  function candidates(scene: string, text: string) {
    if (groups.has(text.trim())) return [];
    return w.rules.flatMap((r, i) =>
      r.intent && (!r.scene || r.scene === scene)
        ? [{ id: i + 1, intent: r.intent }]
        : [],
    );
  }
  function act(scene: string, text: string, id?: number) {
    if (groups.has(text.trim())) return apply(scene, text);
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
      (r) =>
        (!selected || r === selected) &&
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
        r.when.every((c) => values.get(c.id) === c.equals),
    );
    if (!r)
      return selected || rules.some((x) => x.intent)
        ? { status: "blocked" as const }
        : undefined;
    clock += r.minutes;
    for (const m of r.moves) locations.set(m.who, m.to);
    for (const c of r.changes) {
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
    return {
      status: "applied" as const,
      command: r.command,
      intent: r.intent,
      minutes: r.minutes,
    };
  }
  function view(privateView = false) {
    const place = locations.get("player")!;
    const actors = w.actors
      .filter(
        (a) => privateView || (!a.hidden && locations.get(a.id) === place),
      )
      .map((a) => ({ id: a.id, place: locations.get(a.id)! }));
    const visible = new Set(["player", "world", ...actors.map((a) => a.id)]);
    const variables = w.variables
      .filter((v) => privateView || (!v.hidden && visible.has(v.owner)))
      .map((v) => ({ id: v.id, owner: v.owner, value: values.get(v.id)! }));
    return {
      day: Math.floor(clock / 1440) + 1,
      minute: clock % 1440,
      place,
      actors,
      variables,
    };
  }
  return { apply, act, candidates, view };
}
