import { writer, catalog } from "../../../../lib/originals";
import { tiers } from "../../../../lib/plot";
import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { summaryEvery } from "../../../../lib/rooms";
import { defaultInterval } from "../../../../lib/cadence";
import { personaText } from "../../../../lib/persona";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../../lib/history";
import { identity, problems, status, type Draft } from "../../../../lib/studio";
const input = identity.extend({
  tier: tiers.optional(),
  summaryEvery: summaryEvery.default(defaultInterval),
  personaId: z.uuid().optional(),
  preview: z.boolean().default(false),
  start: z.int().min(0).max(9).default(0),
});
async function handlePOST(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  const { id, version, preview, start, personaId } = parsed.data;
  if (preview) {
    const allowed = await writer(req);
    if (allowed instanceof Response) return allowed;
    if (!allowed) return status(401);
  }
  const persona = personaId ? await personaText(user, personaId) : "";
  if (persona === null) return status(404);
  return database().transaction(async (tx) => {
    const [work] = await tx.execute<{ version: number; content: Draft }>(
      preview
        ? sql`select version,draft as content from works where owner_id=${user} and id=${id} for share`
        : sql`select e.version,e.content from works w join editions e on w.id=e.work_id and w.published=e.version where w.id=${id} and ${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id) for share of w`,
    );
    if (!work) return status(404);
    if (work.version !== version) return status(409);
    const d = work.content;
    const errors = problems(d);
    if (errors.length)
      return Response.json({ problems: errors }, { status: 422 });
    const scenario = d.starts[start];
    if (!scenario) return status(400);
    if (!d.plot && parsed.data.tier) return status(400);
    const opening = {
      ...(d.plot ? { tier: parsed.data.tier ?? "standard" } : {}),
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
        cast: d.cast,
        prologue: d.prologue,
        scene: scenario.scene,
      });
    const [chat] = await tx.execute(
      sql`insert into chats(owner_id,summary_every,persona,title,story,character_card,opening) values(${user},${parsed.data.summaryEvery},${persona},${d.title},true,${d.plot ? d.cast[0].name : card},${JSON.stringify(opening)}::jsonb) returning id,opening`,
    );

    await tx.execute(
      sql`insert into chat_secrets(chat_id,prompt,lorebook,events,cast_data) values(${chat.id},${JSON.stringify({ genre: d.plot ? d.genre : undefined, plot: d.plot, secretPrompt: d.secretPrompt, style: d.style, examples: d.examples, world: d.world, lead: d.cast[0] })},${JSON.stringify(d.lorebook ?? [])}::jsonb,${JSON.stringify(d.events ?? [])}::jsonb,${JSON.stringify(d.cast)}::jsonb)`,
    );
    return Response.json(chat, { status: 201 });
  });
}

export const POST = protectedRoute(handlePOST);
