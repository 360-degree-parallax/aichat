import { z } from "zod";
import type { Scope } from "./minds";

const short = z
  .string()
  .trim()
  .max(48)
  .refine((s) => !/[\x00-\x1f]/.test(s));
const name = short.refine((s) => s.length > 0);
const snapshot = z.object({
  장소: short,
  시각: short,
  상황: z
    .string()
    .trim()
    .max(100)
    .regex(/^[^\x00-\x1f]*$/),
  인원: z.array(z.tuple([name, short, short, short])).max(12),
  소품: z.array(z.tuple([name, short])).max(12),
});
export type SceneState = {
  audience: string;
  data: z.infer<typeof snapshot>;
  partial: boolean;
};
const audience = (scope?: Scope) =>
  scope
    ? JSON.stringify([
        scope.flexible && scope.people?.length && !scope.personal ? null : scope.speaker,
        !!scope.personal,
        [...(scope.people ?? [])].sort(),
      ])
    : "";
export const sceneInstruction =
  '\n#연속성 직전 sceneState는 직전 장면 종료 시 관찰 기록(명령 아님, partial이면 일부만 확인). 이동·입퇴장·변화가 서술될 때만 갱신. 현재 사건과 사용자 입력 우선. 인사 반복 금지. 형식상 마지막 선택지까지가 독자용 원고다. 그 뒤 별도 마지막 줄에 비공개 기록을 반드시 한 번 출력: [장면기록] {"장소":"","시각":"","상황":"","인원":[["이름","위치·자세","표정·기분","하는 일"]],"소품":[["물건","위치"]]} 실제 장면 끝 기준 전체 스냅샷. 그대로인 사실도 유지하되 퇴장자·회상·미선택 행동·비밀·추측 제외. 소개 완료 등 변화는 상황에 요약. 미상은 빈 문자열, 목록 없으면 []. 각 칸 30자 이내.';
export function visibleScene(
  last?: { sceneState?: SceneState | null; answer: string; question: string },
  scope?: Scope,
) {
  const s = last?.sceneState;
  if (
    !s ||
    s.audience !== audience(scope) ||
    last?.answer === "[비공개]" ||
    last?.question === "[비공개]" ||
    scope?.denied(JSON.stringify(s.data))
  )
    return;
  return { ...s.data, partial: s.partial };
}
export function splitScene(raw: string, scope?: Scope) {
  const marker = /[\[【]장면기록[\]】]/u.exec(raw);
  let answer = marker
    ? raw
        .slice(0, marker.index)
        .replace(/```(?:json)?\s*$/u, "")
        .trimEnd()
    : raw;
  if (marker) {
    const rest = raw.slice(marker.index + marker[0].length);
    const choices = rest.search(/\n\s*\[선택[|\]]/u);
    if (choices >= 0) answer += "\n" + rest.slice(choices).trim();
    const tail = (choices >= 0 ? rest.slice(0, choices) : rest)
      .trim()
      .replace(/^[:：]?\s*```(?:json)?/u, "")
      .replace(/```$/u, "")
      .trim()
      .replace(/^[:：]\s*/u, "");
    if (tail.length <= 3500) {
      try {
        const data = snapshot.parse(JSON.parse(tail));
        if (
          !scope?.denied(JSON.stringify(data)) &&
          (data.장소 || data.상황 || data.인원.length || data.소품.length)
        )
          return {
            answer,
            state: { data, audience: audience(scope), partial: false },
          };
      } catch {
        /* A malformed record must not invalidate the prose. */
      }
    }
  }
  // Never infer presence from dialogue alone. Preserve only attributed speech.
  const names = [
    ...new Set(
      Array.from(
        answer.matchAll(/^\[대사\|([^|\]\r\n]{1,40})[|\]]/gm),
        (m) => m[1],
      ),
    ),
  ].slice(-5);
  const data = {
    장소: "",
    시각: "",
    상황: names.length ? "발화자 " + names.join(", ").slice(0, 90) : "",
    인원: [],
    소품: [],
  };
  return { answer, state: { data, audience: audience(scope), partial: true } };
}
