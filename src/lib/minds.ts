import { signals, type Calendar } from "./calendar";
import { z } from "zod";
import { spoken } from "./script";
const line = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .refine((x) => !x.includes("\0"));
const key = line(40);
const pair = { from: key, to: key };
export const mindGate = z
  .strictObject({
    knowledge: z
      .strictObject({
        who: key,
        fact: key,
        kind: z.enum(["observed", "reported", "belief"]).optional(),
        source: key.optional(),
      })
      .optional(),
    bond: z
      .strictObject({
        ...pair,
        minAffinity: z.int().min(0).max(100).default(0),
        minTrust: z.int().min(0).max(100).default(0),
      })
      .optional(),
  })
  .refine(
    (g) =>
      (!!g.knowledge || !!g.bond) && (!g.bond || g.bond.from !== g.bond.to),
  );
const score = z.int().min(-100).max(100);
const operation = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("observe"), who: key, fact: key }),
  z.strictObject({
    op: z.literal("believe"),
    who: key,
    fact: key,
    claim: line(200),
  }),
  z.strictObject({
    op: z.literal("tell"),
    ...pair,
    fact: key,
    minTrust: z.int().min(0).max(100).optional(),
  }),
  z.strictObject({ op: z.literal("disclose"), who: key, fact: key }),
  z.strictObject({
    op: z.literal("bond"),
    ...pair,
    trust: score.default(0),
    affinity: score.default(0),
    status: key.optional(),
  }),
]);
const trigger = z.union([
  ...signals,
  z.strictObject({ enter: key }),
  z.strictObject({ action: key }),
  z.strictObject({ beat: key }),
]);
export function normalize(x: string) {
  return x
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}
const protectedText = line(200).refine((x) => !!normalize(x));
export const minds = z.strictObject({
  facts: z
    .array(
      z.strictObject({
        id: key,
        text: protectedText,
        hint: line(100).optional(),
        aliases: z.array(protectedText).max(8).default([]),
      }),
    )
    .max(128)
    .default([]),
  rules: z
    .array(
      z.strictObject({
        on: trigger,
        once: z.boolean().default(false),
        do: z.array(operation).min(1).max(16),
      }),
    )
    .max(200)
    .default([]),
});
type Minds = z.infer<typeof minds>;
export function validMinds(
  m: Minds,
  scenes: Set<string>,
  commands: Set<string>,
  beats: Set<string>,
  cast?: Set<string>,
  cal?: Calendar,
) {
  function validTrigger(
    on: z.infer<typeof trigger>,
    ops: Minds["rules"][number]["do"],
  ) {
    if ("enter" in on) return scenes.has(on.enter);
    if ("action" in on) return commands.has(on.action);
    if ("beat" in on) return beats.has(on.beat);
    if ("anniversary" in on)
      return cal?.anniversaries.some((a) => a.id === on.anniversary);
    if ("appointment" in on) {
      const actor = cal?.appointments.find(
        (a) => a.id === on.appointment,
      )?.actor;
      return (
        !!actor &&
        ops.every((op) =>
          op.op === "bond"
            ? op.from === actor
            : (op.op === "observe" || op.op === "believe") && op.who === actor,
        )
      );
    }
    const people = cal?.meetings.find((x) => x.id === on.meeting)?.participants;
    return (
      !!people &&
      ops.every(
        (op) =>
          op.op !== "disclose" &&
          ("who" in op
            ? people.includes(op.who)
            : people.includes(op.from) && people.includes(op.to)),
      )
    );
  }
  const ids = new Set(m.facts.map((x) => x.id));
  return (
    ids.size === m.facts.length &&
    m.rules.every(
      ({ on, do: ops }) =>
        validTrigger(on, ops) &&
        ops.every(
          (op) =>
            (!("fact" in op) || ids.has(op.fact)) &&
            ("who" in op
              ? !cast || cast.has(op.who)
              : op.from !== op.to &&
                (!cast || (cast.has(op.from) && cast.has(op.to)))),
        ),
    )
  );
}
type RecordOfFact = {
  kind: "observed" | "belief" | "reported";
  source?: string;
  origin: string;
  claim?: string;
  turn: number;
};
type Bond = {
  from: string;
  to: string;
  affinity: number;
  trust: number;
  status?: string;
};
const clamp = (x: number) => Math.max(0, Math.min(100, x));
export function ledger(m: Minds) {
  const consumed = new Set<Minds["rules"][number]>();
  const known = new Map<string, Map<string, RecordOfFact>>();
  const edges = new Map<string, Map<string, Bond>>();
  const disclosed = new Set<string>();
  const byTrigger = new Map<string, Minds["rules"]>();
  for (const rule of m.rules) {
    const key = JSON.stringify(rule.on);
    const group = byTrigger.get(key) ?? [];
    group.push(rule);
    byTrigger.set(key, group);
  }
  function run(on: z.infer<typeof trigger>, turn: number) {
    for (const rule of byTrigger.get(JSON.stringify(on)) ?? []) {
      if (consumed.has(rule)) continue;
      if (rule.once) consumed.add(rule);
      for (const op of rule.do) {
        if (op.op === "bond") {
          const out = edges.get(op.from) ?? new Map<string, Bond>();
          const prev = out.get(op.to);
          out.set(op.to, {
            from: op.from,
            to: op.to,
            affinity: clamp((prev?.affinity ?? 0) + op.affinity),
            trust: clamp((prev?.trust ?? 0) + op.trust),
            status: op.status ?? prev?.status,
          });
          edges.set(op.from, out);
          continue;
        }
        const who = op.op === "tell" ? op.to : op.who;
        const book = known.get(who) ?? new Map<string, RecordOfFact>();
        const prior = book.get(op.fact);
        if (op.op === "disclose") {
          if (prior?.kind === "observed") disclosed.add(op.fact);
          continue;
        }
        let record: RecordOfFact;
        if (op.op === "tell") {
          const src = known.get(op.from)?.get(op.fact);
          if (
            !src ||
            prior?.kind === "observed" ||
            (edges.get(op.from)?.get(op.to)?.trust ?? 0) < (op.minTrust ?? 0)
          )
            continue;
          record = {
            kind: "reported",
            source: op.from,
            origin: src.origin,
            claim: src.claim,
            turn,
          };
        } else if (op.op === "believe") {
          if (prior?.kind === "observed") continue;
          record = { kind: "belief", origin: who, claim: op.claim, turn };
        } else record = { kind: "observed", origin: who, turn };
        book.delete(op.fact);
        book.set(op.fact, record);
        known.set(who, book);
      }
    }
  }
  const defs = new Map(m.facts.map((f) => [f.id, f]));
  function project(speaker: string) {
    const book = known.get(speaker);
    const visible = (id: string) =>
      disclosed.has(id) && book?.has(id) && !book.get(id).claim;
    const hidden = m.facts.flatMap((f) =>
      visible(f.id) ? [] : [f.text, ...f.aliases],
    );
    const memories = Array.from(book ?? [])
      .flatMap(([id, r]) =>
        r.claim || visible(id)
          ? [
              {
                kind: r.kind,
                source: r.source,
                origin: r.origin,
                turn: r.turn,
                content: r.claim ?? defs.get(id).text,
              },
            ]
          : [],
      )
      .slice(-16);
    const hints = Array.from(book ?? [])
      .flatMap(([id, r]) =>
        !r.claim && !visible(id) && defs.get(id).hint
          ? [defs.get(id).hint]
          : [],
      )
      .slice(-6);
    const relations = Array.from(edges.get(speaker)?.values() ?? []);
    return { hidden, memories, relations, hints };
  }
  function audit() {
    return {
      disclosed: [...disclosed],
      knowledge: [...known].flatMap(([who, book]) =>
        [...book].map(([fact, r]) => ({ who, fact, ...r })),
      ),
      relations: [...edges.values()].flatMap((out) => [...out.values()]),
    };
  }
  function allows({ knowledge: k, bond: b }: z.infer<typeof mindGate>) {
    if (k) {
      const rec = known.get(k.who)?.get(k.fact);
      if (
        !rec ||
        (k.kind && k.kind !== rec.kind) ||
        (k.source && k.source !== rec.source)
      )
        return false;
    }
    if (b) {
      const rel = edges.get(b.from)?.get(b.to);
      if (!rel || rel.trust < b.minTrust || rel.affinity < b.minAffinity)
        return false;
    }
    return true;
  }
  return { run, project, audit, allows };
}

// Never reuse room-wide summary or vector blocks for a speaker-only history.
export function guard(hidden: string[]) {
  const terms = [...new Set(hidden.map(normalize).filter(Boolean))];
  // Normalization keeps only letters and digits, so no regex operators remain.
  if (!terms.length) return () => false;
  const matchers: RegExp[] = [];
  for (let i = 0; i < terms.length; i += 64)
    matchers.push(new RegExp(terms.slice(i, i + 64).join("|"), "u"));
  return (text: string) => {
    const key = normalize(text);
    return matchers.some((m) => m.test(key));
  };
}

export type Scope = {
  flexible?: boolean;
  speaker: string;
  speakers: string[];
  people?: string[];
  audiences?: string[][];
  personal?: boolean;
  denied: (value: string) => boolean;
};
export function dialogue<T extends { question: string; answer: string }>(
  rows: T[],
  scope?: Scope,
) {
  if (!scope) return rows;
  return rows.flatMap((r, i) => {
    const own = scope.speakers[i] === scope.speaker;
    const shared = scope.people?.every((n) =>
      scope.audiences?.[i]?.includes(n),
    );
    if (!own && (scope.personal || !shared)) return [];
    const mask = (s: string) =>
      (scope.people && !shared) || scope.denied(s) ? "[비공개]" : s;
    // Only numerical relationship continuity crosses audience boundaries.
    const relation = (r as { relation?: { affinity: number; trust: number } })
      .relation;
    const sanitized =
      scope.people && !shared && relation
        ? {
            relation: {
              affinity: relation.affinity,
              trust: relation.trust,
              status: "미정",
              mood: "평온",
            },
          }
        : {};
    return [
      {
        ...r,
        ...sanitized,
        levels: {},
        question: mask(r.question),
        answer: mask(r.answer),
      },
    ];
  });
}
export function recallOwn(
  rows: { question: string; answer: string }[],
  query: string,
  window: number,
) {
  const terms = [
    ...new Set(
      query
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}]{2,}/gu) ?? [],
    ),
  ].slice(0, 12);
  if (!terms.length) return [];
  return rows
    .slice(0, -window)
    .reverse()
    .map((row) => {
      const text = (
        "사용자 발화 " +
        row.question +
        " / 화자 답변 " +
        row.answer
      ).replace(/\s+/g, " ");
      const key = text.normalize("NFKC").toLowerCase();
      const hits = terms.map((t) => key.indexOf(t)).filter((i) => i >= 0);
      if (!hits.length) return { score: 0, text: "" };
      const start = Math.max(0, Math.min(...hits) - 70);
      return { score: hits.length, text: text.slice(start, start + 200) };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => "과거 대화 인용 (사실 확인 전) " + x.text);
}
// A feeling after the name only picks a picture.
const bare = (s: string) =>
  s.replace(/\[(대사|독백)\|([^|\[\]\n]+)\|[^|\[\]\n]*\]/gu, "[$1|$2]");
export function permittedSpeech(raw: string, scope: Scope) {
  // A speaker named in the author's spelling is checked like any other.
  raw = raw.replace(/^.*::.*$/gm, (line) => spoken(line) || line);
  if (scope.denied(raw)) return false;
  if (scope.people && scope.people.length > 1) {
    const heard = new Set<string>();
    for (const line of raw.split(/\r?\n/)) {
      const tags = [...bare(line).matchAll(/\[(?:대사|독백)\|([^\]\n]+)\]/gu)];
      if (!tags.length && !/\[\s*(대사|독백)/u.test(line)) continue;
      const m = /^\[대사\|([^|\[\]]+)\]\s*(.+)$/u.exec(bare(line).trim());
      if (
        !m ||
        !m[2].trim() ||
        /\[\s*(대사|독백)/u.test(m[2]) ||
        tags.length !== 1 ||
        !scope.people.includes(m[1]) ||
        (!scope.flexible && !heard.size && m[1] !== scope.speaker)
      )
        return false;
      heard.add(m[1]);
    }
    return heard.size >= (scope.flexible ? 1 : 2);
  }
  return Array.from(
    bare(raw).matchAll(/\[(?:대사|독백)\|([^\]\n]+)\]/gu),
  ).every((m) => m[1].trim() === scope.speaker);
}
