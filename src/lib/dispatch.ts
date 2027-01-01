import { z } from "zod";
const key = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const day = z.int().min(1).max(100000),
  minute = z.int().min(0).max(1439);
const change = z.strictObject({ id: key, add: z.int().min(-10000).max(10000) });
const offer = z.strictObject({
  id: key,
  actor: key,
  message: z.string().trim().min(1).max(240),
  channel: z.enum(["방문", "편지"]),
  priority: z.int().min(0).max(100).default(0),
  personal: z.boolean().default(false),
  trigger: key.optional(),
  delay: z.int().min(0).max(365).default(0),
  day: day.default(1),
  minute: minute.default(480),
  until: day.optional(),
  at: key.optional(),
  minimumFlags: z.array(key).max(8).default([]),
  minimum: z
    .array(z.strictObject({ id: key, value: z.int() }))
    .max(8)
    .default([]),
  meeting: z
    .strictObject({
      place: key,
      after: z.int().min(0).max(90),
      minute,
      grace: z.int().min(0).max(180).default(30),
      trust: key.optional(),
      onTime: z.int().default(2),
      late: z.int().default(0),
      missed: z.int().default(-3),
    })
    .optional(),
  rewards: z.array(change).max(8).default([]),
});
export const dispatch = z.strictObject({
  startMinute: minute.optional(),
  days: day,
  score: key.optional(),
  funds: key.optional(),
  reviewEvery: day.optional(),
  freeReplies: z.boolean().optional(),
  reviewMinute: minute.optional(),
  visitFrom: minute.optional(),
  visitUntil: minute.optional(),
  pass: z.int().default(8),
  partial: z.int().default(5),
  visits: z.int().min(0).max(8).default(1),
  letters: z.int().min(0).max(8).default(2),
  gap: z.int().min(0).max(90).default(2),
  contacts: z.array(offer).max(64).default([]),
});
type Book = z.infer<typeof dispatch>;
type Card = Book["contacts"][number];
type Status =
  | "제안"
  | "보류"
  | "거절"
  | "수락"
  | "취소"
  | "예정"
  | "기다리는 중"
  | "지켰어요"
  | "늦었어요"
  | "놓쳤어요"
  | "상대 불참"
  | "만료";
type Mail = {
  card: Card;
  channel: string;
  status: Status;
  stamp: number;
  until: number;
  remind?: number;
  due?: number;
  rebooked?: boolean;
};
const D = 1440,
  dayOf = (t: number) => Math.floor(t / D) + 1;
export function dispatcher(
  config: Book,
  positions: Map<string, string>,
  values: Map<string, unknown>,
  add: (changes: z.infer<typeof change>[]) => void,
) {
  const seen = new Map<string, number>(),
    box = new Map<string, Mail>(),
    quiet = new Set<string>(),
    last = new Map<string, number>();
  const reviews: string[] = [];
  let review = 0,
    notice: string[] = [];
  const num = (id: string) => Number(values.get(id) ?? 0);
  function checkpoints(start: number, end: number) {
    const points = [...box.values()].flatMap((m) =>
      m.due !== undefined && ["예정", "기다리는 중"].includes(m.status)
        ? [m.due, m.due + m.card.meeting!.grace]
        : [],
    );
    for (let day = dayOf(start); day <= dayOf(end); day++)
      if (day % (config.reviewEvery ?? Infinity) === 0)
        points.push((day - 1) * D + (config.reviewMinute ?? 1260));
    return [...new Set(points)]
      .filter((t) => start < t && t < end)
      .sort((a, b) => a - b);
  }
  function tick(now: number, action?: string, between = false) {
    const day = dayOf(now),
      minute = now % D;
    notice = [];
    if (action && !seen.has(action)) seen.set(action, day);
    const elapsed = Math.floor(
      (day - (minute < (config.reviewMinute ?? 1260) ? 1 : 0)) /
        (config.reviewEvery ?? Infinity),
    );
    if (
      elapsed > review &&
      review * (config.reviewEvery ?? Infinity) < config.days
    ) {
      review = elapsed;
      const score = num(config.score ?? ""),
        result =
          score >= config.pass
            ? "통과"
            : score >= config.partial
              ? "보완 의뢰"
              : "동행 감독";
      reviews.push(`제${review}회 심사 · ${score}점 · ${result}`);
      notice.push(reviews.at(-1)!);
      if (review * (config.reviewEvery ?? Infinity) < config.days)
        values.set(config.score!, 0);
    }
    let visits = 0,
      letters = 0;
    for (const m of box.values()) {
      const { card: c, due } = m;
      if (dayOf(m.stamp) === day) {
        if (m.channel === "방문") visits++;
        else letters++;
      }
      if (m.status === "보류" && now >= (m.remind ?? Infinity)) {
        m.status = "제안";
        notice.push(c.actor + " · " + c.message);
      }
      if (["제안", "보류"].includes(m.status) && now >= m.until)
        m.status = "만료";
      if (
        due === undefined ||
        now < due ||
        !["예정", "기다리는 중"].includes(m.status)
      )
        continue;
      const ap = c.meeting!,
        present = positions.get(c.actor) === ap.place,
        here = positions.get("player") === ap.place;
      const ok = present && here && now <= due + ap.grace;
      m.status = ok
        ? now === due
          ? "지켰어요"
          : "늦었어요"
        : now < due + ap.grace
          ? "기다리는 중"
          : !present
            ? "상대 불참"
            : "놓쳤어요";
      if (m.status === "기다리는 중") continue;
      if (ap.trust)
        add([
          {
            id: ap.trust,
            add: ok
              ? now === due
                ? ap.onTime
                : ap.late
              : present
                ? ap.missed
                : 0,
          },
        ]);
      if (ok) add(c.rewards);
      notice.push(c.id + " · " + m.status);
    }
    if (between) return;
    for (const c of [...config.contacts].sort(
      (a, b) =>
        b.priority - a.priority ||
        (a.until ?? Infinity) - (b.until ?? Infinity) ||
        a.id.localeCompare(b.id, "ko"),
    )) {
      if (
        (c.meeting &&
          ((!c.meeting.after && minute >= c.meeting.minute) ||
            day + c.meeting.after > config.days)) ||
        box.has(c.id) ||
        day > (c.until ?? config.days) ||
        day < c.day ||
        minute < c.minute ||
        (c.trigger && day < (seen.get(c.trigger) ?? Infinity) + c.delay) ||
        (c.personal &&
          (quiet.has(c.actor) ||
            day - (last.get(c.actor) ?? -1000) < config.gap)) ||
        c.minimumFlags.some((id) => values.get(id) !== true) ||
        c.minimum.some((g) => num(g.id) < g.value)
      )
        continue;
      const same = positions.get(c.actor) === positions.get("player");
      const visit =
        !quiet.has(c.actor) &&
        c.channel === "방문" &&
        same &&
        (!c.at || positions.get("player") === c.at) &&
        minute < (config.visitUntil ?? 1260) &&
        minute >= (config.visitFrom ?? 480) &&
        visits < config.visits;
      if (!visit && letters >= config.letters) continue;
      if (visit) visits++;
      else letters++;
      if (c.personal) last.set(c.actor, day);
      const channel = visit ? "방문" : "편지";
      box.set(c.id, {
        card: c,
        channel,
        status: "제안",
        stamp: now,
        until: Math.min(
          (c.until ?? config.days) * D,
          c.meeting
            ? (day - 1 + c.meeting.after) * D + c.meeting.minute
            : Infinity,
        ),
      });
      notice.push(c.actor + " · " + channel + " · " + c.message);
    }
  }
  function commands(now: number) {
    const cmds = new Map<string, () => void>();
    for (const m of box.values()) {
      const { card: c } = m,
        ap = c.meeting;
      const bind = (label: string, fn: () => void) =>
        cmds.set(label + " · " + c.id, fn);
      if (m.status === "제안" && now < m.until) {
        bind("수락", () => {
          if (ap) {
            m.due = (dayOf(m.stamp) - 1 + ap.after) * D + ap.minute;
            m.status = "예정";
          } else {
            m.status = "수락";
            add(c.rewards);
          }
        });
        bind("거절", () => {
          m.status = "거절";
        });
        if (!m.remind)
          bind("나중에", () => {
            m.status = "보류";
            m.remind = now + 1;
          });
      }
      if (m.status === "예정")
        bind("약속 취소", () => {
          m.status = "취소";
        });
      if (
        ap &&
        !m.rebooked &&
        ["예정", "상대 불참", "놓쳤어요", "취소"].includes(m.status)
      ) {
        const next = Math.max((m.due ?? now) + D, dayOf(now) * D + ap.minute);
        if (dayOf(next) <= config.days)
          bind("다음 날로 변경", () => {
            m.rebooked = true;
            m.due = next;
            m.status = "예정";
          });
      }
      if (c.personal) {
        const muted = quiet.has(c.actor);
        cmds.set(
          (muted ? "연락 허용" : "사적 연락 중지") + " · " + c.actor,
          () => {
            if (muted) quiet.delete(c.actor);
            else {
              quiet.add(c.actor);
              for (const x of box.values())
                if (
                  x.card.actor === c.actor &&
                  x.card.personal &&
                  ["제안", "보류"].includes(x.status)
                )
                  x.status = "거절";
            }
          },
        );
      }
    }
    return cmds;
  }
  function view(now: number) {
    const remaining = Math.max(0, config.days - dayOf(now) + 1);
    return {
      reviews: [...reviews],
      remaining,
      score: num(config.score ?? ""),
      funds: num(config.funds ?? ""),
      scoreName: config.score,
      fundsName: config.funds,
      notice,
      messages: [...box.values()].map(
        ({ card: c, status, channel, stamp, due }) => ({
          id: c.id,
          actor: c.actor,
          message: c.message,
          status,
          channel,
          day: dayOf(stamp),
          clash:
            status === "제안" &&
            c.meeting &&
            [...box.values()].some(
              (x) =>
                x.status === "예정" &&
                x.due ===
                  (dayOf(stamp) - 1 + c.meeting!.after) * D + c.meeting!.minute,
            ),
          place: c.meeting?.place,
          time:
            due ??
            (c.meeting
              ? (dayOf(stamp) - 1 + c.meeting.after) * D + c.meeting.minute
              : undefined),
        }),
      ),
      commands: [...commands(now).keys()],
    };
  }
  return {
    checkpoints,
    append: (earlier: string[]) => notice.unshift(...earlier),
    notice: () => notice,
    approaching: (now: number, end: number) =>
      [...box.values()].some(
        (m) => m.status === "예정" && m.due! > now && m.due! <= end + 30,
      ) ||
      (dayOf(now) % (config.reviewEvery ?? Infinity) === 0 && now % D === 480),
    conflict: (end: number, to?: string) =>
      [...box.values()].find(
        (m) =>
          m.status === "예정" &&
          m.due! <= end &&
          m.card.meeting?.place !== (to ?? positions.get("player")),
      )?.card.id,
    tick,
    view,
    respond: (cmd: string, now: number) => {
      const fn = commands(now).get(cmd);
      if (!fn) return false;
      fn();
      tick(now);
      notice.unshift(cmd);
      return true;
    },
    stop: () =>
      notice.length > 0 ||
      [...box.values()].some((x) => x.status === "기다리는 중"),
  };
}
