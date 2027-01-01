import { sql } from "drizzle-orm";
import { environment } from "./admin";
import type { Tx, Room, Step } from "./rooms";
import { keyText, type Entry } from "./curation";

export async function stylePool(
  tx: Tx,
  room: Room,
  rows: Step[],
  genre?: string,
) {
  const opening = room.opening!;
  if (genre === undefined && !opening.preview) {
    const [edition] = await tx.execute(
      sql`select content->>'genre' genre from editions where work_id=${opening.workId} and version=${opening.version}`,
    );
    genre = String(edition?.genre ?? "");
  }
  const scopes = ["common", "work:" + opening.workId.toLowerCase()];
  if (genre && keyText(genre)) scopes.push("genre:" + keyText(genre));
  const pool: Entry[] =
    await tx.execute<Entry>(sql`select id,revision,draft - 'context' as draft,labels from style_library
 where environment=${environment()} and state='approved' and scope in (${sql.join(
   scopes.map((x) => sql`${x}`),
   sql`,`,
 )})
 order by id`);
  const ids = rows.slice(-50).map((x) => x.request_id);
  const used = ids.length
    ? await tx.execute<{
        request_id: string;
        refs: string[];
      }>(sql`select request_id,coalesce(usage->'styleKeys','[]'::jsonb) || jsonb_path_query_array(usage,'$.styleSamples[*].id') refs from chat_turns
 where chat_id=${room.id} and status='complete' and request_id in (${sql.join(
   ids.map((x) => sql`${x}`),
   sql`,`,
 )})`)
    : [];
  const map = new Map<string, string[]>();
  for (const row of used) map.set(row.request_id, row.refs ?? []);
  return {
    pool,
    genre: genre ?? "",
    history: ids.map((id) => map.get(id) ?? []),
  };
}
