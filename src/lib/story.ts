import { scene } from "./character";
import type { Room, Step } from "./rooms";

export const direction =
  "각 줄을 지문, 대사, 독백 중 하나로 쓴다. 지문은 일반 문장, 대사는 [대사|인물명] 내용, 독백은 [독백|인물명] 내용으로 쓴다. 마지막 두 줄은 각각 [선택] 뒤에 사용자가 다음에 할 수 있는 서로 다른 행동이나 발화를 100자 이내로 제안한다. 선택은 아직 일어나지 않았다.";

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

function parse(line: string) {
  const match = /^\[(대사|독백)\|([^|\[\]]{1,60})\]\s*(.+)$/.exec(line);
  if (!match || !match[2].trim() || !match[3].trim())
    return { kind: "narration", speaker: null, text: line };
  return {
    kind: match[1] === "대사" ? "dialogue" : "monologue",
    speaker: match[2].trim(),
    text: match[3].trim(),
  };
}

export function readStory(room: Room, rows: Step[], mode: "vn" | "novel") {
  let background = room.visuals?.background ?? null;
  const turns = rows.map((row) => {
    const visual = scene(
      room.visuals
        ? { ...room.visuals, background: background ?? undefined }
        : null,
      (row.relation ?? room.initial_relation).mood,
      [row],
    );
    // Carry the last matching scene across turns, including explicit returns to the default.
    background = visual.background;
    const blocks = [
      { kind: "player", speaker: "나", text: row.question },
      ...row.answer
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map(parse),
    ];
    const segments = blocks.map((b, i) => ({
      id: row.request_id + "." + i,
      ...b,
    }));
    const stage = { ...visual, background };
    const lead = room.character_card.split("\n")[0].trim();
    return {
      turnId: row.request_id,
      stage,
      ...(mode === "vn"
        ? {
            frames: segments.map((b) => ({
              ...b,
              portrait:
                b.speaker === lead && b.kind !== "player"
                  ? stage.portrait
                  : null,
            })),
          }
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
    opening: room.opening,
    mode,
    turns,
    choices: rows.at(-1)?.choices ?? [],
  };
}
