import { catalog } from "../../../lib/originals";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import { environment } from "../../../lib/admin";
import { status } from "../../../lib/studio";
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const works = await database().execute(sql`with selected as (
 select (item->>'id')::uuid id,item->>'slot' slot,pos from jsonb_array_elements((select config from admin_versions where environment=${environment()} and section='featured' and published order by id desc limit 1)) with ordinality x(item,pos)
 where coalesce((item->>'start')::timestamptz,'-infinity')<=now() and now()<coalesce((item->>'end')::timestamptz,'infinity'))
 select w.id,w.owner_id as author,e.version,e.content->>'title' title,e.content->>'intro' intro,coalesce(s.slot,'pick') slot,s.id is not null as chosen
 from works w join editions e on e.work_id=w.id and e.version=w.published left join selected s on s.id=w.id
 where (s.id is not null or not exists(select from jsonb_array_elements((select config from admin_versions where environment=${environment()} and section='featured' and published order by id desc limit 1)) j where j->>'id'=w.id::text)) and not w.suspended and ${catalog(sql`w.owner_id`)} and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id) order by (s.slot='banner') desc nulls last,s.pos,e.created_at desc limit 12`);
  return Response.json(
    { works },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export const GET = protectedRoute(handleGET);
