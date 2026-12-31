import { personaText } from "../../../../lib/persona";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../../lib/history";
import { identity, problems, status, type Draft } from "../../../../lib/studio";
const input = identity.extend({
  personaId: z.uuid().optional(),
  preview: z.boolean().default(false),
  start: z.int().min(0).max(4).default(0),
});
export async function POST(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  const { id, version, preview, start, personaId } = parsed.data;
  const persona = personaId ? await personaText(user, personaId) : "";
  if (persona === null) return status(404);
  return database().transaction(async (tx) => {
    const [work] = await tx.execute<{ version: number; content: Draft }>(
      preview
        ? sql`select version,draft as content from works where owner_id=${user} and id=${id} for share`
        : sql`select e.version,e.content from works w join editions e on w.id=e.work_id and w.published=e.version where w.id=${id} and not blocked(w.owner_id,${user}) for share of w`,
    );
    if (!work) return status(404);
    if (work.version !== version) return status(409);
    const d = work.content;
    const errors = problems(d);
    if (errors.length)
      return Response.json({ problems: errors }, { status: 422 });
    const scenario = d.starts[start];
    if (!scenario) return status(400);
    const opening = {
      workId: id,
      version,
      preview,
      start,
      prologue: d.prologue,
      scenario,
    };
    const card =
      d.cast[0].name +
      "\n" +
      JSON.stringify({
        world: d.world,
        // Image ids are not part of the story the model reads.
        cast: d.cast.map(({ image, standing, ...c }) => c),
        prologue: d.prologue,
        scene: scenario.scene,
      });
    const standings = d.cast.flatMap((c) =>
      c.standing ? [{ name: c.name, assetId: c.standing }] : [],
    );
    const visuals =
      d.playBackground || standings.length
        ? {
            background: d.playBackground,
            backgroundFocus: d.playFocus,
            portrait: d.cast[0].standing,
            standings,
            expressions: [],
            scenes: [],
          }
        : null;
    const [chat] = await tx.execute(
      sql`insert into chats(owner_id,persona,title,story,character_card,opening,visuals) values(${user},${persona},${d.title},true,${card},${JSON.stringify(opening)}::jsonb,${visuals ? JSON.stringify(visuals) : null}::jsonb) returning id,opening`,
    );
    if (d.secretPrompt)
      await tx.execute(
        sql`insert into chat_secrets(chat_id,prompt) values(${chat.id},${d.secretPrompt})`,
      );
    return Response.json(chat, { status: 201 });
  });
}
