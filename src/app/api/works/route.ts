import { discover } from "../../../lib/discover";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../lib/history";
import { lock, type Tx } from "../../../lib/rooms";

// Drafts may only point at images their author uploaded.
async function owned(tx: Tx, user: string, d: Draft) {
  const refs = assetRefs(d);
  if (!refs.length) return true;
  const assets = await tx.execute(
    sql`select id,kind,transparent from assets where owner_id=${user} and id in (${sql.join(
      refs.map((r) => sql`${r.id}`),
      sql`,`,
    )})`,
  );
  return refs.every((r) =>
    assets.some(
      (a) =>
        a.id === r.id &&
        (!r.kind || a.kind === r.kind) &&
        (!r.transparent || a.transparent),
    ),
  );
}
import {
  identity,
  draft,
  problems,
  assetRefs,
  status,
  field,
  type Draft,
} from "../../../lib/studio";

export async function GET(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const q = new URL(req.url).searchParams;
  const id = q.get("id");
  if (id !== null && !z.uuid().safeParse(id).success) return status(400);
  const db = database();
  if (q.get("scope") === "public") return discover(user, q);
  if (!id)
    return Response.json({
      works: await db.execute(
        sql`select id,version,published,draft->>'title' as title from works where owner_id=${user} order by updated_at desc`,
      ),
    });
  const [work] = await db.execute<{
    draft: Draft;
  }>(sql`select id,version,draft,published,
 (select coalesce(jsonb_agg(jsonb_build_object('version',version,'summary',summary) order by version desc),'[]') from editions where work_id=w.id) as editions
 from works w where owner_id=${user} and id=${id}`);
  return work
    ? Response.json({ ...work, problems: problems(work.draft) })
    : status(404);
}

export async function POST(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const data = draft.safeParse(await req.json().catch(() => null));
  if (!data.success) return status(400);
  return database().transaction(async (tx) => {
    await lock(tx, user);
    if (!(await owned(tx, user, data.data))) return status(400);
    const [work] = await tx.execute(
      sql`insert into works(owner_id,draft) values(${user},${JSON.stringify(data.data)}::jsonb) returning id,version,draft,published`,
    );
    return Response.json(work, { status: 201 });
  });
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
  const user = await owner(req);
  if (!user) return status(401);
  const body = await req.json().catch(() => null);
  const parsed = (
    req.method === "DELETE"
      ? identity.transform((v) => ({ ...v, action: "delete" as const }))
      : action
  ).safeParse(body);
  if (!parsed.success) return status(400);
  const data = parsed.data;
  const { id, version } = data;
  return database().transaction(async (tx) => {
    // Same lock as asset deletion, so a referenced image cannot vanish mid-save.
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
      // Once the row is gone nothing marks the pictures as removed.
      if (work.suspended)
        await tx.execute(
          sql`update chats set visuals=null where opening->>'workId'=${id}`,
        );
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
        const errors = problems(content);
        if (errors.length)
          return Response.json({ problems: errors }, { status: 422 });
        await tx.execute(
          sql`insert into editions(work_id,version,content,summary) values(${id},${version},${JSON.stringify(content)}::jsonb,${data.summary})`,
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
export { modify as PATCH, modify as DELETE };
