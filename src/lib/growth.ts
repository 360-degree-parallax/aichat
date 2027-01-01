import { z } from "zod";
import { roll } from "./narrative";

const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((s) => !s.includes("\0"));
const score = z.int().min(0).max(10000),
  pct = z.int().min(0).max(100);
const threshold = z.strictObject({
  stat: key,
  min: score,
  mastery: score.default(0),
});
const result = z.enum([
  "success",
  "critical",
  "failure",
  "pass",
  "fail",
  "rest",
]);
export const growthGate = z
  .strictObject({
    ability: threshold.optional(),
    level: z.int().min(1).max(100).optional(),
    skill: key.optional(),
    job: key.optional(),
    promotion: key.optional(),
    outcome: result.optional(),
    top: z.int().min(1).max(65).optional(),
  })
  .refine((x) => Object.keys(x).length > 0)
  .optional();
const activity = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("train"),
    stat: key,
    gain: score.min(1),
    xp: score.default(10),
    chance: pct.default(90),
    critical: pct.default(10),
    fatigue: pct.default(15),
    stress: pct.default(5),
  }),
  z.strictObject({
    kind: z.literal("rest"),
    fatigue: pct.default(50),
    stress: pct.default(50),
    treat: z.boolean().default(false),
  }),
  z.strictObject({
    kind: z.enum(["exam", "contest"]),
    stat: key,
    pass: score,
    top: z.int().min(1).max(65).optional(),
    promotion: key.optional(),
  }),
]);
export const growth = z.strictObject({
  stats: z
    .array(
      z.strictObject({
        id: key,
        initial: score.default(0),
        talent: z.int().min(1).max(300).default(100),
      }),
    )
    .min(1)
    .max(16),
  traits: z
    .array(
      z.strictObject({
        name: key,
        stat: key,
        bonus: z.int().min(-99).max(200),
      }),
    )
    .max(16)
    .default([]),
  xpPerLevel: score.min(1).default(100),
  activities: z
    .array(z.strictObject({ command: key, effect: activity }))
    .min(1)
    .max(100),
  rivals: z
    .array(
      z.strictObject({ actor: key, stat: key, initial: score, daily: score }),
    )
    .max(128)
    .default([]),
  unlocks: z
    .array(
      z.strictObject({
        kind: z.enum(["skill", "job"]),
        name: key,
        ability: threshold,
        level: z.int().min(1).max(100).default(1),
        promotion: key.optional(),
      }),
    )
    .max(64)
    .default([]),
});
type Config = z.infer<typeof growth>;
type Gate = z.infer<typeof growthGate>;
const distinct = (a: string[]) => new Set(a).size === a.length;
export function validGrowth(
  c: Config | undefined,
  actors: Set<string>,
  commands: Set<string>,
  gates: Gate[],
) {
  if (!c) return !gates.some(Boolean);
  const stats = new Set(c.stats.map((x) => x.id));
  const titles = new Set(
    c.activities.flatMap((a) =>
      "promotion" in a.effect && a.effect.promotion ? [a.effect.promotion] : [],
    ),
  );
  return (
    stats.size === c.stats.length &&
    distinct(c.activities.map((x) => x.command)) &&
    distinct(c.unlocks.map((x) => x.name)) &&
    distinct(c.rivals.map((x) => JSON.stringify([x.actor, x.stat]))) &&
    c.traits.every((t) => stats.has(t.stat)) &&
    c.rivals.every((r) => actors.has(r.actor) && stats.has(r.stat)) &&
    c.activities.every(
      ({ command, effect: e }) =>
        commands.has(command) &&
        (e.kind === "rest" || stats.has(e.stat)) &&
        (e.kind !== "exam" || !e.top),
    ) &&
    c.unlocks.every(
      (u) =>
        stats.has(u.ability.stat) && (!u.promotion || titles.has(u.promotion)),
    ) &&
    gates.every(
      (g) =>
        !g ||
        ((!g.ability || stats.has(g.ability.stat)) &&
          (!g.skill ||
            c.unlocks.some((u) => u.kind === "skill" && u.name === g.skill)) &&
          (!g.job ||
            c.unlocks.some((u) => u.kind === "job" && u.name === g.job)) &&
          (!g.promotion || titles.has(g.promotion))),
    )
  );
}
type Outcome = {
  command: string;
  day: number;
  result: z.infer<typeof result>;
  gain?: number;
  xp?: number;
  rank?: number;
  score?: number;
  standings?: { actor: string; score: number; rank: number }[];
};
const cap = (n: number, max = 100) => Math.min(max, Math.max(0, n));
export function develop(c: Config, seed: string, start: number, epoch: string) {
  const base = Date.parse(epoch + "T00:00:00Z");
  const stats = new Map(
    c.stats.map((s) => [
      s.id,
      {
        id: s.id,
        value: s.initial,
        mastery: 0,
        rate: cap(
          s.talent +
            c.traits
              .filter((t) => t.stat === s.id)
              .reduce((n, t) => n + t.bonus, 0),
          300,
        ),
      },
    ]),
  );
  const effects = new Map(c.activities.map((a) => [a.command, a.effect]));
  const promotions = new Set<string>(),
    attempts = new Map<string, number>(),
    repeats = new Map<string, number>(),
    examined = new Set<string>();
  let day = start,
    xp = 0,
    fatigue = 0,
    stress = 0,
    injured = false,
    sick = false;
  let last: Outcome | undefined,
    current: Outcome | undefined,
    competition: Outcome | undefined;
  function recover(body: number, mind: number, treat = false) {
    fatigue = cap(fatigue - body);
    stress = cap(stress - mind);
    if (treat || fatigue === 0) injured = false;
    if (treat || stress === 0) sick = false;
  }
  const level = () => Math.min(100, 1 + Math.floor(xp / c.xpPerLevel));
  const qualifies = (a: z.infer<typeof threshold>) => {
    const s = stats.get(a.stat)!;
    return s.value >= a.min && s.mastery >= a.mastery;
  };
  const unlocked = () =>
    c.unlocks.filter(
      (u) =>
        level() >= u.level &&
        qualifies(u.ability) &&
        (!u.promotion || promotions.has(u.promotion)),
    );
  function allows(g: Gate) {
    return (
      !g ||
      ((!g.level || level() >= g.level) &&
        (!g.ability || qualifies(g.ability)) &&
        (!g.promotion || promotions.has(g.promotion)) &&
        (!g.skill || unlocked().some((x) => x.name === g.skill)) &&
        (!g.job || unlocked().some((x) => x.name === g.job)) &&
        (!g.outcome || current?.result === g.outcome) &&
        (!g.top || (current?.rank ?? Infinity) <= g.top))
    );
  }
  const snapshot = () => ({
    day,
    xp,
    level: level(),
    stats: [...stats.values()].map((s) => ({
      id: s.id,
      value: s.value,
      mastery: s.mastery,
    })),
  });
  function report(from: ReturnType<typeof snapshot>) {
    return {
      from: from.day,
      to: day,
      xp: xp - from.xp,
      levels: level() - from.level,
      stats: from.stats.map((x) => ({
        id: x.id,
        gain: stats.get(x.id)!.value - x.value,
        mastery: stats.get(x.id)!.mastery - x.mastery,
      })),
    };
  }
  let week = snapshot(),
    month = snapshot(),
    weekly: ReturnType<typeof report> | undefined,
    monthly: ReturnType<typeof report> | undefined;
  function advance(toDay: number) {
    while (day < toDay) {
      const next = new Date(base + day * 86400000);
      const monday = next.getUTCDay() === 1,
        first = next.getUTCDate() === 1;
      if (monday) weekly = report(week);
      if (first) monthly = report(month);
      day++;
      if (monday) week = snapshot();
      if (first) month = snapshot();
      repeats.clear();
      examined.clear();
      recover(20, 10);
    }
  }
  function can(command: string) {
    const e = effects.get(command);
    if (!e || e.kind === "rest") return true;
    if (injured || sick) return false;
    return e.kind === "train"
      ? (repeats.get(e.stat) ?? 0) < 5
      : !examined.has(command);
  }
  const rivalScore = (r: Config["rivals"][number]) =>
    cap(r.initial + (day - start) * r.daily, 10000);
  function apply(command: string) {
    const e = effects.get(command);
    if (!e) return;
    if (e.kind === "rest") {
      recover(e.fatigue, e.stress, e.treat);
      last = current = { command, day, result: "rest" };
      return;
    }
    const stat = stats.get(e.stat)!;
    if (e.kind === "train") {
      const n = (attempts.get(e.stat) ?? 0) + 1;
      attempts.set(e.stat, n);
      const count = repeats.get(e.stat) ?? 0;
      repeats.set(e.stat, count + 1);
      const success =
        roll(seed, "train:" + e.stat, n) <
        cap(e.chance - Math.floor((fatigue + stress) / 5));
      const critical =
        success && roll(seed, "critical:" + e.stat, n) < e.critical;
      const scale = success
        ? ((critical ? 2 : 1) * stat.rate) / 100 / (count + 1)
        : 0;
      const gain = Math.min(10000 - stat.value, Math.floor(e.gain * scale));
      const earned = Math.min(99 * c.xpPerLevel - xp, Math.floor(e.xp * scale));
      stat.value += gain;
      stat.mastery = cap(
        stat.mastery + (critical ? 2 : success ? 1 : 0),
        10000,
      );
      xp += earned;
      fatigue = cap(fatigue + e.fatigue);
      stress = cap(stress + e.stress);
      injured = fatigue === 100;
      sick = stress === 100;
      last = current = {
        command,
        day,
        result: critical ? "critical" : success ? "success" : "failure",
        gain,
        xp: earned,
      };
      return;
    }
    examined.add(command);
    const score = stat.value;
    const scores = [
      { actor: "player", score },
      ...c.rivals
        .filter((r) => r.stat === e.stat)
        .map((r) => ({ actor: r.actor, score: rivalScore(r) })),
    ].sort((a, b) => b.score - a.score);
    let place = 0;
    const standings =
      e.kind === "contest"
        ? scores.map((x, i) => {
            if (!i || scores[i - 1].score !== x.score) place = i + 1;
            return { ...x, rank: place };
          })
        : undefined;
    const rank = standings?.find((x) => x.actor === "player")?.rank;
    const pass = score >= e.pass && (!e.top || rank! <= e.top);
    if (pass && e.promotion) promotions.add(e.promotion);
    last = current = {
      command,
      day,
      result: pass ? "pass" : "fail",
      score,
      rank,
      standings,
    };
    if (standings) competition = current;
  }
  function view(privateView: boolean) {
    const open = unlocked();
    return {
      ...snapshot(),
      fatigue,
      stress,
      injured,
      sick,
      skills: open.filter((x) => x.kind === "skill").map((x) => x.name),
      jobs: open.filter((x) => x.kind === "job").map((x) => x.name),
      promotions: [...promotions],
      last,
      ...(competition && competition !== last
        ? { previousContest: competition }
        : {}),
      weekly,
      monthly,
      ...(privateView
        ? {
            rivals: c.rivals.map((r) => ({
              actor: r.actor,
              stat: r.stat,
              value: rivalScore(r),
            })),
          }
        : {}),
    };
  }
  return {
    advance,
    can,
    apply,
    allows,
    view,
    begin: () => {
      current = undefined;
    },
    value: (id: string) => stats.get(id)!.value,
    award: (points: number) => {
      const actual = Math.min(99 * c.xpPerLevel - xp, points);
      xp += actual;
      return actual;
    },
    has: (command: string) => effects.has(command),
  };
}
