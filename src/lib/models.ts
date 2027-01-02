import { z } from "zod";
export const models = z.enum([
  "veil",
  "reve",
  "vice",
  "lune",
  "rose",
  "rouge",
  "eclat",
]);
export type Model = z.infer<typeof models>;
export const catalog = {
  veil: {
    name: "VEIL 베일",
    price: 45,
    note: "무심코 건넨 말까지 기억해, 그 사람다운 말투와 행동으로 답해요.",
  },
  reve: {
    name: "RÊVE 레브",
    price: 60,
    note: "함께한 시간이 쌓일수록, 말투와 행동 사이로 깊어진 감정이 드러나요.",
  },
  vice: {
    name: "VICE 바이스",
    price: 100,
    note: "숨길 수 없는 끌림과 뜨거워지는 순간을 생생하게 담아내요.",
  },
  lune: {
    name: "LUNE 루네",
    price: 120,
    note: "당신이 내린 작은 결정 하나가 동료의 행동과 모험의 방향을 바꿔요.",
  },
  rose: {
    name: "ROSÉ 로제",
    price: 150,
    note: "두근거리는 설렘과 은근한 온기가 오래 남아요.",
  },
  rouge: {
    name: "ROUGE 루즈",
    price: 150,
    note: "둘만 남은 밤, 평소엔 감춰 둔 바람을 솔직하게 털어놓아요.",
  },
  eclat: {
    name: "ÉCLAT 에클라",
    price: 180,
    note: "인물의 매력과 두 사람 사이의 미묘한 긴장감을 섬세하게 그려내요.",
  },
} as const satisfies Record<
  Model,
  { name: string; price: number; note: string }
>;
export function publicModel(value: unknown): Model {
  return models.safeParse(value).data ?? "veil";
}
