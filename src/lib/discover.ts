import { sql } from "drizzle-orm";
import { z } from "zod";
import { database } from "./history";
import { status, field, type Draft } from "./studio";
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
type Row = Record<string, unknown> & { content: Draft };

// Allow-list only: of the edition, just what a reader card shows may leave.
// World, secret prompt, character descriptions and start scenes stay here.
function card({ content: d, ...row }: Row) {
  return {
    ...row,
    tagline: d.tagline ?? "",
    ageRating: d.ageRating ?? null,
    cover: d.cover ?? null,
    gallery: d.gallery ?? [],
    teaser: (d.teaser ?? []).map((t) => ({
      speaker: t.speaker ?? "",
      text: t.text,
      asset: t.asset ?? null,
    })),
    cast: d.cast.map((c) => ({
      name: c.name,
      age: c.age ?? null,
      job: c.job ?? "",
      line: c.line ?? "",
      traits: c.traits ?? [],
      image: c.image ?? null,
    })),
    startCards: d.starts.map((s) => ({
      title: s.title,
      when: s.when ?? "",
      where: s.where ?? "",
      role: s.role ?? "",
      image: s.image ?? null,
    })),
    focus: Object.fromEntries(
      (d.focus ?? []).map((f) => [f.asset, [f.x, f.y]]),
    ),
  };
}

export async function discover(user: string, params: URLSearchParams) {
  const parsed = filters.safeParse(Object.fromEntries(params));
  if (!parsed.success) return status(400);
  const { id, author, q, genre, tag, sort, shelf, offset } = parsed.data;
  const rows = await database().execute<Row>(sql`with cards as (
 select e.content,w.lucid_only as "lucidOnly",w.shelves,
 (select count(*)::int from chats where opening->>'workId'=w.id::text and opening->>'preview'='false') as plays,
 (select count(*)::int from feedback where work_id=w.id and not blocked(reader,${user})) as comments,
 w.id,(select nickname from profiles where id=w.owner_id) as nickname,w.owner_id as author,e.version,e.summary,e.created_at,e.content->>'title' as title,e.content->>'intro' as intro,
 coalesce(e.content->>'genre','') as genre,coalesce(e.content->'tags','[]') as tags,
 array(select s->>'title' from jsonb_array_elements(e.content->'starts') s) as starts,
 m.*,exists(select 1 from follows where author=w.owner_id and reader=${user}) as following,
 (select round(avg(rating),1)::float from feedback where work_id=w.id) as rating
 from works w join editions e on e.work_id=w.id and e.version=w.published
 cross join lateral (select count(*) filter(where kind='like')::int as likes,
 count(*) filter(where kind='like' and created_at>=now()-interval '7 days')::int as recent,
 count(*) filter(where reader=${user} and kind='like')>0 as liked,
 count(*) filter(where reader=${user} and kind='bookmark')>0 as bookmarked
 from marks where work_id=w.id) m where not blocked(w.owner_id,${user})
 ) select * from cards where true
 ${id ? sql`and id=${id}` : sql``}
 ${author ? sql`and author=${author}` : sql``}
 ${q ? sql`and strpos(lower(concat_ws(' ',title,intro,genre,tags::text)),lower(${q}::text))>0` : sql``}
 ${genre ? sql`and genre=${genre}` : sql``}
 ${tag ? sql`and tags @> ${JSON.stringify([tag])}::jsonb` : sql``}
 ${shelf ? sql`and ${sql.identifier(shelf)}` : sql``}
 order by ${sort === "popular" ? sql`likes desc,` : sort === "trending" ? sql`recent desc,` : sql``} created_at desc,id limit 30 offset ${offset}`);
  return Response.json({ works: rows.map(card) });
}
