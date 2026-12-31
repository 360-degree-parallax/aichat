import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../lib/history";
import { status } from "../../../lib/studio";

const action = z.strictObject({
  id: z.uuid(),
  decision: z.enum(["dismiss", "remove"]),
});
async function moderate(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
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
        reports: await tx.execute(
          sql`select r.id,r.work_id,r.feedback_id,r.reason,r.evidence,r.created_at,r.edition,e.content->>'title' as title,e.content->>'intro' as intro from reports r left join editions e on e.work_id=r.work_id and e.version=r.edition where r.resolved_at is null order by r.created_at limit 100`,
        ),
      });
    if (!parsed.success) return status(400);
    const { id, decision } = parsed.data;
    const [report] = await tx.execute(
      sql`select * from reports where id=${id} for update`,
    );
    if (!report) return status(404);
    if (report.resolved_at) return status(409);
    if (decision === "remove") {
      const [removed] = await tx.execute(
        report.feedback_id
          ? sql`delete from feedback where id=${report.feedback_id} and work_id=${report.work_id} and body=${report.evidence} returning id`
          : sql`update works set suspended=true,published=null,version=version+1 where id=${report.work_id} and published=${report.edition} returning id`,
      );
      if (!removed) return status(409);
    }
    await tx.execute(
      sql`update reports set moderator=${user},decision=${decision},resolved_at=now() where id=${id}`,
    );
    await tx.execute(
      sql`insert into notifications(recipient,kind) values(${report.reader},${"report_" + decision})`,
    );
    return status(204);
  });
}
export { moderate as GET, moderate as PATCH };
