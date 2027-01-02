import { writer, catalog } from "../../../../lib/originals";
import { tiers } from "../../../../lib/plot";
import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { summaryEvery } from "../../../../lib/rooms";
import { defaultInterval } from "../../../../lib/cadence";
import { personaText } from "../../../../lib/persona";
import { genderLine, genders } from "../../../../lib/taste";
import { sql } from "drizzle-orm";
import { mains } from "../../../../lib/budget";
import { z } from "zod";
import { owner, database } from "../../../../lib/history";
import {
  identity,
  problems,
  pictures,
  field,
  status,
  type Draft,
} from "../../../../lib/studio";
import { lookOf, named, spoken } from "../../../../lib/script";
import { shown } from "../../../../lib/rooms";
import { initial, slots } from "../../../../lib/stats";
const input = identity.extend({
  tier: tiers.optional(),
  summaryEvery: summaryEvery.default(defaultInterval),
  personaId: z.uuid().optional(),
  // A name for this story only, used without saving a persona.
  name: field(40).min(1).optional(),
  gender: z.enum(genders).optional(),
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
  const { id, version, preview, start, personaId, name, gender } = parsed.data;
  if (personaId && (name || gender)) return status(400);
  if (preview) {
    const allowed = await writer(req);
    if (allowed instanceof Response) return allowed;
    if (!allowed) return status(401);
  }
  const persona = personaId
    ? await personaText(user, personaId)
    : name
      ? name + genderLine(gender)
      : "";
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
    // Finished details are required for publication, not for a test.
    const errors = problems(d).filter(
      (p) => !preview || ["world", "cast", "starts"].includes(p),
    );
    if (errors.length)
      return Response.json({ problems: errors }, { status: 422 });
    const scenario = d.starts[start];
    if (!scenario) return status(400);
    const player = persona.split("\n")[0].trim() || "당신";
    const fill = (text: string) => named(text ?? "", player);
    if (!d.plot && parsed.data.tier) return status(400);
    const opening = {
      ...(d.plot ? { tier: parsed.data.tier ?? "standard" } : {}),
      workId: id,
      version,
      preview,
      start,
      prologue: fill(scenario.prologue ?? d.prologue),
      ...(d.tone ? { tone: d.tone } : {}),
      scenario: {
        title: scenario.title,
        scene: fill(scenario.scene),
        ...(scenario.choices?.some(Boolean)
          ? { choices: scenario.choices.filter(Boolean).map(fill) }
          : {}),
      },
      ...(scenario.prologue === undefined ? {} : { guided: true }),
      ...(d.ai ? { model: d.ai.model } : {}),
      ...d.direction,
    };
    const cast = d.cast.map(({ name, main, description, examples }) => ({
      name,
      ...(main ? { main } : {}),
      description: fill(description),
      ...(examples?.length ? { examples: examples.map(fill) } : {}),
    }));
    const tracked = slots(d.stats, d.cast);
    const settings = {
      stats: tracked,
      // Each line names a feeling, so that the speaker's picture can follow it.
      emotions: (d.emotions ?? []).filter((mood) =>
        d.cast.some((c) => c.visuals?.expressions.some((e) => e.mood === mood)),
      ),
      media: (d.media?.items ?? [])
        .filter((m) => m.use === "ai" && m.name)
        .map((m) => ({
          name: m.name,
          when: fill(
            d.media!.folders.find((f) => f.id === m.folder)?.when ?? "",
          ),
        })),
      sounds: (d.sounds?.items ?? [])
        .filter((s) => s.use === "ai")
        .map((s) => ({
          name: s.name,
          kind: s.kind === "music" ? ("음악" as const) : ("효과음" as const),
          when: fill(s.when),
        })),
      effects: d.direction?.effects ?? false,
      minimal: d.ai?.minimal ?? false,
      dice: d.ai?.dice ?? null,
    };
    const conditional = (items: { content: string }[] = []) =>
      JSON.stringify(items.map((e) => ({ ...e, content: fill(e.content) })));
    const card =
      d.cast[0].name +
      "\n" +
      JSON.stringify({
        world: fill(d.world),
        cast,
        prologue: spoken(opening.prologue),
        scene: opening.scenario.scene,
      });
    const [chat] = await tx.execute(
      sql`insert into chats(owner_id,summary_every,persona,title,story,character_card,opening,visuals,initial_stats,media) values(${user},${parsed.data.summaryEvery},${persona},${d.title},true,${d.plot ? d.cast[0].name : card},${JSON.stringify(opening)}::jsonb,${JSON.stringify(lookOf(d))}::jsonb,${JSON.stringify(initial(tracked))}::jsonb,${JSON.stringify(pictures(d).all)}::jsonb) returning id`,
    );

    await tx.execute(
      sql`insert into chat_secrets(chat_id,prompt,lorebook,events,cast_data,settings) values(${chat.id},${JSON.stringify({ genre: d.plot ? d.genre : undefined, plot: d.plot, secretPrompt: fill(d.secretPrompt), style: fill(d.style), examples: d.examples, world: fill(d.world), lead: cast[0], mains: mains(cast).slice(1) })},${conditional(d.lorebook)}::jsonb,${conditional(d.events)}::jsonb,${JSON.stringify(cast)}::jsonb,${JSON.stringify(d.stats || d.ai || d.emotions?.length ? settings : {})}::jsonb)`,
    );
    return Response.json({ ...chat, opening: shown(opening) }, { status: 201 });
  });
}

export const POST = protectedRoute(handlePOST);
