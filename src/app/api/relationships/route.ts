import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import { relation } from "../../../lib/character";
import type { Settings } from "../../../lib/context";
import { coerce } from "../../../lib/stats";
import { room, path, current, values, lock } from "../../../lib/rooms";
const status = (n: number) => new Response(null, { status: n });
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const chatId = new URL(req.url).searchParams.get("chatId");
  if (!z.uuid().safeParse(chatId).success) return status(400);
  return database().transaction(async (tx) => {
    const r = await room(tx, user, chatId!);
    if (!r) return status(404);
    const rows = await path(tx, r);
    return Response.json({
      head: r.head,
      relationship: current(r, rows),
      history: rows.map((t) => ({
        turnId: t.request_id,
        relationship: t.relation ?? r.initial_relation,
      })),
    });
  });
}
const edit = z.strictObject({
  chatId: z.uuid(),
  expectedHead: z.uuid().nullable(),
  changes: relation.partial().refine((v) => Object.keys(v).length > 0),
});
// Authors may set any stat while testing their own draft.
const probe = z.strictObject({
  chatId: z.uuid(),
  expectedHead: z.uuid().nullable(),
  stats: z
    .record(z.string().max(80), z.union([z.number(), z.string().max(200)]))
    .refine((v) => Object.keys(v).length > 0),
});
async function setStats(user: string, data: z.infer<typeof probe>) {
  const { chatId, expectedHead, stats } = data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const r = await room(tx, user, chatId);
    if (!r?.opening?.preview) return status(404);
    if (r.head !== expectedHead) return status(409);
    const [busy] = await tx.execute(
      sql`select 1 from chat_turns where chat_id=${chatId} and status='pending' and created_at>now()-interval '2 minutes'`,
    );
    if (busy) return status(409);
    const [secret] = await tx.execute<{ settings: Partial<Settings> }>(
      sql`select settings from chat_secrets where chat_id=${chatId}`,
    );
    const next = { ...values(r, await path(tx, r)) };
    for (const [id, value] of Object.entries(stats)) {
      const s = secret?.settings.stats?.find((x) => x.id === id);
      const v = s ? coerce(s, value) : null;
      if (v === null) return status(400);
      next[id] = v;
    }
    await tx.execute(
      r.head
        ? sql`update chat_turns set stats=${JSON.stringify(next)}::jsonb where chat_id=${chatId} and request_id=${r.head} and owner_id=${user}`
        : sql`update chats set initial_stats=${JSON.stringify(next)}::jsonb where id=${chatId} and owner_id=${user}`,
    );
    return Response.json({ head: r.head, stats: next });
  });
}
async function handlePATCH(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const body = await req.json().catch(() => null);
  const test = probe.safeParse(body);
  if (test.success) return setStats(user, test.data);
  const data = edit.safeParse(body);
  if (!data.success) return status(400);
  const { chatId, expectedHead, changes } = data.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const r = await room(tx, user, chatId);
    if (!r) return status(404);
    if (r.opening?.tier) return status(403);
    if (r.head !== expectedHead) return status(409);
    // A shared ancestor must remain immutable for every existing descendant.
    const busy =
      await tx.execute(sql`select 1 from chat_turns where chat_id=${chatId} and
 ((status='pending' and created_at>now()-interval '2 minutes') or
 (status='complete' and parent_id is not distinct from ${r.head}::uuid)) limit 1`);
    if (busy.length) return status(409);
    const next = { ...current(r, await path(tx, r)), ...changes };
    if (r.head)
      await tx.execute(
        sql`update chat_turns set relation=${JSON.stringify(next)}::jsonb where chat_id=${chatId} and request_id=${r.head} and owner_id=${user}`,
      );
    else
      await tx.execute(
        sql`update chats set initial_relation=${JSON.stringify(next)}::jsonb where id=${chatId} and owner_id=${user}`,
      );
    return Response.json({ head: r.head, relationship: next });
  });
}

export const GET = protectedRoute(handleGET);
export const PATCH = protectedRoute(handlePATCH);
