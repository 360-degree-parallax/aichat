import { playtest } from "../playtest.mjs";
import { z } from "zod";
import { readFileSync } from "node:fs";
const { draft, problems } = await import("../../src/lib/studio.ts");
const { direct } = await import("../../src/lib/plot.ts");
export const spec = readFileSync(new URL("spec.txt", import.meta.url), "utf8");
const line = (n) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .regex(/^[^\0\r\n]+$/);
const name = line(20).regex(/^[^|\[\]]+$/);
const blueprint = z.strictObject({
  title: line(40),
  place: line(40),
  world: line(300),
  opening: line(250),
  cast: z
    .array(
      z.strictObject({
        name,
        voice: line(100),
        goal: line(120),
        bond: line(40),
        trust: z.int().min(-100).max(100),
      }),
    )
    .min(2)
    .max(4),
  stat: line(40),
  train: name,
  investigate: name,
  clue: line(90),
  reveal: line(200),
  day: z.int().min(1).max(5),
  enemy: name.nullable(),
  endings: z
    .array(
      z.strictObject({
        choice: name,
        result: line(200),
        level: z.int().min(0).max(10),
        victory: z.boolean(),
      }),
    )
    .min(2)
    .max(4),
});
export function faults(b) {
  const valid = blueprint.safeParse(b);
  if (!valid.success)
    return valid.error.issues.map(({ path, message, keys }) => ({
      path,
      message,
      keys,
    }));
  b = valid.data;
  const issues = [];
  const flag = (path, message) => issues.push({ path, message });
  const seen = new Set([
    "대화",
    "취침",
    "도전",
    "공격",
    "항복",
    "대기",
    "player",
    "world",
  ]);
  const unique = (v, path) => {
    const key = v.normalize("NFKC").toLowerCase();
    if (seen.has(key)) flag(path, "중복 또는 예약어");
    seen.add(key);
  };
  b.cast.forEach((c, i) => unique(c.name, ["cast", i, "name"]));
  unique(b.train, ["train"]);
  unique(b.investigate, ["investigate"]);
  if (b.enemy) unique(b.enemy, ["enemy"]);
  b.endings.forEach((e, i) => {
    unique(e.choice, ["endings", i, "choice"]);
    if (!i && e.level) flag(["endings", i, "level"], "첫 결말은 0");
    if (e.victory && (!i || !b.enemy))
      flag(["endings", i, "victory"], "승리 조건 불가");
  });
  if (b.enemy && !b.endings.some((e, i) => i && e.victory))
    flag(["endings", 1, "victory"], "전투 결말 필요");
  return issues;
}
export function compile(raw) {
  const errors = faults(raw);
  if (errors.length) throw Error(JSON.stringify(errors));
  const b = blueprint.parse(raw);
  const { cast, stat, train, investigate, enemy, endings, place } = b;
  const slot = (title, minute, commands) => ({
    title,
    minute,
    choices: commands.map((command) => ({ command, finish: true })),
  });
  const combat = enemy
    ? {
        player: { hp: 20, attack: 6, speed: 5 },
        encounters: [
          { id: "battle", enemies: [{ id: enemy, hp: 10, attack: 3 }] },
        ],
      }
    : undefined;
  const rules = [
    { command: train },
    { command: "대기" },
    { command: "취침", changes: [{ id: "조사 준비", add: 1 }] },
    {
      command: investigate,
      when: [
        { id: "조사 준비", equals: b.day },
        { id: "조사", equals: false },
      ],
    },
    ...(enemy
      ? [
          {
            command: "도전",
            challenge: { kind: "start", encounter: "battle" },
          },
          { command: "공격", challenge: { kind: "attack" } },
          { command: "항복", challenge: { kind: "surrender" } },
        ]
      : []),
    ...endings.map((e) => ({
      command: e.choice,
      when: [
        { id: "조사", equals: true },
        ...(e.victory ? [{ id: "승리", equals: true }] : []),
      ],
      requiresGrowth: { ability: { stat, min: e.level } },
    })),
  ];
  const beats = [
    {
      id: "find",
      kind: "event",
      title: "물증의 의미",
      action: investigate,
      day: b.day,
      cue: b.reveal,
      changes: [{ id: "조사", set: true }],
    },
    ...(enemy
      ? [
          {
            id: "win",
            kind: "event",
            title: "승리",
            cue: enemy + " 격파",
            verdict: { result: "victory" },
            changes: [{ id: "승리", set: true }],
          },
        ]
      : []),
    ...endings.map((e, i) => ({
      id: "end" + i,
      kind: "ending",
      title: e.choice,
      action: e.choice,
      cue: e.result,
      requires: e.victory ? ["find", "win"] : ["find"],
    })),
  ];
  const d = draft.parse({
    title: b.title,
    world: b.world,
    starts: [{ title: place, scene: b.opening }],
    cast: cast.map((c) => ({ name: c.name, description: c.voice })),
    plot: {
      starts: ["main"],
      bible: b.world,
      scenes: [
        {
          id: "main",
          chapter: "1",
          speaker: cast[0].name,
          goal: b.day + "일차부터 조사 가능. 단서와 행동의 결과를 보여준다.",
          voices: cast.map((c) => ({ name: c.name, style: c.voice })),
        },
      ],
      minds: {
        facts: cast.map((c, i) => ({ id: "goal" + i, text: c.goal })),
        rules: [
          {
            on: { enter: "main" },
            once: true,
            do: cast
              .map((c, i) => ({ op: "observe", who: c.name, fact: "goal" + i }))
              .concat(
                cast.map((c, i) => ({
                  op: "bond",
                  from: c.name,
                  to: cast[(i + 1) % cast.length].name,
                  status: c.bond,
                  trust: c.trust,
                })),
              ),
          },
        ],
      },
      quality: {
        threads: [
          {
            id: "trace",
            kind: "clue",
            cue: b.clue,
            open: { enter: "main" },
            close: { action: investigate },
            after: 0,
          },
        ],
      },
      world: {
        start: place,
        places: [place],
        actors: cast.map((c) => ({ id: c.name, place })),
        calendar: { epoch: "2028-01-01" },
        variables: [
          { id: "조사 준비", initial: 1, max: b.day, hidden: true },
          { id: "조사", initial: false },
          { id: "승리", initial: false },
        ],
        timetable: {
          slots: [
            slot("아침", 480, [train]),
            slot("오후", 780, [
              investigate,
              "대기",
              ...(enemy ? ["도전"] : []),
            ]),
            slot("밤", 1200, ["취침", ...endings.map((e) => e.choice)]),
          ],
        },
        growth: {
          stats: [{ id: stat }],
          activities: [
            {
              command: train,
              effect: {
                kind: "train",
                stat,
                gain: 2,
                chance: 100,
                critical: 0,
                fatigue: 0,
                stress: 0,
              },
            },
          ],
        },
        combat,
        rules,
        beats,
      },
    },
  });
  const invalid = problems(d);
  if (invalid.length) throw Error(invalid.join(","));
  return d;
}
// Deterministic witnesses complement, but do not replace, the exploratory runs.
function witness(plot, b, e, i) {
  const rows = [];
  const act = (question) => {
    const plan = direct(plot, 0, rows, question);
    if (plan.action?.status !== "applied") return false;
    rows.push({ question, relation: null });
    return plan;
  };
  for (let day = 1; day <= 8; day++) {
    if (!act(b.train)) break;
    if (day === b.day) {
      if (!act(b.investigate)) break;
    } else if (day === b.day + 1 && e.victory) {
      if (!act("도전") || !act("공격") || !act("공격")) break;
    } else if (!act("대기")) break;
    const end = act(e.choice);
    if (end?.finalTurn && end.firedBeats.includes("end" + i))
      return rows.map((r) => r.question);
    if (!act("취침")) break;
  }
  return null;
}
export function review(raw) {
  const issues = faults(raw);
  if (issues.length) return { issues };
  const b = blueprint.parse(raw);
  const work = compile(b);
  const report = playtest(work.plot, { turns: 100, runs: 3 });
  const witnesses = b.endings.map((e, i) => witness(work.plot, b, e, i));
  witnesses.forEach((w, i) => {
    if (
      !w &&
      report.beats.find((x) => x.id === "end" + i)?.status === "unreachable"
    )
      issues.push({ path: ["endings", i], message: "구조상 도달 불가" });
  });
  const warnings = witnesses.flatMap((w, i) =>
    !w ? [b.endings[i].choice] : [],
  );
  return { work, report, witnesses, issues, warnings };
}

export async function author(raw, replace, brief = "") {
  const data = structuredClone(raw),
    changes = [];
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error("설계 객체 필요");
  for (let round = 0; round < 4; round++) {
    const result = review(data);
    if (!result.issues.length) return { blueprint: data, changes, ...result };
    const targets = new Set();
    for (const { path, message, keys } of result.issues) {
      const key = JSON.stringify(path);
      if (targets.has(key)) continue;
      targets.add(key);
      if (!path.length && !keys) throw Error(message);
      const node = path.slice(0, -1).reduce((v, k) => v[k], data);
      if (keys) {
        const obj = path.reduce((v, k) => v[k], data);
        for (const k of keys) {
          delete obj[k];
          changes.push({ path: [...path, k], message });
        }
        continue;
      }
      const k = path.at(-1);
      if (["__proto__", "prototype", "constructor"].includes(k))
        throw Error("invalid key");
      const previous = node[k];
      let value;
      if (message === "첫 결말은 0") value = 0;
      else if (message === "승리 조건 불가") value = false;
      else if (message === "전투 결말 필요") value = true;
      else if (path[0] === "day" && Number.isInteger(previous))
        value = Math.min(5, Math.max(1, previous));
      else {
        if (!replace) throw Error(key + " " + message);
        value = await replace({
          brief,
          blueprint: structuredClone(data),
          path,
          message,
        });
      }
      node[k] = value;
      changes.push({ path, message, previous, value });
    }
  }
  const result = review(data);
  if (result.issues.length) throw Error(JSON.stringify(result.issues));
  return { blueprint: data, changes, ...result };
}
