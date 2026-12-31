import { scene } from "./character";
import type { Room, Step } from "./rooms";
import { parseLine, type Segment } from "./frames";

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

// The start scene uses the same tags as replies. It plays before any turn.
function prelude(room: Room, mode: "vn" | "novel") {
  const opening = room.opening;
  if (!opening) return undefined;
  const lines = (opening.prologue + "\n" + opening.scenario.scene)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const choices = lines
    .filter((l) => l.startsWith("[선택]"))
    .map((l) => l.slice(4).trim())
    .filter((l) => l && l.length <= 100)
    .slice(0, 4);
  const segments = lines
    .filter((l) => !l.startsWith("[선택]"))
    .map((l, i) => ({ id: "opening." + i, ...parseLine(l) }));
  const stage = scene(room.visuals, room.initial_relation.mood, []);
  return { stage, choices, ...project(room, segments, stage.portrait, mode) };
}

function project(
  room: Room,
  segments: (Segment & { id: string })[],
  leadPortrait: string | null,
  mode: "vn" | "novel",
) {
  const lead = room.character_card.split("\n")[0].trim();
  return mode === "vn"
    ? {
        frames: segments.map((b) => ({
          ...b,
          portrait:
            b.kind === "player"
              ? null
              : b.speaker === lead
                ? leadPortrait
                : (room.visuals?.standings?.find((s) => s.name === b.speaker)
                    ?.assetId ?? null),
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
    const blocks: Segment[] = [
      { kind: "player", speaker: "나", text: row.question },
      ...row.answer
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map(parseLine),
    ];
    const segments = blocks.map((b, i) => ({
      id: row.request_id + "." + i,
      ...b,
    }));
    const stage = { ...visual, background };
    return {
      turnId: row.request_id,
      stage,
      ...project(room, segments, stage.portrait, mode),
    };
  });
  return {
    opening: room.opening,
    mode,
    prelude: prelude(room, mode),
    turns,
    choices: rows.at(-1)?.choices ?? [],
  };
}
