import { writes } from "../../../lib/originals";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy, reader } from "../../../lib/safety";
import { lockPair } from "../../../lib/rooms";
import { lock } from "../../../lib/rooms";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { owner, database } from "../../../lib/history";
import { field, status } from "../../../lib/studio";

const id = z.uuid().toLowerCase();
const action = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("profile"),
    nickname: field(24)
      .min(2)
      .regex(/^[\p{L}\p{N}_-]+$/u),
    bio: field(200).default(""),
  }),
  z.strictObject({
    kind: z.literal("persona"),
    id: id.optional(),
    name: field(40).min(1),
    description: field(2000).default(""),
  }),
  z.strictObject({ kind: z.literal("removePersona"), id }),
  z.strictObject({ kind: z.enum(["hideWork", "showWork"]), id }),
  z.strictObject({ kind: z.literal("block"), id }),
  z.strictObject({ kind: z.literal("unblock"), id }),
  z.strictObject({ kind: z.literal("read"), id }),
  z.strictObject({ kind: z.literal("readAll") }),
]);
async function handleGET(req: Request) {
  const target = new URL(req.url).searchParams.get("id");
  const user = target === null ? await owner(req) : await reader(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const db = database();
  if (target !== null) {
    if (!id.safeParse(target).success) return status(400);
    const [profile] = await db.execute(
      sql`select id,nickname,bio from profiles where id=${target} and not blocked(id,${user})`,
    );
    return profile ? Response.json(profile) : status(404);
  }
  const [profile] = await db.execute(
    sql`select nickname,bio from profiles where id=${user}`,
  );
  const personas = await db.execute(
    sql`select id,name,description from personas where owner_id=${user} order by name`,
  );
  const blocks = await db.execute(
    sql`select target,(select nickname from profiles where id=target) as nickname from blocks where owner_id=${user}`,
  );
  const notifications = await db.execute(
    // A notice and the post it is about are written in one go, at one time.
    sql`select n.id,n.actor,(select nickname from profiles where id=n.actor) as nickname,n.kind,n.work_id,w.draft->>'title' as title,coalesce(w.draft->>'cover',w.draft->'posters'->>0) as cover,f.body,f.rating,n.created_at,n.read_at
 from notifications n left join works w on w.id=n.work_id and w.owner_id=${user}
 left join lateral (select body,rating from feedback where n.kind in ('comment','review') and work_id=w.id and reader=n.actor and created_at=n.created_at and (rating is null)=(n.kind='comment') limit 1) f on true
 where n.recipient=${user} and (n.actor is null or not blocked(n.actor,${user})) order by n.created_at desc limit 100`,
  );
  return Response.json({
    id: user,
    profile: profile ?? null,
    studio: await writes(user),
    personas,
    blocks,
    hiddenWorks: await db.execute(
      sql`select work_id from hidden_works where owner_id=${user}`,
    ),
    notifications,
  });
}

async function handlePATCH(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  const d = parsed.data;
  const db = database();
  switch (d.kind) {
    case "hideWork": {
      const denied = await gatePolicy(user);
      if (denied) return denied;
      const [row] = await db.execute(
        sql`insert into hidden_works(owner_id,work_id) select ${user},id from works where id=${d.id} and published is not null and owner_id<>${user} and not blocked(owner_id,${user}) on conflict(owner_id,work_id) do update set work_id=excluded.work_id returning work_id`,
      );
      return status(row ? 204 : 404);
    }
    case "showWork":
      await db.execute(
        sql`delete from hidden_works where owner_id=${user} and work_id=${d.id}`,
      );
      return status(204);
    case "profile": {
      const deniedByPolicy = await gatePolicy(user);
      if (deniedByPolicy) return deniedByPolicy;
      const name = d.nickname.normalize("NFC");
      try {
        await db.execute(
          sql`insert into profiles(id,nickname,bio) values(${user},${name},${d.bio}) on conflict(id) do update set nickname=excluded.nickname,bio=excluded.bio`,
        );
      } catch (e) {
        if ((e as { cause?: { code?: string } }).cause?.code === "23505")
          return status(409);
        throw e;
      }
      return status(204);
    }
    case "persona": {
      return db.transaction(async (tx) => {
        await lock(tx, user);
        if (
          !d.id &&
          (
            await tx.execute(
              sql`select 1 from personas where owner_id=${user} offset 29 limit 1`,
            )
          ).length
        )
          return status(409);
        const [p] = await tx.execute(
          d.id
            ? sql`update personas set name=${d.name},description=${d.description} where owner_id=${user} and id=${d.id} returning id`
            : sql`insert into personas(owner_id,name,description) values(${user},${d.name},${d.description}) returning id`,
        );
        return p ? Response.json(p) : status(404);
      });
    }
    case "removePersona": {
      const [p] = await db.execute(
        sql`delete from personas where owner_id=${user} and id=${d.id} returning id`,
      );
      return status(p ? 204 : 404);
    }
    case "read": {
      const [n] = await db.execute(
        sql`update notifications set read_at=coalesce(read_at,now()) where recipient=${user} and id=${d.id} returning id`,
      );
      return status(n ? 204 : 404);
    }
    case "readAll":
      await db.execute(
        sql`update notifications set read_at=now() where recipient=${user} and read_at is null`,
      );
      return status(204);
    case "unblock":
      await db.execute(
        sql`delete from blocks where owner_id=${user} and target=${d.id}`,
      );
      return status(204);
    case "block":
      if (d.id === user) return status(400);
      return db.transaction(async (tx) => {
        await lockPair(tx, user, d.id);
        const [target] = await tx.execute(
          sql`select id from auth.users where id=${d.id} for key share`,
        );
        if (!target) return status(404);
        await tx.execute(
          sql`insert into blocks values(${user},${d.id}) on conflict do nothing`,
        );
        await tx.execute(
          sql`delete from follows where (reader=${user} and author=${d.id}) or (reader=${d.id} and author=${user})`,
        );
        return status(204);
      });
  }
}
async function handleDELETE(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const body = await req.json().catch(() => null);
  if (body?.confirm !== user) return status(400);
  if (
    (
      await database().execute(
        sql`select 1 from payment_orders where owner_id=${user} and (review_at is not null or remaining>0 or state in ('confirming','refunding')) limit 1`,
      )
    ).length
  )
    return status(409);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return status(503);
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await admin.auth.admin.deleteUser(user);
  return status(error ? 502 : 204);
}

export const GET = protectedRoute(handleGET);
export const PATCH = protectedRoute(handlePATCH);
export const DELETE = protectedRoute(handleDELETE);
