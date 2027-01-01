import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { lock } from "../../../lib/rooms";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../lib/history";
import { status } from "../../../lib/studio";

const reason = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine((s) => !s.includes("\0"));
const action = z.union([
  z.strictObject({
    id: z.uuid(),
    decision: z.enum(["dismiss", "remove"]),
    reason: reason.optional(),
  }),
  z.strictObject({
    id: z.uuid(),
    decision: z.literal("suspend"),
    days: z.literal([1, 7, 30]),
    reason,
  }),
  z.strictObject({ id: z.uuid(), decision: z.literal("lift"), reason }),
]);
async function moderate(req: Request) {
  const user = await owner(req, true);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const parsed =
    req.method === "PATCH"
      ? action.safeParse(await req.json().catch(() => null))
      : null;
  return database().transaction(async (tx) => {
    const [admin] = await tx.execute(
      sql`select id from moderators where id=${user} for share`,
    );
    if (!admin) return status(403);
    if (!parsed)
      return Response.json({
        suspensions: await tx.execute(
          sql`select id,target,reason,created_at,until_at from suspensions where lifted_at is null and until_at>now() order by until_at`,
        ),
        reports: await tx.execute(
          sql`select r.id,r.work_id,r.feedback_id,r.reason,r.evidence,r.created_at,r.edition,e.content->>'title' as title,e.content->>'intro' as intro from reports r left join editions e on e.work_id=r.work_id and e.version=r.edition where r.resolved_at is null order by r.created_at limit 100`,
        ),
      });
    if (!parsed.success) return status(400);
    const { id, decision } = parsed.data;
    if (decision === "lift") {
      const [row] = await tx.execute(
        sql`update suspensions set lifted_at=now(),lifted_by=${user},lift_reason=${parsed.data.reason} where id=${id} and lifted_at is null and until_at>now() returning target`,
      );
      if (!row) return status(409);
      await tx.execute(
        sql`insert into notifications(recipient,kind) values(${row.target},'restriction_lifted')`,
      );
      return status(204);
    }
    const [report] = await tx.execute(
      sql`select * from reports where id=${id} for update`,
    );
    if (!report) return status(404);
    if (report.resolved_at) return status(409);
    if (parsed.data.decision === "suspend") {
      const [target] = await tx.execute<{ id: string }>(
        report.feedback_id
          ? sql`select reader id from feedback where id=${report.feedback_id} and work_id=${report.work_id} and body=${report.evidence} for share`
          : sql`select owner_id id from works where id=${report.work_id} and published=${report.edition} for share`,
      );
      if (!target) return status(409);
      if (
        target.id === user ||
        report.reader === user ||
        report.reader === target.id
      )
        return status(403);
      await lock(tx, target.id);
      if (
        (
          await tx.execute(
            sql`select 1 where restricted_account(${target.id}) or exists(select from moderators where id=${target.id}) or exists(select from admin_access where id=${target.id})`,
          )
        ).length
      )
        return status(409);
      await tx.execute(
        sql`insert into suspensions(target,actor,report_id,reason,until_at) values(${target.id},${user},${id},${parsed.data.reason},now()+make_interval(days=>${parsed.data.days}))`,
      );
      await tx.execute(
        sql`insert into notifications(recipient,kind) values(${target.id},'restricted')`,
      );
    }
    if (decision === "remove") {
      const [removed] = await tx.execute(
        report.feedback_id
          ? sql`delete from feedback where id=${report.feedback_id} and work_id=${report.work_id} and body=${report.evidence} returning id`
          : sql`update works set suspended=true,published=null,version=version+1 where id=${report.work_id} and published=${report.edition} returning id`,
      );
      if (!removed) return status(409);
    }
    await tx.execute(
      sql`update reports set resolution=${parsed.data.reason ?? null},moderator=${user},decision=${decision},resolved_at=now() where id=${id}`,
    );
    await tx.execute(
      sql`insert into notifications(recipient,kind) values(${report.reader},${"report_" + decision})`,
    );
    return status(204);
  });
}

export const GET = protectedRoute(moderate);
export const PATCH = protectedRoute(moderate);
