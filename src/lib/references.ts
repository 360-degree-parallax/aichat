import { z } from "zod";
import type { Relation } from "./character";
const field = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((s) => !s.includes("\0"));
const tags = z.array(field).max(20).optional();
const score = z.int().min(0).max(100).optional();
export const sample = z
  .strictObject({
    text: z
      .string()
      .trim()
      .min(1)
      .refine((s) => !s.includes("\0") && Array.from(s).length <= 1000),
    tags,
    moods: tags,
    statuses: tags,
    situations: tags,
    scenes: tags,
    speakers: tags,
    minAffinity: score,
    maxAffinity: score,
    minTrust: score,
    maxTrust: score,
  })
  .refine(
    (s) =>
      (s.minAffinity ?? 0) <= (s.maxAffinity ?? 100) &&
      (s.minTrust ?? 0) <= (s.maxTrust ?? 100),
  );
type Sample = z.infer<typeof sample>;
type Scene = {
  id: string;
  chapter: string;
  speaker: string;
  goal: string;
  passage?: string;
  fallback?: string;
};
const clean = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const has = (tags: string[] | undefined, value: string) =>
  !tags?.length || tags.some((t) => clean(t) === clean(value));
export function selectSamples(
  pool: (Sample & { bonus?: number })[],
  scene: Scene,
  state: Relation,
  text: string,
  recent: string,
  blocked: string[],
  skip: (text: string) => boolean = () => false,
  duplicate: (a: string, b: string) => boolean = (a, b) =>
    clean(a) === clean(b),
  slots?: Map<string, string>,
  policy?: import("./stylePolicy").StylePolicy,
) {
  const now = clean(text),
    history = clean(recent),
    setting = clean(
      [scene.id, scene.chapter, scene.speaker, scene.goal].join(" "),
    );
  const weight = (t: string) => {
    const k = clean(t);
    return !k
      ? 0
      : now.includes(k)
        ? 6
        : setting.includes(k)
          ? 4
          : history.includes(k)
            ? 2
            : 0;
  };
  const candidates: { text: string; score: number }[] = [];
  for (const s of pool) {
    if (
      !has(s.scenes, scene.id) ||
      !has(s.speakers, scene.speaker) ||
      !has(s.statuses, state.status) ||
      !has(s.moods, state.mood) ||
      state.affinity < (s.minAffinity ?? 0) ||
      state.affinity > (s.maxAffinity ?? 100) ||
      state.trust < (s.minTrust ?? 0) ||
      state.trust > (s.maxTrust ?? 100)
    )
      continue;
    const situation = Math.max(0, ...(s.situations ?? []).map(weight));
    if (s.situations?.length && !situation) continue;
    const tag = Math.max(
      0,
      ...(s.tags ?? []).map((t) =>
        has([t], state.mood) || has([t], state.status) ? 5 : weight(t),
      ),
    );
    const rank =
      situation +
      tag +
      (s.moods?.length ? 6 : 0) +
      (s.statuses?.length ? 5 : 0) +
      (s.scenes?.length ? 5 : 0) +
      (s.speakers?.length ? 3 : 0) +
      ([s.minAffinity, s.maxAffinity, s.minTrust, s.maxTrust].some(
        (x) => x != null,
      )
        ? 2
        : 0);
    if (!rank && s.tags?.length) continue;
    candidates.push({ text: s.text, score: rank + (s.bonus ?? 0) });
  }
  for (const legacy of [scene.passage, scene.fallback])
    if (legacy) candidates.push({ text: legacy, score: 1 });
  const result: string[] = [];
  const priority = (text: string) => {
    const role = slots?.get(text);
    return role === "turn" ? 2 : role === "emotion" ? 1 : 0;
  };
  const count =
    policy?.count ??
    (slots && Array.from(slots.values()).includes("turn") ? 3 : 2);
  let used = 0;
  for (const item of candidates.sort(
    (a, b) => priority(a.text) - priority(b.text) || b.score - a.score,
  )) {
    if (slots && result.some((v) => priority(v) === priority(item.text)))
      continue;
    if (result.length === count) break;
    const excerpt = Array.from(item.text).slice(0, 1000).join("");
    if (
      Array.from(excerpt).length > (policy?.max ?? 1200) ||
      blocked.some((b) => item.text.includes(b)) ||
      skip(excerpt) ||
      result.some((r) => duplicate(r, excerpt))
    )
      continue;
    const size = Array.from(excerpt).length;
    if (used + size > 1200) continue;
    used += size;
    result.push(excerpt);
  }
  return result;
}

// Index only the output. Scan the frozen library without building a large per-request index.
export function copies(raw: string, library: string[]) {
  const normalize = (s: string) =>
    clean(s.replace(/\[(?:대사|독백)\|[^\]\n]+\]|\[선택\]/g, ""));
  const answer = normalize(raw);
  const lines = new Set(raw.split(/\r?\n/).map(normalize).filter(Boolean));
  const grams = new Set<string>();
  for (let i = 0; i + 16 <= answer.length; i++)
    grams.add(answer.slice(i, i + 16));
  for (const source of library) {
    const s = normalize(source);
    if (!s) continue;
    if (lines.has(s) || (s.length >= 6 && answer.includes(s))) return true;
    for (const line of source.split(/\r?\n/)) {
      const part = normalize(line);
      if (part.length >= 8 && answer.includes(part)) return true;
    }
    for (let i = 0; i + 16 <= s.length; i++)
      if (grams.has(s.slice(i, i + 16))) return true;
  }
  return false;
}
