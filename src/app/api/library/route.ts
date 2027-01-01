import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import { status } from "../../../lib/studio";
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const db = database();
  const sessions =
    await db.execute(sql`select c.id,c.title,c.head,c.opening->>'workId' as work_id,c.opening->'version' as version,coalesce(t.created_at,c.created_at) as played_at
 from chats c left join chat_turns t on t.chat_id=c.id and t.request_id=c.head
 where c.owner_id=${user} and c.opening->>'preview'='false' order by played_at desc,c.id`);
  const following = await db.execute(
    sql`select author from follows where reader=${user}`,
  );
  return Response.json({ sessions, following: following.map((f) => f.author) });
}

export const GET = protectedRoute(handleGET);
