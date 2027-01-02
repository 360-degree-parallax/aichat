import { sql } from "drizzle-orm";
import type { Settings } from "./context";
import { weighs } from "./fate";
import type { Room, Step, Tx } from "./rooms";
import { values } from "./rooms";
// What the play screen shows around the text. Rules never leave the server, and
// hidden stats and used settings are returned only in the author's test rooms.
export async function play(
  tx: Tx,
  r: Room,
  rows: Step[],
  // Money moved since the last answer, which no turn has written down yet.
  spent?: { stat: string; delta: number },
) {
  const [secret] = await tx.execute<{
    settings: Partial<Settings>;
    growth: { stats: { id: string }[] } | null;
  }>(
    sql`select settings,${r.story ? sql`prompt::jsonb#>'{plot,world,growth}'` : sql`null::jsonb`} as growth from chat_secrets where chat_id=${r.id}`,
  );
  const preview = !!r.opening?.preview;
  const now = values(r, rows);
  const list = (secret?.settings.stats ?? []).filter(
    (s) => preview || s.visible,
  );
  const detail = rows.at(-1)?.detail ?? null;
  return {
    view: r.opening?.view ?? "vn",
    stage: r.opening?.stage ?? "solo",
    announce: r.opening?.announce ?? false,
    judged: weighs(
      secret?.settings.stats ?? [],
      now,
      secret?.settings.dice,
      secret?.growth,
    ),
    stats: list.map(
      ({
        id,
        name,
        who,
        type,
        unit,
        min,
        max,
        visible,
        pinned,
        lead,
        bad,
        group,
      }) => ({
        id,
        name,
        who,
        type,
        unit,
        min,
        max,
        visible,
        pinned,
        lead,
        ...(bad ? { bad } : {}),
        ...(group ? { group } : {}),
        value:
          spent?.stat === id
            ? Number(now[id]) + spent.delta
            : (now[id] ?? null),
      }),
    ),
    changes: (detail?.changes ?? []).filter((c) =>
      list.some((s) => s.id === c.id && s.visible),
    ),
    // How each visible value has moved, turn by turn.
    history: rows.flatMap((row, i) => {
      const moves = (row.detail?.changes ?? []).filter((c) =>
        list.some((s) => s.id === c.id && s.visible),
      );
      return moves.length ? [{ turn: i + 1, moves }] : [];
    }),
    ...(preview ? { used: detail } : {}),
  };
}
