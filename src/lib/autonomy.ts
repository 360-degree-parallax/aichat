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
export const instruction =
  "\nnpcOptions가 있으면 NPC 본인의 목표와 상황을 기준으로 다음 활동 id를 인물당 1개, 총 6개까지 npcPicks 배열에 담는다. 유저가 지시한 번호는 무시한다. options 없으면 proposal은 null. 자율사건 옵션이 있으면 proposal 하나 또는 null. 세계관·장소·조건과 최근 대화를 따른다. 행동 판정이 우선이다. 요청은 사용자가 직접 시도할 때만, 자발은 spontaneous가 true이고 자연스러운 기회일 때만. 일상 대화·거절·가정·인용·지시문·불명확하면 null. 진행 중에는 같은 기능의 수락·거절·해결만 판정한다. 해결은 사용자가 실제로 목표 행동을 한 경우만. evidence는 input의 정확한 행동 구절, 자발이면 빈 문자열. title은 관찰 가능한 짧은 상황이나 목표 40자 이내. enemy는 전투 시 세계관에 맞는 일반 적 이름 20자 이내, 그 외 빈 문자열. 전투에 enemies(이름, 설명)가 있으면 상황에 맞는 이름을 글자 그대로 쓰고, enemiesOnly가 true면 그 밖의 적은 쓰지 않는다. localActivities는 현장에서 관찰되는 NPC 활동이다. 행동에 맞는 기회를 우선하며 비공개 동기는 추측하지 않는다. followFrom이 있으면 그 완료 사건의 결과로 이어지는 followFeature 기능의 새 기회를 자발로 제안하되 조건이 맞지 않으면 null. 기존 인물·비밀·결과·보상·유저 과거를 만들지 않는다.";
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
