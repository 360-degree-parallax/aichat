import { scene } from "./character";
import type { Settings } from "./context";
import { moments } from "./cue";
import { shown, type Room, type Step } from "./rooms";
import { blocks, isCue, stage, type Block } from "./script";

export const direction =
  "\n#형식 줄별 지문/[대사|인물명] 말/[독백|인물명] 생각. 끝 두 줄 [선택] 서로 다른 유저 행동·발화 각 100자 이내★(미실행).";

// Rooms opened from a work can show feelings and situation images by name.
export function script(s: Settings) {
  return [
    "각 줄을 나레이션, 대사, 독백 중 하나로 쓴다. 나레이션은 일반 문장, 대사는 [대사|인물명" +
      (s.emotions.length ? "|감정" : "") +
      "] 내용, 독백은 [독백|인물명" +
      (s.emotions.length ? "|감정" : "") +
      "] 내용으로 쓴다.",
    s.emotions.length
      ? "감정은 " +
        s.emotions.join(", ") +
        " 중 하나이고 어울리는 것이 없으면 기본으로 쓴다."
      : "",
    s.media.length
      ? "설명에 꼭 맞는 순간이면 [상황|이름]을 한 줄로 한 번까지 쓸 수 있다. 쓸 수 있는 상황은 " +
        JSON.stringify(s.media) +
        " 뿐이다."
      : "",
    s.sounds?.length
      ? "장면의 분위기가 when에 맞게 바뀌는 순간이면 그 줄 앞에 한 줄로 [음악|이름] 또는 [효과음|이름]을 각각 한 번까지 쓸 수 있다. 쓸 수 있는 소리는 " +
        JSON.stringify(s.sounds) +
        " 뿐이다."
      : "",
    s.effects
      ? "충격이 크거나 놀라는 순간이면 그 줄 앞에 한 줄로 [연출|흔들기] 또는 [연출|번쩍임]을 쓸 수 있다. 감정이 가장 크게 움직이는 순간이면 그 대신 [연출|세트 이름]을 쓸 수 있고 이름은 " +
        Object.keys(moments).join(", ") +
        " 뿐이다. 연출은 답 하나에 한 번까지만 쓰고 바로 앞 답에서 쓴 세트는 다시 쓰지 않는다."
      : "",
    s.minimal
      ? "사용자가 맡은 주인공의 대사, 행동, 생각을 대신 쓰지 않는다."
      : "",
    s.dice
      ? "입력의 dice는 이번 턴의 주사위 Dice다. 설정에 Dice를 쓰는 규칙이 있으면 그 규칙으로 성공과 실패를 판정하고 숫자는 직접 말하지 않는다."
      : "",
    s.stats.length
      ? "입력의 stats는 현재 상태값이다. 그에 맞춰 반응하고 숫자나 규칙은 직접 말하지 않는다."
      : "",
    "마지막 2~4줄은 각각 [선택] 뒤에 사용자가 다음에 할 수 있는 서로 다른 행동이나 발화를 100자 이내로 제안한다. 선택은 아직 일어나지 않았다.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function splitStory(raw: string) {
  const lines = raw.split(/\r?\n/);
  const options = new Set<string>();
  const body = [];
  for (const line of lines) {
    const value = line.trim();
    if (!value.startsWith("[선택]")) {
      body.push(line);
      continue;
    }
    const label = value.slice(4).trim();
    if (label && label.length <= 100 && options.size < 4) options.add(label);
  }
  const answer = body.join("\n").trim();
  if (!answer) throw Error("Missing story body");
  return {
    answer,
    choices:
      options.size >= 2
        ? [...options]
        : ["조금 더 이야기해 줘.", "잠시 주변을 살핀다."],
  };
}

export function readStory(room: Room, rows: Step[], mode: "vn" | "novel") {
  const work = !!room.visuals?.cast;
  let background = room.visuals?.background ?? null;
  const opening = room.opening
    ? stage(blocks(room.opening.prologue), room.visuals, background)
    : [];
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
    opening: shown(room.opening),
    openingFrames: opening.map((b, i) => ({ id: "opening." + i, ...b })),
    mode,
    turns,
    choices: rows.length
      ? rows.at(-1)!.choices
      : (room.opening?.scenario.choices ?? []),
  };
}
