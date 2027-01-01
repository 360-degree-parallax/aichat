import { protectedRoute } from "../../../lib/security";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import { version, minimumAge } from "../../../lib/policy";
import { safety } from "../../../lib/safety";
import { status } from "../../../lib/studio";
import { z } from "zod";
const input = z.strictObject({
  terms: z.literal(true),
  privacy: z.literal(true),
  version: z.literal(version),
  birth: z.iso.date(),
});
async function policy(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  if (req.method === "POST") {
    const parsed = input.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return status(400);
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const cutoff =
      String(Number(today.slice(0, 4)) - minimumAge) + today.slice(4);
    if (parsed.data.birth > cutoff || parsed.data.birth < "1900-01-01")
      return status(403);
    await database().execute(
      sql`insert into policy_acceptances(owner_id,version) values(${user},${version}) on conflict do nothing`,
    );
  }
  return Response.json(await safety(user), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export const GET = protectedRoute(policy);
export const POST = protectedRoute(policy);
