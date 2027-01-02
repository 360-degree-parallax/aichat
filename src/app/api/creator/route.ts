import { writer } from "../../../lib/originals";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { owner, database } from "../../../lib/history";
import { status } from "../../../lib/studio";

async function handleGET(req: Request) {
  const user = await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const query = z
    .strictObject({
      days: z.enum(["7", "30", "90"]).default("30"),
      workId: z.uuid().optional(),
    })
    .safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!query.success) return status(400);
  const { days, workId } = query.data;
  const [result] = await database().execute(sql`
 with dates as (select (now() at time zone 'Asia/Seoul')::date as today),
 calendar as (select today-i as day from dates,generate_series(0,${Number(days) - 1}) i),
 mine as (select id,draft->>'title' title from works where owner_id=${user}),
 events as (
 select w.id,c.owner_id reader,case when t.model in ('veil','reve','vice','lune','rose','rouge','eclat') then upper(t.model) else 'FEVER' end model,(t.created_at at time zone 'Asia/Seoul')::date as day
 from mine w join chats c on lower(c.opening->>'workId')=w.id::text
 join chat_turns t on t.chat_id=c.id and t.owner_id=c.owner_id
 where c.opening->>'preview'='false' and c.owner_id<>${user} and t.status='complete'
 ),
 readers as (
 select id,reader,count(*) filter(where day>=today-${Number(days) - 1}::int) n,
 min(day) first_day,max(day) last_day
 from events cross join dates group by grouping sets ((id,reader),(reader))
 ),
 stats as (
 select id,count(*) readers,sum(n) turns,count(*) filter(where first_day<last_day) returning_readers,
 count(*) filter(where first_day>=today-${Number(days) - 1}::int) newcomers,
 count(*) filter(where n=1) single,count(*) filter(where n>=10) reach10,
 count(*) filter(where n>=30) reach30,count(*) filter(where n>=100) reach100
 from readers cross join dates where n>0 group by id
 ),
 likes as (
 select w.id,(m.created_at at time zone 'Asia/Seoul')::date as day
 from marks m join mine w on w.id=m.work_id where kind='like' and m.reader<>${user}
 ),
 fans as (select (created_at at time zone 'Asia/Seoul')::date as day from follows where author=${user}),
 summary as (
 select w.id,w.title,coalesce(s.readers,0) readers,coalesce(turns,0) turns,
 coalesce(returning_readers,0) repeat_readers,coalesce(newcomers,0) newcomers,
 coalesce(single,0) single,coalesce(reach10,0) reach10,coalesce(reach30,0) reach30,coalesce(reach100,0) reach100,
 (select count(*) from likes l where w.id is null or l.id=w.id) likes
 from (select * from mine union all select null,'전체 작품') w left join stats s on s.id is not distinct from w.id
 ),
 selected as (select e.* from events e join calendar using(day) where ${workId ?? null}::uuid is null or id=${workId ?? null}::uuid),
 daily as (
 select day,coalesce(t.n,0) turns,coalesce(l.n,0) likes,coalesce(f.n,0) follows from calendar
 left join (select day,count(*) n from selected group by day)t using(day)
 left join (select day,count(*) n from likes where ${workId ?? null}::uuid is null or id=${workId ?? null}::uuid group by day)l using(day)
 left join (select day,count(*) n from fans group by day)f using(day)
 )
 select (select jsonb_agg(s order by turns desc,title,id) from summary s) as works,
 (select count(*)::int from fans) followers,
 (select jsonb_agg(d order by day) from daily d) daily,
 (select jsonb_agg(m order by n desc) from (select model,count(*) n from selected group by model)m) models
 where ${workId ?? null}::uuid is null or exists(select from mine where id=${workId ?? null}::uuid)`);
  return result
    ? Response.json(result, {
        headers: { "Cache-Control": "private, no-store" },
      })
    : status(404);
}

export const GET = protectedRoute(handleGET);
