import { keepErrands } from "./gameEdit";
import { kindOf } from "./bonds";
import { plot as schema, type Plot } from "./plot";
import { most, type Condition, type Stat } from "./stats";
import { newStat, type Full } from "./upgrade";
// A written plan becomes a running story: chapters turn into scenes, dated
// notes into events, and conditions such as "재하 호감 80" into stat checks.
export const kinds = ["slot", "chapter", "event", "ending"] as const;
export type Part = {
  kind: (typeof kinds)[number];
  title: string;
  body: string;
};
const clip = (s: string, n: number) =>
  Array.from(s.trim()).slice(0, n).join("").trim();
const dayText =
  /(?:DAY\s*)?\d{1,3}(?:\s*일\s*차?)?(?:\s*[~∼–\-·,/]\s*(?:DAY\s*)?\d{1,3}(?:\s*일\s*차?)?)*/gi;
// "DAY 1~30", "30일차" and "DAY 30·60·90" are dates, "술 세 병" is not.
export function days(text: string) {
  const found = (text.match(dayText) ?? []).find((s) => /DAY|일/i.test(s));
  if (!found) return { list: [] as number[], range: false };
  return {
    list: (found.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0),
    range: /[~∼–-]/.test(found),
  };
}
const undated = (text: string) =>
  text.replace(dayText, (s) => (/DAY|일/i.test(s) ? " " : s));
const clock = (s: string) => {
  const m = /(?:^|\D)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const isRule = (line: string) =>
  /^[\s\-•*]*(?:조건|시기|날짜)\s*[:：]/.test(line);
const bare = (title: string) =>
  title
    .replace(/[(（[][^)）\]]*(?:\d|조건)[^)）\]]*[)）\]]/g, " ")
    .replace(/(?:^|\s)(?:[01]?\d|2[0-3]):[0-5]\d(?=\s|$)/g, " ")
    .replace(/DAY\s*\d+(?:\s*[~∼–\-·,/]\s*(?:DAY\s*)?\d+)*/gi, " ")
    .replace(/^\s*\d+\s*일차/, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s:：\-–·]+|[\s:：\-–·]+$/g, "");
const same = (a: string, b: string) => {
  const x = a.replace(/\s/g, ""),
    y = b.replace(/\s/g, "");
  return !!x && !!y && (x.startsWith(y) || y.startsWith(x));
};
const gaugeRule =
  "주인공의 말과 행동이 이 마음을 키우면 1에서 5까지 오르고, 상처를 주거나 실망시키면 그만큼 내린다.";

// Reads "도윤 호감 80, 신뢰 60 이상" against the people and stats of a work.
function conditions(d: Full, text: string, notes: Set<string>) {
  const out: Condition[] = [];
  let who: Full["cast"][number] | undefined;
  for (const m of undated(text).matchAll(
    /([가-힣A-Za-z][가-힣A-Za-z \t·]*?)\s*(\d{1,7})\s*[%점]?\s*(이상|이하|미만|초과)?/g,
  )) {
    const words = m[1].trim().split(/[\s·]+/);
    const person = d.cast.find((c) =>
      words.some((w) => w.length > 1 && c.name.split(/\s+/).includes(w)),
    );
    if (person) who = person;
    const label = words.at(-1)!;
    const own = d.stats.player.find((s) => s.name && same(s.name, label));
    let stat: string | undefined;
    if (own && !person) {
      if (own.type === "number") stat = own.key;
    } else if (who) {
      let s: Stat | undefined = d.stats.cast.find(
        (x) => x.name && same(x.name, label),
      );
      const kind = kindOf(label);
      if (!s && kind && d.stats.cast.length < most.cast) {
        s = newStat(crypto.randomUUID(), {
          name: kind === "affinity" ? "호감도" : "신뢰도",
          type: "number",
          min: 0,
          max: 100,
          rule: gaugeRule,
          members: d.cast.map((c) => ({ id: c.id, start: "0" })),
        });
        d.stats.cast.push(s);
      }
      if (s?.type === "number") {
        if (!s.members.some((x) => x.id === who!.id))
          s.members.push({ id: who.id, start: String(s.min ?? 0) });
        stat = s.key + ":" + who.id;
      }
    }
    const n = Number(m[2]);
    if (stat && out.length < 5)
      out.push({
        stat,
        op: m[3] === "이하" || m[3] === "미만" ? "lte" : "gte",
        value: m[3] === "초과" ? n + 1 : m[3] === "미만" ? n - 1 : n,
      });
    else notes.add("‘" + m[0].trim() + "’ 조건은 맞는 상태값이 없어요.");
  }
  return out;
}
const day1 = "1001-01-05"; // A Monday far from any real calendar.
const everywhere = "장면에 맞는 곳";
// What a reader can press to let time pass.
function table(parts: Part[]) {
  const given = parts
    .map((p) => ({
      title: clip(bare(p.title), 30),
      minute: clock(p.title) ?? clock(p.body),
    }))
    .filter((s): s is { title: string; minute: number } =>
      Boolean(s.title && s.minute !== null),
    )
    .sort((a, b) => a.minute - b.minute)
    .filter(
      (s, i, all) =>
        (!i || all[i - 1].minute < s.minute) &&
        all.findIndex((x) => x.title === s.title) === i,
    )
    .slice(0, 12);
  const list = given.length
    ? given
    : [
        { title: "아침", minute: 480 },
        { title: "낮", minute: 780 },
        { title: "저녁", minute: 1140 },
      ];
  const done = (s: { title: string }) => s.title + " 마치기";
  const week = Math.min(7, Math.floor(32 / list.length));
  const skip = week === 7 ? "일주일 보내기" : week + "일 보내기";
  const every = list.map(done);
  const slots = list.map((s, i) => ({
    ...s,
    choices: [
      { command: done(s), finish: true },
      ...(i < list.length - 1
        ? [
            {
              command: "오늘 하루 마치기",
              finish: true,
              plan: every.slice(i + 1),
            },
          ]
        : []),
      ...(!i && week > 1
        ? [
            {
              command: skip,
              finish: true,
              plan: Array.from({ length: week }, () => every)
                .flat()
                .slice(1),
            },
          ]
        : []),
    ],
  }));
  const commands = [
    ...every,
    ...(list.length > 1 ? ["오늘 하루 마치기"] : []),
    ...(week > 1 ? [skip] : []),
  ];
  return {
    slots,
    rules: commands.map((command) => ({ command, intent: command })),
  };
}
export type Woven = { plot: Plot | null; notes: string[]; rest: string };
// Adds missing affection stats to the draft, everything else is returned.
export function weave(d: Full, parts: Part[]): Woven {
  const notes = new Set<string>();
  const rest: string[] = [];
  const lead = d.cast[0]?.name;
  if (!parts.length) return { plot: null, notes: [], rest: "" };
  const all = parts.map((p) => "[" + p.title + "]\n" + p.body).join("\n\n");
  if (!lead || !d.starts.length)
    return {
      plot: null,
      notes: ["캐릭터와 프롤로그가 있어야 스토리 설계가 움직여요."],
      rest: all,
    };
  const names = new Set<string>();
  const name = (title: string) => {
    const base = clip(title, 36) || "이름 없음";
    let out = base;
    for (let n = 2; names.has(out); n++) out = clip(base, 36) + " " + n;
    names.add(out);
    return out;
  };
  const prose = (p: Part, limit: number) => {
    const text = p.body
      .split("\n")
      .filter((l) => !isRule(l))
      .join("\n")
      .trim();
    if (Array.from(text).length > limit) {
      notes.add(
        "‘" + bare(p.title) + "’ 글이 길어서 뒷부분은 비공개 지침에 담았어요.",
      );
      rest.push(
        "[" + bare(p.title) + "]\n" + Array.from(text).slice(limit).join(""),
      );
    }
    return clip(text, limit) || clip(bare(p.title) || p.title, limit);
  };
  // Dates and conditions stand in the title or on a line of their own.
  const when = (p: Part) =>
    [p.title, ...p.body.split("\n").filter(isRule)].join("\n");
  const rulesOf = (p: Part) => {
    const inside = [...p.title.matchAll(/[(（[]([^)）\]]*)[)）\]]/g)].map(
      (m) => m[1],
    );
    const lines = p.body
      .split("\n")
      .filter((l) => isRule(l))
      .map((l) => l.replace(/^[^:：]*[:：]/, ""));
    return [...inside, ...lines].join(", ");
  };
  const { slots, rules } = table(parts.filter((p) => p.kind === "slot"));
  const chapters = parts.filter((p) => p.kind === "chapter").slice(0, 30);
  const endings = parts.filter((p) => p.kind === "ending");
  const dated = parts.flatMap((p) => days(when(p)).list);
  const total = Math.max(30 * Math.max(1, chapters.length), ...dated);
  const close = Math.max(0, ...endings.flatMap((p) => days(when(p)).list));
  const last = close || (dated.length ? Math.max(...dated) : total);
  let from = 1;
  const scenes = (
    chapters.length
      ? chapters
      : [
          {
            kind: "chapter" as const,
            title: "이야기",
            body: "지금까지의 흐름과 인물의 바람을 따라 이야기를 이어 간다.",
          },
        ]
  ).map((p, i) => {
    const start = i
      ? Math.max(
          from + 1,
          days(when(p)).list[0] ??
            1 + Math.round((i * last) / Math.max(1, chapters.length)),
        )
      : 1;
    from = start;
    return {
      id: name(bare(p.title) || p.title),
      goal: prose(p, 800),
      day: start,
    };
  });
  type Beat = {
    id: string;
    kind: "event" | "ending";
    title: string;
    cue: string;
    day: number;
    minute?: number;
    chance?: number;
    stats?: Condition[];
  };
  const beats: Beat[] = scenes.slice(1).map((s) => ({
    id: name(clip(s.id, 30) + " 시작"),
    kind: "event",
    title: s.id,
    cue: "새로운 국면으로 넘어간다: " + clip(s.id + ". " + s.goal, 360),
    day: s.day,
  }));
  const turns = beats.map((b) => b.id);
  let chapter = 0;
  for (const p of parts) {
    if (p.kind === "chapter")
      chapter = Math.min(scenes.length - 1, chapters.indexOf(p));
    if (p.kind !== "event") continue;
    const date = days(when(p));
    const stats = conditions(d, rulesOf(p), notes);
    const cue = prose(p, 400);
    const list = date.range ? date.list.slice(0, 1) : date.list;
    // A condition alone may come true at any time.
    const open = stats.length ? 1 : scenes[Math.max(0, chapter)].day;
    for (const day of list.length ? list : [open])
      beats.push({
        id: name(bare(p.title) + (list.length > 1 ? " " + day + "일" : "")),
        kind: "event",
        title: clip(bare(p.title), 40) || "사건",
        cue,
        day,
        minute: clock(when(p)) ?? undefined,
        ...(stats.length ? { stats } : {}),
        // Without a date or a condition it comes up now and then.
        ...(!list.length && !stats.length ? { chance: 15 } : {}),
      });
  }
  const finales = endings.map((p) => {
    const stats = conditions(d, rulesOf(p), notes);
    const date = days(when(p)).list;
    const wanted = undated(rulesOf(p));
    return {
      plain: !stats.length,
      // A condition nobody can check must not turn into an open door.
      lost: !stats.length && /\d/.test(wanted),
      beat: {
        id: name(bare(p.title)),
        kind: "ending" as const,
        title: clip(bare(p.title), 40) || "결말",
        cue: prose(p, 400),
        day: date.length ? Math.max(...date) : last,
        // After the last thing the day holds.
        minute: slots.length > 1 ? slots.at(-1)!.minute : 1439,
        ...(stats.length ? { stats } : {}),
      },
    };
  });
  for (const f of finales)
    if (f.lost) {
      notes.add("‘" + f.beat.title + "’ 결말은 조건을 읽지 못해 뺐어요.");
      rest.push("[결말: " + f.beat.title + "]\n" + f.beat.cue);
    }
  const usable = finales.filter((f) => !f.lost);
  const open = usable.filter((f) => f.plain);
  if (open.length > 1)
    notes.add(
      "조건이 없는 결말이 여러 개예요. 먼저 쓴 ‘" +
        open[0].beat.title +
        "’만 나와요.",
    );
  if (usable.length && !open.length)
    notes.add(
      "조건이 없는 기본 결말이 없어요. 하나 적어 두면 이야기가 꼭 끝나요.",
    );
  // The hardest ending is checked first, the plain one catches the rest.
  const weight = (b: Beat) =>
    (b.stats ?? []).reduce((n, c) => n + (c.op === "gte" ? c.value : 1), 0);
  beats.push(
    ...usable
      .filter((f) => !f.plain)
      .map((f) => f.beat)
      .sort((a, b) => weight(b) - weight(a)),
    ...open.slice(0, 1).map((f) => f.beat),
  );
  if (!usable.length)
    // Without an ending the story simply goes on.
    beats.push({
      id: name("끝나지 않는 이야기"),
      kind: "ending",
      title: "끝나지 않는 이야기",
      cue: "이야기를 마무리한다.",
      day: 100000,
    });
  const made = schema.safeParse({
    starts: d.starts.map(() => scenes[0].id),
    bible: clip(d.style, 1200) || "원고의 문체와 호흡을 그대로 따른다.",
    scenes: scenes.map((s, i) => ({
      id: s.id,
      chapter: s.id,
      goal: s.goal,
      speaker: lead,
      next:
        i < scenes.length - 1
          ? [{ to: scenes[i + 1].id, requiresBeat: turns[i] }]
          : [],
    })),
    world: {
      places: [everywhere],
      start: everywhere,
      minute: slots[0].minute,
      actors: d.cast
        .filter((c) => c.name)
        .map((c) => ({ id: c.name, place: everywhere })),
      rules,
      beats: beats.slice(0, 120),
      timetable: { slots },
      calendar: { epoch: day1 },
    },
  });
  if (!made.success)
    return {
      plot: null,
      notes: [...notes, "스토리 설계를 만들지 못해 글만 담았어요."],
      rest: all,
    };
  return { plot: made.data, notes: [...notes], rest: rest.join("\n\n") };
}

const swap = (v: unknown, from: string, to: string): unknown =>
  typeof v === "string"
    ? v === from
      ? to
      : v
    : Array.isArray(v)
      ? v.map((x) => swap(x, from, to))
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v).map(([k, x]) => [k, swap(x, from, to)]),
          )
        : v;
const names = [
  "controller",
  "who",
  "name",
  "actor",
  "owner",
  "from",
  "to",
  "id",
  "stat",
];
// Entries that speak of a removed character or stat go with it.
const without = (v: unknown, gone: (s: string) => boolean): unknown =>
  Array.isArray(v)
    ? v
        .filter(
          (x) =>
            !(
              (typeof x === "string" && gone(x)) ||
              (x &&
                typeof x === "object" &&
                (names.some(
                  (k) =>
                    typeof (x as Record<string, unknown>)[k] === "string" &&
                    gone((x as Record<string, string>)[k]),
                ) ||
                  // A check that can no longer be made would always pass.
                  (x as { stats?: Condition[] }).stats?.some((c) =>
                    gone(c.stat),
                  )))
            ),
        )
        .map((x) => without(x, gone))
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.entries(v).map(([k, x]) => [k, without(x, gone)]),
        )
      : v;
export type Base = Pick<Full, "plot" | "cast" | "starts">;
// Carries an edit of the cast or the openings into the story plan.
export function follow(base: Base, d: Full): Plot | undefined {
  if (!base.plot) return d.plot;
  let p: unknown = base.plot;
  const text = JSON.stringify(base.plot);
  const pairs = base.cast.flatMap((c) => {
    const now = d.cast.find((x) => x.id === c.id);
    return now && now.name !== c.name
      ? [{ from: c.name, to: now.name.trim() }]
      : [];
  });
  // Half-typed and clashing names wait until they are good.
  const fine = pairs.filter(
    ({ from, to }) =>
      from &&
      to &&
      (!text.includes(JSON.stringify(to)) ||
        pairs.some((x) => x.from === to)) &&
      d.cast.filter((c) => c.name.trim() === to).length === 1,
  );
  // Through a mark, so that two people may trade names.
  fine.forEach(({ from }, i) => (p = swap(p, from, "\u0001" + i)));
  fine.forEach(({ to }, i) => (p = swap(p, "\u0001" + i, to)));
  const lost = base.cast.filter((c) => !d.cast.some((x) => x.id === c.id));
  if (lost.length) {
    const ids = new Set(lost.map((c) => c.id));
    const people = new Set(lost.map((c) => c.name));
    const lead = d.cast[0]?.name;
    if (lead)
      p = {
        ...(p as Plot),
        scenes: (p as Plot).scenes.map((s) =>
          people.has(s.speaker) ? { ...s, speaker: lead } : s,
        ),
      };
    p = without(p, (s) => people.has(s) || ids.has(s.split(":")[1]));
  }
  const starts = d.starts.map((s) => {
    const i = base.starts.findIndex((x) => x.id === s.id);
    return base.plot!.starts[i] ?? base.plot!.starts[0];
  });
  const linked = structuredClone(p as Plot);
  if (linked.world) keepErrands(null, linked.world);
  for (const r of linked.world?.rules ?? [])
    if (r.openingChoice !== undefined) {
      const text = d.starts[0]?.choices?.[r.openingChoice]?.trim();
      r.alias = text && text !== r.command ? text : undefined;
    }
  const next = schema.safeParse({
    ...linked,
    starts: starts.length ? starts : base.plot.starts.slice(0, 1),
  });
  return next.success ? next.data : base.plot;
}
