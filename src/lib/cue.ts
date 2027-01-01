import { z } from "zod";
// Picture and screen commands, in the manner of a visual game maker. A spot is
// an offset in percent of the frame: + is right and down, 0 is the middle.
const between = (min: number, max: number) => z.number().min(min).max(max);
const spot = z.strictObject({
  x: between(-100, 100),
  y: between(-100, 100),
  zoom: between(50, 300),
});
export const eases = ["linear", "ease-in", "ease-out", "ease-in-out"] as const;
const shake = z.strictObject({
  power: between(1, 9),
  speed: between(1, 9),
  // 0 never stops.
  seconds: between(0, 30),
});
export const motion = z.strictObject({
  from: spot,
  to: spot,
  seconds: between(0, 60),
  ease: z.enum(eases),
  // Goes back and forth until the picture changes.
  loop: z.boolean(),
  shake: shake.optional(),
});
export type Spot = z.infer<typeof spot>;
export type Ease = (typeof eases)[number];
export type Shake = z.infer<typeof shake>;
export type Motion = z.infer<typeof motion>;
export const rest: Spot = { x: 0, y: 0, zoom: 100 };
export const colors = { 흰색: "#fff", 빨강: "#c3122f", 검정: "#000" };
export type Color = keyof typeof colors;
// Scene sets: picture, light, letters, sound and vibration made to go together.
export const moments = {
  폭발: "정적 뒤에 한 번에 터져요",
  심쿵: "숨이 멎고 심장 소리만 남아요",
  위협: "어두운 맥박과 함께 다가와요",
  "저주 발작": "붉게 뛰며 시야가 흔들려요",
  정적: "색과 소리가 빠지고 한마디만 남아요",
  회상: "빛이 번지며 다른 시간이 보여요",
};
export const strengths = { 약하게: 0.6, 보통: 1, 강하게: 1.5 };
export type Moment = {
  kind: "set";
  name: keyof typeof moments;
  strength: keyof typeof strengths;
};
export type Effect =
  | Moment
  | ({ kind: "shake" } & Shake)
  | { kind: "flash"; color: Color; seconds: number }
  | { kind: "dark"; seconds: number }
  | { kind: "move"; to: Spot; seconds: number; ease: Ease };
const easeNames: Record<Ease, string> = {
  linear: "일정",
  "ease-in": "천천히시작",
  "ease-out": "천천히끝",
  "ease-in-out": "부드럽게",
};
const clamp = (
  raw: string | undefined,
  min: number,
  max: number,
  or: number,
) =>
  raw === undefined || raw === "" || !Number.isFinite(Number(raw))
    ? or
    : Math.min(max, Math.max(min, Number(raw)));
// "흔들기 5 6 0.5", "번쩍임 흰색 0.4", "암전 1.2", "이동 10 -5 130 2 부드럽게",
// "세트 폭발 강하게"
export function effect(text: string): Effect | null {
  const set = /^세트\s+(.+?)(?:\s+(약하게|보통|강하게))?$/.exec(text.trim());
  if (set)
    return Object.hasOwn(moments, set[1])
      ? {
          kind: "set",
          name: set[1] as Moment["name"],
          strength: (set[2] as Moment["strength"]) ?? "보통",
        }
      : null;
  const [name, a, b, c, d, e] = text.trim().split(/\s+/);
  if (name === "흔들기")
    return {
      kind: "shake",
      power: clamp(a, 1, 9, 5),
      speed: clamp(b, 1, 9, 6),
      seconds: clamp(c, 0.1, 10, 0.5),
    };
  if (name === "번쩍임")
    return {
      kind: "flash",
      color: a && a in colors ? (a as Color) : "흰색",
      seconds: clamp(b, 0.1, 5, 0.4),
    };
  if (name === "암전") return { kind: "dark", seconds: clamp(a, 0.2, 5, 1.2) };
  if (name === "이동")
    return {
      kind: "move",
      to: {
        x: clamp(a, -100, 100, 0),
        y: clamp(b, -100, 100, 0),
        zoom: clamp(c, 50, 300, 100),
      },
      seconds: clamp(d, 0, 30, 1.5),
      ease: eases.find((x) => easeNames[x] === e) ?? "ease-in-out",
    };
  return null;
}
export function command(e: Effect) {
  return (
    e.kind === "set"
      ? ["세트", e.name, e.strength]
      : e.kind === "shake"
        ? ["흔들기", e.power, e.speed, e.seconds]
        : e.kind === "flash"
          ? ["번쩍임", e.color, e.seconds]
          : e.kind === "dark"
            ? ["암전", e.seconds]
            : ["이동", e.to.x, e.to.y, e.to.zoom, e.seconds, easeNames[e.ease]]
  ).join(" ");
}
// Sounds the player can make by itself, so a scene works before any upload.
export const builtin: Record<string, string> = {
  "심장 소리": "heart",
  "문 두드리는 소리": "knock",
  천둥: "thunder",
  종소리: "bell",
};
export const silence = "없음";
export type Sound = { id: string; volume: number };
