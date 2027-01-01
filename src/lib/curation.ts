import { createHash } from "node:crypto";
import { z } from "zod";
import { profile } from "./prose";
import { sample } from "./references";
import type { Relation } from "./character";

// Labels describe evidence in the passage. They never infer a player's actual state.
export const taxonomy = {
  emotion: ["설렘", "불안", "분노", "질투", "안도", "슬픔", "당황", "그리움"],
  relationship: ["초면", "친구", "동료", "경쟁", "연인", "이별", "가족"],
  situation: [
    "일상",
    "업무",
    "재회",
    "갈등",
    "사과",
    "위로",
    "고백",
    "친밀감",
    "협상",
    "비밀공개",
    "수사",
    "전투",
    "훈련",
    "이동",
  ],
  technique: ["회상", "대화", "내적논평", "감각", "행동묘사", "침묵", "반전"],
  sense: ["시각", "청각", "촉각", "후각", "미각"],
  tension: ["calm", "build", "peak", "release"],
} as const;
type Axis = keyof typeof taxonomy;
const list = <T extends Axis>(axis: T) =>
  z
    .array(z.enum(taxonomy[axis]))
    .max(axis === "tension" ? 1 : 4)
    .transform((a) => [...new Set(a)])
    .default([]);
export const labels = z
  .strictObject({
    emotion: list("emotion"),
    relationship: list("relationship"),
    situation: list("situation"),
    technique: list("technique"),
    sense: list("sense"),
    tension: list("tension"),
  })
  .refine((l) => !!(l.situation.length || l.technique.length));
export type Labels = z.infer<typeof labels>;
const rules: Partial<Record<Axis, Record<string, RegExp>>> = {
  emotion: {
    설렘: /설렘|설레|설렜|두근/,
    불안: /불안|초조|걱정|무서/,
    분노: /분노|화가 나|화났다|화난|분했/,
    질투: /질투|샘이 났/,
    안도: /(?<![가-힣])안도|마음이 놓|다행/,
    슬픔: /슬픔|슬펐|슬퍼|울먹|눈물/,
    당황: /당황|민망|난처/,
    그리움: /보고 싶|그리워|그리웠/,
  },
  relationship: {
    초면: /처음 뵙|첫 만남|초면/,
    친구: /(?<!남자|여자|남자 |여자 )친구(?:가|는|와|랑|를|로)|절친|소꿉친구|^친구$/,
    동료: /동료|직장 선배/,
    경쟁: /^경쟁$|경쟁자|라이벌|숙적/,
    연인: /연인|사귀는 사이|애인|남자 ?친구|여자 ?친구/,
    이별: /헤어졌|헤어진|이별|(?:전|옛) (?:남자 ?친구|여자 ?친구|애인|연인)/,
    가족: /사촌|부모님|남매|자매/,
  },
  situation: {
    일상: /아침밥|집안일|장보기|퇴근|편의점|야식/,
    업무: /(?<![가-힣])회의(?!적)|계약서|결재|사무실|수정본/,
    재회: /재회|오랜만|다시 만났/,
    갈등: /다툼|말다툼|언쟁|싸웠|말싸움/,
    사과: /미안|죄송|사과했다|사과할/,
    위로: /위로하|위로해|위로를|괜찮아|잘했어/,
    고백: /고백|좋아해|사귀자/,
    친밀감: /키스|입맞춤|입을 맞|손을 잡|안아 줘|끌어안|포옹/,
    협상: /협상|합의안|잔금|실비 정산|견적|매도인|보수 비용/,
    비밀공개:
      /비밀을 털어|말 못 했|말하지 못했|숨겨 왔|비밀을 밝혔|비밀을 공개|입도 뻥긋하지 말/,
    수사: /현장 조사|알리바이|범인|단서|탐정/,
    전투: /반격|공격|방어|검을 뽑|전투/,
    훈련: /훈련|수련|연습/,
    이동: /공항|기차|택시|마차/,
  },
  technique: {
    회상: /그때|그 시절|한때|예전|기억이|년 전/,
    대화: /「[^」]+」|“[^”]+”|\[대사\|/,
    내적논평: /하필|모르겠다|어쩌다|아무래도|이 와중에/,
    행동묘사: /건넸|내밀|집어 들|벗어|걸터앉/,
    침묵: /말없이|침묵|대답이 없|입을 다물/,
    반전: /알고 보니|그런데 실은|사실은/,
  },
  tension: {
    calm: /한가로운|평온한|느긋한 오후/,
    build: /긴장감이 감돌|숨을 죽|다가오는 발소리/,
    peak: /방아쇠를 당|폭발했다|칼날이 부딪/,
    release: /한숨 돌|긴장이 풀|안도의 한숨/,
  },
  sense: {
    시각: /빛이|불빛|거뭇|반짝/,
    청각: /소리|울렸다|들렸다/,
    촉각: /차가운|따뜻|서늘|까슬|살갗/,
    후각: /냄새|향기|향수/,
    미각: /단맛|쓴맛|짠맛|씁쓸한 맛/,
  },
};
export function suggest(raw: string) {
  const text = raw.normalize("NFKC").replace(/\s+/gu, " ");
  const evidence: {
    axis: Axis;
    label: string;
    match: string;
    offset: number;
  }[] = [];
  for (const axis of Object.keys(rules) as Axis[]) {
    for (const [label, re] of Object.entries(rules[axis]!)) {
      for (const match of text.matchAll(new RegExp(re.source, "gu"))) {
        if (
          match[0] === "회의" &&
          /[0-9영일이삼사오육칠팔구십백천한두세네몇여러수]+ $/u.test(
            text.slice(0, match.index),
          ) &&
          /^\s/.test(text.slice(match.index + 2))
        )
          continue;
        const around = text.slice(
          Math.max(0, match.index - 6),
          match.index + match[0].length + 8,
        );
        if (
          (axis === "emotion" ||
            axis === "relationship" ||
            axis === "situation") &&
          (/(?:안|못) $/.test(text.slice(0, match.index)) ||
            /^(?:하지 마|하지 말|하지 않|하지도 않|하지는 않|하진 않|을 안| 같은 건 없|스럽지 않|이? 아니|가 없|도 없|지 않|가 아니|은 아니|는 아니)/.test(
              text.slice(match.index + match[0].length),
            ))
        )
          continue;
        if (
          label === "연인" &&
          /(?:전|옛) (?:애인|연인|남자 ?친구|여자 ?친구)|헤어진/.test(around)
        )
          continue;
        evidence.push({
          axis,
          label,
          match: match[0].slice(0, 32),
          offset: match.index,
        });
        if (axis === "sense" && !evidence.some((x) => x.label === "감각"))
          evidence.push({
            axis: "technique",
            label: "감각",
            match: match[0],
            offset: match.index,
          });
        break;
      }
    }
  }
  return {
    version: 1,
    evidence,
    unresolved: Object.keys(taxonomy).filter(
      (k) => !evidence.some((h) => h.axis === k),
    ),
  };
}
// Approval needs evidence review, not a fabricated model confidence score.
export function analyze(text: string) {
  const report = suggest(text);
  const signals = profile(text);
  const caution: string[] = [];
  if (report.evidence.some((x) => x.label === "회상"))
    caution.push("과거 장면과 현재의 감정·관계 구분");
  if (report.evidence.some((x) => x.label === "대화"))
    caution.push("인용한 말과 화자 본인의 의도 구분");
  if (report.evidence.filter((x) => x.axis === "relationship").length > 1)
    caution.push("복수 관계의 대상 확인");
  if (report.evidence.filter((x) => x.axis === "tension").length > 1)
    caution.push("대표 긴장도 하나만 선택");
  if (
    !report.evidence.some(
      (x) => x.axis === "situation" || x.axis === "technique",
    )
  )
    caution.push("상황 또는 서술 기법 직접 지정 필요");
  if (report.evidence.filter((x) => x.axis === "situation").length > 1)
    caution.push("부수적 배경과 주된 상황 구분");
  return { ...report, signals, caution };
}
export const keyText = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
export const fingerprint = (s: string) =>
  createHash("sha256").update(keyText(s)).digest("hex");
const grams = (s: string) => {
  const a = Array.from(keyText(s));
  return new Set(a.slice(2).map((_, i) => a.slice(i, i + 3).join("")));
};
export function similarity(a: string, b: string) {
  const left = grams(a),
    right = grams(b);
  let n = 0;
  for (const t of left) if (right.has(t)) n++;
  return left.size && right.size
    ? (2 * n) / (left.size + right.size)
    : Number(keyText(a) === keyText(b));
}
const note = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((s) => !s.includes("\0"));
export const draftSample = z
  .strictObject({
    target: z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("common") }),
      z.strictObject({
        kind: z.literal("genre"),
        genre: note.max(30).refine((s) => !!keyText(s)),
      }),
      z.strictObject({
        kind: z.literal("work"),
        workId: z.uuid().transform((x) => x.toLowerCase()),
      }),
    ]),
    source: note,
    rights: z.enum(["original", "licensed", "generated"]),
    sample,
    cooldown: z.int().min(1).max(50).default(10),
  })
  .refine(
    (d) =>
      keyText(d.sample.text).length >= 12 &&
      (d.target.kind === "work" ||
        !(d.sample.speakers?.length || d.sample.scenes?.length)),
  );
export type Draft = z.infer<typeof draftSample>;
export function scopeFor(t: Draft["target"]) {
  return t.kind === "common"
    ? "common"
    : t.kind === "genre"
      ? "genre:" + keyText(t.genre)
      : "work:" + t.workId;
}
export type Entry = {
  id: string;
  revision: number;
  draft: Draft;
  labels: Labels;
};
export function rankLibrary(
  pool: Entry[],
  scene: { goal: string; tension?: (typeof taxonomy.tension)[number] },
  r: Relation,
  input: string,
  recent: string,
) {
  const tags = (s: string) => new Set(suggest(s).evidence.map((x) => x.label));
  const now = tags(input),
    setting = tags(scene.goal),
    prior = tags(recent),
    mood = tags(r.mood),
    relation = tags(r.status);
  return pool.flatMap((entry) => {
    const l = entry.labels;
    if (
      l.relationship.length &&
      !l.relationship.some((v) => relation.has(v) || r.status === v)
    )
      return [];
    if (
      l.tension.length &&
      (!scene.tension || !l.tension.includes(scene.tension))
    )
      return [];
    const situation = Math.max(
      0,
      ...l.situation.map((v) =>
        now.has(v) ? 8 : setting.has(v) ? 5 : prior.has(v) ? 2 : 0,
      ),
    );
    if (l.situation.length && !situation) return [];
    const emotion = l.emotion.some((v) => mood.has(v) || r.mood === v);
    if (l.emotion.length && !emotion) return [];
    const bonus =
      situation +
      (emotion ? 4 : 0) +
      (l.relationship.length ? 3 : 0) +
      (l.tension.length ? 2 : 0) +
      (entry.draft.target.kind === "work"
        ? 3
        : entry.draft.target.kind === "genre"
          ? 2
          : 1) +
      (l.technique.some((v) => now.has(v) || setting.has(v)) ? 1 : 0) +
      (l.sense.some((v) => now.has(v) || setting.has(v)) ? 1 : 0);
    return [{ ...entry.draft.sample, bonus }];
  });
}

// Newest successful parent is one turn ago. Rewinds discard the other branch.
export function cooldown(pool: Entry[], history: string[][]) {
  const ages = new Map<string, number>();
  history
    .slice(-50)
    .reverse()
    .forEach((keys, i) => {
      for (const key of keys) if (!ages.has(key)) ages.set(key, i + 1);
    });
  const ids = new Map(
    pool.map((e) => [fingerprint(e.draft.sample.text), e.id]),
  );
  const intervals = new Map(
    pool.map((e) => [fingerprint(e.draft.sample.text), e.draft.cooldown]),
  );
  return (text: string) => {
    const key = fingerprint(text);
    return (
      Math.min(
        ages.get(key) ?? Infinity,
        ages.get(ids.get(key) ?? "") ?? Infinity,
      ) <= (intervals.get(key) ?? 10)
    );
  };
}
