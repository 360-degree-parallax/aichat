import { writer } from "../../../lib/originals";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy, reader } from "../../../lib/safety";
import { usage, leadText } from "../../../lib/budget";
import { lock, type Tx } from "../../../lib/rooms";
import { publicModel } from "../../../lib/models";
import { quote } from "../../../lib/pricing";
import { discover } from "../../../lib/discover";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { database } from "../../../lib/history";
import {
  identity,
  draft,
  problems,
  unready,
  pictures,
  places,
  status,
  field,
  type Draft,
} from "../../../lib/studio";

async function handleGET(req: Request) {
  const q = new URL(req.url).searchParams;
  const open = q.get("scope") === "public";
  const user = open ? await reader(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = open ? null : await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const id = q.get("id");
  if (id !== null && !z.uuid().safeParse(id).success) return status(400);
  const db = database();
  if (open) return discover(user, q);
  if (!id)
    return Response.json({
      works: await db.execute(
        sql`select id,version,published,updated_at,draft->>'title' as title,coalesce(draft->'posters'->>0,draft->>'cover') as cover,draft->>'intro' as intro,(select count(*)::int from editions where work_id=works.id) as editions,(select count(*)::int from editions where work_id=works.id and version<=works.published) as edition,(select coalesce(jsonb_agg(jsonb_build_object('name',c->>'name','portrait',c->'visuals'->>'portrait')),'[]') from jsonb_array_elements(coalesce(draft->'cast','[]')) c) as cast from works where owner_id=${user} order by updated_at desc`,
      ),
    });
  const [work] = await db.execute<{
    draft: Draft;
  }>(sql`select id,version,draft,published,
 (select coalesce(jsonb_agg(jsonb_build_object('version',version,'summary',summary,'created_at',created_at) order by version desc),'[]') from editions where work_id=w.id) as editions,
 (select coalesce(jsonb_agg(distinct opening->'scenario'->>'title'),'[]') from chats where owner_id=${user} and lower(opening->>'workId')=w.id::text and opening->>'preview'='true' and head is not null) as played
 from works w where owner_id=${user} and id=${id}`);
  return work
    ? Response.json({
        ...work,
        draft: work.draft.ai
          ? {
              ...work.draft,
              ai: { ...work.draft.ai, model: publicModel(work.draft.ai.model) },
            }
          : work.draft,
        budget: usage(work.draft, leadText(work.draft.cast[0])),
        problems: unready(work.draft),
        // What the first answer costs, shown before anything is sent.
        prices: quote([]).prices,
      })
    : status(404);
}

async function handlePOST(req: Request) {
  const user = await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const data = draft.safeParse(await req.json().catch(() => null));
  if (!data.success) return status(400);
  if (data.data.plot) {
    const grant = await writer(req, true);
    if (grant instanceof Response) return grant;
    if (!grant) return status(401);
  }
  return database().transaction(async (tx) => {
    await lock(tx, user);
    if (!(await owned(tx, user, data.data))) return status(400);
    const [work] = await tx.execute(
      sql`insert into works(owner_id,draft) values(${user},${JSON.stringify(data.data)}::jsonb) returning id,version,draft,published`,
    );
    return Response.json(work, { status: 201 });
  });
}

// Another account's image would stay broken for every reader.
async function owned(tx: Tx, user: string, d: Draft) {
  const ids = pictures(d).all;
  if (!ids.length) return true;
  const [{ n }] = await tx.execute<{ n: number }>(
    sql`select count(*)::int n from assets where owner_id=${user} and id in (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`,`,
    )})`,
  );
  return n === ids.length;
}
const action = z.union([
  identity.extend({ action: z.literal("save"), draft }),
  identity.extend({
    action: z.literal("publish"),
    summary: field(500).min(1),
    rightsConfirmed: z.literal(true),
  }),
  identity.extend({ action: z.literal("withdraw") }),
  identity.extend({
    action: z.literal("rollback"),
    edition: z.int().positive(),
  }),
]);
async function modify(req: Request) {
  const user = await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const body = await req.json().catch(() => null);
  const parsed = (
    req.method === "DELETE"
      ? identity.transform((v) => ({ ...v, action: "delete" as const }))
      : action
  ).safeParse(body);
  if (!parsed.success) return status(400);
  const data = parsed.data;
  if (data.action === "save" && data.draft.plot) {
    const grant = await writer(req, true);
    if (grant instanceof Response) return grant;
    if (!grant) return status(401);
  }
  const { id, version } = data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const [work] = await tx.execute<{
      version: number;
      draft: Draft;
      suspended: boolean;
      published: number | null;
    }>(
      sql`select version,draft,published,suspended from works where owner_id=${user} and id=${id} for update`,
    );
    if (!work) return status(404);
    if (work.version !== version) return status(409);
    if (data.action === "delete") {
      if (work.published !== null) return status(409);
      await tx.execute(sql`delete from works where id=${id}`);
      return status(204);
    }
    if (
      work.suspended &&
      (data.action === "publish" || data.action === "rollback")
    )
      return status(403);
    let published = work.published;
    let content = work.draft;
    switch (data.action) {
      case "save":
        if (!(await owned(tx, user, data.draft))) return status(400);
        content = data.draft;
        break;
      case "withdraw":
        published = null;
        break;
      case "rollback": {
        const [edition] = await tx.execute(
          sql`select 1 from editions where work_id=${id} and version=${data.edition}`,
        );
        if (!edition) return status(404);
        published = data.edition;
        break;
      }
      case "publish": {
        const errors = unready(content);
        if (errors.length)
          return Response.json({ problems: errors }, { status: 422 });
        await tx.execute(
          sql`insert into editions(work_id,version,content,summary,assets,places) values(${id},${version},${JSON.stringify(content)}::jsonb,${data.summary},${JSON.stringify(pictures(content).open)}::jsonb,${JSON.stringify(places(content))}::jsonb)`,
        );
        published = version;
        break;
      }
    }
    const [result] = await tx.execute(
      sql`update works set version=version+1,draft=${JSON.stringify(content)}::jsonb,published=${published},updated_at=now() where id=${id} returning id,version,published`,
    );
    return Response.json(result);
  });
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(handlePOST);
export const PATCH = protectedRoute(modify);
export const DELETE = protectedRoute(modify);
