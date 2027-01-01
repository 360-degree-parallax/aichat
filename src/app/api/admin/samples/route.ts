import { labelDraft } from "../../../../lib/labeler";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../../lib/history";
import { access, environment } from "../../../../lib/admin";
import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { status } from "../../../../lib/studio";
import {
  draftSample,
  labels,
  scopeFor,
  fingerprint,
  similarity,
  analyze,
  taxonomy,
} from "../../../../lib/curation";

const version = { id: z.uuid(), revision: z.int().positive() };
const reason = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((x) => !x.includes("\0"));
const change = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("preview"), draft: draftSample }),
  z.strictObject({ action: z.literal("create"), draft: draftSample }),
  z.strictObject({
    action: z.literal("edit"),
    ...version,
    draft: draftSample,
    reason,
  }),
  z.strictObject({
    action: z.literal("approve"),
    ...version,
    labels,
    rightsConfirmed: z.literal(true),
    reason,
  }),
  z.strictObject({ action: z.enum(["reject", "archive"]), ...version, reason }),
]);
const filters = z.object({
  id: z.uuid().optional(),
  state: z.enum(["pending", "approved", "rejected", "archived"]).optional(),
  scope: z.string().max(80).optional(),
  axis: z
    .enum(
      Object.keys(taxonomy) as [
        keyof typeof taxonomy,
        ...(keyof typeof taxonomy)[],
      ],
    )
    .optional(),
  label: z.string().min(1).max(40).optional(),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
const json = (value: unknown, code = 200) =>
  Response.json(value, {
    status: code,
    headers: { "Cache-Control": "private, no-store" },
  });
async function handle(req: Request) {
  const user = await owner(req, true);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const env = environment();
  const body =
    req.method === "POST"
      ? change.safeParse(await req.json().catch(() => null))
      : null;
  const result = await database().transaction(async (tx) => {
    if (!(await access(tx, user)).prompts) return status(403);
    if (!body) {
      const q = filters.safeParse(
        Object.fromEntries(new URL(req.url).searchParams),
      );
      if (!q.success) return status(400);
      const { id, state, scope, offset, axis, label } = q.data;
      if (
        (axis || label) &&
        (!axis || !label || !taxonomy[axis].some((x) => x === label))
      )
        return status(400);
      const items =
        await tx.execute(sql`select * from style_library where environment=${env}
 ${id ? sql`and id=${id}` : sql``} ${state ? sql`and state=${state}` : sql``} ${scope ? sql`and scope=${scope}` : sql``}
 ${axis ? sql`and labels @> ${JSON.stringify({ [axis]: [label] })}::jsonb` : sql``}
 order by updated_at desc,id limit 51 offset ${offset}`);
      const reviews =
        id && items.length
          ? await tx.execute(
              sql`select * from style_reviews where sample_id=${id} order by revision desc limit 100`,
            )
          : [];
      return json({
        env,
        taxonomy,
        items: items.slice(0, 50),
        hasMore: items.length > 50,
        reviews,
      });
    }
    if (!body.success) return status(400);
    const b = body.data;
    if (b.action !== "preview")
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"styles:" + env}))`,
      );
    const id = "id" in b ? b.id : crypto.randomUUID();
    const [prev] =
      "revision" in b
        ? await tx.execute(
            sql`select * from style_library where environment=${env} and id=${id} for update`,
          )
        : [];
    if ("revision" in b && (!prev || prev.revision !== b.revision))
      return status(409);
    if (
      (b.action === "approve" || b.action === "reject") &&
      prev.state !== "pending"
    )
      return status(409);
    if (b.action === "archive" && prev.state !== "approved") return status(409);
    const draft = "draft" in b ? b.draft : draftSample.parse(prev.draft);
    const scope = scopeFor(draft.target);
    const work = draft.target.kind === "work" ? draft.target.workId : null;
    if (
      work &&
      !(await tx.execute(sql`select 1 from works where id=${work} for share`))
        .length
    )
      return status(422);
    const key = fingerprint(draft.sample.text);
    const suggestions =
      "draft" in b ? analyze(draft.sample.text) : prev.suggestions;
    if (b.action !== "archive" && b.action !== "reject") {
      const candidates = await tx.execute<{
        id: string;
        scope: string;
        fingerprint: string;
        text: string;
      }>(sql`
 select id,scope,fingerprint,draft->'sample'->>'text' as text from style_library
 where environment=${env} and id<>${id} and state in ('approved','pending')
 and (scope=${scope} or fingerprint=${key})`);
      const duplicates = candidates
        .map((x) => ({
          id: x.id,
          exact: x.fingerprint === key,
          score: similarity(draft.sample.text, x.text),
        }))
        .filter((x) => x.exact || x.score >= 0.85);
      if (b.action === "preview")
        return json({ scope, suggestions, duplicates, taxonomy });
      if (duplicates.length)
        return json({ error: "duplicate", duplicates }, 409);
      if (candidates.filter((x) => x.scope === scope).length >= 200)
        return json({ error: "scope_limit" }, 422);
    }
    const state =
      b.action === "approve"
        ? "approved"
        : b.action === "reject"
          ? "rejected"
          : b.action === "archive"
            ? "archived"
            : "pending";
    const confirmed = b.action === "approve" ? b.labels : null;
    const [row] =
      await tx.execute(sql`insert into style_library(id,environment,scope,work_id,state,fingerprint,draft,suggestions,labels)
 values(${id},${env},${scope},${work},${state},${key},${JSON.stringify(draft)}::jsonb,${JSON.stringify(suggestions)}::jsonb,${confirmed ? JSON.stringify(confirmed) : null}::jsonb)
 on conflict(id) do update set revision=style_library.revision+1,scope=excluded.scope,work_id=excluded.work_id,state=excluded.state,fingerprint=excluded.fingerprint,draft=excluded.draft,suggestions=excluded.suggestions,labels=excluded.labels,updated_at=now()
 returning *`);
    await tx.execute(
      sql`insert into style_reviews(sample_id,revision,actor,action,reason) values(${id},${row.revision},${user},${b.action},${"reason" in b ? b.reason : "등록"})`,
    );
    const code = b.action === "create" ? 201 : 200;
    if (state === "pending" && process.env.STYLE_LABEL_MODE === "haiku")
      return { draft, row, code };
    return json(row, code);
  });
  if (result instanceof Response) return result;
  const { row, draft, code } = result;
  const ai = await labelDraft(draft, req.signal);
  const [updated] = await database().execute(
    sql`update style_library set suggestions=suggestions || ${JSON.stringify({ ai })}::jsonb where environment=${env} and id=${row.id} and revision=${row.revision} and state='pending' returning *`,
  );
  return updated ? json(updated, code) : status(409);
}
export const GET = protectedRoute(handle);
export const POST = protectedRoute(handle);
