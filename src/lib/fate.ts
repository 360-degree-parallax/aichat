import { roll } from "./narrative";
import type { Slot, Stat, Values } from "./stats";

// How hard a thing is, and what doing it well teaches.
const ranks = {
  초급: [10, 2],
  일반: [20, 3],
  숙련: [35, 4],
  전문: [50, 5],
  고난도: [65, 6],
  특수: [80, 8],
} as const;
type Rank = keyof typeof ranks;
export const levels = Object.keys(ranks);
// What the reader sees beside a choice. Fixed once it is shown.
export type Check = { ability: string; chance: number; prize: number };
export type Fate = {
  ability: string;
  // The value that grew, when it is one the work tracks.
  id?: string;
  chance: number;
  result: "success" | "near" | "failure";
  gain: number;
};
export const outcomes = {
  success: "성공",
  near: "아슬한 성공",
  failure: "실패",
} as const;
export type Ability = { name: string; value: number; id?: string };
type Grown = { id: string; value: number; max?: number };

// "행정10 | 협상10": several numbers an older work kept in one text.
const bundle = /^\s*([^\d|:]{1,10}?)\s*:?\s*(\d{1,7})\s*([^\d\s|]{0,8})\s*$/;
export function unbundle(text: string) {
  const parts = text.split("|").map((s) => bundle.exec(s));
  return parts.length > 1 && parts.every(Boolean)
    ? parts.map((m) => ({ name: m![1], start: m![2], unit: m![3] }))
    : [];
}
const skilled = /역량|능력|스탯/;
export const divided = (s: Stat, key: () => string): Stat[] =>
  unbundle(s.start).map(({ name, start, unit }) => ({
    ...s,
    key: key(),
    name,
    type: "number",
    start,
    unit,
    min: 0,
    max: unit ? 1_000_000 : 100,
    group: s.name || undefined,
    ...(skilled.test(s.name) ? { check: true } : {}),
  }));

const old = (list: Slot[], values: Values) => {
  const s = list.find(
    (s) => s.type === "text" && !s.who && skilled.test(s.name),
  );
  const parts = s ? unbundle(String(values[s.id] ?? "")) : [];
  return s && parts.every((p) => !p.unit) ? { s, parts } : undefined;
};
// A number of its own comes first, then what lessons teach, then the old text.
export function abilities(
  list: Slot[],
  values: Values,
  grown: Grown[] = [],
): Ability[] {
  const own = list.filter((s) => s.check && s.type === "number" && !s.who);
  if (own.length)
    return own.map((s) => {
      const min = s.min ?? 0;
      const now = Number(values[s.id] ?? min);
      return {
        name: s.name,
        id: s.id,
        value: ((now - min) * 100) / Math.max(1, (s.max ?? min + 100) - min),
      };
    });
  if (grown.length)
    return grown.map((g) => ({
      name: g.id,
      value: (g.value * 100) / (g.max ?? 100),
    }));
  return (old(list, values)?.parts ?? []).map((p) => ({
    name: p.name,
    value: Number(p.start),
  }));
}
// Whether the choices of a work are weighed at all, so each can say its odds.
export const weighs = (
  list: Slot[],
  values: Values,
  dice: unknown,
  growth?: { stats: { id: string; start?: number }[] } | null,
) =>
  list.some((s) => s.check) ||
  (!!dice && (!!growth?.stats.length || abilities(list, values).length > 0));
// The mark of a choice: "협상|숙련".
export function weigh(mark: string | undefined, known: Ability[]) {
  if (!mark) return null;
  const words = mark.split("|").map((s) => s.trim());
  const a = known.find((a) => words.includes(a.name));
  if (!a) return null;
  const [hard, prize] =
    ranks[(words.find((w) => w in ranks) as Rank | undefined) ?? "일반"];
  const chance = Math.round(60 + 2 * (a.value - hard));
  return {
    ability: a.name,
    chance: Math.min(95, Math.max(5, chance)),
    prize,
  } satisfies Check;
}
// The same choice at the same place always ends the same way, so writing the
// answer again cannot be used to draw another card.
export function draw(
  seed: string,
  turn: string,
  i: number,
  c: Check,
  known: Ability[],
): Fate {
  const n = roll(seed, "fate:" + turn, i) + 1;
  const result =
    n <= c.chance ? "success" : n <= c.chance + 10 ? "near" : "failure";
  const a = known.find((a) => a.name === c.ability);
  return {
    ability: c.ability,
    ...(a?.id ? { id: a.id } : {}),
    chance: c.chance,
    result,
    gain: {
      success: c.prize,
      near: Math.max(1, Math.floor(c.prize / 2)),
      failure: 1,
    }[result],
  };
}
// The server settles the ability itself. The judge's own guess is replaced.
export function learn(
  list: Slot[],
  before: Values,
  after: Values,
  f: Fate,
): Values {
  const s = list.find((s) => s.id === f.id);
  if (s) {
    const now = Number(before[s.id] ?? s.min ?? 0) + f.gain;
    return { ...after, [s.id]: Math.min(s.max ?? now, now) };
  }
  const text = old(list, before);
  if (!text?.parts.some((p) => p.name === f.ability)) return after;
  return {
    ...after,
    [text.s.id]: text.parts
      .map(
        (p) =>
          p.name +
          (p.name === f.ability
            ? Math.min(100, Number(p.start) + f.gain)
            : p.start),
      )
      .join(" | "),
  };
}
// What the storyteller is told: how it ended, never a number.
export const told = (f: Fate) => ({
  능력: f.ability,
  결과: {
    success: "성공",
    near: "부분 성공. 뜻은 이루지만 작은 대가가 따른다",
    failure: "실패",
  }[f.result],
});
export const fateGuide = (names: string[]) =>
  "실패할 수 있는 선택지는 모두 [선택|능력|난이도]로 시작하고 매번 2개 이상 둔다. 능력은 " +
  names.join(", ") +
  " 중 하나, 난이도는 " +
  levels.join(", ") +
  " 중 하나. 실패할 리 없는 행동만 [선택]. 선택지에 성공률·수치·보상 표기 금지. 판정이 있으면 이번 input의 확정 결과이니 뒤집지 말고 일어난 일로 묘사. 판정·확률·카드란 말 금지.";
