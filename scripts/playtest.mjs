import { registerHooks } from "node:module";

// Node 24 strips TypeScript but requires explicit extensions outside Next.
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier.startsWith("./") &&
      context.parentURL?.includes("/src/lib/") &&
      !specifier.endsWith(".ts")
    )
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
import { readFileSync } from "node:fs";
import { z } from "zod";
const { plot, direct, modes, routeModel } = await import("../src/lib/plot.ts");
const { estimate } = await import("../src/lib/cost.ts");
const { vertexPricing } = await import("../src/lib/vertex.ts");
const { roster } = await import("../src/lib/ensemble.ts");
const { roll } = await import("../src/lib/narrative.ts");
const options = z.strictObject({
  turns: z.int().min(100).max(1000).default(100),
  runs: z.int().min(1).max(20).default(3),
  seed: z.string().max(64).default("lucid"),
  step: z.int().min(0).max(10).default(3),
  initialAffinity: z.int().min(0).max(100).default(0),
  initialTrust: z.int().min(0).max(100).default(0),
  input: z.int().min(1).max(200000).default(12000),
  output: z.int().min(1).max(16000).default(900),
  history: z.int().min(1).max(20000).default(1000),
  fx: z
    .number()
    .positive()
    .max(100000)
    .default(Number(process.env.AI_USD_KRW || 1400)),
  trace: z.boolean().default(false),
});

// Over-approximate possible facts across branches. Never infer impossibility from a missed roll.
function graph(p) {
  const beats = p.world?.beats ?? [],
    rules = p.world?.rules ?? [];
  const scenes = new Set(p.starts),
    fired = new Set(),
    clues = new Set(),
    edges = new Set();
  const mutable = new Set(
    [...rules, ...beats].flatMap((r) => r.changes.map((c) => c.id)),
  );
  const possible = (b) =>
    b.when.every(
      (c) =>
        mutable.has(c.id) ||
        p.world.calendar ||
        p.world.variables.find((v) => v.id === c.id)?.initial === c.equals,
    );
  let before;
  const size = () => scenes.size + fired.size + clues.size + edges.size;
  do {
    before = size();
    for (const s of p.scenes)
      if (scenes.has(s.id)) {
        for (const k of s.plant) if (!s.resolve.includes(k)) clues.add(k);
        for (const e of s.next) {
          // The engine takes the first matching edge. A prior unconditional edge can shadow later ones.
          if (
            s.next
              .slice(0, s.next.indexOf(e))
              .some(
                (x) =>
                  x.after <= e.after &&
                  !x.requiresAction &&
                  !x.requiresLove &&
                  !x.requiresMind &&
                  !x.requiresBeat &&
                  !x.requires.length &&
                  !x.keywords.length &&
                  !x.affinity &&
                  !x.trust,
              )
          )
            continue;
          if (
            e.requires.some((k) => !clues.has(k) || s.resolve.includes(k)) ||
            (e.requiresBeat && !fired.has(e.requiresBeat))
          )
            continue;
          if (
            e.requiresAction &&
            !rules.some(
              (r) =>
                r.command === e.requiresAction &&
                (!r.scene || r.scene === s.id) &&
                possible(r),
            )
          )
            continue;
          if (
            e.requiresLove?.state === "dating" &&
            !p.romance?.some(
              (r) => r.who === e.requiresLove.who && r.kind === "confess",
            )
          )
            continue;
          edges.add(e);
          scenes.add(e.to);
        }
      }
    for (const b of beats) {
      const needs = [...b.requires, ...(b.quest ? [b.quest] : [])];
      if (
        (b.scene && !scenes.has(b.scene)) ||
        !possible(b) ||
        needs.some((k) => !fired.has(k))
      )
        continue;
      if (
        b.group &&
        needs.some((k) => beats.find((x) => x.id === k)?.group === b.group)
      )
        continue;
      if (
        b.action &&
        !rules.some(
          (r) =>
            r.command === b.action &&
            (!r.scene || scenes.has(r.scene)) &&
            possible(r),
        )
      )
        continue;
      fired.add(b.id);
    }
  } while (size() !== before);
  const endings = beats.filter((b) => b.kind === "ending" && fired.has(b.id));
  const exit = new Set(
    p.scenes
      .filter(
        (s) => s.ending || endings.some((b) => !b.scene || b.scene === s.id),
      )
      .map((s) => s.id),
  );
  for (let i = 0; i < p.scenes.length; i++)
    for (const s of p.scenes)
      if (s.next.some((e) => edges.has(e) && exit.has(e.to))) exit.add(s.id);
  return { scenes, fired, traps: [...scenes].filter((k) => !exit.has(k)) };
}
function play(p, o, start, target, run) {
  const seed = JSON.stringify([o.seed, start, target, run]);
  const rows = [],
    contacts = new Map(),
    scores = new Map(),
    seen = new Set(),
    dates = new Map(),
    events = new Set(),
    visits = new Map(),
    states = new Map();
  let ending = null,
    blocked = 0,
    longest = 0,
    stall = null;
  const step = Math.min(o.step, p.quality?.maxStep ?? 100);
  const commands = p.world?.rules ?? [];
  const track = p.romance?.find(
    (r) => r.who === target && r.kind === "confess",
  );
  const moments = [];
  for (let t = 0; t < o.turns; t++) {
    const preview = direct(p, start, rows, "", undefined, seed);
    if (preview.ended) break;
    const s = preview.current;
    const present = target && roster(s).includes(target) && !dates.has(target);
    const talk = present ? "@" + target + " 대화" : "대화";
    const moves = preview.world?.challenge?.moves;
    const choices = [
      ...new Set(
        moves
          ? moves.map((m) => m.command)
          : [
              ...commands
                .filter((r) => r.command && (!r.scene || r.scene === s.id))
                .map((r) => r.command),
              ...s.next.flatMap((e) => e.keywords),
              talk,
            ],
      ),
    ];

    const freq = (q) => visits.get(JSON.stringify([s.id, q])) ?? 0;
    const rank = (q) => {
      if (present && track) {
        if (q === track.command) {
          const score = scores.get(target);
          const ready =
            (contacts.get(target) ?? 0) >= (track.minTurns ?? 0) &&
            (score?.affinity ?? o.initialAffinity) + step >= track.affinity &&
            (score?.trust ?? o.initialTrust) + step >= track.trust;
          if (ready) return -2;
          // Leave room for gifts and alternative ways of satisfying a gate.
          if (t % 10 !== 9) return Infinity;
        }
        if (q === talk && (t + run) % 5 !== 4) return -1;
      }
      return freq(q) + roll(seed, q, t) / 100;
    };
    choices.sort((a, b) => rank(a) - rank(b));
    let plan, question, relation;
    for (const q of choices) {
      const key = JSON.stringify([s.id, q]);
      visits.set(key, freq(q) + 1);
      const project = (name) => {
        const prev = scores.get(preview.scope ? name : "") ?? {
          affinity: o.initialAffinity,
          trust: o.initialTrust,
        };
        return {
          affinity: Math.min(100, prev.affinity + step),
          trust: Math.min(100, prev.trust + step),
        };
      };
      relation = project(s.speaker);
      plan = direct(p, start, rows, q, undefined, seed, relation);
      if (plan.action?.status === "blocked") {
        blocked++;
        continue;
      }
      if (plan.current.speaker !== s.speaker) {
        relation = project(plan.current.speaker);
        plan = direct(p, start, rows, q, undefined, seed, relation);
      }
      question = q;
      break;
    }
    if (!question) {
      stall = { scene: s.id, turn: t + 1, reason: "no-candidate" };
      break;
    }
    seen.add(s.id);
    if (!plan.action?.failed)
      contacts.set(
        plan.current.speaker,
        (contacts.get(plan.current.speaker) ?? 0) + 1,
      );
    scores.set(preview.scope ? plan.current.speaker : "", relation);
    rows.push({ question, relation });
    moments.push(s.important);
    for (const id of plan.firedBeats ?? []) events.add(id);
    for (const r of plan.romance ?? [])
      if (r.state === "dating" && !dates.has(r.who)) dates.set(r.who, t + 1);
    if (plan.finalTurn) {
      ending = plan.story?.ending ?? s.id;
      break;
    }
    const state = JSON.stringify([
      s.id,
      plan.privateWorld,
      plan.firedBeats,
      plan.romance,
      [...scores],
      plan.story?.free,
      plan.audit,
    ]);
    const count = (states.get(state) ?? 0) + 1;
    states.set(state, count);
    longest = Math.max(longest, count);
    if (count === 12 && !stall)
      stall = { scene: s.id, turn: t + 1, reason: "repeated-state" };
  }
  return {
    start,
    target,
    run,
    turns: rows.length,
    ending,
    blocked,
    repeatVisits: longest,
    stall: ending ? null : stall,
    scenes: [...seen],
    beats: [...events],
    dating: Object.fromEntries(dates),
    moments,
    ...(o.trace ? { trace: rows.map((r) => r.question) } : {}),
  };
}

const round = (x) => Math.round(x * 100) / 100;
function economics(paths, o) {
  const flash = !!vertexPricing("gemini-3.8-flash");
  const judge = process.env.ANTHROPIC_RELATION_MODEL || "claude-haiku-5-5";
  const summary = process.env.ANTHROPIC_SUMMARY_MODEL || "claude-haiku-5-5";
  return Object.entries(modes).flatMap(([tier, { base, step }]) =>
    [5, 10, 20].map((interval) => {
      let gross = 0,
        nano = 0,
        turns = 0,
        inputTokens = 0,
        outputTokens = 0;
      const missing = new Set(),
        calls = new Map();
      function add(model, input, output, n = 1, write = 0) {
        if (!n) return;
        const { cost } = estimate(model, {
          inputTokens: input,
          outputTokens: output,
          inputTokenDetails: { cacheWriteTokens: write },
        });
        if (cost === null) missing.add(model);
        else nano += cost * n;
        calls.set(model, (calls.get(model) ?? 0) + n);
        inputTokens += input * n;
        outputTokens += output * n;
      }
      const buckets = new Map();
      let leaves = 0,
        parents = 0;
      for (const path of paths) {
        const count = Math.floor(path.turns / interval);
        leaves += count;
        parents += Math.floor(count / 3) + Math.floor(count / 9);
        path.moments.forEach((important, t) => {
          const i = t % interval,
            model = routeModel(tier, important, false, flash);
          if (!buckets.has(model)) buckets.set(model, Array(interval).fill(0));
          buckets.get(model)[i]++;
          gross += base + step * i;
          turns++;
        });
      }
      for (const [model, counts] of buckets)
        counts.forEach((n, i) => {
          const input = o.input + i * o.history;
          add(
            model,
            input,
            o.output,
            n,
            model.startsWith("claude") ? Math.max(0, input - 2000) : 0,
          );
        });
      add(judge, 3000, 120, turns);
      add(summary, 500 + o.history * interval, 600, leaves);
      add(summary, 2000, 500, parents);
      const cost = (nano * o.fx) / 1e9,
        margin = gross / 1.1 - gross * 0.03 - cost;
      return {
        tier,
        interval,
        turns,
        gross,
        calls: Object.fromEntries(calls),
        inputTokens,
        outputTokens,
        missingRates: [...missing],
        ...(!missing.size && turns
          ? {
              cost: round(cost),
              margin: round(margin),
              costPerTurn: round(cost / turns),
              marginPerTurn: round(margin / turns),
              marginPercent: round((100 * margin) / gross),
            }
          : {
              cost: null,
              margin: null,
              costPerTurn: null,
              marginPerTurn: null,
              marginPercent: null,
            }),
      };
    }),
  );
}
export function playtest(raw, config = {}) {
  const p = plot.parse(raw),
    o = options.parse(config);
  const targets = [
    ...new Set(
      p.romance?.filter((r) => r.kind === "confess").map((r) => r.who),
    ),
  ];
  const paths = [];
  for (const start of p.starts.keys())
    for (const target of [null, ...targets])
      for (let run = 0; run < o.runs; run++)
        paths.push(play(p, o, start, target, run));
  const g = graph(p);
  function coverage(items, possible, field) {
    return items.map(({ id, kind, title, ending }) => {
      const hits = paths.filter((x) => x[field].includes(id)).length;
      return {
        id,
        kind: kind ?? (ending ? "ending" : "scene"),
        title,
        hits,
        status: hits
          ? "observed"
          : possible.has(id)
            ? "unobserved"
            : "unreachable",
      };
    });
  }
  const routes = targets.map((who) => {
    const attempts = paths.filter((x) => x.target === who);
    const first = attempts
      .flatMap((x) => (Object.hasOwn(x.dating, who) ? [x.dating[who]] : []))
      .sort((a, b) => a - b);
    return {
      who,
      economicsKRW: economics(attempts, o),
      attempts: attempts.length,
      success: first.length,
      percent: round((100 * first.length) / attempts.length),
      first: first[0] ?? null,
      median: first.length
        ? (first[Math.floor((first.length - 1) / 2)] +
            first[Math.floor(first.length / 2)]) /
          2
        : null,
    };
  });
  const spread = (values) =>
    values.length > 1 ? round(Math.max(...values) - Math.min(...values)) : null;
  const economicsKRW = economics(paths, o);
  return {
    options: o,
    stepApplied: Math.min(o.step, p.quality?.maxStep ?? 100),
    traps: g.traps,
    scenes: coverage(p.scenes, g.scenes, "scenes"),
    beats: coverage(p.world?.beats ?? [], g.fired, "beats"),
    routes,
    successGapPoints: spread(routes.map((r) => r.percent)),
    medianGapTurns: spread(
      routes.flatMap((r) => (r.median === null ? [] : [r.median])),
    ),
    economicsKRW,
    paths: paths.map(({ moments, ...result }) => result),
  };
}
if (import.meta.main) {
  try {
    if (!process.argv[2])
      throw Error("npm run playtest -- plot.json [options-json]");
    const data = JSON.parse(readFileSync(process.argv[2], "utf8"));
    const config = process.argv[3] ? JSON.parse(process.argv[3]) : {};
    console.log(JSON.stringify(playtest(data.plot ?? data, config), null, 2));
  } catch (e) {
    console.error(e instanceof z.ZodError ? e.issues : e.message);
    process.exitCode = 1;
  }
}
