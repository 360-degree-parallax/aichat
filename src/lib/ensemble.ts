import { z } from "zod";
import type { Relation } from "./character";
const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !/[\0\r\n|\[\]]/.test(x));
export const voices = z
  .array(
    z.strictObject({
      name: key,
      style: z
        .string()
        .trim()
        .min(1)
        .max(160)
        .refine((x) => !x.includes("\0")),
    }),
  )
  .min(2)
  .max(4)
  .optional();
const phase = z.enum(["single", "crush", "rejected", "dating", "ex"]);
export const loveGate = z.strictObject({ who: key, state: phase }).optional();
const threshold = z.int().min(0).max(100).default(0);
const target = { command: key, who: key };
const consent = {
  ...target,
  affinity: threshold,
  trust: threshold,
  secret: z.boolean().default(false),
  minTurns: z.int().min(0).max(1000).optional(),
};
export const romance = z
  .array(
    z.discriminatedUnion("kind", [
      z.strictObject({
        ...target,
        kind: z.enum(["crush", "reject", "breakup", "reveal"]),
      }),
      z.strictObject({ ...consent, kind: z.enum(["confess", "reconcile"]) }),
      z.strictObject({
        ...target,
        kind: z.literal("rumor"),
        from: key,
        to: key,
      }),
    ]),
  )
  .min(1)
  .max(100)
  .optional();
type Rules = z.infer<typeof romance>;
type Scene = { speaker: string; voices?: z.infer<typeof voices> };
type Feeling = Pick<Relation, "affinity" | "trust"> & Partial<Relation>;
export function roster(s: Scene) {
  return s.voices?.map((v) => v.name) ?? [s.speaker];
}
export function validCast(s: Scene) {
  const ids = roster(s);
  return ids.includes(s.speaker) && new Set(ids).size === ids.length;
}
export function validLove(
  rules: Rules,
  people: Set<string>,
  commands: Set<string>,
) {
  return (
    !rules ||
    (new Set(rules.map((r) => r.command)).size === rules.length &&
      rules.every(
        (r) =>
          commands.has(r.command) &&
          people.has(r.who) &&
          (r.kind !== "rumor" ||
            (new Set([r.who, r.from, r.to]).size === 3 &&
              people.has(r.from) &&
              people.has(r.to))),
      ))
  );
}
type Pair = {
  state: z.infer<typeof phase>;
  secret: boolean;
  known: Set<string>;
  jealous: Set<string>;
};
export function social(rules: Rules) {
  const pairs = new Map<string, Pair>();
  const actions = new Map((rules ?? []).map((r) => [r.command, r]));
  const peek = (name: string): Pair =>
    pairs.get(name) ?? {
      state: "single",
      secret: false,
      known: new Set([name]),
      jealous: new Set(),
    };
  const get = (name: string) => {
    const p = peek(name);
    pairs.set(name, p);
    return p;
  };
  function lead(s: Scene, text: string, index: number) {
    if (!s.voices) return s.speaker;
    const people = roster(s);
    const event = actions.get(text.trim());
    const target = event?.kind === "rumor" ? event.from : event?.who;
    const sorted = [...people].sort((a, b) => b.length - a.length);
    const explicit = sorted.find((n) => text.includes("@" + n));
    if (explicit) return explicit;
    if (target && people.includes(target)) return target;
    const words = text.split(/[^\p{L}\p{N}]+/u);
    for (const word of words) {
      const named = sorted.find(
        (n) =>
          word.startsWith(n) &&
          /^(?:아|야|씨|님|에게|한테|은|는|이|가|랑|과|와|도)?$/u.test(
            word.slice(n.length),
          ),
      );
      if (named) return named;
    }
    return people[(people.indexOf(s.speaker) + index) % people.length];
  }
  function allowed(cmd: string, people: string[], turns?: Map<string, number>) {
    const a = actions.get(cmd);
    if (!a) return true;
    if (turns && "minTurns" in a && (turns.get(a.who) ?? 0) < (a.minTurns ?? 0))
      return false;
    // Asking must not write: the timetable asks about every command on offer.
    const p = peek(a.who);
    if (a.kind === "rumor")
      return (
        p.state === "dating" &&
        p.secret &&
        p.known.has(a.from) &&
        !p.known.has(a.to) &&
        people.includes(a.from) &&
        people.includes(a.to)
      );
    if (!people.includes(a.who)) return false;
    switch (a.kind) {
      case "crush":
        return p.state === "single" || p.state === "rejected";
      case "confess":
        return p.state !== "dating" && p.state !== "ex";
      case "reject":
        return p.state === "crush";
      case "breakup":
        return p.state === "dating";
      case "reconcile":
        return p.state === "ex";
      case "reveal":
        return p.state === "dating" && p.secret;
    }
  }
  function react(who: string) {
    const p = get(who);
    for (const [name, rival] of pairs) {
      if (name === who) continue;
      if (
        p.state === "dating" &&
        (!p.secret || p.known.has(name)) &&
        ["crush", "dating"].includes(rival.state)
      )
        rival.jealous.add(who);
      else rival.jealous.delete(who);
    }
  }
  function apply(
    cmd: string,
    people: string[],
    relations: Map<string, Feeling | null>,
    gift: (who: string) => number,
  ) {
    const a = actions.get(cmd);
    if (!a || !allowed(cmd, people)) return;
    const p = get(a.who);
    if (a.kind === "rumor") {
      for (const name of people) p.known.add(name);
      react(a.who);
      return;
    }
    if (a.kind === "crush") p.state = "crush";
    if (a.kind === "reject") p.state = "rejected";
    if (a.kind === "breakup") p.state = "ex";
    if (a.kind === "reveal") p.secret = false;
    if (a.kind === "confess" || a.kind === "reconcile") {
      const r = relations.get(a.who);
      if (
        (r?.affinity ?? 0) + gift(a.who) >= a.affinity &&
        (r?.trust ?? 0) >= a.trust
      ) {
        p.state = "dating";
        p.secret = a.secret;
        p.known = new Set(people);
      } else if (a.kind === "confess") p.state = "rejected";
    }
    if (p.secret) for (const n of people) p.known.add(n);
    for (const name of pairs.keys()) react(name);
  }
  function project(people: string[]) {
    return [...pairs].flatMap(([who, p]) => {
      if (
        p.state === "single" ||
        (!people.includes(who) && !people.some((n) => p.known.has(n))) ||
        (p.secret && !people.every((n) => p.known.has(n)))
      )
        return [];
      const rivals = [...p.jealous].filter((n) => {
        const other = get(n);
        return !other.secret || people.every((x) => other.known.has(x));
      });
      return [[who, p.state, p.secret, ...rivals]];
    });
  }
  return {
    lead,
    allowed,
    apply,
    project,

    allows: (g: NonNullable<z.infer<typeof loveGate>>) =>
      get(g.who).state === g.state,
    view: () =>
      [...pairs]
        .filter(([, p]) => p.state !== "single")
        .map(([who, p]) => ({ who, state: p.state, secret: p.secret })),
    audit: () =>
      [...pairs].map(([who, p]) => ({
        who,
        state: p.state,
        secret: p.secret,
        known: [...p.known],
        jealous: [...p.jealous],
      })),
  };
}
