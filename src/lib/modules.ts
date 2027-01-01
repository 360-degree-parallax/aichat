import { z } from "zod";
const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const num = z.int().min(-1000000).max(1000000);
const val = z.union([num, z.boolean(), key]);
const condition = z.strictObject({
  id: key,
  op: z.enum(["=", "≠", "≥", "≤", ">", "<"]),
  value: val,
});
const effect = z.strictObject({
  id: key,
  op: z.enum(["지정", "증감"]),
  value: val,
});
export const modules = z
  .array(
    z.strictObject({
      id: key,
      enabled: z.boolean().default(true),
      on: z.enum(["행동", "주기", "날짜", "장소 진입"]),
      command: key.optional(),
      place: key.optional(),
      day: z.int().min(1).max(100000).optional(),
      minute: z.int().min(0).max(1439).optional(),
      repeat: z.enum(["매번", "하루 한 번", "최초 한 번"]).default("매번"),
      conditions: z.array(condition).max(12).default([]),
      effects: z.array(effect).max(12).default([]),
      message: z.string().trim().min(1).max(120).optional(),
    }),
  )
  .max(64);
export const indicators = z
  .array(
    z.strictObject({
      name: key,
      source: z.enum(["변수", "일차", "남은 일수"]),
      id: key.optional(),
      days: z.int().positive().optional(),
      unit: z.string().max(8).default(""),
    }),
  )
  .max(3);
type Rules = z.infer<typeof modules>;
type Bars = z.infer<typeof indicators>;
type Variable = {
  initial?: string | number | boolean;
  hidden: boolean;
  owner: string;
  min?: number;
  max?: number;
};
export function validModules(
  list: Rules,
  bars: Bars,
  vars: Map<string, Variable>,
  places: Set<string>,
  commands: Set<string>,
) {
  if (new Set(list.map((r) => r.id)).size !== list.length) return false;
  for (const b of bars) {
    const v = vars.get(b.id ?? "");
    if (
      (b.source === "변수" &&
        (!v ||
          v.hidden ||
          typeof v.initial !== "number" ||
          !["player", "world"].includes(v.owner))) ||
      (b.source === "남은 일수" && !b.days)
    )
      return false;
  }
  return list.every((r) => {
    if (
      (r.on === "행동" && !commands.has(r.command ?? "")) ||
      (r.on === "장소 진입" && !places.has(r.place ?? "")) ||
      (["날짜", "주기"].includes(r.on) && !r.day)
    )
      return false;
    return (
      (r.message || r.effects.length) &&
      [...r.conditions, ...r.effects].every((c) => {
        const v = vars.get(c.id);
        if (!v || typeof v.initial !== typeof c.value) return false;
        if (c.op === "지정" && typeof c.value === "number")
          return (
            c.value >= (v.min ?? -1000000) && c.value <= (v.max ?? 1000000)
          );
        return ["=", "≠", "지정"].includes(c.op) || typeof c.value === "number";
      })
    );
  });
}
// Resolve all predicates against the same snapshot. Effects commit in author order.
export function automate(
  list: Rules,
  values: Map<string, unknown>,
  apply: (
    changes: (
      | { id: string; add: number }
      | { id: string; set: string | number | boolean }
    )[],
  ) => void,
) {
  const last = new Map<string, number>(),
    history: string[] = [];
  let notices: string[] = [];
  function run(
    start: number,
    end: number,
    command: string,
    from: string,
    to: string,
  ) {
    notices = [];
    const today = Math.floor(end / 1440) + 1;
    const due = list.filter((r) => {
      if (
        !r.enabled ||
        (last.has(r.id) &&
          (r.repeat === "최초 한 번" ||
            (r.repeat === "하루 한 번" && last.get(r.id) === today)))
      )
        return false;
      const at = (r.day! - 1) * 1440 + (r.minute ?? 0);
      const hit =
        r.on === "행동"
          ? r.command === command
          : r.on === "장소 진입"
            ? from !== to && to === r.place
            : r.on === "날짜"
              ? start < at && end >= at
              : Math.floor((start - at) / (r.day! * 1440)) <
                Math.floor((end - at) / (r.day! * 1440));
      return (
        hit &&
        r.conditions.every((c) => {
          const a = values.get(c.id),
            b = c.value;
          if (c.op === "=") return a === b;
          if (c.op === "≠") return a !== b;
          return c.op === "≥"
            ? Number(a) >= Number(b)
            : c.op === "≤"
              ? Number(a) <= Number(b)
              : c.op === ">"
                ? Number(a) > Number(b)
                : Number(a) < Number(b);
        })
      );
    });
    for (const r of due) {
      if (r.message) {
        const msg = today + "일 · " + r.message;
        notices.push(msg);
        history.push(msg);
        if (history.length > 40) history.shift();
      }
      apply(
        r.effects.map((e) =>
          e.op === "증감"
            ? { id: e.id, add: Number(e.value) }
            : { id: e.id, set: e.value },
        ),
      );
      last.set(r.id, today);
    }
  }
  return { run, history, notices: () => notices };
}
