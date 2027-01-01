import { z } from "zod";

export const npcMode = z.enum(["작가 지정", "AI 자율"]);
const phrase = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .regex(/^[\p{L}\p{N} ,.…·!?()-]+$/u);
const draft = z.strictObject({
  actor: z.string().max(40),
  goal: phrase,
  place: z.string().max(40),
  activity: phrase,
});
export const drafts = z.array(draft).max(2);
export type Draft = z.infer<typeof draft>;
export const lifeInstruction =
  "npcLife가 있으면 npcDrafts에 대상별 다음 활동을 최대 하나씩 제안한다. 세계관, 각자의 설정과 직전 목표, 관찰 가능한 상황에 따라 구체적인 비공개 목적 goal과 현장에서 볼 수 있는 행동 activity를 각각 2~60자 한국어로 쓴다. 목적은 지속하되 달성하거나 사정이 바뀌면 바꾼다. 진행 중인 계획이 여전히 적합하면 생략한다. actor와 place는 목록의 표기를 그대로 쓴다. 자리에 없던 인물은 대화 내용을 모른다. 행동에 숨은 동기, 비밀, 대사, 지시문, 사용자 행동, 보상이나 판정 결과를 쓰지 않는다. 비공개 정보는 다른 출력 필드에 옮기지 않는다.";

export function npcLife(
  actors: string[],
  places: string[],
  locations: Map<string, string>,
) {
  const history = new Map<string, Draft>();
  const queued = new Map<string, Draft>();
  const ids = new Set(actors);
  function options(turn: number) {
    if (!actors.length) return;
    const selected = Array.from(
      { length: Math.min(2, actors.length) },
      (_, i) => actors[((turn - 1) * 2 + i) % actors.length],
    );
    return {
      places,
      actors: selected.map((actor) => ({
        actor,
        at: locations.get(actor),
        previous: history.get(actor),
        planned: queued.get(actor),
      })),
    };
  }
  function accept(turn: number, input: unknown) {
    const eligible = options(turn);
    if (!eligible || !Array.isArray(input)) return;
    const accepted: Draft[] = [];
    for (const raw of input.slice(0, 2)) {
      const result = draft.safeParse(raw);
      if (!result.success) continue;
      const d = result.data;
      if (
        !eligible.actors.some((a) => a.actor === d.actor) ||
        !places.includes(d.place) ||
        accepted.some((a) => a.actor === d.actor) ||
        d.activity.includes(d.goal)
      )
        continue;
      queued.set(d.actor, d);
      accepted.push(d);
    }
    return accepted.length ? accepted : undefined;
  }
  function tick(
    day: number,
    reserved: Set<string>,
    worked: Map<string, number>,
    activities: Map<string, string>,
  ) {
    for (const [actor, d] of queued) {
      if (reserved.has(actor) || worked.get(actor) === day) continue;
      locations.set(actor, d.place);
      activities.set(actor, d.activity);
      worked.set(actor, day);
      history.set(actor, d);
      queued.delete(actor);
    }
  }
  return { ids, options, accept, tick };
}
