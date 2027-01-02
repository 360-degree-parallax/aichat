import { editor, quality, validQuality, tension, threadLog } from "./quality";
import {
  voices,
  roster,
  validCast,
  validLove,
  romance,
  social,
  loveGate,
} from "./ensemble";
import { mindGate, minds, ledger, validMinds, guard } from "./minds";
import { director, type Proposal } from "./autonomy";
import { narrative } from "./narrative";
import { stand, type News } from "./errands";
import { world, validWorld, createWorld } from "./world";
import { sample } from "./references";
import { allowed, bonds as tally, type Tracked } from "./bonds";
import { castLimit, condition, type Effect, type Values } from "./stats";
import { z } from "zod";
import type { Relation } from "./character";
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((x) => !x.includes("\0"));
const key = line(40);
const keys = z.array(key).max(20).default([]);
export const tiers = z.enum(["light", "standard", "cinematic"]);
export type Tier = z.infer<typeof tiers>;
export const modes = {
  light: { base: 20, step: 1 },
  standard: { base: 35, step: 2 },
  cinematic: { base: 70, step: 4 },
};
const link = z.strictObject({
  to: key,
  stats: z.array(condition).max(5).optional(),
  requiresAction: key.optional(),
  requiresLove: loveGate,
  requiresMind: mindGate.optional(),
  requiresBeat: key.optional(),
  after: z.int().min(1).max(200).default(1),
  keywords: keys,
  affinity: z.int().min(0).max(100).default(0),
  trust: z.int().min(0).max(100).default(0),
  requires: keys,
});
const scene = z.strictObject({
  tension: tension.optional(),
  id: key,
  chapter: key,
  goal: line(800),
  speaker: key,
  voices,
  bonds: z
    .array(
      z.strictObject({
        who: key,
        status: line(60),
        affinity: z.int().min(0).max(100),
        trust: z.int().min(0).max(100),
      }),
    )
    .max(castLimit)
    .default([]),
  important: z.boolean().default(false),
  passage: line(3000).optional(),
  fallback: line(3000).optional(),
  ending: z.boolean().default(false),
  plant: keys,
  resolve: keys,
  next: z.array(link).max(10).default([]),
  memories: z
    .array(
      z.strictObject({
        who: key,
        fact: line(200),
        reveal: z.boolean().default(false),
      }),
    )
    .max(12)
    .default([]),
});
export const plot = z
  .strictObject({
    starts: z.array(key).min(1).max(10),
    world: world.optional(),
    minds: minds.optional(),
    quality: quality.optional(),
    romance,
    bible: line(1200),
    avoid: keys,
    samples: z.array(sample).max(200).default([]),
    scenes: z.array(scene).min(1).max(100),
  })
  .refine((p) => {
    const people = new Set(p.scenes.flatMap(roster));
    const ids = new Set(p.scenes.map((s) => s.id));
    const dynamic =
      p.world?.actors.some((a) => a.npcMode === "AI 자율") ||
      !!p.world?.npcGoals?.length ||
      p.world?.autonomy !== undefined ||
      p.world?.beats?.some((b) => b.kind === "ending");
    const reachable = new Set(p.starts);
    const finish = new Set(p.scenes.filter((s) => s.ending).map((s) => s.id));
    for (let i = 0; i < p.scenes.length; i++)
      for (const s of p.scenes) {
        if (reachable.has(s.id))
          for (const edge of s.next) reachable.add(edge.to);
        if (s.next.some((e) => finish.has(e.to))) finish.add(s.id);
      }
    return (
      validQuality(
        p.quality,
        people,
        ids,
        new Set(p.world?.rules.flatMap((r) => (r.command ? [r.command] : []))),
      ) &&
      validLove(
        p.romance,
        people,
        new Set(
          p.world?.rules
            .filter((r) => r.command && !r.challenge && !r.transaction)
            .map((r) => r.command),
        ),
      ) &&
      (!p.minds ||
        validMinds(
          p.minds,
          ids,
          new Set(p.world?.rules.map((r) => r.command)),
          new Set(p.world?.beats?.map((b) => b.id)),
          undefined,
          p.world?.calendar,
        )) &&
      (!p.world || validWorld(p.world, ids)) &&
      ids.size === p.scenes.length &&
      [...reachable].every((id) => ids.has(id)) &&
      p.scenes.every(
        (s) =>
          validCast(s) &&
          reachable.has(s.id) &&
          (dynamic || finish.has(s.id)) &&
          (s.ending ? s.next.length === 0 : dynamic || s.next.length > 0) &&
          s.next.every(
            (e) =>
              (!e.requiresLove ||
                (people.has(e.requiresLove.who) && !!p.romance)) &&
              ids.has(e.to) &&
              (!e.requiresMind ||
                (!!p.minds &&
                  (!e.requiresMind.knowledge ||
                    p.minds.facts.some(
                      (f) => f.id === e.requiresMind.knowledge.fact,
                    )))) &&
              (!e.requiresBeat ||
                p.world?.beats?.some(
                  (b) => b.id === e.requiresBeat && b.kind !== "ending",
                )) &&
              (!e.requiresAction ||
                p.world?.rules.some(
                  (r) =>
                    r.command === e.requiresAction &&
                    (!r.scene || r.scene === s.id),
                )),
          ),
      )
    );
  });
export type Plot = z.infer<typeof plot>;
type History = {
  npcDrafts?: import("./npcLife").Draft[];
  npcPicks?: number[];
  proposal?: Proposal | null;
  free_actions?: string[] | null;
  fate?: { ability: string; gain: number } | null;
  parent_count?: number | null;
  action_id?: number | null;
  question: string;
  answer?: string;
  stats?: Values | null;
  relation: (Pick<Relation, "affinity" | "trust"> & Partial<Relation>) | null;
};
export function direct(
  p: Plot,
  start: number,
  rows: History[],
  text: string,
  actionId?: number,
  seed = "preview",
  relation?: History["relation"],
  tracked?: Tracked,
  version: import("./stylePolicy").ProseVersion = 65,
  proposal?: Proposal,
  npcPicks?: number[],
  npcDrafts?: import("./npcLife").Draft[],
) {
  // A turn is decided by the values the reader could see before it.
  let values: Values = tracked?.initial ?? {};
  const felt = tally(tracked?.slots);
  const scenes = new Map(p.scenes.map((s) => [s.id, s]));
  let current = scenes.get(p.starts[start])!,
    turn = 0,
    ended = false;
  const clues = new Set<string>(),
    known = new Map<string, Set<string>>(),
    shared = new Set<string>();
  const bonds = new Map<string, (typeof current.bonds)[number]>();
  const socialMode =
    !!p.quality?.threads.some((t) => t.audience) ||
    !!p.romance ||
    p.scenes.some((s) => s.voices);
  const love = social(p.romance);
  const contacts = new Map<string, number>();
  const threads = p.quality ? threadLog(p.quality) : undefined;
  const audiences: string[][] = [];
  const flexible = !!p.world && !p.minds;
  let rotation = 0;
  function focus(text: string) {
    const base = scenes.get(current.id)!;
    current = base.voices
      ? { ...base, speaker: love.lead(base, text, rotation) }
      : base;
  }
  const state = p.world
    ? createWorld(p.world, onSchedule, seed, (cmd) =>
        love.allowed(cmd, roster(current), contacts),
      )
    : undefined;
  state?.name((id) => {
    const s = tracked?.slots.find((s) => s.id === id);
    return s && [s.who?.split(" ")[0], s.name].filter(Boolean).join(" ");
  });
  const dynamic = director(p.world?.autonomy ?? [], seed);
  const arc =
    state &&
    (p.world.beats ||
      p.world.free !== undefined ||
      p.world.rules.some((r) => r.pace))
      ? narrative(p.world.beats ?? [], state, seed)
      : undefined;
  const mind = p.minds
    ? ledger(p.minds)
    : socialMode
      ? ledger({ facts: [], rules: [] })
      : undefined;
  const speakers: string[] = [];
  const bySpeaker = new Map<string, History["relation"]>();
  const moodAudience = new Map<string, string[]>();
  function remember(rel: History["relation"]) {
    bySpeaker.set(current.speaker, rel);
    if (socialMode) moodAudience.set(current.speaker, roster(current));
  }
  const feel = (who: string, rel: History["relation"]) =>
    felt.has(who)
      ? felt.read(who, rel ?? { affinity: 0, trust: 0 }, values)
      : rel;
  // Money the work also tracks as a stat of the same name is one purse. The
  // stat holds it between turns, and the world adds what it paid or took.
  const coin = state?.purse
    ? tracked?.slots.find(
        (s) =>
          !s.who &&
          s.type === "number" &&
          s.name === p.world!.inventory!.currency,
      )?.id
    : undefined;
  let counted: Values | undefined, purse: number | undefined;
  function measure() {
    state?.score(values);
    const held = coin && values[coin];
    // Rows without stats, as in the studio's test talk, keep the purse as it is.
    if (typeof held === "number" && values !== counted) {
      state!.purse!.fund(held);
      counted = values;
      purse = state!.purse!.balance();
    }
    for (const who of felt.people)
      bySpeaker.set(who, feel(who, bySpeaker.get(who) ?? null));
  }
  // A present moves the stat where the work has one, and is counted once.
  const fondness = (who: string) =>
    state?.giftAffinity(who, !felt.heart(who)) ?? 0;
  const gains: Effect[] = [];
  let index = 0;
  function onSchedule(
    on: Parameters<NonNullable<ReturnType<typeof ledger>>["run"]>[0],
  ) {
    mind?.run(on, index);
  }
  function advanceMind(
    command: string | undefined,
    rel: History["relation"],
    failed = false,
  ) {
    if (command && !failed)
      love.apply(command, roster(current), bySpeaker, fondness);
    if (command && !failed) threads?.fire({ action: command }, index);
    if (command && !failed) mind?.run({ action: command }, index);
    if (state?.fighting()) return [];
    return arc?.step(
      current.id,
      command,
      rel,
      (id) => {
        gains.push(...(p.world!.beats!.find((b) => b.id === id)!.gains ?? []));
        mind?.run({ beat: id }, index);
      },
      mind
        ? (who) => bySpeaker.get(who)
        : felt.people.length
          ? (who) => (felt.has(who) ? bySpeaker.get(who) : rel)
          : undefined,
    );
  }
  type Action = ReturnType<ReturnType<typeof createWorld>["act"]>;
  const hold = (a: Action) =>
    (state?.fighting() || p.world?.timetable?.holdDialogue) && !a;
  function nextLink(
    result: Action,
    rel: History["relation"],
    question: string,
  ) {
    return current.next.find(
      (e) =>
        turn + 1 >= e.after &&
        allowed(e.stats, values) &&
        (!e.requiresLove || love.allows(e.requiresLove)) &&
        (!e.requiresMind || mind?.allows(e.requiresMind)) &&
        (!e.requiresBeat || arc?.has(e.requiresBeat)) &&
        (!e.requiresAction || result?.command === e.requiresAction) &&
        Math.max(0, (rel?.affinity ?? 0) + fondness(current.speaker)) >=
          e.affinity &&
        (rel?.trust ?? 0) >= e.trust &&
        e.requires.every((k) => clues.has(k)) &&
        (!e.keywords.length || e.keywords.some((k) => question.includes(k))),
    );
  }
  function resolveAction(a: Action, rel: History["relation"], silent = false) {
    const cues = advanceMind(a?.command, rel, a?.failed) ?? [];
    const completed: string[] = [];
    let minutes = a?.minutes ?? 0;
    for (const command of a?.plan ?? []) {
      if (
        state?.fighting() ||
        state?.interrupted(command) ||
        cues.length ||
        arc?.finished() ||
        current.ending ||
        // A scene that waits for an event holds until the event comes.
        current.next.some((e) => !e.requiresBeat || arc?.has(e.requiresBeat))
      )
        break;
      const result = state?.act(current.id, command);
      if (result?.status !== "applied") break;
      completed.push(command);
      minutes += result.minutes;
      cues.push(...(advanceMind(command, rel, result.failed) ?? []));
      if (result.failed || state?.fighting()) break;
    }
    if (
      !silent &&
      a?.command &&
      !a.failed &&
      !cues.length &&
      !current.next.length &&
      !current.ending &&
      !arc?.finished()
    ) {
      const incident = state?.incident(a.command);
      if (incident)
        cues.push(
          "돌발 소재 · " +
            incident +
            " · 현재 행동의 결과부터 반영하고 현장에 맞는 작은 사건 하나만 연출한다. 무시하거나 떠날 수 있다. 설정·보상·유저 반응을 확정하지 않는다.",
        );
    }
    return { cues, completed, minutes };
  }
  const enter = () => {
    rotation = 0;
    threads?.fire({ enter: current.id }, index);
    mind?.run({ enter: current.id }, index);
    if (!index) state?.init();
    state?.apply(current.id);
    for (const bond of current.bonds) bonds.set(bond.who, bond);
    for (const clue of current.plant) clues.add(clue);
    for (const clue of current.resolve) clues.delete(clue);
    for (const m of current.memories) {
      if (m.reveal) shared.add(m.fact);
      const facts = known.get(m.who) ?? new Set<string>();
      facts.add(m.fact);
      known.set(m.who, facts);
    }
  };
  measure();
  enter();
  let freeApplied = 0;
  function replay(row: History | undefined, count?: number | null) {
    if (!state || !row?.free_actions?.length) return;
    for (const command of row.free_actions.slice(0, count ?? undefined)) {
      const a = state.act(current.id, command);
      if (a?.status !== "applied") break;
      freeApplied++;
      resolveAction(a, row.relation, true);
      if (arc?.finished()) {
        ended = true;
        break;
      }
    }
  }
  // The turn in which the reader last went somewhere else.
  let stood = state?.where(),
    arrived: number | undefined;
  const moved = (at: number) => {
    if (state?.where() === stood) return;
    stood = state?.where();
    arrived = at;
  };
  const endings: ({ turn: number } & NonNullable<
    ReturnType<NonNullable<typeof state>["ending"]>
  >)[] = [];
  const papers: ({ turn: number } & News)[] = [];
  const lessons: ({ turn: number } & Pick<
    NonNullable<
      ReturnType<NonNullable<NonNullable<typeof state>["training"]>["learned"]>
    >,
    "stat" | "result" | "before" | "after" | "opened"
  >)[] = [];
  const file = (turn: number) =>
    papers.push(
      ...(state?.errands?.drain().news ?? []).map((n) => ({ turn, ...n })),
    );
  for (const [at, row] of rows.entries()) {
    moved(at - 1);
    file(at - 1);
    values = (at ? rows[at - 1].stats : undefined) ?? values;
    measure();
    replay(rows[at - 1], row.parent_count ?? 0);
    if (ended) break;
    focus(row.question);
    const rel = feel(current.speaker, row.relation);
    rotation++;
    if (socialMode) audiences.push(roster(current));
    index++;
    if (mind) {
      speakers.push(current.speaker);
      remember(rel);
    }
    const result = state?.act(current.id, row.question, row.action_id);
    if (row.fate) state?.learn(row.fate.ability, row.fate.gain);
    if (result?.status === "blocked") continue;
    const fought = state?.ending();
    if (fought) endings.push({ turn: at, ...fought });
    const taught = result && state?.training?.learned();
    if (taught) {
      const { stat, result, before, after, opened } = taught;
      lessons.push({ turn: at, stat, result, before, after, opened });
    }
    if (!result?.failed)
      contacts.set(current.speaker, (contacts.get(current.speaker) ?? 0) + 1);
    const resolved = hold(result) ? undefined : resolveAction(result, rel);
    const next = hold(result) ? undefined : nextLink(result, rel, row.question);
    if (state && p.world?.autonomy?.length)
      dynamic.advance(
        state.situation(!!result),
        at + 1,
        row.question,
        row.proposal,
        !!(
          result?.failed ||
          resolved?.cues.length ||
          current.ending ||
          arc?.finished() ||
          next
        ),
      );
    if (row.npcDrafts) state?.nextLife(at + 1, row.npcDrafts);
    if (row.npcPicks) state?.planNPC(row.npcPicks);
    if (hold(result)) continue;
    if (state?.paused() || state?.fighting()) continue;
    if (current.ending || arc?.finished()) {
      ended = true;
      break;
    }
    if (result?.failed) continue;
    turn++;
    if (next) {
      current = scenes.get(next.to)!;
      turn = 0;
      enter();
    }
  }
  moved(rows.length - 1);
  file(rows.length - 1);
  values = rows.at(-1)?.stats ?? values;
  measure();
  freeApplied = 0;
  if (!ended) replay(rows.at(-1));
  // Spent or earned since the last answer, and already shown.
  const settled = purse === undefined ? 0 : state!.purse!.balance() - purse;
  gains.length = 0;
  focus(text);
  const people = roster(current);
  const group = current.voices;
  const actions =
    state && !ended && text ? state.candidates(current.id, text) : [];
  // The judge must not see a secret unlocked by a speculative beat.
  const before =
    mind && text ? people.flatMap((n) => mind.project(n).hidden) : undefined;
  if (text && !ended) index++;
  const action =
    text && !ended ? state?.act(current.id, text, actionId) : undefined;
  if (relation !== undefined) relation = feel(current.speaker, relation);
  if (mind && text && !ended && relation !== undefined) remember(relation);
  if (relation === undefined)
    relation = feel(
      current.speaker,
      (mind ? bySpeaker.get(current.speaker) : rows.at(-1)?.relation) ?? null,
    );
  const resolution =
    text && !ended && action?.status !== "blocked" && !hold(action)
      ? resolveAction(action, relation)
      : undefined;
  const incident =
    state && p.world?.autonomy?.length && text && !ended
      ? dynamic.advance(
          state.situation(!!action),
          rows.length + 1,
          text,
          proposal,
          !!(
            action?.status === "blocked" ||
            action?.failed ||
            resolution?.cues.length ||
            current.ending ||
            arc?.finished() ||
            (!hold(action) && nextLink(action, relation, text))
          ),
        )
      : undefined;
  const npc =
    text && !ended && p.world?.npcGoals?.length
      ? state?.planNPC(npcPicks)
      : undefined;
  const life =
    text && !ended ? state?.nextLife(rows.length + 1, npcDrafts) : undefined;
  const filed = text ? state?.errands?.drain() : undefined;
  gains.push(...(filed?.gains ?? []));
  const taught =
    action?.status === "applied" ? state?.training?.learned() : undefined;
  if (taught) gains.push(...state!.training!.gains());
  const progress = arc?.view();
  const finalTurn =
    !(text && hold(action)) &&
    !state?.fighting() &&
    !state?.paused() &&
    action?.status !== "blocked" &&
    (current.ending || !!progress?.ending);
  const visible = state?.view(false, current.id);
  const contest = visible?.challenge;
  const growth = visible?.growth;
  const point = group ? undefined : mind?.project(current.speaker);
  const facts = new Set([
    ...shared,
    ...(mind ? [] : (known.get(current.speaker) ?? [])),
  ]);
  const hidden = mind
    ? [
        ...people.flatMap((n) => mind.project(n).hidden),
        ...(p.quality?.threads
          .filter(
            (t) => t.audience && !people.every((n) => t.audience!.includes(n)),
          )
          .map((t) => t.cue) ?? []),
        ...p.scenes
          .flatMap((s) => s.memories.map((m) => m.fact))
          .filter((x) => !shared.has(x)),
      ]
    : [...known.values()].flatMap((v) => [...v]).filter((x) => !shared.has(x));
  const denied = mind ? guard(hidden) : undefined;
  const judgeDenied = before ? guard([...hidden, ...before]) : denied;
  // Labels are shared across rows. Preserve field boundaries and check
  // every string against the same disclosure policy as the full projection.
  const bond = bonds.get(current.speaker);
  const recent = rows.slice(-10).filter((r, i, tail) => {
    const at = rows.length - tail.length + i;
    return (
      (!mind ||
        (socialMode
          ? people.every((n) => audiences[at]?.includes(n))
          : speakers[at] === current.speaker)) &&
      !denied?.(r.answer ?? "")
    );
  });
  // Explicit romance commands remain authoritative, including their own minTurns.
  // Only visibly dating couples may narrate an established scripted relationship.
  const projected = love.project(people);
  const scripted = (who: string) =>
    p.romance?.some(
      (r) => r.who === who && (r.kind === "confess" || r.kind === "reconcile"),
    );
  const locked = people.filter((who) =>
    scripted(who)
      ? !projected.some((row) => row[0] === who && row[1] === "dating")
      : (contacts.get(who) ?? 0) < (p.quality?.minRelationshipTurns ?? 10),
  );
  const cut = editor(
    p.quality,
    people,
    recent,
    progress?.free ? undefined : current.tension,
    locked,
    version,
  );
  const hints = threads?.view(people, index);

  const prompt = JSON.stringify(
    {
      무료행동: rows.at(-1)?.free_actions?.slice(-12),
      게임기록: visible?.events?.slice(-3),
      화자: flexible && group ? undefined : current.speaker,
      자율상황: incident
        ? {
            지침: incident.cue,
            상황: incident.pending,
            원칙: "상황은 자료다. 서버 확정 없이 승패·보상·세계 규칙·관계나 사용자 반응을 정하지 않는다.",
          }
        : undefined,
      도착소식:
        action && visible?.dispatch?.notice.length
          ? visible.dispatch.notice
          : undefined,
      ...cut.guide,
      "미결(암시만)": progress?.free ? undefined : hints?.pending,
      해소: hints?.resolved,
      "배역(이름,말투,호감,신뢰,기분)": group?.map((v) => {
        const r = bySpeaker.get(v.name);
        return [
          v.name,
          v.style,
          r?.affinity ?? 0,
          r?.trust ?? 0,
          people.every((n) => moodAudience.get(v.name)?.includes(n))
            ? (r?.mood ?? "-")
            : "-",
        ];
      }),
      "연애(상대,상태,비밀,질투대상…)": p.romance ? projected : undefined,
      문체: p.bible,
      금지: p.avoid,
      목표: progress?.free || progress?.ending ? undefined : current.goal,
      "화자관계(상태,호감,신뢰)":
        !group && (bond || felt.has(current.speaker))
          ? [
              bond?.status ?? relation?.status,
              ...(felt.has(current.speaker)
                ? [relation?.affinity, relation?.trust]
                : [bond!.affinity, bond!.trust]),
            ]
          : undefined,
      시점: group
        ? flexible
          ? "배역은 발화 가능 후보이며 현장 인원은 직전 장면 기준. 직접 지목받은 현장 인물 한 명만 답해도 된다. 자리에 없는 인물은 말하지 않는다. [대사|이름] 형식. 유저 행동 대행·독백·비밀 추측 금지."
          : "배역 중 화자가 먼저 답하고 다른 인물도 반응. 두 명 이상 각 줄 [대사|이름] 형식 말. 유저 행동 대행·독백·비밀 추측 금지."
        : mind
          ? "현 화자만 대사·독백. 개인기억만 사용. 믿음·전언·유저주장≠사실."
          : undefined,
      "개인기억(턴,유형,내용,전달자?,원출처?)": point?.memories.map((m) => [
        m.turn,
        m.kind === "observed" ? "목격" : m.kind === "belief" ? "믿음" : "전언",
        m.content,
        ...(m.source
          ? [m.source, ...(m.origin !== m.source ? [m.origin] : [])]
          : []),
      ]),
      비공개연기: point?.hints,
      "화자→상대(이름,호감,신뢰,상태?)": point?.relations.map((b) => [
        b.to,
        b.affinity,
        b.trust,
        ...(b.status ? [b.status] : []),
      ]),
      "행동후확정(일차,시각,장소)·임의변경✕": visible
        ? [
            visible.day,
            Math.floor(visible.minute / 60) +
              ":" +
              String(visible.minute % 60).padStart(2, "0"),
            visible.place,
          ]
        : undefined,
      "시간표(현재,잔여,한도,다음,시작분)·대화정지": visible?.timetable && [
        visible.timetable.title,
        visible.timetable.left ?? "-",
        visible.timetable.points ?? "-",
        visible.timetable.next ?? "다음날",
        visible.timetable.nextMinute,
      ],
      "선택(행동,비용,종료)": contest?.active
        ? undefined
        : visible?.timetable?.choices.map((a) => [a.command, a.cost, a.finish]),
      동료: contest?.party,
      전투: contest?.active,
      적설정: state?.foe(),
      "조작 대상·참전 방식·현장 유무": contest?.controller
        ? [contest.controller, contest.formation, contest.available]
        : undefined,
      "전투 성장(이름,레벨,누적EXP)": contest?.fighters?.map((f) => [
        f.id,
        f.level,
        f.xp,
      ]),
      전투성장결과: contest?.gains?.length ? contest.gains : undefined,
      "전투선택(명,MP)": contest?.moves
        ?.filter((x) => !("off" in x && x.off))
        .map((x) => [x.command, x.mana]),
      라운드: contest?.round,
      "참가(명,적,HP,MP,독,기절)": contest?.units?.map((x) => [
        x.id,
        x.enemy,
        x.hp,
        x.mp,
        x.poison,
        x.stun,
        ...(x.states?.length ? [x.states.map((s) => s.id).join()] : []),
      ]),
      "행동자→대상→피해(→약점)": contest?.log,
      확정판정: contest?.result,
      보상: contest?.reward,
      "성장(레벨,경험,피로,스트레스,부상,질병)": growth && [
        growth.level,
        growth.xp,
        growth.fatigue,
        growth.stress,
        growth.injured,
        growth.sick,
      ],
      "능력(명,수치,숙련)": growth?.stats.map((s) => [
        s.id,
        s.value,
        s.mastery,
      ]),
      기술: growth?.skills,
      직업: growth?.jobs,
      승급: growth?.promotions,
      "최근육성(일,행동,결과,상승,순위)": growth?.last && [
        growth.last.day,
        growth.last.command,
        growth.last.result,
        growth.last.gain ?? 0,
        growth.last.rank ?? "-",
      ],
      소지금: visible?.inventory && [
        visible.inventory.currency,
        visible.inventory.balance,
      ],
      "소지품(명,수,착용)": visible?.inventory?.items.map((i) => [
        i.item,
        i.count,
        i.equipped,
      ]),
      "소지품설명(명,종류,설명)": p.world?.inventory?.items
        .filter(
          (i) =>
            i.about && visible?.inventory?.items.some((x) => x.item === i.id),
        )
        .slice(0, 12)
        .map((i) => [i.id, i.kind, i.about]),
      "상점일부(판매자,품명,구매가,판매가,재고유무)": visible?.inventory?.offers
        .slice(0, 8)
        .map((x) => [x.actor, x.item, x.buy, x.sell, x.available]),
      선물호감보정: fondness(current.speaker) || undefined,
      달력: visible?.calendar && [
        visible.calendar.date,
        "월화수목금토일"[visible.calendar.weekday - 1],
        visible.calendar.season,
        visible.calendar.period,
        ...visible.calendar.anniversaries,
      ],
      "약속(일차,분,장소,제목,상태,상대)": group
        ? undefined
        : visible?.calendar?.appointments
            .filter(
              (a) =>
                a.actor === current.speaker ||
                visible!.actors.some((x) => x.id === a.actor),
            )
            .sort(
              (a, b) =>
                Math.abs(
                  (a.day - visible!.day) * 1440 + a.minute - visible!.minute,
                ) -
                Math.abs(
                  (b.day - visible!.day) * 1440 + b.minute - visible!.minute,
                ),
            )
            .slice(0, 3)
            .map((a) => [a.day, a.minute, a.place, a.title, a.status, a.actor]),
      현장: visible?.actors.map((a) =>
        a.activity ? [a.id, a.activity] : a.id,
      ),
      "확정값(소유자,항목,값)": visible?.variables.map((v) => [
        v.owner,
        v.id,
        v.value,
      ]),
      자유진행: progress?.free
        ? "유저 선택만 반영. 사건·제삼자 개입, 시간·장면·결말 강제✕"
        : undefined,
      자연진행:
        !incident &&
        p.world?.incidents &&
        !resolution?.cues.length &&
        !contest?.active &&
        !contest?.result &&
        !progress?.ending &&
        !visible?.dispatch?.notice.length
          ? "행동 결과에 먼저 응답하고 현장 인물의 목적과 반응으로 이어간다. 새 사건·규칙·과거·보상·유저 행동을 만들지 않는다."
          : undefined,
      연출: resolution?.cues,
      예약실행: resolution?.completed,
      진행중: mind
        ? undefined
        : progress?.quests
            .filter((q) => q.status === "active")
            .slice(-6)
            .map((q) => q.title),
      "맡은의뢰(제목,지금 할 일,기한 일차)": state?.errands?.told(),
      "능력으로 할 수 있게 된 일": state?.training?.opened(),
      훈련결과: taught && {
        스승: taught.actor,
        훈련: taught.command,
        결과: { success: "성공", critical: "크게 성공", failure: "실패" }[
          taught.result
        ],
        능력: [taught.stat, taught.before, taught.after],
        새로할수있는일: taught.opened,
        "끝에 스승이 한 말": taught.said,
      },
      의뢰결과: filed?.news.map((n) => [
        n.id,
        {
          step: "단계 완료",
          complete: "완료",
          fail: "기한 지남",
          drop: "포기",
        }[n.status],
        ...(n.step ? [n.step] : []),
        ...(n.gold ? ["받은 돈 " + n.gold] : []),
        ...(n.item ? ["받은 물건 " + n.item] : []),
      ]),
      "루트(인물,제목)": mind
        ? undefined
        : progress?.routes.slice(-5).map((r) => [r.actor, r.title]),
      최근사건: mind ? undefined : progress?.events.slice(-4),
      행동:
        action?.status === "blocked"
          ? "실행 불가. 성공·효과·숨은 이유 창작✕"
          : action?.failed
            ? "판정 실패. 성공 묘사✕"
            : action?.intent
              ? {
                  실행: action.intent,
                  경과분: resolution?.minutes,
                  기대효과: action.gain,
                  받는이반응: action.present && reaction(action.present),
                }
              : actions.length
                ? "미승인. 대화만, 성공 묘사✕"
                : undefined,
      미회수복선: mind ? undefined : [...clues].slice(-10),
      회수: current.resolve,
      화자기억: [...facts].slice(-12),
      결말: progress?.ending ?? finalTurn,
    },
    (_, v) =>
      Array.isArray(v) && !v.length
        ? undefined
        : typeof v === "string" && denied?.(v)
          ? "[비공개]"
          : v,
  );
  return {
    qualityCheck: cut.violation,
    paceLocked: locked.includes(current.speaker),
    scriptedLove: !!scripted(current.speaker),
    threadAudit: threads?.audit(),
    ensemble: group,
    participants: group?.map((v) => ({
      name: v.name,
      affinity: bySpeaker.get(v.name)?.affinity ?? 0,
      trust: bySpeaker.get(v.name)?.trust ?? 0,
    })),
    romance: p.romance ? love.view() : undefined,
    loveAudit: p.romance ? love.audit() : undefined,
    scope: mind
      ? {
          flexible: flexible && !!group,
          speakers,
          speaker: current.speaker,
          denied,
          people: socialMode ? people : undefined,
          audiences,
        }
      : undefined,
    judgeScope: mind
      ? {
          speakers,
          speaker: current.speaker,
          denied: judgeDenied,
          people: socialMode ? people : undefined,
          audiences,
          personal: true,
        }
      : undefined,
    audit: mind?.audit(),
    npcPicks: npc?.accepted,
    npcDrafts: life?.accepted,
    eventRequest:
      life || npc?.choices.length || incident?.request
        ? {
            ...incident?.request,
            npcLife: life?.request,
            npcOptions: npc?.choices.length ? npc.choices : undefined,
          }
        : undefined,
    proposal: incident?.accepted,
    receipt: dynamic.receipt(rows.length + (text ? 1 : 0)),
    offer: dynamic.pending(),
    freeApplied,
    story: progress,
    firedBeats: p.world?.beats?.filter((b) => arc?.has(b.id)).map((b) => b.id),
    finalTurn,
    gains,
    coin:
      coin &&
      purse !== undefined &&
      (settled || state!.purse!.balance() !== purse)
        ? {
            stat: coin,
            delta: state!.purse!.balance() - purse,
            ...(settled ? { settled } : {}),
          }
        : undefined,
    // How far a present moved the stat of whoever got it.
    heart:
      action?.present && felt.heart(action.present.actor)
        ? {
            stat: felt.heart(action.present.actor)!,
            delta: action.present.affinity,
          }
        : undefined,
    actions,
    action,
    world: visible,
    arrived,
    endings,
    papers,
    lessons,
    ties: p.world?.ties?.map((t) => stand(t, bySpeaker.get(t.actor))),
    privateWorld: state?.view(true, current.id),
    current,
    turn,
    ended,
    prompt,
    keys: [
      visible?.place,
      current.chapter,
      current.id,
      current.speaker,
      current.goal,
      ...current.resolve,
      ...current.plant,
    ]
      .filter(Boolean)
      .join(" "),
    hidden,
  };
}
const reaction = (p: { again: boolean; affinity: number }) =>
  p.again
    ? "이미 받은 적 있는 물건"
    : p.affinity >= 5
      ? "아주 좋아하는 물건"
      : p.affinity > 0
        ? "마음에 드는 물건"
        : p.affinity < 0
          ? "싫어하는 물건"
          : "특별한 취향은 아닌 물건";
export function routeModel(
  tier: Tier,
  important: boolean,
  guest: boolean,
  flash: boolean,
) {
  if (guest || tier === "light") return "claude-haiku-5-5";
  if (tier === "cinematic" || important) return "claude-sonnet-5-5";
  return flash ? "gemini-3.8-flash" : "claude-haiku-5-5";
}
export function acceptable(
  raw: string,
  previous: string | undefined,
  blocked: string[],
) {
  const body = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("[선택]"));
  return (
    body.length > 0 &&
    body.join("\n") !== previous?.trim() &&
    !blocked.some((x) => raw.includes(x)) &&
    !body.some((l, i) => l.length > 5 && l === body[i - 1])
  );
}
