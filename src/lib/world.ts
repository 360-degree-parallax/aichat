import {
  combat,
  challenge,
  verdict,
  validCombat,
  referee,
  roundAction,
} from "./combat";
import { growth, growthGate, validGrowth, develop } from "./growth";
import { timetable, validTable, dayPlanner } from "./timetable";
import {
  inventory,
  needs,
  transaction,
  validateStock,
  possessions,
  outcome,
  worn,
} from "./inventory";
import { calendar, schedule, validCalendar } from "./calendar";
import { allowed } from "./bonds";
import { condition, effect, type Values } from "./stats";
import { modules, indicators, validModules, automate } from "./modules";
import { dispatch, dispatcher } from "./dispatch";
import { npcLife, npcMode } from "./npcLife";
import { autonomy, features } from "./autonomy";
import { kit } from "./kit";
import { gist } from "./tactics";
import { roll } from "./narrative";
import { board, errands, ties, validErrands } from "./errands";
import { z } from "zod";

const name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((x) => !x.includes("\0"));
const number = z.int().min(-1_000_000).max(1_000_000);
const value = z.union([number, z.boolean(), name]);
const variable = z.strictObject({
  id: name,
  owner: name.default("player"),
  initial: value,
  min: number.optional(),
  max: number.optional(),
  hidden: z.boolean().default(false),
});
const move = z.strictObject({ who: name, to: name });
const change = z.union([
  z.strictObject({ id: name, set: value }),
  z.strictObject({ id: name, add: number }),
]);
const rule = z.strictObject({
  freeAction: z.boolean().optional(),
  openingChoice: z.int().min(0).max(2).optional(),
  alias: z.string().trim().min(1).max(200).optional(),
  fromDay: z.int().min(1).optional(),
  toDay: z.int().min(1).optional(),
  once: z.boolean().optional(),
  daily: z.boolean().optional(),
  minimum: z
    .array(z.strictObject({ id: name, value: number }))
    .max(8)
    .optional(),
  // Affection and other stats of the work, by id.
  stats: z.array(condition).max(5).optional(),
  challenge,
  requiresGrowth: growthGate,
  needs,
  transaction,
  scene: name.optional(),
  command: name.optional(),
  pace: z.enum(["free", "story"]).optional(),
  intent: name.optional(),
  present: z.array(name).max(8).optional(),
  at: name.optional(),
  when: z
    .array(z.strictObject({ id: name, equals: value }))
    .max(8)
    .default([]),
  minutes: z.int().min(0).max(10080).default(0),
  moves: z.array(move).max(16).default([]),
  changes: z.array(change).max(16).default([]),
});
const beat = z.strictObject({
  stats: z.array(condition).max(5).optional(),
  // What the event itself does to those stats, once.
  gains: z.array(effect).max(5).optional(),
  verdict,
  requiresGrowth: growthGate,
  slot: name.optional(),
  needs,
  id: name,
  kind: z.enum(["event", "quest", "complete", "fail", "route", "ending"]),
  title: name,
  cue: z
    .string()
    .trim()
    .min(1)
    .max(400)
    .refine((x) => !x.includes("\0")),
  scene: name.optional(),
  at: name.optional(),
  action: name.optional(),
  actor: name.optional(),
  quest: name.optional(),
  group: name.optional(),
  requires: z.array(name).max(12).default([]),
  day: z.int().min(1).max(100000).default(1),
  minute: z.int().min(0).max(1439).default(0),
  affinity: z.int().min(0).max(100).default(0),
  trust: z.int().min(0).max(100).default(0),
  chance: z.int().min(1).max(100).default(100),
  when: rule.shape.when,
  changes: rule.shape.changes,
});
export const world = z.strictObject({
  autonomy: autonomy.optional(),
  npcTurnMinutes: z.int().min(0).max(1440).optional(),
  npcGoals: z
    .array(
      z.strictObject({
        actor: name,
        goal: name,
        activity: name,
        place: name,
        minute: z.int().min(0).max(1439).default(540),
        priority: z.int().min(0).max(100).default(0),
        workDays: z.int().min(1).max(365).default(1),
        repeatDays: z.int().min(0).max(365).default(0),
        afterFeature: z.enum(features).optional(),
        waitDays: z.int().min(0).max(365).default(0),
        when: rule.shape.when,
        changes: rule.shape.changes,
      }),
    )
    .max(128)
    .optional(),
  incidents: z
    .strictObject({
      chance: z.int().min(0).max(100).default(20),
      cooldownDays: z.int().min(0).max(365).default(2),
      pool: z
        .array(
          z.strictObject({
            id: name,
            at: name.optional(),
            actor: name.optional(),
            action: name.optional(),
            fromDay: z.int().positive().default(1),
            toDay: z.int().positive().optional(),
            when: rule.shape.when,
          }),
        )
        .min(1)
        .max(64),
    })
    .optional(),
  modules: modules.optional(),
  indicators: indicators.optional(),
  dispatch: dispatch.optional(),
  combat: combat.optional(),
  growth: growth.optional(),
  timetable: timetable.optional(),
  inventory: inventory.optional(),
  calendar: calendar.optional(),
  day: z.int().min(1).max(100000).default(1),
  minute: z.int().min(0).max(1439).default(480),
  free: z.boolean().optional(),
  beats: z.array(beat).max(120).optional(),
  errands: errands.optional(),
  ties: ties.optional(),
  places: z.array(name).min(1).max(100),
  start: name,
  actors: z
    .array(
      z.strictObject({
        id: name,
        place: name,
        npcMode: npcMode.optional(),
        hidden: z.boolean().default(false),
      }),
    )
    .max(64)
    .default([]),
  variables: z.array(variable).max(128).default([]),
  rules: z.array(rule).max(200).default([]),
});
type World = z.infer<typeof world>;
type Variable = World["variables"][number];
type Value = z.infer<typeof value>;
function valid(v: Variable, x: Value) {
  return (
    typeof v.initial === typeof x &&
    (typeof x === "number"
      ? x >= (v.min ?? -1000000) && x <= (v.max ?? 1000000)
      : v.min === undefined && v.max === undefined)
  );
}
export function validWorld(w: World, scenes: Set<string>) {
  if (!validCombat(w)) return false;
  const places = new Set(w.places);
  const actors = new Set(w.actors.map((a) => a.id));
  const vars = new Map(w.variables.map((v) => [v.id, v]));
  const policies = w.autonomy ?? [];
  const goals = w.npcGoals ?? [];
  if (
    new Set(goals.map((g) => JSON.stringify([g.actor, g.goal]))).size !==
      goals.length ||
    goals.some(
      (g) =>
        !actors.has(g.actor) ||
        !places.has(g.place) ||
        (g.afterFeature &&
          !policies.some(
            (p) => p.feature === g.afterFeature && p.mode !== "작가 지정",
          )) ||
        g.when.some(
          (c) => !vars.has(c.id) || !valid(vars.get(c.id)!, c.equals),
        ) ||
        new Set(g.changes.map((c) => c.id)).size !== g.changes.length ||
        g.changes.some(
          (c) =>
            !vars.has(c.id) ||
            ("add" in c
              ? typeof vars.get(c.id)!.initial !== "number"
              : !valid(vars.get(c.id)!, c.set)),
        ),
    )
  )
    return false;
  if (
    new Set(policies.map((x) => x.feature)).size !== policies.length ||
    policies.some(
      (x) =>
        (x.feature === "전투" && x.mode !== "작가 지정" && !w.combat) ||
        (!!x.affinityDelta && !x.actor) ||
        (x.rewardItem &&
          !w.inventory?.items.some(
            (i) => i.id === x.rewardItem && (!i.unique || x.rewardCount === 1),
          )) ||
        (x.followFeature &&
          !policies.some(
            (y) => y.feature === x.followFeature && y.mode === "AI 자율",
          )) ||
        (x.followTitle &&
          (!x.followFeature ||
            x.followFeature === "전투" ||
            policies.some(
              (y) => y.feature === x.followFeature && y.condition,
            ))) ||
        (x.at && !places.has(x.at)) ||
        (x.actor && !w.actors.some((a) => a.id === x.actor && !a.hidden)) ||
        x.fromDay > (x.toDay ?? Infinity) ||
        x.when.some(
          (g) => !vars.has(g.id) || !valid(vars.get(g.id)!, g.equals),
        ),
    )
  )
    return false;

  if (
    w.timetable &&
    (!w.calendar ||
      w.free ||
      w.rules.some(
        (r) =>
          r.pace ||
          (!r.command &&
            (r.minutes || r.moves.some((m) => m.who === "player"))),
      ) ||
      !validTable(
        w.timetable,
        w.minute,
        places,
        new Set(w.rules.flatMap((r) => (r.command ? [r.command] : []))),
        (id, x) => vars.has(id) && valid(vars.get(id)!, x),
      ))
  )
    return false;
  if (
    !validModules(
      w.modules ?? [],
      w.indicators ?? [],
      vars,
      places,
      new Set(w.rules.flatMap((r) => (r.command ? [r.command] : []))),
    )
  )
    return false;
  if (
    w.rules.some(
      (r) =>
        r.freeAction &&
        (!r.command ||
          r.challenge ||
          r.openingChoice !== undefined ||
          w.rules.some((x) => x.command === r.command && !x.freeAction)),
    )
  )
    return false;
  const pool = w.incidents?.pool ?? [];
  if (
    new Set(pool.map((x) => x.id)).size !== pool.length ||
    pool.some(
      (x) =>
        (x.at && !places.has(x.at)) ||
        (x.actor && !w.actors.some((a) => a.id === x.actor && !a.hidden)) ||
        (x.action && !w.rules.some((r) => r.command === x.action)) ||
        x.fromDay > (x.toDay ?? Infinity) ||
        x.when.some(
          (g) => !vars.has(g.id) || !valid(vars.get(g.id)!, g.equals),
        ),
    )
  )
    return false;
  const book = w.dispatch;
  const numeric = (id: string) => {
    const v = vars.get(id);
    return (
      v &&
      !v.hidden &&
      typeof v.initial === "number" &&
      ["player", "world"].includes(v.owner)
    );
  };
  const links = w.rules.flatMap((r) =>
    r.openingChoice === undefined ? [] : [r.openingChoice],
  );
  if (
    new Set(links).size !== links.length ||
    w.rules.some((r) => r.openingChoice !== undefined && !r.command)
  )
    return false;
  if (
    book?.freeReplies &&
    w.rules.some((r) =>
      [r.alias, r.command].some(
        (s) =>
          s &&
          /^(수락|거절|나중에|약속 취소|다음 날로 변경|연락 허용|사적 연락 중지) · /.test(
            s,
          ),
      ),
    )
  )
    return false;
  const aliases = w.rules.flatMap((r) => (r.alias ? [r.alias] : []));
  if (
    new Set(aliases).size !== aliases.length ||
    w.rules.some(
      (r) =>
        (r.alias &&
          (!r.command || w.rules.some((x) => x.command === r.alias))) ||
        r.minimum?.some((g) => !numeric(g.id)) ||
        (r.fromDay ?? 1) > (r.toDay ?? Infinity),
    )
  )
    return false;
  if (
    book?.startMinute !== undefined &&
    (!w.timetable ||
      book.startMinute < w.minute ||
      book.startMinute >=
        ((w.timetable.overrides?.find(
          (o) => (o.from ?? 1) <= w.day && (o.to ?? Infinity) >= w.day,
        )?.slots ?? w.timetable.slots)[1]?.minute ?? 1440))
  )
    return false;
  if (
    book &&
    (!w.timetable ||
      (book.reviewEvery && !book.score) ||
      (book.score &&
        (!numeric(book.score) ||
          !valid(vars.get(book.score)!, 0) ||
          book.score === book.funds)) ||
      (book.funds && !numeric(book.funds)) ||
      (book.visitFrom ?? 480) >= (book.visitUntil ?? 1260) ||
      book.pass < book.partial ||
      new Set(book.contacts.map((c) => c.id)).size !== book.contacts.length ||
      book.contacts.some(
        (c) =>
          !w.actors.some((a) => a.id === c.actor && !a.hidden) ||
          c.day > (c.until ?? book.days) ||
          (c.at && !places.has(c.at)) ||
          (c.trigger && !w.rules.some((r) => r.command === c.trigger)) ||
          c.minimumFlags.some(
            (id) => typeof vars.get(id)?.initial !== "boolean",
          ) ||
          c.minimum.some((g) => !numeric(g.id)) ||
          c.rewards.some((g) => !numeric(g.id)) ||
          (c.meeting &&
            (!places.has(c.meeting.place) ||
              (c.meeting.trust && !numeric(c.meeting.trust)))),
      ))
  )
    return false;
  if (
    !validErrands(w.errands ?? [], w.ties ?? [], {
      places: w.places,
      actors: w.actors.filter((a) => !a.hidden).map((a) => a.id),
      commands: new Set(w.rules.flatMap((r) => (r.command ? [r.command] : []))),
      foes: w.combat?.foes?.map((f) => f.id) ?? [],
      items: new Map(w.inventory?.items.map((i) => [i.id, i])),
    })
  )
    return false;
  const beats = w.beats ?? [];
  if (
    (w.growth && !w.calendar) ||
    w.rules.some((r) => r.requiresGrowth?.outcome || r.requiresGrowth?.top) ||
    !validGrowth(
      w.growth,
      new Set(w.actors.filter((a) => !a.hidden).map((a) => a.id)),
      new Set(w.rules.flatMap((r) => (r.command ? [r.command] : []))),
      [...w.rules, ...beats].map((r) => r.requiresGrowth),
    )
  )
    return false;
  if (
    !validateStock(
      w.inventory,
      new Set(w.actors.filter((a) => !a.hidden).map((a) => a.id)),
      [...w.rules, ...beats],
    )
  )
    return false;
  const seen = new Map<string, (typeof beats)[number]>();
  for (const b of beats) {
    if (
      (b.slot &&
        (!w.timetable ||
          ![
            w.timetable.slots,
            ...w.timetable.overrides.map((o) => o.slots),
          ].some((list) => list.some((x) => x.title === b.slot)))) ||
      seen.has(b.id) ||
      b.requires.some(
        (id) => !seen.has(id) || seen.get(id).kind === "ending",
      ) ||
      !!b.quest !== (b.kind === "complete" || b.kind === "fail") ||
      (b.quest && seen.get(b.quest)?.kind !== "quest") ||
      (b.kind === "route" && !b.actor) ||
      (b.actor && !w.actors.some((a) => a.id === b.actor && !a.hidden)) ||
      (b.scene && !scenes.has(b.scene)) ||
      (b.at && !places.has(b.at)) ||
      (b.action &&
        !w.rules.some(
          (r) =>
            r.command === b.action &&
            (!b.scene || !r.scene || r.scene === b.scene),
        )) ||
      b.when.some(
        (c) => !vars.has(c.id) || !valid(vars.get(c.id)!, c.equals),
      ) ||
      new Set(b.changes.map((c) => c.id)).size !== b.changes.length ||
      b.changes.some(
        (c) =>
          !vars.has(c.id) ||
          ("add" in c
            ? typeof vars.get(c.id)!.initial !== "number"
            : !valid(vars.get(c.id)!, c.set)),
      )
    )
      return false;
    seen.set(b.id, b);
  }
  const mobile = (id: string) => id === "player" || actors.has(id);
  return (
    (!w.calendar ||
      validCalendar(
        w.calendar,
        actors,
        places,
        new Set(w.actors.filter((a) => !a.hidden).map((a) => a.id)),
        (id, x) => vars.has(id) && valid(vars.get(id)!, x),
        (w.day - 1) * 1440 + w.minute,
      )) &&
    places.size === w.places.length &&
    places.has(w.start) &&
    actors.size === w.actors.length &&
    !actors.has("player") &&
    !actors.has("world") &&
    w.actors.every((a) => places.has(a.place)) &&
    vars.size === w.variables.length &&
    w.variables.every(
      (v) => (v.owner === "world" || mobile(v.owner)) && valid(v, v.initial),
    ) &&
    [...scenes].every(
      (scene) =>
        w.rules.filter((r) => r.intent && (!r.scene || r.scene === scene))
          .length <= 32,
    ) &&
    w.rules.every(
      (r) =>
        (r.command !== undefined || r.scene !== undefined) &&
        (!(r.intent || r.pace || r.transaction) || !!r.command) &&
        (!r.present || r.present.every((id) => actors.has(id))) &&
        (!r.scene || scenes.has(r.scene)) &&
        (!r.at || places.has(r.at)) &&
        r.when.every(
          (c) => vars.has(c.id) && valid(vars.get(c.id)!, c.equals),
        ) &&
        new Set(r.moves.map((m) => m.who)).size === r.moves.length &&
        r.moves.every((m) => mobile(m.who) && places.has(m.to)) &&
        new Set(r.changes.map((c) => c.id)).size === r.changes.length &&
        r.changes.every(
          (c) =>
            vars.has(c.id) &&
            ("add" in c
              ? typeof vars.get(c.id)!.initial === "number"
              : valid(vars.get(c.id)!, c.set)),
        ),
    )
  );
}

// One fresh projection per selected branch. Never mutate the frozen work.
export function createWorld(
  w: World,
  emit: Parameters<typeof schedule>[4] = () => {},
  seed = "preview",
  canAct: (cmd: string) => boolean = () => true,
) {
  if (
    w.combat?.foes?.length ||
    w.autonomy?.some((x) => x.feature === "전투" && x.mode !== "작가 지정")
  ) {
    const rules = [...w.rules];
    for (const [kind, label, intent] of [
      ["attack", "공격", "적을 공격하기"],
      ["guard", "방어", "공격을 막거나 피하기"],
      ["flee", "도주", "싸움에서 도망치기"],
      ["surrender", "항복", "싸움을 포기하고 항복하기"],
    ]) {
      if (
        rules.some(
          (r) =>
            r.challenge?.kind === kind &&
            !r.scene &&
            !r.at &&
            !r.when.length &&
            (!r.challenge ||
              r.challenge.kind !== "attack" ||
              (!r.challenge.target && !r.challenge.mana)) &&
            !r.stats &&
            !r.present &&
            !r.once &&
            !r.daily &&
            !r.minimum &&
            !r.fromDay &&
            !r.toDay &&
            !r.needs &&
            !r.requiresGrowth,
        )
      )
        continue;
      let command = label,
        n = 0;
      while (rules.some((r) => r.command === command || r.alias === command))
        command = label + " " + ++n;
      rules.push(rule.parse({ command, intent, challenge: { kind } }));
    }
    w = { ...w, rules };
  }
  // Commands that come with the items: use, wear, buy, sell and give.
  const own = kit(
    w.inventory,
    !!w.combat,
    w.actors.filter((a) => !a.hidden).map((a) => a.id),
  ).filter(
    (x) =>
      !w.rules.some((r) =>
        [r.command, r.alias].some((s) => s && [x.command, x.alias].includes(s)),
      ),
  );
  const extras = new Set(own.map((x) => x.command));
  // Skills of the one the reader moves. Last, for the same reason.
  if (w.combat?.tactics)
    for (const s of w.combat.skills ?? [])
      if (
        !s.foes &&
        (!s.users.length || s.users.includes(w.combat.controller ?? "player"))
      )
        own.push({
          command: s.id,
          intent: s.id + " 쓰기",
          challenge: { kind: "skill", skill: s.id },
        });
  if (own.length)
    w = {
      ...w,
      rules: [
        ...w.rules,
        ...own.map((x) => ({
          ...x,
          when: [],
          moves: [],
          changes: [],
          minutes: 0,
        })),
      ],
    };
  let free = w.free ?? false;
  let scores: Values = {};
  let label: (stat: string) => string | undefined = () => undefined;
  let clock = (w.day - 1) * 1440 + (w.dispatch?.startMinute ?? w.minute);
  const locations = new Map(w.actors.map((a) => [a.id, a.place]));
  locations.set("player", w.start);
  const training = w.growth
    ? develop(w.growth, seed, w.day, w.calendar!.epoch)
    : undefined;
  const stock =
    w.inventory ??
    (w.combat?.foes?.some((f) => f.gold) ||
    w.errands?.some((e) => e.gold) ||
    w.autonomy?.some(
      (p) => p.mode !== "작가 지정" && (p.cash || p.affinityDelta),
    )
      ? {
          currency: "골드",
          items: [],
          stock: [],
          wallets: [],
          prices: [],
          tastes: [],
        }
      : undefined);
  const bag = stock ? possessions(stock, locations) : undefined;
  const judge =
    w.combat || w.rules.some((r) => r.challenge)
      ? referee(w.combat, seed, locations, bag, training)
      : undefined;
  const jobs = w.errands?.length
    ? board(w.errands, stock?.currency ?? "골드")
    : undefined;
  const today = () => Math.floor(clock / 1440) + 1;
  const meets = (c?: Parameters<typeof allowed>[0]) => allowed(c, scores);
  // What a turn did for the jobs in hand.
  function work(action?: string) {
    if (!jobs || free) return;
    const here = locations.get("player")!;
    jobs.tick({
      day: today(),
      at: here,
      here: (who) => locations.get(who) === here,
      has: (item, count) => (bag?.amount("player", item) ?? 0) >= count,
      take: (item, count) => {
        for (let i = 0; i < count; i++) bag!.spend(item);
      },
      pay: (gold, item, count) =>
        bag?.settle(gold, item, count, undefined, 0) ?? { paid: 0, gained: 0 },
      action,
      beat: judge?.beat(),
    });
  }
  const defs = new Map(w.variables.map((v) => [v.id, v]));
  const values = new Map(w.variables.map((v) => [v.id, v.initial]));
  const auto = automate(w.modules ?? [], values, update);
  const mail = w.dispatch
    ? dispatcher(w.dispatch, locations, values, update)
    : undefined;
  const used = new Map<World["rules"][number], number>();
  const aliases = new Map(
    w.rules.filter((r) => r.alias).map((r) => [r.alias, r.command!]),
  );
  const scheduleDay = w.timetable
    ? dayPlanner(w.timetable, w.calendar!.epoch, w.day, values)
    : undefined;
  const completed = new Map<string, number>();
  const activities = new Map<string, string>();
  const life = npcLife(
    w.actors.filter((a) => a.npcMode === "AI 자율").map((a) => a.id),
    w.places,
    locations,
  );
  const goals = (w.npcGoals ?? [])
    .map((g, index) => ({ g, id: index + 1, progress: 0, next: w.day }))
    .filter(({ g }) => !life.ids.has(g.actor))
    .sort((a, b) => b.g.priority - a.g.priority);
  const background = !!(goals.length || life.ids.size);
  const hours = life.ids.size
    ? Array.from({ length: 24 }, (_, i) => 60 * i)
    : [];
  const minutes = [
    ...new Set([...hours, ...goals.map(({ g }) => g.minute)]),
  ].sort((a, b) => a - b);
  const worked = new Map<string, number>();
  const plans = new Map<string, number>();
  function candidatesForNPC() {
    if (!goals.length || judge?.active() || free) return [];
    const choices = new Map<string, typeof goals>();
    for (const task of goals) {
      const { g, next } = task;
      const day = Math.floor(clock / 1440) + 1;
      const due =
        day + Number(g.minute <= clock % 1440 || worked.get(g.actor) === day);
      const start = g.afterFeature ? completed.get(g.afterFeature) : w.day;
      if (
        plans.has(g.actor) ||
        start === undefined ||
        due < next ||
        due < start + g.waitDays ||
        !g.when.every((c) => values.get(c.id) === c.equals)
      )
        continue;
      const key = JSON.stringify([g.actor, g.minute]);
      const list = choices.get(key) ?? [];
      if (!list.length || list[0].g.priority === g.priority) list.push(task);
      choices.set(key, list);
    }
    return [...choices.values()]
      .filter((list) => list.length > 1)
      .flatMap((list) =>
        list.map(({ id, g }) => ({
          id,
          actor: g.actor,
          goal: g.goal,
          place: g.place,
          activity: g.activity,
          minute: g.minute,
        })),
      )
      .slice(0, 12);
  }
  function planNPC(input: unknown) {
    const choices = candidatesForNPC(),
      accepted: number[] = [];
    if (Array.isArray(input))
      for (const id of input.slice(0, 6)) {
        const choice = choices.find((c) => c.id === id);
        if (choice && !plans.has(choice.actor)) {
          plans.set(choice.actor, id);
          accepted.push(id);
        }
      }
    return { choices, accepted: accepted.length ? accepted : undefined };
  }
  // Evaluate all actors against the same pre-tick state, then commit in priority order.
  function tick(time: number, reserved: Set<string>) {
    if (judge?.active()) return;
    const day = Math.floor(time / 1440) + 1;
    if (life.ids.size && time % 60 === 0)
      life.tick(day, reserved, worked, agenda?.activities ?? activities);
    const picked = goals
      .filter((t) => t.g.minute === time % 1440)
      .sort(
        (a, b) =>
          b.g.priority - a.g.priority ||
          Number(plans.get(b.g.actor) === b.id) -
            Number(plans.get(a.g.actor) === a.id),
      )
      .filter(({ g, next }) => {
        if (
          g.minute !== time % 1440 ||
          day < next ||
          reserved.has(g.actor) ||
          worked.get(g.actor) === day
        )
          return false;
        const start = g.afterFeature ? completed.get(g.afterFeature) : w.day;
        if (
          start === undefined ||
          day < start + g.waitDays ||
          !g.when.every((c) => values.get(c.id) === c.equals)
        )
          return false;
        worked.set(g.actor, day);
        return true;
      });
    for (const task of picked) {
      const { g } = task;
      plans.delete(g.actor);
      locations.set(g.actor, g.place);
      (agenda?.activities ?? activities).set(g.actor, g.activity);
      if (++task.progress >= g.workDays) {
        update(g.changes);
        task.progress = 0;
        task.next = g.repeatDays ? day + g.repeatDays : Infinity;
      }
    }
  }
  let cursor = clock - 1;
  const agenda = w.calendar
    ? schedule(
        w.calendar,
        clock,
        locations,
        values,
        emit,
        background ? { minutes, tick } : undefined,
      )
    : undefined;
  const backgroundMinutes = minutes;
  function advance(minutes: number, arrive = () => {}) {
    if (agenda) agenda.advance(clock + minutes, arrive);
    else {
      if (background) {
        for (
          let day = Math.floor((cursor + 1) / 1440);
          day <= Math.floor((clock + minutes) / 1440);
          day++
        )
          for (const m of backgroundMinutes) {
            const t = day * 1440 + m;
            if (t > cursor && t <= clock + minutes) tick(t, new Set());
          }
        cursor = clock + minutes;
      }
      arrive();
    }
    clock += minutes;
    training?.advance(Math.floor(clock / 1440) + 1);
  }
  const groups = new Map<string | undefined, World["rules"]>();
  for (const r of w.rules) {
    const rules = groups.get(r.command) ?? [];
    rules.push(r);
    groups.set(r.command, rules);
  }
  function eligible(r: World["rules"][number], scene: string) {
    return (
      (!r.once || !used.has(r)) &&
      (!r.daily || used.get(r) !== Math.floor(clock / 1440) + 1) &&
      (r.fromDay ?? 1) <= Math.floor(clock / 1440) + 1 &&
      (r.toDay ?? Infinity) >= Math.floor(clock / 1440) + 1 &&
      !r.minimum?.some((g) => Number(values.get(g.id)) < g.value) &&
      allowed(r.stats, scores) &&
      (!r.requiresGrowth || training?.allows(r.requiresGrowth)) &&
      (!r.needs || bag?.has(r.needs)) &&
      (!r.scene || scene === r.scene) &&
      (!r.present ||
        r.present.every(
          (id) => locations.get(id) === locations.get("player"),
        )) &&
      ((!r.intent && !mail) ||
        r.changes.every(
          (c) =>
            !("add" in c) ||
            c.add >= 0 ||
            (values.get(c.id) as number) + c.add >=
              (defs.get(c.id)!.min ?? -1000000),
        )) &&
      (!r.at || r.at === locations.get("player")) &&
      r.when.every((c) => values.get(c.id) === c.equals)
    );
  }
  // Whether an eligible rule can be carried out now. Changes nothing, so the
  // timetable can ask before the reader does.
  function ready(r: World["rules"][number]) {
    if (r.command && !canAct(r.command)) return;
    if (r.command && judge && !judge.ready(r.challenge, r.command)) return;
    // Opening the bag does not use up a part of the day.
    const round = roundAction(r.challenge) || extras.has(r.command!);
    const step =
      !round && scheduleDay && r.command
        ? scheduleDay.prepare(
            r.command,
            clock,
            r.minutes,
            r.moves.find((m) => m.who === "player")?.to,
            !!mail,
          )
        : undefined;
    if (!round && scheduleDay && r.command && !step) return;
    if (r.command && training && !training.can(r.command)) return;
    if (r.transaction && !bag?.can(r.transaction)) return;
    return { step };
  }
  function timetableNow(scene: string) {
    const now = scheduleDay!.view(clock);
    return {
      ...now,
      choices: now.choices
        .filter(
          (c) =>
            !mail ||
            groups
              .get(c.command)
              ?.some(
                (r) =>
                  (r.fromDay ?? 1) <= Math.floor(clock / 1440) + 1 &&
                  (r.toDay ?? Infinity) >= Math.floor(clock / 1440) + 1 &&
                  (!r.once || !used.has(r)),
              ),
        )
        .map((c) => {
          const r = groups.get(c.command)?.find((r) => eligible(r, scene));
          const able = r && ready(r);
          if (!able) return { ...c, blocked: true as const };
          if (!mail || !able.step) return c;
          const end = clock + able.step.minutes;
          return {
            ...c,
            end,
            expense: r?.changes.find(
              (g) => g.id === w.dispatch!.funds && "add" in g && g.add < 0,
            ),
            conflict: mail.conflict(
              end,
              r?.moves.find((m) => m.who === "player")?.to,
            ),
          };
        }),
    };
  }
  // The teachers. In a story that runs by the day they wait for their hour.
  const taught = new Set(w.growth?.lessons?.flatMap((l) => l.commands));
  const schoolHours = [
    ...new Set(
      [
        ...(w.timetable?.slots ?? []),
        ...(w.timetable?.overrides ?? []).flatMap((o) => o.slots),
      ]
        .filter((s) => s.choices.some((c) => taught.has(c.command)))
        .map((s) => s.title),
    ),
  ];
  function school(scene: string) {
    const now = scheduleDay && timetableNow(scene).choices;
    return training!
      .school(
        (command) =>
          !judge?.active() &&
          (now
            ? now.some((c) => c.command === command && !("blocked" in c))
            : !!groups
                .get(command)
                ?.some((r) => eligible(r, scene) && ready(r))),
      )
      ?.map((t) => ({
        ...t,
        // The notebook may already have a page of them.
        picture: t.picture ?? w.ties?.find((x) => x.actor === t.actor)?.assetId,
      }));
  }
  const describe = (id: string) => {
    const s = judge!.art(id)!;
    const off = judge!.off(id);
    return {
      mana: s.mana,
      scope: s.scope,
      note: gist(s),
      ...(off ? { off } : {}),
    };
  };
  // "공격 → 늑대 B" is the move and the one it is meant for.
  const bare = (text: string) => {
    const said = text.trim();
    const cut = judge?.tactical() && judge.active() && said.lastIndexOf(" → ");
    const move = cut && cut > 0 ? said.slice(0, cut) : said;
    return groups.has(move) ? move : said;
  };
  function moves(scene: string) {
    if (!judge?.active()) return undefined;
    return w.rules.flatMap((r) =>
      r.command &&
      roundAction(r.challenge) &&
      eligible(r, scene) &&
      (judge.ready(r.challenge, r.command) ||
        // Known, but out of reach just now. Shown dark with the reason.
        (r.challenge?.kind === "skill" && judge.off(r.challenge.skill)))
        ? [
            {
              command: r.command,
              kind: r.challenge!.kind,
              mana: r.challenge?.kind === "attack" ? r.challenge.mana : 0,
              ...(r.challenge?.kind === "skill"
                ? describe(r.challenge.skill)
                : {}),
              ...(r.challenge?.kind === "use"
                ? {
                    note: outcome(bag!.spec(r.challenge.item)!),
                    left: bag!.amount("player", r.challenge.item),
                    ...(judge.tactical()
                      ? {
                          scope:
                            bag!.spec(r.challenge.item)!.kind === "공격 도구"
                              ? ("one" as const)
                              : ("ally" as const),
                        }
                      : {}),
                  }
                : {}),
            },
          ]
        : [],
    );
  }
  // What can be done with the things at hand, for the bag and the shop.
  function deals(scene: string) {
    const here = locations.get("player");
    const met = new Set(
      w.actors
        .filter((a) => !a.hidden && locations.get(a.id) === here)
        .map((a) => a.id),
    );
    return own.flatMap((x) => {
      const { command, alias, freeAction } = x;
      const grown = x.challenge?.kind === "grow" && x.challenge.item;
      const t = grown ? { op: "grow" as const, item: grown } : x.transaction;
      if (!t || ("actor" in t && !met.has(t.actor))) return [];
      if (t.op !== "buy" && !bag!.amount("player", t.item)) return [];
      if ("owner" in t && bag!.worn("player", t.item) === (t.op === "equip"))
        return [];
      const r = groups.get(command)!.find((r) => eligible(r, scene));
      return [
        {
          command: alias ?? command,
          op: t.op,
          item: t.item,
          ...("actor" in t ? { actor: t.actor } : {}),
          ...(freeAction ? { free: true as const } : {}),
          able: !!r && !!ready(r),
        },
      ];
    });
  }
  // What the reader may know of a thing they hold or see for sale, and which
  // of the people they know have had it. Tastes show only after a present.
  function goods(ids: string[]) {
    return [...new Set(ids)].flatMap((id) => {
      const i = bag!.spec(id)!;
      if (!i.kind) return [];
      const plus = worn.some((k) => k === i.kind) || i.kind === "성장약";
      return [
        {
          id,
          kind: i.kind,
          about: i.about,
          note: [
            plus && i.attack && "공격 +" + i.attack,
            plus && i.defense && "방어 +" + i.defense,
            plus && i.speed && "속도 +" + i.speed,
            outcome(i),
          ]
            .filter(Boolean)
            .join(" · "),
          given: w.actors.flatMap((a) => {
            const affinity = a.hidden ? undefined : bag!.received(a.id, id);
            return affinity === undefined ? [] : [{ actor: a.id, affinity }];
          }),
        },
      ];
    });
  }
  function candidates(scene: string, text: string) {
    if (groups.has(bare(text)) || aliases.has(text.trim())) return [];
    return w.rules
      .flatMap((r, i) =>
        r.intent &&
        ((!mail && !extras.has(r.command!)) ||
          (eligible(r, scene) && !!ready(r))) &&
        (!r.scene || r.scene === scene) &&
        roundAction(r.challenge) === !!judge?.active()
          ? [{ id: i + 1, intent: r.intent }]
          : [],
      )
      .slice(0, 32);
  }
  function act(scene: string, text: string, id?: number) {
    judge?.begin();
    training?.begin();
    const command = aliases.get(text.trim()) ?? bare(text);
    if (groups.has(command)) return apply(scene, command, undefined, text);
    if (jobs && !judge?.active() && jobs.act(command, today(), meets))
      return {
        status: "applied" as const,
        command,
        intent: command,
        minutes: 0,
        failed: false,
        plan: undefined,
        gain: undefined,
        present: undefined,
      };
    if (
      mail &&
      /^(수락|거절|나중에|약속 취소|다음 날로 변경|연락 허용|사적 연락 중지) · /.test(
        command,
      )
    ) {
      if (judge?.active() || !mail.respond(command, clock))
        return { status: "blocked" as const };
      return {
        status: "applied" as const,
        command,
        intent: command,
        minutes: 0,
        failed: false,
        plan: undefined,
        gain: undefined,
        present: undefined,
      };
    }
    if (
      !id &&
      (agenda || background) &&
      !free &&
      !scheduleDay &&
      !judge?.active()
    )
      advance(w.calendar?.turnMinutes ?? w.npcTurnMinutes ?? 10);
    const selected =
      Number.isInteger(id) && id && id >= 1 && id <= w.rules.length
        ? w.rules[id - 1]
        : undefined;
    if (!selected?.intent || (selected.scene && selected.scene !== scene))
      return void work();
    return apply(scene, selected.command, selected, text);
  }
  function apply(
    scene: string,
    command?: string,
    selected?: World["rules"][number],
    said?: string,
  ) {
    const rules = groups.get(command?.trim());
    if (!rules) return;
    const r = rules.find(
      (r) => (!selected || r === selected) && eligible(r, scene),
    );
    if (!r)
      return (command && (scheduleDay || training?.has(command))) ||
        rules.some((x) => x.requiresGrowth || x.challenge || x.stats) ||
        selected ||
        rules.some((x) => x.intent || x.transaction || x.needs)
        ? { status: "blocked" as const }
        : undefined;
    const able = ready(r);
    if (!able) return { status: "blocked" as const };
    const { step } = able;
    const before = clock,
      origin = locations.get("player")!;
    used.set(r, Math.floor(clock / 1440) + 1);
    const given = r.transaction?.op === "gift" ? r.transaction : undefined;
    const again = given && bag!.received(given.actor, given.item) !== undefined;
    if (r.transaction) bag!.apply(r.transaction);
    if (r.challenge) judge!.run(r.challenge, r.command!, said);
    const failed = !!r.challenge && judge?.failed();
    if (r.command && !failed) training?.apply(r.command);
    if (r.pace) free = r.pace === "free";
    const minutes = step?.minutes ?? (agenda && free ? 0 : r.minutes);
    const travel = () => {
      if (failed) return;
      for (const m of r.moves) {
        locations.set(m.who, m.to);
        agenda?.activities.delete(m.who);
        activities.delete(m.who);
      }
    };
    const first = !!step && !!w.timetable!.arriveFirst;
    if (first) travel();
    const earlier: string[] = [];
    if (mail && agenda && !judge?.active())
      for (const time of mail.checkpoints(clock, clock + minutes)) {
        agenda.advance(time, () => {});
        mail.tick(time, undefined, true);
        earlier.push(...mail.notice());
      }
    advance(minutes, () => {
      if (!first) travel();
      if (!failed) update(r.changes);
    });
    step?.commit();
    if (r.command && !failed)
      auto.run(before, clock, r.command, origin, locations.get("player")!);

    // Nobody jumps out while the bag is open.
    if (
      r.command &&
      !failed &&
      !r.challenge &&
      !extras.has(r.command) &&
      !mail?.stop()
    )
      judge?.ambush(r.command, today(), jobs?.sought());
    // The notebook and the bag take no turn of their own.
    if (r.command && !r.freeAction) work(failed ? undefined : r.command);
    if (r.command && !judge?.active() && mail) {
      mail.tick(clock, failed ? undefined : r.command);
      mail.append(earlier);
    }
    return {
      plan: r.challenge ? undefined : step?.plan,
      gain: failed ? undefined : step?.gain,
      present: given && {
        actor: given.actor,
        again: !!again,
        affinity: again ? 0 : bag!.received(given.actor, given.item)!,
      },
      failed,
      status: "applied" as const,
      command: r.command,
      intent:
        r.intent ??
        (r.challenge ||
        r.transaction ||
        step ||
        (r.command && training?.has(r.command))
          ? r.command
          : undefined),
      minutes,
    };
  }
  function update(changes: World["rules"][number]["changes"]) {
    for (const c of changes) {
      const v = defs.get(c.id)!;
      values.set(
        c.id,
        !("add" in c)
          ? c.set
          : Math.max(
              v.min ?? -1000000,
              Math.min(v.max ?? 1000000, (values.get(c.id) as number) + c.add),
            ),
      );
    }
  }
  function matches(b: NonNullable<World["beats"]>[number]) {
    return (
      allowed(b.stats, scores) &&
      (!b.verdict ? !judge?.failed() : judge?.matches(b.verdict)) &&
      (!b.requiresGrowth || training?.allows(b.requiresGrowth)) &&
      (!b.slot || scheduleDay?.title() === b.slot) &&
      (!b.needs || bag?.has(b.needs)) &&
      clock >= (b.day - 1) * 1440 + b.minute &&
      (!b.at || locations.get("player") === b.at) &&
      b.when.every((c) => values.get(c.id) === c.equals)
    );
  }
  const encountered: string[] = [];
  let lastDay = -Infinity,
    draw = 0;
  function incident(command: string) {
    const config = w.incidents;
    if (
      !config ||
      free ||
      judge?.active() ||
      judge?.view().result ||
      auto.notices().length ||
      mail?.stop()
    )
      return;
    const day = Math.floor(clock / 1440) + 1,
      place = locations.get("player");
    if (day - lastDay <= config.cooldownDays) return;
    const eligible = config.pool.filter(
      (x) =>
        !encountered.includes(x.id) &&
        day >= x.fromDay &&
        day <= (x.toDay ?? Infinity) &&
        (!x.at || x.at === place) &&
        (!x.actor || locations.get(x.actor) === place) &&
        (!x.action || command === x.action) &&
        x.when.every((g) => values.get(g.id) === g.equals),
    );
    if (!eligible.length || roll(seed, "incident", ++draw) >= config.chance)
      return;
    const chosen =
      eligible[Math.floor((roll(seed, "pick", draw) * eligible.length) / 100)];
    lastDay = day;
    encountered.push(chosen.id);
    return chosen.id;
  }
  function satchel(privateView: boolean, scene: string) {
    const seen = bag!.view(privateView);
    if (privateView || !own.length || judge?.active())
      return { ...seen, deals: undefined, goods: undefined };
    return {
      ...seen,
      deals: deals(scene),
      goods: goods([
        ...seen.items.map((i) => i.item),
        ...seen.offers.map((o) => o.item),
        ...w.inventory!.tastes.flatMap((t) =>
          bag!.received(t.actor, t.item) === undefined ? [] : [t.item],
        ),
      ]),
    };
  }
  function view(privateView = false, scene = "") {
    const place = locations.get("player")!;
    const actors = w.actors
      .filter(
        (a) => privateView || (!a.hidden && locations.get(a.id) === place),
      )
      .map((a) => ({
        id: a.id,
        place: locations.get(a.id)!,
        ...(agenda || background
          ? { activity: (agenda?.activities ?? activities).get(a.id) }
          : {}),
      }));
    const visible = new Set(["player", "world", ...actors.map((a) => a.id)]);
    const variables = w.variables
      .filter((v) => privateView || (!v.hidden && visible.has(v.owner)))
      .map((v) => ({ id: v.id, owner: v.owner, value: values.get(v.id)! }));
    return {
      ...(w.incidents ? { incidents: [...encountered] } : {}),
      ...(w.modules ? { events: [...auto.history] } : {}),
      ...(w.indicators
        ? {
            bars: w.indicators.map((b) => ({
              name: b.name,
              unit: b.unit,
              value:
                b.source === "변수"
                  ? Number(values.get(b.id!))
                  : b.source === "일차"
                    ? Math.floor(clock / 1440) + 1
                    : Math.max(0, b.days! - Math.floor(clock / 1440)),
            })),
          }
        : {}),
      ...(jobs ? { errands: jobs.view(today(), meets, label) } : {}),
      ...(w.rules.some((r) => r.freeAction) || w.dispatch?.freeReplies || jobs
        ? {
            freeCommands: [
              ...new Set([
                ...w.rules.flatMap((r) =>
                  r.freeAction && r.command && eligible(r, scene) && ready(r)
                    ? [r.command]
                    : [],
                ),
                ...(mail && w.dispatch?.freeReplies && !judge?.active()
                  ? mail.view(clock).commands
                  : []),
                ...(jobs && !judge?.active()
                  ? jobs.commands(today(), meets)
                  : []),
              ]),
            ],
          }
        : {}),
      ...(mail
        ? {
            dispatch: {
              ...mail.view(clock),
              ...(w.modules
                ? { reviews: [...mail.view(clock).reviews, ...auto.history] }
                : {}),
            },
          }
        : {}),
      ...(judge ? { challenge: { ...judge.view(), moves: moves(scene) } } : {}),
      ...(training
        ? {
            growth: {
              ...training.view(privateView),
              ...(w.growth!.lessons
                ? {
                    lessons: school(scene),
                    lesson: training.learned(label),
                    hours: schoolHours,
                  }
                : {}),
            },
          }
        : {}),
      ...(scheduleDay ? { timetable: timetableNow(scene) } : {}),
      ...(bag ? { inventory: satchel(privateView, scene) } : {}),
      ...(agenda ? { calendar: agenda.view(privateView) } : {}),
      day: Math.floor(clock / 1440) + 1,
      minute: clock % 1440,
      place,
      actors,
      variables,
    };
  }
  return {
    where: () => locations.get("player"),
    planNPC,
    nextLife: (turn: number, input: unknown) => {
      if (!life.ids.size || judge?.active() || free) return;
      const options = life.options(turn)!;
      return {
        request: {
          ...options,
          day: Math.floor(clock / 1440) + 1,
          minute: clock % 1440,
          playerAt: locations.get("player"),
          completed: [...completed.keys()],
        },
        accepted: life.accept(turn, input),
      };
    },
    situation: (acted: boolean) => {
      const day = Math.floor(clock / 1440) + 1,
        place = locations.get("player")!;
      return {
        day,
        place,
        localActivities: background
          ? w.actors
              .flatMap((a) => {
                const activity = (agenda?.activities ?? activities).get(a.id);
                return !a.hidden && locations.get(a.id) === place && activity
                  ? [{ actor: a.id, activity }]
                  : [];
              })
              .slice(0, 8)
          : undefined,
        verdict: judge?.view().result,
        settle: (p: z.infer<typeof autonomy>[number]) => {
          if (!completed.has(p.feature)) completed.set(p.feature, day);
          return bag?.settle(
            p.cash,
            p.rewardItem,
            p.rewardCount,
            p.actor,
            p.affinityDelta,
          );
        },
        busy: !!(
          free ||
          judge?.active() ||
          judge?.view().result ||
          (acted && (mail?.stop() || auto.notices().length))
        ),
        enemies: w.combat?.foes?.length
          ? {
              list: judge!
                .around(day)
                .map((f): [string, string?] => [f.id, f.about]),
              only: !!w.combat.foesOnly,
            }
          : undefined,
        allowed: (p: z.infer<typeof autonomy>[number]) =>
          day >= p.fromDay &&
          day <= (p.toDay ?? Infinity) &&
          (!p.at || place === p.at) &&
          (!p.actor || locations.get(p.actor) === place) &&
          p.when.every((g) => values.get(g.id) === g.equals) &&
          (p.feature !== "전투" ||
            (!!judge &&
              (!w.combat?.foesOnly || judge.around(day).length > 0) &&
              locations.get(w.combat?.controller ?? "player") === place)),
        fight: (
          name: string,
          p: z.infer<typeof autonomy>[number],
          turn: number,
        ) => judge?.generated(day, name, p.difficulty, p.xp, turn) ?? false,
      };
    },
    incident,
    interrupted: (command: string) => {
      if (auto.notices().length) return true;
      if (!mail) return false;
      const duration = scheduleDay?.prepare(command, clock, 0)?.minutes ?? 0;
      return mail.stop() || mail.approaching(clock, clock + duration);
    },
    errands: jobs && { told: jobs.told, drain: jobs.drain },
    training: w.growth?.lessons && {
      learned: () => training!.learned(label),
      gains: training!.gains,
      opened: training!.opened,
    },
    learn: (id: string, gain: number) => training?.learn(id, gain),
    fighting: () => !!judge?.active(),
    ending: () => judge?.ending(),
    foe: () => judge?.about(),
    giftAffinity: (actor?: string, presents = true) =>
      bag?.affinity(actor, presents) ?? 0,
    purse: bag && { balance: bag.balance, fund: bag.fund },
    init: () => advance(0),
    score: (values: Values) => void (scores = values),
    name: (of: typeof label) => void (label = of),
    apply,
    act,
    candidates,
    view,
    matches,
    update,
    paused: () => free,
  };
}
