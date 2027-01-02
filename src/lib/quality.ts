import { agency, feedback, premature } from "./prose";
import { z } from "zod";
import type { Relation } from "./character";
import { normalize } from "./minds";
import { castLimit } from "./stats";

const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((x) => !x.includes("\0"));
const key = line(40);
const banned = z
  .array(line(100).refine((x) => normalize(x).length >= 2))
  .max(8)
  .default([]);
const trigger = z.union([
  z.strictObject({ enter: key }),
  z.strictObject({ action: key }),
]);
export const quality = z.strictObject({
  minRelationshipTurns: z.int().min(0).max(1000).optional(),
  maxStep: z.int().min(0).max(100).optional(),
  anchors: z
    .array(z.strictObject({ fact: line(120), contradictions: banned }))
    .max(8)
    .default([]),
  voices: z
    .array(z.strictObject({ who: key, guide: line(120), avoid: banned }))
    .max(castLimit)
    .default([]),
  threads: z
    .array(
      z.strictObject({
        id: key,
        kind: z.enum(["clue", "conflict"]),
        cue: line(100),
        open: trigger,
        close: trigger,
        after: z.int().min(0).max(1000).default(3),
        audience: z.array(key).min(1).max(castLimit).optional(),
      }),
    )
    .max(64)
    .default([]),
});
type Quality = z.infer<typeof quality>;
type Trigger = z.infer<typeof trigger>;
export const tension = z.enum(["calm", "build", "peak", "release"]);
const tempo = {
  calm: "일상·대화 위주",
  build: "긴장 점증, 결론 유보",
  peak: "결정적 순간에 집중",
  release: "여파와 반응, 새 갈등 유보",
};
export function validQuality(
  c: Quality | undefined,
  people: Set<string>,
  scenes: Set<string>,
  commands: Set<string>,
) {
  if (!c) return true;
  const known = (x: Trigger) =>
    "enter" in x ? scenes.has(x.enter) : commands.has(x.action);
  return (
    new Set(c.voices.map((x) => x.who)).size === c.voices.length &&
    c.voices.every((x) => people.has(x.who)) &&
    new Set(c.threads.map((x) => x.id)).size === c.threads.length &&
    c.threads.every(
      (x) =>
        known(x.open) &&
        known(x.close) &&
        JSON.stringify(x.open) !== JSON.stringify(x.close) &&
        (!x.audience || x.audience.every((n) => people.has(n))),
    )
  );
}
export function paceRelation(previous: Relation, next: Relation, max?: number) {
  if (max === undefined) return next;
  const bound = (a: number, b: number) =>
    Math.max(a - max, Math.min(a + max, b));
  return {
    ...next,
    affinity: bound(previous.affinity, next.affinity),
    trust: bound(previous.trust, next.trust),
  };
}
export function threadLog(c: Quality) {
  const index = new Map<string, { id: string; open: boolean }[]>();
  for (const t of c.threads)
    for (const open of [true, false]) {
      const k = JSON.stringify(open ? t.open : t.close);
      const entries = index.get(k) ?? [];
      entries.push({ id: t.id, open });
      index.set(k, entries);
    }
  const active = new Map<string, number>(),
    closed = new Map<string, number>();
  function fire(on: Trigger, turn: number) {
    for (const t of index.get(JSON.stringify(on)) ?? []) {
      if (t.open && !active.has(t.id) && !closed.has(t.id))
        active.set(t.id, turn);
      if (!t.open && active.delete(t.id))
        closed.set(t.id, turn + ("enter" in on ? 1 : 0));
    }
  }
  function view(people: string[], turn: number) {
    const publicThreads = c.threads.filter(
      (t) => !t.audience || people.every((n) => t.audience!.includes(n)),
    );
    const due = publicThreads
      .filter((t) => active.has(t.id) && turn - active.get(t.id)! >= t.after)
      .sort((a, b) => active.get(a.id)! - active.get(b.id)!);
    return {
      pending: due
        .slice(0, 3)
        .map((t) => [t.kind === "clue" ? "복선" : "갈등", t.cue]),
      resolved: publicThreads
        .filter((t) => closed.get(t.id) === turn)
        .slice(0, 3)
        .map((t) => t.cue),
    };
  }
  return {
    fire,
    view,
    audit: () => ({ open: [...active], closed: [...closed] }),
  };
}

// Use fixed labels only. Never inject arbitrary excerpts from earlier model output.
const habits = [
  ["시선 회피", /시선을(?:피|돌|내리|떨)/u],
  ["입술 깨물기", /입술을(?:살짝|지그시|꾹)?깨물/u],
  ["한숨", /한숨을(?:내|뱉|쉬)/u],
  ["고개 끄덕임", /고개를(?:천천히|작게|살짝)?끄덕/u],
  ["미소", /미소를(?:지|띠|머금)/u],
  ["숨 고르기", /숨을(?:고르|골랐|삼켰|삼키)/u],
] as const;
function lines(raw: string) {
  return raw
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith("[선택]"));
}
function sentences(raw: string) {
  return lines(raw)
    .flatMap((x) =>
      x
        .replace(/^\[(대사|독백)\|[^\]]+\]/u, "")
        .split(/[.!?。！？…]+/u)
        .map(normalize),
    )
    .filter((s) => s.length >= 18);
}
type Row = { answer?: string };
export function editor(
  c: Quality | undefined,
  people: string[],
  history: Row[],
  phase?: z.infer<typeof tension>,
  locked: string[] = [],
  version: import("./stylePolicy").ProseVersion = 65,
) {
  const recent = history.slice(-6).map((r) => r.answer ?? "");
  const past = new Set(recent.flatMap(sentences));
  const descriptions = recent.map((s) =>
    normalize(
      lines(s)
        .filter((l) => !l.startsWith("["))
        .join(" "),
    ),
  );
  const stale = habits.filter(
    ([, re]) => descriptions.filter((s) => re.test(s)).length >= 2,
  );
  const voices = c?.voices.filter((v) => people.includes(v.who)) ?? [];
  const contradictions =
    c?.anchors.flatMap((x) => x.contradictions.map(normalize)) ?? [];
  const guide = {
    구성보정: feedback(
      history.map((r) => r.answer ?? ""),
      version,
    ),
    "진도유지(고백·재회 제안과 관계 확정 금지)": locked,
    완급: phase ? tempo[phase] : undefined,
    불변: c?.anchors.map((a) => a.fact),
    말투: voices.map((v) => [v.who, v.guide]),
    반복금지: stale.map(([id]) => id),
  };
  function violation(raw: string) {
    const seen = new Set<string>();
    for (const s of sentences(raw)) {
      if (seen.has(s) || past.has(s)) return "repetition";
      seen.add(s);
    }
    // Choices can disclose facts too. Match across formatting and line breaks.
    const all = raw
      .split(/\r?\n/)
      .map((l) =>
        l
          .trim()
          .replace(/^\[선택\]\s*/u, "")
          .replace(/^\[(?:대사|독백)\|[^\]]+\]/u, ""),
      )
      .join("");
    if (contradictions.length) {
      const joined = normalize(all);
      if (contradictions.some((x) => joined.includes(x))) return "continuity";
    }
    for (const line of lines(raw)) {
      if (agency(line)) return "agency";
      if (premature(line, locked)) return "pace";

      const tag = /^\[(대사|독백)\|([^\]]+)\]/u.exec(line);
      if (tag) {
        const who = tag[2].split("|")[0].trim();
        const said = normalize(line.slice(tag[0].length));
        if (
          voices
            .find((v) => v.who === who)
            ?.avoid.some((x) => said.includes(normalize(x)))
        )
          return "voice";
        continue;
      }
    }
  }
  return { guide, violation };
}

// Collapse only consecutive identical narration in older context, not persisted text.
export function compactNarration(raw: string) {
  return raw
    .split("\n")
    .map((line) => {
      if (line.includes("[") || /["“”‘’]/u.test(line)) return line;
      const parts = line.split(/(?<=[.!?。！？])(?=\s)/u);
      const out: string[] = [];
      for (let i = 0; i < parts.length;) {
        const sentence = parts[i].trim();
        let j = i + 1;
        if (sentence.length >= 7)
          while (j < parts.length && parts[j].trim() === sentence) j++;
        if (j - i >= 3) out.push(parts[i] + "(×" + (j - i) + ")");
        else out.push(...parts.slice(i, j));
        i = j;
      }
      return out.join("");
    })
    .join("\n");
}
