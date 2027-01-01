import { creative, prose, usage } from "./budget";
import { meets, type Condition, type Values } from "./stats";
import { z } from "zod";
const text = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .refine((v) => !v.includes("\0"));
const score = z.int().min(0).max(100);
export const relation = z.strictObject({
  affinity: score,
  trust: score,
  status: text(40),
  mood: text(40),
});
export type Relation = z.infer<typeof relation>;
const keywords = z.array(text(50)).min(1).max(12);
export const entry = z.strictObject({
  key: text(60),
  keywords,
  content: text(1000),
  hold: z.int().min(0).max(5).default(0),
  exclude: z.array(text(50)).max(10).default([]),
  require: z.array(text(50)).max(10).default([]),
  enabled: z.boolean().default(true),
  priority: z.int().min(0).max(100).default(50),
  minAffinity: score.default(0),
  minTrust: score.default(0),
});
const legacyBook = z
  .array(entry)
  .max(60)
  .refine(
    (entries) => new Set(entries.map((e) => e.key)).size === entries.length,
  );
export const lorebook = legacyBook
  .max(50)
  .refine((items) =>
    items.every(
      (e) => e.keywords.length <= 10 && Array.from(e.content).length <= 500,
    ),
  );
export type Lore = z.infer<typeof lorebook>;
const delta = z.int().min(-10).max(10).default(0);
const rule = z.strictObject({
  keywords,
  affinity: delta,
  trust: delta,
  mood: text(40).optional(),
  status: text(40).optional(),
});
export type Rule = z.infer<typeof rule>;
const assetId = z.uuid().toLowerCase();
const visuals = z.strictObject({
  portrait: assetId.optional(),
  background: assetId.optional(),
  expressions: z
    .array(z.strictObject({ mood: text(40), assetId }))
    .max(20)
    .default([])
    .refine(
      (es) => new Set(es.map((e) => normalize(e.mood))).size === es.length,
    ),
  scenes: z.array(z.strictObject({ keywords, assetId })).max(10).default([]),
});
export type Visuals = z.infer<typeof visuals>;
export function scene(
  v: Pick<Visuals, "portrait" | "background" | "expressions" | "scenes"> | null,
  mood: string,
  rows: { question: string }[],
) {
  const expression = v?.expressions.find(
    (e) => normalize(e.mood) === normalize(mood),
  );
  let background = v?.background;
  if (v?.scenes.length) {
    for (let i = rows.length - 1; i >= 0; i--) {
      const match = v.scenes.find((s) => matches(rows[i].question, s.keywords));
      if (match) {
        background = match.assetId;
        break;
      }
    }
  }
  return {
    portrait: expression?.assetId ?? v?.portrait ?? null,
    background: background ?? null,
  };
}
const card = z.strictObject({
  ...creative,
  visuals: visuals.optional(),
  name: text(60),
  description: prose.default(""),
  lorebook: lorebook.default([]),
  initial: relation.default({
    affinity: 0,
    trust: 0,
    status: "초면",
    mood: "평온",
  }),
  rules: z.array(rule).max(30).default([]),
});
export function cardBudget(c: z.infer<typeof card>) {
  return usage(c, c.description);
}
const fits = (c: z.infer<typeof card>) => {
  const b = cardBudget(c);
  return b.used > 0 && b.remaining >= 0;
};
export const profile = card.refine(fits);
export const legacyProfile = card.extend({ lorebook: legacyBook }).refine(fits);
export type Profile = z.infer<typeof profile>;
export type Character = { id: string; version: number; profile: Profile };
const normalize = (s: string) => s.normalize("NFKC").toLowerCase();
function matches(input: string, words: string[]) {
  const normalized = normalize(input);
  return words.some((word) => normalized.includes(normalize(word)));
}
// An author controls state transitions. Only one rule may fire per user turn.
export function advance(
  prev: Relation,
  rules: Rule[],
  input: string,
): Relation {
  const rule = rules.find((r) => matches(input, r.keywords));
  if (!rule) return prev;
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  return {
    affinity: clamp(prev.affinity + rule.affinity),
    trust: clamp(prev.trust + rule.trust),
    status: rule.status ?? prev.status,
    mood: rule.mood ?? prev.mood,
  };
}
// The word that called an entry, for the author's test panel.
export const trigger = (words: string[], lines: string[]) =>
  words.find((w) => lines.some((line) => matches(line, [w]))) ?? null;
export function activate<T extends Lore[number]>(
  entries: (T & { conditions?: Condition[] })[],
  state: Relation,
  input: string,
  rows: { question: string; answer: string }[] = [],
  values: Values = {},
) {
  const history = rows
    .slice(-5)
    .reverse()
    .map((r) => r.question + "\n" + r.answer);
  return entries
    .filter((e) => {
      if (
        !e.enabled ||
        e.minAffinity > state.affinity ||
        e.minTrust > state.trust ||
        !meets(e.conditions, values)
      )
        return false;
      if (matches(input, e.exclude ?? [])) return false;
      // Current input and two completed turns, or up to five turns after a trigger.
      return [input, ...history.slice(0, Math.max(2, e.hold ?? 0))].some(
        (line) =>
          matches(line, e.keywords) &&
          !matches(line, e.exclude ?? []) &&
          (!e.require?.length || matches(line, e.require)),
      );
    })
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3);
}
