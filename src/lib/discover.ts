import { sql } from "drizzle-orm";
import { z } from "zod";
import { database } from "./history";
import { status, field, openings, type Draft } from "./studio";
const filters = z.strictObject({
  scope: z.literal("public"),
  id: z.uuid().optional(),
  ids: z
    .string()
    .transform((s) => s.split(","))
    .pipe(z.array(z.uuid()).max(12))
    .optional(),
  author: z.uuid().optional(),
  q: field(100).optional(),
  genre: field(30).optional(),
  tag: field(30).optional(),
  place: field(40).optional(),
  exclusive: z.literal("1").optional(),
  // latest: last updated, new: first published, played: most turns this week.
  sort: z
    .enum(["latest", "new", "played", "popular", "trending"])
    .default("latest"),
  shelf: z.enum(["liked", "bookmarked", "following"]).optional(),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
const orders = {
  latest: sql``,
  new: sql`first_at desc,`,
  played: sql`playing desc,plays desc,`,
  popular: sql`likes desc,`,
  trending: sql`recent desc,`,
};
export async function discover(user: string, params: URLSearchParams) {
  const parsed = filters.safeParse(Object.fromEntries(params));
  if (!parsed.success) return status(400);
  const d = parsed.data;
  const { id, ids, author, q, genre, tag, place, exclusive, sort } = d;
  const { shelf, offset } = d;
  const works = await database().execute(sql`with cards as (
 select w.id,(select nickname from profiles where id=w.owner_id) as nickname,w.owner_id as author,w.owner_id=${user} as mine,e.version,e.summary,e.created_at,e.content->>'title' as title,e.content->>'intro' as intro,
 e.content->>'cover' as cover,coalesce(e.content->'direction'->>'view','vn') as view,e.assets as images,e.places,
 coalesce((e.content->>'exclusive')::boolean,false) as exclusive,
 coalesce(e.content->>'genre','') as genre,coalesce(e.content->'tags','[]') as tags,
 (select min(created_at) from editions where work_id=w.id) as first_at,
 array(select s->>'title' from jsonb_array_elements(e.content->'starts') s) as starts,
 m.*,p.*,exists(select 1 from follows where author=w.owner_id and reader=${user}) as following,
 (select count(*)::int from feedback where work_id=w.id) as comments,
 (select round(avg(rating),1)::float from feedback where work_id=w.id) as rating
 from works w join editions e on e.work_id=w.id and e.version=w.published
 cross join lateral (select count(*) filter(where kind='like')::int as likes,
 count(*) filter(where kind='like' and created_at>=now()-interval '7 days')::int as recent,
 count(*) filter(where reader=${user} and kind='like')>0 as liked,
 count(*) filter(where reader=${user} and kind='bookmark')>0 as bookmarked
 from marks where work_id=w.id) m
 cross join lateral (select count(*)::int as plays,
 count(*) filter(where t.created_at>=now()-interval '7 days')::int as playing
 from chats c join chat_turns t on t.chat_id=c.id and t.status='complete'
 where lower(c.opening->>'workId')=w.id::text and c.opening->>'preview'='false') p
 where not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)
 ) select * from cards where true
 ${id ? sql`and id=${id}` : sql``}
 ${
   ids
     ? sql`and id in (${sql.join(
         ids.map((i) => sql`${i}::uuid`),
         sql`,`,
       )})`
     : sql``
 }
 ${author ? sql`and author=${author}` : sql``}
 ${q ? sql`and strpos(lower(concat_ws(' ',title,intro,genre,tags::text,nickname)),lower(${q}::text))>0` : sql``}
 ${genre ? sql`and genre=${genre}` : sql``}
 ${tag ? sql`and tags @> ${JSON.stringify([tag])}::jsonb` : sql``}
 ${place ? sql`and places @> ${JSON.stringify([{ name: place }])}::jsonb` : sql``}
 ${exclusive ? sql`and exclusive` : sql``}
 ${shelf ? sql`and ${sql.identifier(shelf)}` : sql``}
 order by ${orders[sort]} created_at desc,id limit 30 offset ${offset}`);
  return Response.json({ works });
}
// What a work's page shows before anyone plays. Settings for the AI stay out.
export async function introduce(user: string, id: string) {
  const [row] = await database().execute<{ version: number; content: Draft }>(
    sql`select e.version,e.content from works w join editions e on e.work_id=w.id and e.version=w.published where w.id=${id} and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)`,
  );
  if (!row) return status(404);
  const { cast, media, cover } = row.content;
  const items = media?.items ?? [];
  const open = items.filter((m) => m.public);
  return Response.json({
    version: row.version,
    cast: cast.map(({ name, line, traits, visuals }) => ({
      name,
      line: line ?? "",
      traits: traits ?? [],
      portrait: visuals?.portrait ?? null,
    })),
    scenes: openings(row.content),
    gallery: [
      ...new Set([cover, ...open.map((m) => m.assetId)].filter(Boolean)),
    ],
    locked: items.length - open.length,
  });
}
// Ways into the catalog, counted over what is published right now.
export async function topics(user: string) {
  const live = sql`from works w join editions e on e.work_id=w.id and e.version=w.published`;
  const open = sql`not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)`;
  const db = database();
  const places = await db.execute(
    sql`select p->>'name' as name,min(p->>'asset') as asset,count(distinct w.id)::int as n ${live} cross join lateral jsonb_array_elements(e.places) p where ${open} group by 1 order by n desc,name limit 8`,
  );
  const tags = await db.execute(
    sql`select t as name,count(*)::int as n ${live} cross join lateral jsonb_array_elements_text(coalesce(e.content->'tags','[]')) t where ${open} group by 1 order by n desc,name limit 8`,
  );
  const genres = await db.execute(
    sql`select e.content->>'genre' as name,count(*)::int as n ${live} where ${open} and coalesce(e.content->>'genre','')<>'' group by 1 order by n desc,name limit 12`,
  );
  return Response.json({ places, tags, genres });
}
