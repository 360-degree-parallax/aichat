import { z } from "zod";
import type { Relation } from "./character";
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((x) => !x.includes("\0"));
const key = line(40);
const keys = z.array(key).max(20).default([]);
export const tiers = z.enum(["light", "standard", "cinematic"]);
export type Tier = z.infer<typeof tiers>;
export const modes = {
  light: { base: 20, step: 1 },
  standard: { base: 35, step: 2 },
  cinematic: { base: 70, step: 4 },
};
const link = z.strictObject({
  to: key,
  after: z.int().min(1).max(200).default(1),
  keywords: keys,
  affinity: z.int().min(0).max(100).default(0),
  trust: z.int().min(0).max(100).default(0),
  requires: keys,
});
const scene = z.strictObject({
  id: key,
  chapter: key,
  goal: line(800),
  speaker: key,
  bonds: z
    .array(
      z.strictObject({
        who: key,
        status: line(60),
        affinity: z.int().min(0).max(100),
        trust: z.int().min(0).max(100),
      }),
    )
    .max(21)
    .default([]),
  important: z.boolean().default(false),
  passage: line(3000).optional(),
  fallback: line(3000).optional(),
  ending: z.boolean().default(false),
  plant: keys,
  resolve: keys,
  next: z.array(link).max(10).default([]),
  memories: z
    .array(
      z.strictObject({
        who: key,
        fact: line(200),
        reveal: z.boolean().default(false),
      }),
    )
    .max(12)
    .default([]),
});
export const plot = z
  .strictObject({
    starts: z.array(key).min(1).max(10),
    bible: line(1200),
    avoid: keys,
    samples: z
      .array(z.strictObject({ tags: keys, text: line(500) }))
      .max(50)
      .default([]),
    scenes: z.array(scene).min(1).max(100),
  })
  .refine((p) => {
    const ids = new Set(p.scenes.map((s) => s.id));
    const reachable = new Set(p.starts);
    const finish = new Set(p.scenes.filter((s) => s.ending).map((s) => s.id));
    for (let i = 0; i < p.scenes.length; i++)
      for (const s of p.scenes) {
        if (reachable.has(s.id))
          for (const edge of s.next) reachable.add(edge.to);
        if (s.next.some((e) => finish.has(e.to))) finish.add(s.id);
      }
    return (
      ids.size === p.scenes.length &&
      [...reachable].every((id) => ids.has(id)) &&
      p.scenes.every(
        (s) =>
          reachable.has(s.id) &&
          finish.has(s.id) &&
          s.ending === (s.next.length === 0) &&
          s.next.every((e) => ids.has(e.to)),
      )
    );
  });
export type Plot = z.infer<typeof plot>;
type History = {
  question: string;
  relation: Pick<Relation, "affinity" | "trust"> | null;
};
export function direct(p: Plot, start: number, rows: History[], text: string) {
  const scenes = new Map(p.scenes.map((s) => [s.id, s]));
  let current = scenes.get(p.starts[start])!,
    turn = 0,
    ended = false;
  const clues = new Set<string>(),
    known = new Map<string, Set<string>>(),
    shared = new Set<string>();
  const bonds = new Map<string, (typeof current.bonds)[number]>();
  const enter = () => {
    for (const bond of current.bonds) bonds.set(bond.who, bond);
    for (const clue of current.plant) clues.add(clue);
    for (const clue of current.resolve) clues.delete(clue);
    for (const m of current.memories) {
      if (m.reveal) shared.add(m.fact);
      const facts = known.get(m.who) ?? new Set<string>();
      facts.add(m.fact);
      known.set(m.who, facts);
    }
  };
  enter();
  for (const row of rows) {
    if (current.ending) {
      ended = true;
      break;
    }
    turn++;
    const next = current.next.find(
      (e) =>
        turn >= e.after &&
        (row.relation?.affinity ?? 0) >= e.affinity &&
        (row.relation?.trust ?? 0) >= e.trust &&
        e.requires.every((k) => clues.has(k)) &&
        (!e.keywords.length ||
          e.keywords.some((k) => row.question.includes(k))),
    );
    if (next) {
      current = scenes.get(next.to)!;
      turn = 0;
      enter();
    }
  }
  const facts = new Set([...shared, ...(known.get(current.speaker) ?? [])]);
  const examples = p.samples
    .map((s) => ({
      s,
      score: s.tags.filter(
        (t) =>
          [current.id, current.chapter, current.speaker].includes(t) ||
          text.includes(t),
      ).length,
    }))
    .filter((x) => x.score || !x.s.tags.length)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((x) => x.s.text);
  const prompt = JSON.stringify({
    문체: p.bible,
    금지: p.avoid,
    예문: examples,
    화자: current.speaker,
    화자관계: bonds.get(current.speaker),
    목표: current.goal,
    미회수복선: [...clues].slice(-10),
    회수: current.resolve,
    화자기억: [...facts].slice(-12),
    결말: current.ending,
  });
  const hidden = [...known.values()]
    .flatMap((v) => [...v])
    .filter((x) => !shared.has(x));
  return {
    current,
    turn,
    ended,
    prompt,
    keys: [
      current.chapter,
      current.id,
      current.speaker,
      current.goal,
      ...current.resolve,
      ...current.plant,
    ].join(" "),
    hidden,
    passage: turn === 0 ? current.passage : undefined,
  };
}
export function routeModel(
  tier: Tier,
  important: boolean,
  guest: boolean,
  flash: boolean,
) {
  if (guest || tier === "light") return "claude-haiku-5-5";
  if (tier === "cinematic" || important) return "claude-sonnet-5-5";
  return flash ? "gemini-3.8-flash" : "claude-haiku-5-5";
}
export function acceptable(
  raw: string,
  previous: string | undefined,
  blocked: string[],
) {
  const body = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("[선택]"));
  return (
    body.length > 0 &&
    body.join("\n") !== previous?.trim() &&
    !blocked.some((x) => raw.includes(x)) &&
    !body.some((l, i) => l.length > 5 && l === body[i - 1])
  );
}
