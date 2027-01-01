import { z } from "zod";
const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const minute = z.int().min(0).max(1439),
  points = z.int().min(1).max(100);
const option = z.strictObject({
  command: key,
  fromMinute: minute.optional(),
  throughMinute: minute.optional(),
  cost: z.int().min(0).max(100).default(0),
  finish: z.boolean().default(false),
  plan: z.array(key).min(1).max(31).optional(),
  // What the reader can expect from it, in a word or two.
  gain: key.optional(),
});
const slots = z
  .array(
    z.strictObject({
      title: key,
      minute,
      points: points.optional(),
      places: z.array(key).min(1).max(100).optional(),
      choices: z.array(option).min(1).max(32),
    }),
  )
  .min(1)
  .max(24);
const day = z.int().min(1).max(100000);
export const timetable = z.strictObject({
  slots,
  holdDialogue: z.boolean().default(true),
  // The time is spent where the action leads, not on the way there.
  arriveFirst: z.boolean().optional(),
  overrides: z
    .array(
      z.strictObject({
        from: day.optional(),
        to: day.optional(),
        weekdays: z.array(z.int().min(1).max(7)).min(1).max(7).optional(),
        when: z
          .strictObject({
            id: key,
            equals: z.union([key, z.int(), z.boolean()]),
          })
          .optional(),
        slots,
      }),
    )
    .max(32)
    .default([]),
});
type Table = z.infer<typeof timetable>;
const D = 1440;
export function validTable(
  c: Table,
  start: number,
  places: Set<string>,
  commands: Set<string>,
  valid: (key: string, value: string | number | boolean) => boolean,
) {
  return (
    c.overrides.every(
      (o) =>
        (o.from ?? 1) <= (o.to ?? 100000) &&
        (!o.when || valid(o.when.id, o.when.equals)),
    ) &&
    [c.slots, ...c.overrides.map((o) => o.slots)].every(
      (list) =>
        list[0].minute === start &&
        new Set(list.map((s) => s.title)).size === list.length &&
        list.every(
          (s, i) =>
            (!i || list[i - 1].minute < s.minute) &&
            (!s.places || s.places.every((p) => places.has(p))) &&
            new Set(s.choices.map((a) => a.command)).size ===
              s.choices.length &&
            s.choices.some(
              (a) =>
                (a.finish || a.cost === 1) &&
                a.fromMinute === undefined &&
                a.throughMinute === undefined,
            ) &&
            s.choices.every(
              (a) =>
                (a.fromMinute ?? s.minute) >= s.minute &&
                (a.throughMinute ?? 1439) >= (a.fromMinute ?? s.minute) &&
                (a.fromMinute ?? s.minute) < (list[i + 1]?.minute ?? D) &&
                commands.has(a.command) &&
                a.cost <= (s.points ?? 0) &&
                (!a.plan || a.plan.every((k) => commands.has(k))),
            ),
        ),
    )
  );
}
export function dayPlanner(
  c: Table,
  epoch: string,
  start: number,
  values: Map<string, unknown>,
) {
  const base = Date.parse(epoch + "T00:00:00Z");
  function select(day: number) {
    const weekday = new Date(base + (day - 1) * 86400000).getUTCDay() || 7;
    return (
      c.overrides.find(
        (o) =>
          (!o.from || day >= o.from) &&
          (!o.to || day <= o.to) &&
          (!o.weekdays || o.weekdays.includes(weekday)) &&
          (!o.when || values.get(o.when.id) === o.when.equals),
      )?.slots ?? c.slots
    );
  }
  let day = start,
    list = select(day),
    index = 0,
    left = list[0].points;
  let previous: { day: number; actions: string[] } | undefined;
  let actions: string[] = [];
  const current = () => list[index];
  function choice(command: string, clock: number) {
    return current().choices.find(
      (x) =>
        x.command === command &&
        x.cost <= (left ?? 0) &&
        clock % D >= (x.fromMinute ?? 0) &&
        clock % D <= (x.throughMinute ?? 1439),
    );
  }
  function prepare(
    command: string,
    clock: number,
    duration: number,
    destination?: string,
    boundaryTravel = false,
  ) {
    const slot = current(),
      a = choice(command, clock);
    if (
      !a ||
      (destination && slot.places && !slot.places.includes(destination))
    )
      return;
    const until =
      (list[index + 1]?.minute ?? D + c.slots[0].minute) - (clock % D);
    const finish =
      a.finish ||
      (a.cost > 0 && a.cost === left) ||
      (boundaryTravel && !!destination && duration === until);
    // No action can cross a boundary without explicit completion or exhaustion.
    if (
      duration > until ||
      (!finish && (duration >= until || (clock % D) + duration >= D))
    )
      return;
    return {
      minutes: finish ? until : duration,
      plan: a.plan,
      gain: a.gain,
      commit() {
        actions.push(command);
        if (actions.length > 32) actions.shift();
        if (left !== undefined) left -= a.cost;
        if (!finish) return;
        if (++index === list.length) {
          previous = { day, actions };
          actions = [];
          list = select(++day);
          index = 0;
        }
        left = current().points;
      },
    };
  }
  function view(clock: number) {
    const slot = current();
    return {
      title: slot.title,
      slots: list.map((s) => s.title),
      index,
      points: slot.points,
      left,
      choices: slot.choices
        .filter((a) => choice(a.command, clock))
        .map(({ command, cost, finish, gain }) => ({
          command,
          cost,
          ...(gain ? { gain } : {}),
          finish: finish || (cost > 0 && cost === left),
        })),
      next: list[index + 1]?.title,
      nextMinute: list[index + 1]?.minute ?? c.slots[0].minute,
      previous,
    };
  }
  return { view, prepare, title: () => current().title };
}
