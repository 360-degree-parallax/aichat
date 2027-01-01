import { sql } from "drizzle-orm";
import { database, owner } from "./history";
import { z } from "zod";

// Only local mock development retains the legacy open studio by default.
export function originals() {
  return (
    process.env.ORIGINALS_ONLY !== "false" &&
    (process.env.ORIGINALS_ONLY !== undefined ||
      process.env.CHAT_MODE === "claude" ||
      !/^http:\/\/(localhost|127\.0\.0\.1):/.test(
        process.env.NEXT_PUBLIC_SUPABASE_URL || "",
      ))
  );
}
export function catalog(author: ReturnType<typeof sql>) {
  if (!originals()) return sql`true`;
  const id = z.uuid().safeParse(process.env.ORIGINALS_OWNER_ID);
  return id.success
    ? sql`${author}=${id.data} and exists(select 1 from admin_access a where a.id=${id.data} and a.control)`
    : sql`false`;
}
// Who may open the studio. Readers never see a way in.
export async function writes(user: string) {
  if (!originals()) return true;
  const rows = await database().execute(
    sql`select 1 from admin_access where id=${user} and control and ${catalog(sql`id`)}`,
  );
  return rows.length > 0;
}
export async function writer(req: Request, force = false) {
  if (!force && !originals()) return owner(req);
  const user = await owner(req, true);
  if (!user || user instanceof Response) return user;
  const rows = await database().execute(
    sql`select 1 from admin_access where id=${user} and control and ${catalog(sql`id`)}`,
  );
  return rows.length ? user : new Response(null, { status: 403 });
}
