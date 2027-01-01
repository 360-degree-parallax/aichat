import { modes } from "./plot";
import { catalog } from "./originals";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { database } from "./history";
import { status, field } from "./studio";
const filters = z.strictObject({
  scope: z.literal("public"),
  id: z.uuid().optional(),
  author: z.uuid().optional(),
  q: field(100).optional(),
  genre: field(30).optional(),
  tag: field(30).optional(),
  sort: z.enum(["latest", "popular", "trending"]).default("latest"),
  shelf: z.enum(["liked", "bookmarked", "following"]).optional(),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
export async function discover(user: string, params: URLSearchParams) {
  const parsed = filters.safeParse(Object.fromEntries(params));
  if (!parsed.success) return status(400);
  const { id, author, q, genre, tag, sort, shelf, offset } = parsed.data;
  const works = await database().execute(sql`with cards as (
 select w.id,e.content ? 'plot' as directed,(select nickname from profiles where id=w.owner_id) as nickname,w.owner_id as author,e.version,e.summary,e.created_at,e.content->>'title' as title,e.content->>'intro' as intro,
 coalesce(e.content->>'genre','') as genre,coalesce(e.content->'tags','[]') as tags,
 array(select s->>'title' from jsonb_array_elements(e.content->'starts') s) as starts,
 m.*,exists(select 1 from follows where author=w.owner_id and reader=${user}) as following,
 (select round(avg(rating),1)::float from feedback where work_id=w.id) as rating
 from works w join editions e on e.work_id=w.id and e.version=w.published
 cross join lateral (select count(*) filter(where kind='like')::int as likes,
 count(*) filter(where kind='like' and created_at>=now()-interval '7 days')::int as recent,
 count(*) filter(where reader=${user} and kind='like')>0 as liked,
 count(*) filter(where reader=${user} and kind='bookmark')>0 as bookmarked
 from marks where work_id=w.id) m where ${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)
 ) select * from cards where true
 ${id ? sql`and id=${id}` : sql``}
 ${author ? sql`and author=${author}` : sql``}
 ${q ? sql`and strpos(lower(concat_ws(' ',title,intro,genre,tags::text)),lower(${q}::text))>0` : sql``}
 ${genre ? sql`and genre=${genre}` : sql``}
 ${tag ? sql`and tags @> ${JSON.stringify([tag])}::jsonb` : sql``}
 ${shelf ? sql`and ${sql.identifier(shelf)}` : sql``}
 order by ${sort === "popular" ? sql`likes desc,` : sort === "trending" ? sql`recent desc,` : sql``} created_at desc,id limit 30 offset ${offset}`);
  return Response.json({
    works: works.map((w) => ({ ...w, tiers: w.directed ? modes : undefined })),
  });
}
