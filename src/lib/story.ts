import { scene } from "./character";
import { fateGuide } from "./fate";
import type { Settings } from "./context";
import { moments } from "./cue";
import { shown, type Room, type Step } from "./rooms";
export { splitStory } from "./options";
import { blocks, isCue, stage, type Block } from "./script";

// A choice is something a person would just say or do: one thing, kept short.
const pick =
  "각 40자 이내, 짧을수록 좋다. 대사 하나 또는 행동 하나만 쓰고 한 줄에 섞지 마. 직전 말·상황에 바로 이어질 평소 말투로. 의도·속셈·감정 설명, 멋 부린 말, 협상한다·살핀다 같은 요약 금지";
export const direction =
  "\n#형식 줄별 지문/[대사|인물명] 말/[독백|인물명] 생각. 끝 두 줄 [선택] 서로 다른 유저 행동·발화★(미실행). " +
  pick +
  ".";

// Rooms opened from a work can show feelings and situation images by name.
export function script(s: Settings, skills: string[] = []) {
  return [
    "줄별 지문 또는 [대사|인물명" +
      (s.emotions.length ? "|감정" : "") +
      "] 말 또는 [독백|인물명" +
      (s.emotions.length ? "|감정" : "") +
      "] 생각.",
    s.emotions.length
      ? "감정은 " + s.emotions.join(", ") + " 중 택1, 불일치 시 기본."
      : "",
    s.media.length
      ? "설명 일치 시만 [상황|이름] 단독 줄 최대 1회. 허용 목록 " +
        JSON.stringify(s.media) +
        " 뿐이다."
      : "",
    s.sounds?.length
      ? "when에 맞는 분위기 전환 직전만 [음악|이름] 또는 [효과음|이름] 단독 줄 각 최대 1회. 허용 목록 " +
        JSON.stringify(s.sounds) +
        " 뿐이다."
      : "",
    s.effects
      ? "직전 단독 줄 연출 선택 가능. 충격·놀람엔 [연출|흔들기] 또는 [연출|번쩍임], 감정 절정엔 [연출|세트 이름]. 허용 세트 " +
        Object.keys(moments).join(", ") +
        " 뿐이다. 연출 턴당 최대 1회, 직전 세트 반복 금지."
      : "",
    s.minimal ? "유저 주인공 대사·행동·생각 대행 금지." : "",
    s.dice
      ? "Dice 규칙 있으면 이번 dice로 성패 판정. 결과는 일어난 일로만 묘사하고 숫자·주사위·판정이란 말은 쓰지 마."
      : "",
    s.stats.length ? "현재 stats에 맞춰 반응. 수치·규칙 비공개." : "",
    "마지막 2~4줄 각각 [선택] 서로 다른 유저 다음 행동·발화 제안(미실행). " +
      pick +
      ". 번호 목록 금지, 줄마다 반드시 [선택]으로 시작.",
    skills.length ? fateGuide(skills) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function readStory(room: Room, rows: Step[], mode: "vn" | "novel") {
  const work = !!room.visuals?.cast;
  let background = room.visuals?.background ?? null;
  const opening = room.opening
    ? stage(blocks(room.opening.prologue), room.visuals, background)
    : [];
  const met = new Set(opening.map((f) => f.speaker));
  background = opening.at(-1)?.background ?? background;
  let music = opening.at(-1)?.music;
  const turns = rows.map((row) => {
    const mood = (row.relation ?? room.initial_relation).mood;
    const visual = scene(
      room.visuals
        ? { ...room.visuals, background: background ?? undefined }
        : null,
      mood,
      [row],
    );
    // Carry the last matching scene across turns, including explicit returns to the default.
    background = visual.background;
    const lead = room.character_card.split("\n")[0].trim();
    const list: Block[] = [
      { kind: "player", speaker: "나", text: row.question },
      ...blocks(row.answer),
    ];
    for (const b of list) met.add(b.speaker);
    const staged = work
      ? stage(list, room.visuals, background, mood, music)
      : null;
    music = staged?.at(-1)?.music ?? music;
    if (staged?.at(-1)?.music === null) music = null;
    const segments = (
      staged
        ? staged
        : list
            .filter((b) => !isCue(b))
            .map((b) => ({
              ...b,
              portrait:
                b.speaker === lead && b.kind !== "player"
                  ? visual.portrait
                  : null,
            }))
    ).map((b, i) => ({ id: row.request_id + "." + i, ...b }));
    return {
      turnId: row.request_id,
      ...(row.fate ? { fate: row.fate } : {}),
      stage: { ...visual, background },
      ...(mode === "vn"
        ? { frames: segments }
        : {
            paragraphs: segments.map((b) => ({
              ...b,
              display:
                b.kind === "dialogue"
                  ? b.speaker + " “" + b.text + "”"
                  : b.kind === "monologue"
                    ? b.speaker + " ‘" + b.text + "’"
                    : b.kind === "player"
                      ? "나 “" + b.text + "”"
                      : b.text,
            })),
          }),
    };
  });
  return {
    // Every look of those who have spoken, for an answer still being written.
    faces: (work ? (room.visuals?.cast ?? []) : [])
      .filter((c) => c.expressions.length && met.has(c.name))
      .map(({ name, expressions }) => ({ name, expressions })),
    opening: shown(room.opening),
    openingFrames: opening.map((b, i) => ({ id: "opening." + i, ...b })),
    mode,
    turns,
    choices: rows.length
      ? rows.at(-1)!.choices
      : (room.opening?.scenario.choices ?? []),
    checks: rows.at(-1)?.checks ?? undefined,
  };
}
