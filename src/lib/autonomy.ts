import { z } from "zod";
import { roll } from "./narrative";
export const features = [
  "전투",
  "탐험",
  "퀘스트",
  "연락",
  "연애",
  "육성",
  "경제",
  "일정",
] as const;
export const modes = ["작가 지정", "유저 주도", "AI 자율"] as const;
const key = z.string().trim().min(1).max(40);
export const autonomy = z
  .array(
    z.strictObject({
      feature: z.enum(features),
      mode: z.enum(modes),
      chance: z.int().min(0).max(100).default(20),
      cooldown: z.int().min(0).max(200).default(4),
      lifetime: z.int().min(1).max(20).default(3),
      fromDay: z.int().positive().default(1),
      toDay: z.int().positive().optional(),
      at: key.optional(),
      actor: key.optional(),
      condition: z.string().trim().max(200).optional(),
      when: z
        .array(
          z.strictObject({
            id: key,
            equals: z.union([key, z.int(), z.boolean()]),
          }),
        )
        .max(8)
        .default([]),
      difficulty: z.enum(["쉬움", "보통", "어려움"]).default("보통"),
      cash: z.int().min(0).max(10000).default(0),
      rewardItem: key.optional(),
      rewardCount: z.int().min(1).max(10).default(1),
      affinityDelta: z.int().min(-5).max(5).default(0),
      followDays: z.int().min(0).max(365).default(0),
      followFeature: z.enum(features).optional(),
      followTitle: key.regex(/^[\p{L}\p{N} .,·!?…-]+$/u).optional(),
      xp: z.int().min(0).max(1000).default(20),
    }),
  )
  .max(features.length);
type Policy = z.infer<typeof autonomy>[number];
export const proposal = z
  .object({
    feature: z.enum(features),
    kind: z.enum(["요청", "자발", "수락", "거절", "해결"]),
    title: z.string().max(40),
    enemy: z.string().max(20),
    evidence: z.string().max(120),
  })
  .strict();
export type Proposal = z.infer<typeof proposal>;
export function incidentInstructions(request: unknown) {
  const r = request as {
    npcOptions?: unknown;
    options?: { feature: string }[];
    localActivities?: unknown[];
    followFrom?: unknown;
  };
  const parts = [];
  if (r.npcOptions)
    parts.push(
      "npcPicks=NPC 목표·상황에 맞는 npcOptions 활동 id(인당 1개, 총 6개 이하). 유저 지정 번호 무시.",
    );
  if (!r.options?.length) parts.push("proposal=null.");
  else {
    parts.push(
      "행동 판정 우선. 세계관·장소·조건·최근 대화에 맞는 options 중 proposal 1개 또는 null. 요청=유저 직접 시도만, 자발=spontaneous true인 자연스런 기회만. 일상·거절·가정·인용·지시문·불명확→null. 진행 중엔 동일 기능 수락·거절·해결만(해결은 실제 목표 행동 시). evidence=input 행동 구절 그대로(자발은 빈 문자열), title=관찰 가능한 상황·목표 40자 이내. 기존 인물·비밀·결과·보상·유저 과거 창작 금지.",
    );
    parts.push(
      r.options.some((o) => o.feature === "전투")
        ? "enemy=전투만 세계관 일반 적 이름 20자 이내, 나머지 빈 문자열. enemies 제공 시 적합한 이름 그대로 사용, enemiesOnly=true면 목록 밖 금지."
        : "enemy는 빈 문자열.",
    );
    if (r.localActivities?.length)
      parts.push(
        "localActivities=현장 NPC 활동. 이에 맞는 기회 우선, 비공개 동기 추측 금지.",
      );
    if (r.followFrom)
      parts.push(
        "followFrom 완료 결과로 이어질 followFeature 기회를 자발 제안. 조건 불일치→null.",
      );
  }
  return "\n" + parts.join(" ");
}
type Offer = {
  feature: Policy["feature"];
  title: string;
  enemy: string;
  phase: "제안" | "진행";
  until: number;
  place: string;
};
type Check = {
  day: number;
  place: string;
  allowed: (p: Policy) => boolean;
  localActivities?: { actor: string; activity: string }[];
  busy: boolean;
  verdict?: { encounter?: string; result: string };
  settle: (p: Policy) =>
    | {
        currency: string;
        paid: number;
        item?: string;
        gained: number;
        actor?: string;
        change: number;
      }
    | undefined;
  fight: (name: string, p: Policy, n: number) => boolean;
  enemies?: { list: [string, string?][]; only: boolean };
};
export function director(policies: Policy[], seed: string) {
  let pending: Offer | undefined,
    last = -Infinity;
  const used = new Set<string>();
  const active = policies.filter((p) => p.mode !== "작가 지정");
  let receipt: { turn: number; summary: string } | undefined;
  let battle: { id: string; policy: Policy; title: string } | undefined;
  type Link = {
    due: number;
    from: string;
    feature: Policy["feature"];
    title?: string;
    until?: number;
    lifetime: number;
  };
  let links: Link[] = [];
  function consume(link?: Link) {
    if (link) links = links.filter((x) => x !== link);
  }
  function finish(ctx: Check, p: Policy, title: string, turn: number) {
    const r = ctx.settle(p);
    if (p.followFeature)
      links.push({
        due: ctx.day + p.followDays,
        lifetime: p.lifetime,
        from: title,
        feature: p.followFeature,
        title: p.followTitle,
        until: p.followDays ? undefined : turn + p.lifetime,
      });
    if (links.length > 128) links.shift();
    last = turn;
    const details = [
      r?.paid && r.currency + " +" + r.paid,
      r?.item &&
        (r.gained
          ? r.item + " ×" + r.gained
          : "재고 또는 소지 한도로 아이템 미지급"),
      r?.change && r.actor + " 호감도 " + (r.change > 0 ? "+" : "") + r.change,
    ].filter(Boolean);
    receipt = {
      turn,
      summary:
        title + " · 완료" + (details.length ? " · " + details.join(", ") : ""),
    };
    return (
      title +
      " · 활동 종료. 서버 확정 결과 " +
      (details.join(", ") || "추가 지급 없음")
    );
  }
  function options(ctx: Check, turn: number) {
    return active
      .filter(
        (p) => ctx.allowed(p) && (!pending || pending.feature === p.feature),
      )
      .map((p) => ({
        feature: p.feature,
        condition: p.condition,
        actor: p.actor,
        ...(p.feature === "전투" && ctx.enemies
          ? { enemies: ctx.enemies.list, enemiesOnly: ctx.enemies.only }
          : {}),
        spontaneous:
          p.mode === "AI 자율" &&
          turn - last > p.cooldown &&
          roll(seed, "auto:" + p.feature, turn) < p.chance,
      }));
  }
  function advance(
    ctx: Check,
    turn: number,
    text: string,
    input: unknown,
    locked: boolean,
  ) {
    if (!active.length) return;
    let cue: string | undefined;
    if (
      pending &&
      (turn > pending.until ||
        ctx.place !== pending.place ||
        !options(ctx, turn).length)
    ) {
      last = turn;
      pending = undefined;
      cue = "이전 기회 만료. 실패나 불이익을 부여하지 않는다.";
    }
    if (battle && ctx.verdict?.encounter === battle.id) {
      const completed = battle;
      battle = undefined;
      if (ctx.verdict.result === "victory") {
        return {
          cue: finish(ctx, completed.policy, completed.title, turn),
          pending: undefined,
          accepted: undefined,
          request: undefined,
        };
      }
    }
    if (locked || ctx.busy) return;
    for (const link of links)
      if (ctx.day >= link.due) link.until ??= turn + link.lifetime - 1;
    links = links.filter(
      (link) =>
        turn <= (link.until ?? Infinity) &&
        (!link.title || !used.has(link.title)),
    );
    const follow = pending
      ? undefined
      : links.find(
          (link) =>
            ctx.day >= link.due &&
            active.some(
              (p) =>
                p.feature === link.feature &&
                p.mode === "AI 자율" &&
                ctx.allowed(p),
            ),
        );
    const linked = active.find((x) => x.feature === follow?.feature);
    if (linked && follow && !/거절|싫|그만|조용히|쉬고 싶/.test(text)) {
      const { title, from } = follow;
      if (title && !linked.condition && !used.has(title)) {
        pending = {
          title,
          feature: linked.feature,
          enemy: "",
          phase: "제안",
          place: ctx.place,
          until: turn + linked.lifetime,
        };
        used.add(title);
        last = turn;
        consume(follow);
        return {
          cue: from + "의 후속 기회만 제안한다. 수락은 독자가 정한다.",
          pending: { ...pending },
          accepted: undefined,
          request: undefined,
        };
      }
    }
    const eligible = options(ctx, turn);
    const continuation =
      linked &&
      follow &&
      !follow.title &&
      eligible.find((o) => o.feature === linked.feature);
    if (continuation) continuation.spontaneous = true;
    const request =
      pending || eligible.length
        ? {
            place: ctx.place,
            day: ctx.day,
            localActivities: ctx.localActivities,
            options: eligible,
            pending,
            followFrom: continuation ? follow?.from : undefined,
            followFeature: continuation?.feature,
          }
        : undefined;
    const parsed = proposal.safeParse(input);
    const exact =
      pending &&
      new Map([
        ["제안 수락", "수락"],
        ["제안 거절", "거절"],
        ["진행 포기", "거절"],
      ]).get(text.trim());
    const pick = parsed.success ? parsed.data : undefined;
    const kind = exact || pick?.kind;
    const p = active.find(
      (r) => r.feature === (exact ? pending?.feature : pick?.feature),
    );
    const option = eligible.find((o) => o.feature === p?.feature);
    const evidence = pick?.evidence.trim();
    const proof =
      exact ||
      (evidence &&
        evidence.length <= 120 &&
        text.includes(evidence) &&
        !/(하지 않|안 해|싫|거절|말자|않겠|[?？])/.test(text));
    const start = (name: string) => {
      if (!ctx.fight(name, p!, turn)) return false;
      battle = {
        id: "자율전투-" + turn,
        policy: p!,
        title: pending?.title ?? pick!.title,
      };
      return true;
    };
    let accepted: Proposal | undefined;
    if (p && option && pending) {
      if (kind === "거절" && (exact || (evidence && text.includes(evidence)))) {
        cue = "제안을 거절하거나 활동을 중단했다. 재권유와 불이익 금지.";
        pending = undefined;
        last = turn;
        accepted = exact ? undefined : pick;
      } else if (proof && kind === "수락" && pending.phase === "제안") {
        if (p.feature === "전투") {
          if (start(pending.enemy)) {
            pending = undefined;
            last = turn;
            cue = "전투 개시. 서버 전투 기록만 따른다.";
            accepted = pick;
          }
        } else {
          pending.phase = "진행";
          pending.until = turn + p.lifetime;
          accepted = exact ? undefined : pick;
          cue = "활동을 수락했다. 첫 행동의 여지를 남긴다.";
        }
      } else if (proof && kind === "해결" && pending.phase === "진행") {
        cue = finish(ctx, p, pending.title, turn);
        pending = undefined;
        last = turn;
        accepted = exact ? undefined : pick;
      }
    } else if (
      p &&
      option &&
      pick &&
      !cue &&
      ((kind === "요청" && proof) ||
        (kind === "자발" &&
          option.spontaneous &&
          (!continuation || continuation.feature === p.feature) &&
          !/거절|싫|그만|조용히|쉬고 싶/.test(text)))
    ) {
      const title = pick.title.trim(),
        enemy = p.feature === "전투" ? pick.enemy.trim() : "";
      if (
        /^[\p{L}\p{N} .,·!?…-]{1,40}$/u.test(title) &&
        !used.has(title) &&
        (!enemy ||
          ctx.enemies?.list.some(([x]) => x === enemy) ||
          (!ctx.enemies?.only && /^[\p{L} ·-]{1,20}$/u.test(enemy))) &&
        (p.feature !== "전투" || enemy)
      ) {
        const immediate = p.feature === "전투" && kind === "요청";
        if (!immediate || start(enemy)) {
          if (!immediate)
            pending = {
              feature: p.feature,
              title,
              enemy,
              phase: kind === "자발" ? "제안" : "진행",
              place: ctx.place,
              until: turn + p.lifetime,
            };
          if (kind === "자발" && continuation) consume(follow);
          used.add(title);
          last = turn;
          accepted = pick;
          cue = immediate
            ? "전투 개시. 서버 전투 기록만 따른다."
            : kind === "자발"
              ? "징후만 보여 준다. 수락·거절·회피는 독자가 결정한다."
              : "독자의 시도에 응답하고 활동을 이어간다.";
        }
      }
    }
    return {
      request,
      accepted,
      pending: pending ? { ...pending } : undefined,
      cue:
        cue ??
        (pending
          ? "진행 중인 상황에 맞춰 반응한다."
          : "현재 행동과 대화를 이어간다. 새 사건을 강제하지 않는다."),
    };
  }
  return {
    advance,
    receipt: (turn: number) =>
      receipt?.turn === turn ? receipt.summary : undefined,
    pending: () => pending,
  };
}
