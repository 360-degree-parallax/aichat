import { writer } from "../../../lib/originals";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { lock, type Tx } from "../../../lib/rooms";
import type { Visuals } from "../../../lib/character";
async function valid(tx: Tx, user: string, v?: Visuals) {
  if (!v) return true;
  const refs = [
    { id: v.portrait, kind: "portrait" },
    { id: v.background, kind: "background" },
    ...v.expressions.map((e) => ({ id: e.assetId, kind: "expression" })),
    ...v.scenes.map((e) => ({ id: e.assetId, kind: "background" })),
  ].filter((r) => r.id);
  if (!refs.length) return true;
  const assets = await tx.execute(
    sql`select id,kind from assets where owner_id=${user} and id in (${sql.join(
      refs.map((r) => sql`${r.id}`),
      sql`,`,
    )})`,
  );
  return refs.every((r) =>
    assets.some((a) => a.id === r.id && a.kind === r.kind),
  );
}
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../lib/history";
import {
  profile,
  legacyProfile,
  cardBudget,
  type Character,
} from "../../../lib/character";
const status = (n: number) => new Response(null, { status: n });
async function handleGET(req: Request) {
  const user = req.method === "GET" ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const id = new URL(req.url).searchParams.get("id");
  if (id !== null) {
    if (!z.uuid().safeParse(id).success) return status(400);
    const [item] = await database().execute(
      sql`select id,version,profile from characters where owner_id=${user} and id=${id}`,
    );
    return item ? Response.json(item) : status(404);
  }
  const characters = await database().execute(
    sql`select id,version,profile->>'name' as name from characters where owner_id=${user} order by updated_at desc`,
  );
  return Response.json({ characters });
}
async function handlePOST(req: Request) {
  const user = req.method === "GET" ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const parsed = profile.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return status(400);
  return database().transaction(async (tx) => {
    await lock(tx, user);
    if (!(await valid(tx, user, parsed.data.visuals))) return status(400);
    const [item] = await tx.execute(
      sql`insert into characters(owner_id,profile) values(${user},${JSON.stringify(parsed.data)}::jsonb) returning id,version,profile`,
    );
    return Response.json(
      { ...item, budget: cardBudget(parsed.data) },
      { status: 201 },
    );
  });
}
const identity = z.strictObject({ id: z.uuid(), version: z.int().positive() });
// Validate the merged profile so omitted optional fields never reset to defaults.
const update = identity.extend({
  changes: z
    .record(z.string(), z.unknown())
    .refine((v) => Object.keys(v).length > 0),
});
async function modify(req: Request) {
  const user = req.method === "GET" ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const remove = req.method === "DELETE";
  const body = await req.json().catch(() => null);
  const data = remove ? identity.safeParse(body) : update.safeParse(body);
  if (!data.success) return status(400);
  const { id, version } = data.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const [item] = await tx.execute<Character>(
      sql`select id,version,profile from characters where owner_id=${user} and id=${id} for update`,
    );
    if (!item) return status(404);
    if (item.version !== version) return status(409);
    if (remove) {
      await tx.execute(
        sql`delete from characters where owner_id=${user} and id=${id}`,
      );
      return status(204);
    }
    const merged = (
      Object.hasOwn(body.changes, "lorebook") ? profile : legacyProfile
    ).safeParse({ ...item.profile, ...body.changes });
    if (!merged.success || !(await valid(tx, user, merged.data.visuals)))
      return status(400);
    const [saved] = await tx.execute(
      sql`update characters set profile=${JSON.stringify(merged.data)}::jsonb,version=version+1,updated_at=now() where owner_id=${user} and id=${id} returning id,version,profile`,
    );
    return Response.json({ ...saved, budget: cardBudget(merged.data) });
  });
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(handlePOST);
export const PATCH = protectedRoute(modify);
export const DELETE = protectedRoute(modify);
