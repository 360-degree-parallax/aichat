import { named } from "./script";
import { problems, unready, type Draft } from "./studio";
export type Screen =
  | "world"
  | "cast"
  | "images"
  | "media"
  | "sounds"
  | "prologue"
  | "ai"
  | "direction"
  | "publish"
  | "versions"
  | "events"
  | "plan"
  | "lorebook"
  | "stats"
  | "realms"
  | "timetable"
  | "schedule"
  | "actions"
  | "happenings"
  | "battle"
  | "items"
  | "growth"
  | "contacts"
  | "places";
export type Notice = {
  blocking: boolean;
  title: string;
  hint: string;
  screen: Screen;
};
const copy: Record<string, Omit<Notice, "blocking">> = {
  title: {
    title: "제목이 비어 있어요",
    hint: "홈과 상세 페이지에 보이는 이름이에요.",
    screen: "publish",
  },
  cover: {
    title: "썸네일이 비어 있어요",
    hint: "홈에서 에피소드를 알아보게 하는 그림이에요.",
    screen: "publish",
  },
  world: {
    title: "세계관이 비어 있어요",
    hint: "배경이나 캐릭터 프로필 중 하나는 있어야 해요.",
    screen: "world",
  },
  cast: {
    title: "캐릭터를 확인해 주세요",
    hint: "한 명 이상 필요해요. 이름이 겹치거나 프로필이 빈 캐릭터가 있는지 봐 주세요.",
    screen: "cast",
  },
  starts: {
    title: "프롤로그를 확인해 주세요",
    hint: "하나 이상 필요해요. 제목이 겹치거나 연출 씬이 빈 프롤로그가 있는지 봐 주세요.",
    screen: "prologue",
  },
  lorebook: {
    title: "로어북에 덜 쓴 키워드가 있어요",
    hint: "이름, 호출 트리거, 설명을 채우거나 꺼 두세요. 이름은 겹칠 수 없어요.",
    screen: "lorebook",
  },
  events: {
    title: "덜 쓴 이벤트가 있어요",
    hint: "이름, 트리거, 진행 가이드를 채워 주세요. 이름은 겹칠 수 없어요.",
    screen: "events",
  },
  plot: {
    title: "스토리 설계를 확인해 주세요",
    hint: "설계에 쓰인 캐릭터나 상태값이 없어졌어요. 그 사건을 빼거나 기획서를 다시 불러와 주세요.",
    screen: "plan",
  },
  stats: {
    title: "상태값을 확인해 주세요",
    hint: "이름, 출력 규칙, 캐릭터, 최소값과 최대값을 봐 주세요.",
    screen: "stats",
  },
};
export function review(d: Draft, played: string[]): Notice[] {
  const list: Notice[] = unready(d).map((p) => ({
    blocking: true,
    ...copy[p],
  }));
  const empty = (d.emotions ?? []).filter((mood) =>
    d.cast.some((c) => !c.visuals?.expressions.some((e) => e.mood === mood)),
  );
  if (empty.length)
    list.push({
      blocking: false,
      title:
        empty[0] +
        (empty.length > 1 ? " 외 " + (empty.length - 1) + "개" : "") +
        " 감정 이미지가 비어 있어요",
      hint: "연출 씬에서 기본 이미지로 나와요. 그대로 발행해도 돼요.",
      screen: "images",
    });
  const fresh = d.starts.filter((s) => s.title && !played.includes(s.title));
  if (fresh.length && !problems(d).includes("starts"))
    list.push({
      blocking: false,
      title:
        (fresh.length > 1
          ? fresh[0].title + " 외 " + (fresh.length - 1) + "개는"
          : named("{user}은", fresh[0].title)) + " 아직 플레이하지 않았어요",
      hint:
        "프롤로그 " +
        d.starts.length +
        "개 중 " +
        (d.starts.length - fresh.length) +
        "개만 플레이했어요.",
      screen: "prologue",
    });
  return list;
}
