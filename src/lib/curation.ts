import { createHash } from "node:crypto";
import { z } from "zod";
import { profile } from "./prose";
import { sample } from "./references";
import type { Relation } from "./character";

// Labels describe evidence in the passage. They never infer a player's actual state.
export const taxonomy = {
  purpose: [
    "접근",
    "탐색",
    "도발",
    "회피",
    "대립",
    "취약성노출",
    "관계확인",
    "회복",
    "단절",
    "발견",
    "폭로",
  ],
  dynamic: [
    "경계",
    "적대",
    "주도",
    "종속",
    "밀당",
    "신뢰",
    "의존",
    "짝사랑",
    "상호호감",
  ],
  surface: ["무심", "냉담", "다정", "태연", "격앙", "어색"],
  expression: ["억제", "농담", "반어", "직설", "침묵", "행동전환"],
  direction: ["인물→유저", "인물→타인", "인물→자신"],
  intensity: ["약", "중", "강"],
  tone: ["건조", "경쾌", "서늘", "애틋", "긴박", "서정"],
  rhythm: ["단문", "장문", "교차", "문답"],
  pov: ["1인칭", "2인칭", "3인칭"],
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
  technique: [
    "회상",
    "대화",
    "내적논평",
    "감각",
    "행동묘사",
    "침묵",
    "반전",
    "자유간접화법",
    "반어",
    "대조",
    "복선회수",
    "건조한유머",
  ],
  sense: ["시각", "청각", "촉각", "후각", "미각"],
  tension: ["calm", "build", "peak", "release"],
} as const;
type Axis = keyof typeof taxonomy;
const list = <T extends Axis>(axis: T) =>
  z
    .array(z.enum(taxonomy[axis]))
    .max(
      ["tension", "direction", "intensity", "pov"].includes(axis)
        ? 1
        : axis === "purpose"
          ? 2
          : 4,
    )
    .transform((a) => [...new Set(a)])
    .default([]);
export const labels = z
  .strictObject({
    slot: z.enum(["style", "emotion"]).default("style"),
    avoid: z.array(z.enum(taxonomy.situation)).max(8).default([]),
    purpose: list("purpose"),
    dynamic: list("dynamic"),
    surface: list("surface"),
    expression: list("expression"),
    direction: list("direction"),
    intensity: list("intensity"),
    tone: list("tone"),
    rhythm: list("rhythm"),
    pov: list("pov"),
    emotion: list("emotion"),
    relationship: list("relationship"),
    situation: list("situation"),
    technique: list("technique"),
    sense: list("sense"),
    tension: list("tension"),
  })
  .refine(
    (l) =>
      !!(l.situation.length || l.technique.length || l.purpose.length) &&
      (l.slot === "style" ||
        !!(l.emotion.length && l.direction.length && l.expression.length)) &&
      !l.avoid.some((v) => l.situation.includes(v)),
  );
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
const contextText = z
  .string()
  .trim()
  .min(1)
  .refine((s) => !s.includes("\0"));
const note = contextText.max(200);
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
    context: z
      .strictObject({
        before: contextText.max(800).optional(),
        after: contextText.max(800).optional(),
        roles: note.optional(),
        scene: note.optional(),
        input: contextText.max(500).optional(),
      })
      .optional(),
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
export const cueGuide = Object.entries(taxonomy)
  .map(([k, v]) => k + "=" + v.join("|"))
  .join("\n");
export function parseCues(raw: unknown) {
  const result: Partial<Record<Axis, string[]>> = {};
  if (!Array.isArray(raw)) return result;
  for (const item of raw.slice(0, 24)) {
    if (typeof item !== "string") continue;
    const [axis, value, ...rest] = item.split("=");
    if (rest.length || !Object.hasOwn(taxonomy, axis)) continue;
    const key = axis as Axis;
    if (!taxonomy[key].some((v) => v === value)) continue;
    const values = (result[key] ??= []);
    if (
      !values.includes(value) &&
      list(key).safeParse([...values, value]).success
    )
      values.push(value);
  }
  return result;
}
export function rankLibrary(
  pool: Entry[],
  scene: { goal: string; tension?: (typeof taxonomy.tension)[number] },
  r: Relation,
  input: string,
  recent: string,
  cues: ReturnType<typeof parseCues> = {},
  policy?: import("./stylePolicy").StylePolicy,
) {
  const evidence = (s: string) => suggest(s).evidence.map((x) => x.label);
  const now = evidence(input),
    goal = evidence(scene.goal),
    past = evidence(recent),
    mood = [r.mood, ...evidence(r.mood)],
    status = [r.status, ...evidence(r.status)];
  return pool
    .flatMap((entry) => {
      const l = entry.labels;
      const slot = l.slot ?? "style";
      const hit = (a: Axis, values: string[]) =>
        l[a]?.some((v) => values.includes(v));
      const match = (a: Axis) => hit(a, cues[a] ?? []);
      if (l.relationship.length && !hit("relationship", status)) return [];
      const tension = scene.tension ?? cues.tension?.[0];
      if (l.tension.length && !l.tension.some((v) => v === tension)) return [];
      if (
        l.avoid?.some((v) =>
          [...now, ...goal, ...(cues.situation ?? [])].includes(v),
        )
      )
        return [];
      if (l.pov?.length && cues.pov?.length && !match("pov")) return [];
      const feeling = cues.emotion?.length
        ? match("emotion")
        : hit("emotion", mood);
      if (l.emotion.length && !feeling) return [];
      if (
        slot === "emotion" &&
        (!feeling ||
          !match("direction") ||
          !match("expression") ||
          (["surface", "dynamic", "intensity"] as const).some(
            (a) => l[a]?.length && cues[a]?.length && !match(a),
          ))
      )
        return [];
      const purpose = match("purpose");
      const current = cues.situation?.length
        ? match("situation")
        : hit("situation", now);
      const situation = current
        ? 20
        : !cues.situation?.length && hit("situation", goal)
          ? 12
          : !now.length && !cues.situation?.length && hit("situation", past)
            ? 5
            : 0;
      const technique =
        match("technique") || hit("technique", [...now, ...goal]);
      if (
        (l.situation.length || l.purpose?.length) &&
        !situation &&
        !purpose &&
        !(slot === "style" && technique && match("tone"))
      )
        return [];
      if (
        slot === "style" &&
        cues.technique?.length &&
        l.technique.length &&
        !technique &&
        !purpose &&
        !situation &&
        !match("tone")
      )
        return [];
      const scope = entry.draft.target.kind;
      const weights = {
        genreFit: policy?.prefer.some((k) => l.technique.some((t) => t === k))
          ? 12
          : 0,
        mismatch:
          policy?.count === 1 &&
          (l.technique.includes("건조한유머") ||
            l.tone?.includes("경쾌") ||
            l.expression?.includes("농담"))
            ? -35
            : 0,
        technique: technique ? 25 : 0,
        scene: purpose
          ? l.purpose[0] === cues.purpose?.[0]
            ? 20
            : 16
          : situation,
        emotion:
          (feeling ? 8 : 0) +
          (match("expression") ? 6 : 0) +
          (match("surface") ? 3 : 0) +
          (match("intensity") ? 3 : 0),
        relationship:
          (l.relationship.length ? 9 : 0) + (match("dynamic") ? 6 : 0),
        tone: (scope === "common" ? 0 : 5) + (match("tone") ? 5 : 0),
        rhythm: match("rhythm") ? 5 : 0,
        sense: match("sense") || hit("sense", [...now, ...goal]) ? 5 : 0,
      };
      const bonus =
        Object.values(weights).reduce((a, b) => a + b, 0) +
        (scope === "work" ? 0.2 : scope === "genre" ? 0.1 : 0);
      if (policy?.count === 1 && bonus < 15) return [];
      // Current purpose/situation needs independent support. History and genre alone never qualify.
      const turnMatch =
        slot === "style" &&
        Boolean(
          (current && purpose) ||
          ((current || purpose) &&
            (match("technique") || match("tone") || match("emotion"))),
        );
      return [{ ...entry.draft.sample, slot, bonus, weights, turnMatch }];
    })
    .sort((a, b) => b.bonus - a.bonus);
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
