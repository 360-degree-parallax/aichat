import { catalog } from "../../../lib/originals";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { lockPair } from "../../../lib/rooms";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import { field, status } from "../../../lib/studio";

const work = z.strictObject({ workId: z.uuid() });
const mark = work.extend({ kind: z.enum(["like", "bookmark"]) });
const follow = z.strictObject({ kind: z.literal("follow"), author: z.uuid() });
const feedback = work.extend({
  kind: z.literal("comment"),
  body: field(1000).min(1),
});
const create = z.union([
  mark,
  follow,
  feedback,
  feedback.extend({ kind: z.literal("review"), rating: z.int().min(1).max(5) }),
  work.extend({
    kind: z.literal("report"),
    feedbackId: z.uuid().optional(),
    reason: field(500).min(1),
  }),
]);
const remove = z.union([
  mark,
  follow,
  z.strictObject({ kind: z.literal("feedback"), id: z.uuid() }),
]);

async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const data = work
    .extend({
      offset: z.coerce.number().int().min(0).max(100000).default(0),
      sort: z.enum(["new", "old", "rating"]).default("new"),
    })
    .safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!data.success) return status(400);
  const { workId, offset, sort } = data.data;
  const order = {
    new: sql``,
    old: sql`f.created_at,`,
    rating: sql`f.rating desc nulls last,`,
  }[sort];
  const feedback = await database()
    .execute(sql`select f.id,f.reader as author,(select nickname from profiles where id=f.reader) as nickname,f.body,f.rating,f.created_at,f.reader=${user} as mine,f.reader=w.owner_id as writer
 from feedback f join works w on w.id=f.work_id where not blocked(f.reader,${user}) and ${catalog(sql`w.owner_id`)} and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id) and w.published is not null and w.id=${workId}
 order by ${order} f.created_at desc,f.id limit 30 offset ${offset}`);
  return Response.json({ feedback });
}

async function handlePOST(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const input = create.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const d = input.data;
  return database().transaction(async (tx) => {
    if (d.kind === "follow") {
      if (d.author.toLowerCase() === user) return status(400);
      await lockPair(tx, user, d.author);
      const [author] = await tx.execute(
        sql`select id from works where owner_id=${d.author} and ${catalog(sql`owner_id`)} and not blocked(owner_id,${user}) and not work_hidden(${user},id) and published is not null limit 1 for share`,
      );
      if (!author) return status(404);
      await tx.execute(
        sql`insert into follows(reader,author) values(${user},${d.author}) on conflict do nothing`,
      );
      return status(204);
    }
    const id = d.workId;
    const [item] = await tx.execute(
      sql`select owner_id,published from works where ${catalog(sql`owner_id`)} and not blocked(owner_id,${user}) and not work_hidden(${user},id) and id=${id} and published is not null for share`,
    );
    if (!item) return status(404);
    if (item.owner_id === user && (d.kind === "like" || d.kind === "review"))
      return status(403);
    switch (d.kind) {
      case "like":
      case "bookmark":
        await tx.execute(
          sql`insert into marks(work_id,reader,kind) values(${id},${user},${d.kind}) on conflict do nothing`,
        );
        return status(204);
      case "report": {
        if (!d.feedbackId && item.owner_id === user) return status(403);
        await lockPair(tx, user, user);
        if (
          (
            await tx.execute(
              sql`select 1 from reports where reader=${user} and created_at>now()-interval '24 hours' offset 19 limit 1`,
            )
          ).length
        )
          return status(429);
        let evidence = null;
        if (d.feedbackId) {
          const [post] = await tx.execute(
            sql`select body from feedback where reader<>${user} and not blocked(reader,${user}) and work_id=${id} and id=${d.feedbackId}`,
          );
          if (!post) return status(404);
          evidence = post.body;
        }
        await tx.execute(
          sql`insert into reports(edition,reader,work_id,feedback_id,reason,evidence) values(${item.published},${user},${id},${d.feedbackId ?? null},${d.reason},${evidence}) on conflict do nothing`,
        );
        return status(204);
      }
      default: {
        const [post] =
          await tx.execute(sql`insert into feedback(work_id,reader,body,rating) values(${id},${user},${d.body},${d.kind === "review" ? d.rating : null})
 on conflict(work_id,reader) where rating is not null do update set body=excluded.body,rating=excluded.rating returning id`);
        return Response.json(post);
      }
    }
  });
}

async function handleDELETE(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const input = remove.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const d = input.data;
  const db = database();
  if (d.kind === "feedback") {
    const [post] = await db.execute(
      sql`delete from feedback where reader=${user} and id=${d.id} returning id`,
    );
    return status(post ? 204 : 404);
  }
  if (d.kind === "follow")
    await db.execute(
      sql`delete from follows where reader=${user} and author=${d.author}`,
    );
  else
    await db.execute(
      sql`delete from marks where reader=${user} and work_id=${d.workId} and kind=${d.kind}`,
    );
  return status(204);
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(handlePOST);
export const DELETE = protectedRoute(handleDELETE);
