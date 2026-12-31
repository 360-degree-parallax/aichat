import { z } from "zod";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import {
  activate,
  advance,
  relation,
  type Character,
} from "../../../lib/character";
const preview = z.strictObject({
  characterId: z.uuid(),
  text: z.string().trim().min(1).max(1500),
  state: relation.optional(),
});
export async function POST(req: Request) {
  const user = await owner(req);
  if (!user) return new Response(null, { status: 401 });
  const parsed = preview.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { characterId, text, state } = parsed.data;
  const [item] = await database().execute<Character>(
    sql`select id,version,profile from characters where id=${characterId} and owner_id=${user}`,
  );
  if (!item) return new Response(null, { status: 404 });
  const next = advance(state ?? item.profile.initial, item.profile.rules, text);
  return Response.json({
    version: item.version,
    relationship: next,
    entries: activate(item.profile.lorebook, next, text),
  });
}
