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
const keywords = z.array(text(40)).min(1).max(12);
const entry = z.strictObject({
  key: text(60),
  keywords,
  content: text(800),
  enabled: z.boolean().default(true),
  priority: z.int().min(0).max(100).default(50),
  minAffinity: score.default(0),
  minTrust: score.default(0),
});
export const lorebook = z
  .array(entry)
  .max(60)
  .refine(
    (entries) => new Set(entries.map((e) => e.key)).size === entries.length,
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
export type Visuals = z.infer<typeof visuals> & {
  // Rooms opened from a work keep a standing image per speaker.
  standings?: { name: string; assetId: string }[];
  // Which part of a wide background a tall screen shows, 0-100.
  backgroundFocus?: number;
};
export function scene(
  v: Visuals | null,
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
export const profile = z.strictObject({
  visuals: visuals.optional(),
  name: text(60),
  description: text(1500),
  lorebook: lorebook.default([]),
  initial: relation.default({
    affinity: 0,
    trust: 0,
    status: "초면",
    mood: "평온",
  }),
  rules: z.array(rule).max(30).default([]),
});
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
export function activate(entries: Lore, state: Relation, input: string) {
  const selected: Lore = [];
  let remaining = 1600;
  for (const item of [...entries].sort((a, b) => b.priority - a.priority)) {
    if (
      !item.enabled ||
      item.minAffinity > state.affinity ||
      item.minTrust > state.trust ||
      item.content.length > remaining ||
      !matches(input, item.keywords)
    )
      continue;
    selected.push(item);
    remaining -= item.content.length;
    if (selected.length === 5) break;
  }
  return selected;
}
