import { forbiddenRequest } from "../../../lib/chatGuard";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { personaText } from "../../../lib/persona";
import { database, owner } from "../../../lib/history";
import { defaultInterval } from "../../../lib/cadence";
import { room, lock, shown, summaryEvery, type Room } from "../../../lib/rooms";
import { z } from "zod";
import { sql } from "drizzle-orm";
const field = (n: number) =>
  z
    .string()
    .trim()
    .max(n)
    .refine((v) => !v.includes("\0"));
const create = z
  .object({
    title: field(80),
    summaryEvery: summaryEvery.default(defaultInterval),
    story: z.boolean().default(false),
    character: field(20000).optional(),
    characterId: z.uuid().optional(),
    personaId: z.uuid().optional(),
    persona: field(2000).default(""),
    pinned: field(4000).default(""),
  })
  .strict()
  .refine(
    (v) =>
      v.title && (v.characterId ? v.character === undefined : !!v.character),
  );
const edit = z
  .object({
    chatId: z.uuid(),
    summaryEvery: summaryEvery.optional(),
    head: z.uuid().nullable().optional(),
    pinned: field(4000).optional(),
  })
  .strict();
const status = (code: number) => new Response(null, { status: code });
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const chats = await database().execute<Pick<Room, "opening">>(
    sql`select id,summary_every,opening,story,title,head,is_default from chats where owner_id=${user} order by created_at desc`,
  );
  return Response.json({
    chats: chats.map((c) => ({ ...c, opening: shown(c.opening) })),
  });
}
async function handlePOST(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const data = create.safeParse(await req.json().catch(() => null));
  if (!data.success) return status(400);
  const { story, title, character, characterId, personaId, pinned } = data.data;
  if (personaId && data.data.persona) return status(400);
  const persona = personaId
    ? await personaText(user, personaId)
    : data.data.persona;
  if (persona === null) return status(404);
  if ([persona, pinned, character].some((v) => v && forbiddenRequest(v)))
    return status(422);
  if (characterId) {
    return database().transaction(async (tx) => {
      await lock(tx, user);
      const [created] =
        await tx.execute(sql`insert into chats(owner_id,summary_every,story,title,character_card,persona,pinned,character_id,character_version,lorebook,initial_relation,relation_rules,visuals)
 select owner_id,${data.data.summaryEvery},${story},${title},concat(profile->>'name',chr(10),profile->>'description'),${persona},${pinned},id,version,profile->'lorebook',profile->'initial',profile->'rules',profile->'visuals'
 from characters where id=${characterId} and owner_id=${user} returning id,character_version`);
      if (created)
        await tx.execute(
          sql`insert into chat_secrets(chat_id,prompt) select ${created.id},jsonb_build_object('world',profile->'world','style',profile->'style','examples',profile->'examples','secretPrompt',profile->'secretPrompt')::text from characters where id=${characterId} and owner_id=${user} and (coalesce(profile->>'world','')<>'' or coalesce(profile->>'style','')<>'' or coalesce(profile->>'secretPrompt','')<>'' or jsonb_array_length(profile->'examples')>0)`,
        );
      return created ? Response.json(created, { status: 201 }) : status(404);
    });
  }
  const [r] = await database().execute(
    sql`insert into chats(owner_id,summary_every,story,title,character_card,persona,pinned) values(${user},${data.data.summaryEvery},${story},${title},${character},${persona},${pinned}) returning id`,
  );
  return Response.json(r, { status: 201 });
}
async function modify(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const data = edit.safeParse(await req.json().catch(() => null));
  if (!data.success) return status(400);
  const { chatId, head, pinned } = data.data;
  if (pinned && forbiddenRequest(pinned)) return status(422);
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const r = await room(tx, user, chatId);
    if (!r) return status(404);
    if (
      (
        await tx.execute(
          sql`select 1 from chat_turns where chat_id=${chatId} and status='pending' and created_at>now()-interval '2 minutes'`,
        )
      ).length
    )
      return status(409);
    if (req.method === "DELETE") {
      await tx.execute(
        sql`delete from chats where owner_id=${user} and id=${chatId}`,
      );
      return status(204);
    }
    if (
      data.data.summaryEvery === undefined &&
      head === undefined &&
      pinned === undefined
    )
      return status(400);
    if (
      head &&
      !(
        await tx.execute(
          sql`select 1 from chat_turns where chat_id=${chatId} and request_id=${head} and status='complete'`,
        )
      ).length
    )
      return status(404);
    await tx.execute(
      sql`update chats set summary_every=${data.data.summaryEvery ?? r.summary_every},head=${head === undefined ? r.head : head},pinned=${pinned ?? r.pinned} where id=${chatId} and owner_id=${user}`,
    );
    return status(204);
  });
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(handlePOST);
export const PATCH = protectedRoute(modify);
export const DELETE = protectedRoute(modify);
