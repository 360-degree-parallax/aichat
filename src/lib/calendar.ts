import { z } from "zod";
const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((s) => !s.includes("\0"));
const day = z.int().min(1).max(100000),
  minute = z.int().min(0).max(1439);
const where = {
  minute,
  place: key,
  when: z
    .strictObject({ id: key, equals: z.union([key, z.boolean(), z.int()]) })
    .optional(),
};
const repeat = {
  ...where,
  day: day.optional(),
  weekdays: z.array(z.int().min(1).max(7)).min(1).max(7).optional(),
};
export const calendar = z.strictObject({
  epoch: z.iso.date(),
  turnMinutes: z.int().min(0).max(1440).default(0),
  routines: z
    .array(z.strictObject({ ...repeat, who: key, activity: key }))
    .max(128)
    .default([]),
  meetings: z
    .array(
      z.strictObject({
        ...repeat,
        id: key,
        participants: z.array(key).min(2).max(16),
      }),
    )
    .max(64)
    .default([]),
  appointments: z
    .array(
      z.strictObject({
        ...where,
        id: key,
        day,
        actor: key,
        title: key,
        grace: z.int().min(0).max(1440).default(0),
      }),
    )
    .max(64)
    .default([]),
  anniversaries: z
    .array(
      z.strictObject({
        id: key,
        title: key,
        date: z
          .string()
          .refine((s) => z.iso.date().safeParse("2000-" + s).success),
      }),
    )
    .max(32)
    .default([]),
});
export type Calendar = z.infer<typeof calendar>;
export const signals = [
  z.strictObject({ meeting: key }),
  z.strictObject({
    appointment: key,
    outcome: z.enum(["onTime", "late", "missed"]),
  }),
  z.strictObject({ anniversary: key }),
] as const;
type Signal = z.infer<(typeof signals)[number]>;
const stamp = (a: { day: number; minute: number }) =>
  (a.day - 1) * 1440 + a.minute;
export function validCalendar(
  c: Calendar,
  actors: Set<string>,
  places: Set<string>,
  visible: Set<string>,
  valid: (id: string, x: string | boolean | number) => boolean,
  start: number,
) {
  const ids = [...c.meetings, ...c.appointments, ...c.anniversaries].map(
    (x) => x.id,
  );
  return (
    new Set(ids).size === ids.length &&
    [...c.routines, ...c.meetings, ...c.appointments].every(
      (x) =>
        places.has(x.place) && (!x.when || valid(x.when.id, x.when.equals)),
    ) &&
    c.routines.every((x) => actors.has(x.who)) &&
    c.meetings.every(
      (x) =>
        new Set(x.participants).size === x.participants.length &&
        x.participants.every((a) => actors.has(a)),
    ) &&
    c.appointments.every((x) => visible.has(x.actor) && stamp(x) >= start)
  );
}
const D = 1440;
export const period = (m: number) =>
  m < 360
    ? "새벽"
    : m < 720
      ? "오전"
      : m < 1080
        ? "오후"
        : m < 1260
          ? "저녁"
          : "밤";
export function schedule(
  c: Calendar,
  start: number,
  loc: Map<string, string>,
  values: Map<string, string | boolean | number>,
  emit: (s: Signal) => void,
  background?: {
    minutes: number[];
    tick: (time: number, reserved: Set<string>) => void;
  },
) {
  const epoch = Date.parse(c.epoch + "T00:00:00Z");
  const date = (d: number) => new Date(epoch + d * 86400000);
  const activities = new Map<string, string>();
  const outcomes = new Map<string, "onTime" | "late" | "missed">();
  const opened = new Set<string>();
  const log: { id: string; day: number; minute: number }[] = [];
  let cursor = start - 1;
  const enabled = (x: { when?: { id: string; equals?: unknown } }) =>
    !x.when || values.get(x.when.id) === x.when.equals;
  // Only visit scheduled boundaries, including deadlines across midnight.
  function group<T extends { minute: number }>(items: T[]) {
    const map = new Map<number, T[]>();
    for (const x of items) {
      const list = map.get(x.minute) ?? [];
      list.push(x);
      map.set(x.minute, list);
    }
    return map;
  }
  const routines = group(c.routines),
    meetings = group(c.meetings),
    appointments = group(c.appointments);
  const pending = new Set<Calendar["appointments"][number]>();
  const times = [
    ...new Set([
      ...(background?.minutes ?? []),
      start % D,
      0,
      ...[...c.routines, ...c.meetings, ...c.appointments].map((x) => x.minute),
      ...c.appointments.map((x) => (x.minute + x.grace) % D),
    ]),
  ].sort((a, b) => a - b);
  function settle(t: number) {
    for (const a of pending) {
      const due = stamp(a);
      const here =
        loc.get("player") === a.place && loc.get(a.actor) === a.place;
      const outcome = here
        ? t === due
          ? "onTime"
          : "late"
        : t >= due + a.grace
          ? "missed"
          : undefined;
      if (outcome) {
        pending.delete(a);
        outcomes.set(a.id, outcome);
        emit({ appointment: a.id, outcome });
      }
    }
  }
  function advance(end: number, arrive: () => void) {
    for (let d = Math.floor((cursor + 1) / D); d <= Math.floor(end / D); d++) {
      const dt = date(d),
        weekday = dt.getUTCDay() || 7;
      for (const m of times) {
        const t = d * D + m;
        if (t <= cursor || t > end) continue;
        const match = (
          x: Calendar["routines"][number] | Calendar["meetings"][number],
        ) =>
          x.minute === m &&
          (!x.day || x.day === d + 1) &&
          (!x.weekdays || x.weekdays.includes(weekday)) &&
          enabled(x);
        const reserved = new Set<string>();
        for (const r of routines.get(m) ?? [])
          if (match(r)) {
            reserved.add(r.who);
            loc.set(r.who, r.place);
            activities.set(r.who, r.activity);
          }
        if (background) {
          for (const a of pending) reserved.add(a.actor);
          for (const a of appointments.get(m) ?? [])
            if (stamp(a) === t && enabled(a)) reserved.add(a.actor);
          for (const x of meetings.get(m) ?? [])
            if (match(x)) for (const id of x.participants) reserved.add(id);
          background.tick(t, reserved);
        }
        if (t === end) arrive();
        if (m === 0 || t === start)
          for (const a of c.anniversaries)
            if (dt.toISOString().endsWith(a.date + "T00:00:00.000Z"))
              emit({ anniversary: a.id });
        for (const a of appointments.get(m) ?? [])
          if (stamp(a) === t && enabled(a)) {
            opened.add(a.id);
            pending.add(a);
          }
        for (const x of meetings.get(m) ?? [])
          if (match(x) && x.participants.every((p) => loc.get(p) === x.place)) {
            log.push({ id: x.id, day: d + 1, minute: m });
            if (log.length > 32) log.shift();
            emit({ meeting: x.id });
          }
        settle(t);
      }
    }
    if (cursor === end || !times.includes(end % D)) {
      arrive();
      settle(end);
    }
    cursor = end;
  }
  function view(privateView: boolean) {
    const dt = date(Math.floor(cursor / D)),
      iso = dt.toISOString().split("T")[0],
      m = cursor % D;
    return {
      date: iso,
      weekday: dt.getUTCDay() || 7,
      season: ["겨울", "봄", "여름", "가을"][
        Math.floor(((dt.getUTCMonth() + 1) % 12) / 3)
      ],
      period: period(m),
      anniversaries: c.anniversaries
        .filter((a) => iso.endsWith(a.date))
        .map((a) => a.title),
      // The next six days, by story day number.
      soon: [1, 2, 3, 4, 5, 6].flatMap((n) => {
        const d = Math.floor(cursor / D) + n,
          next = date(d).toISOString().split("T")[0];
        return c.anniversaries
          .filter((a) => next.endsWith(a.date))
          .map((a) => ({ title: a.title, day: d + 1 }));
      }),
      appointments: c.appointments
        .filter((a) => opened.has(a.id) || (stamp(a) > cursor && enabled(a)))
        .map((a) => ({
          actor: a.actor,
          title: a.title,
          day: a.day,
          minute: a.minute,
          place: a.place,
          status:
            outcomes.get(a.id) ?? (opened.has(a.id) ? "waiting" : "planned"),
        })),
      ...(privateView ? { meetings: log } : {}),
    };
  }
  return { advance, view, activities };
}
