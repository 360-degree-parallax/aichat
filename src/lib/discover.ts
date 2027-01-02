import { direct, modes } from "./plot";
import { named } from "./script";
import { initial, slots } from "./stats";
import { catalog } from "./originals";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { weighs } from "./fate";
import { database } from "./history";
import { status, field, openings, prologueOf, type Draft } from "./studio";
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
  // Writers whose first work came out within the last 60 days.
  rookie: z.literal("1").optional(),
  // latest: last updated, new: first published, played: most lines written
  // for readers in the period, rising: most lines gained over last week, foryou: shared tags.
  sort: z
    .enum([
      "latest",
      "new",
      "played",
      "popular",
      "trending",
      "rising",
      "foryou",
    ])
    .default("latest"),
  period: z.enum(["day", "week", "month", "all"]).default("week"),
  shelf: z.enum(["liked", "bookmarked", "following"]).optional(),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
const orders = {
  latest: sql``,
  new: sql`first_at desc,`,
  played: sql`playing desc,plays desc,`,
  popular: sql`likes desc,`,
  trending: sql`recent desc,`,
  rising: sql`playing-before desc,playing desc,`,
  foryou: sql`fit desc,playing desc,`,
};
const spans = {
  day: sql`interval '1 day'`,
  week: sql`interval '7 days'`,
  month: sql`interval '30 days'`,
  all: sql`interval '100 years'`,
};
export async function discover(user: string, params: URLSearchParams) {
  const parsed = filters.safeParse(Object.fromEntries(params));
  if (!parsed.success) return status(400);
  const d = parsed.data;
  const { id, ids, author, q, genre, tag, place, exclusive, sort } = d;
  const { shelf, offset, rookie } = d;
  // Growth always compares two weeks.
  const span = spans[sort === "played" ? d.period : "week"];
  const rows = await database().execute<{
    total: number;
    directed: boolean;
    people: string | null;
  }>(sql`with taste as (
 select distinct w.id,t as tag from works w join editions e on e.work_id=w.id and e.version=w.published
 cross join lateral jsonb_array_elements_text(coalesce(e.content->'tags','[]')) t
 where ${sort === "foryou"} and (w.id in (select work_id from marks where reader=${user})
 or w.id::text in (select lower(opening->>'workId') from chats where owner_id=${user} and opening->>'preview'='false'))
 ),cards as (
 select w.id,e.content ? 'plot' as directed,(select nickname from profiles where id=w.owner_id) as nickname,w.owner_id as author,w.owner_id=${user} as mine,e.version,e.summary,e.created_at,e.content->>'title' as title,e.content->>'intro' as intro,e.content->>'pitch' as pitch,(select string_agg(c->>'name',' ') from jsonb_array_elements(e.content->'cast') c) as people,
 coalesce(e.content->>'cover',e.content->'posters'->>0) as cover,coalesce(e.content->'posters','[]') as posters,e.content->>'logo' as logo,e.content->'lettering' as lettering,coalesce(e.content->'direction'->>'view','vn') as view,e.assets as images,e.places,
 coalesce((e.content->>'exclusive')::boolean,false) as exclusive,
 jsonb_build_object('name',e.content->'cast'->0->>'name','line',coalesce(e.content->'cast'->0->>'line',''),'portrait',e.content->'cast'->0->'visuals'->>'portrait') as lead,
 e.content->>'tone' as tone,coalesce(e.content->>'genre','') as genre,coalesce(e.content->'tags','[]') as tags,
 (select min(created_at) from editions where work_id=w.id) as first_at,
 (select min(o.created_at) from works v join editions o on o.work_id=v.id where v.owner_id=w.owner_id)>=now()-interval '60 days' as rookie,
 (select count(distinct tag)::int from taste where coalesce(e.content->'tags','[]') ? tag and not exists(select 1 from taste where id=w.id)) as fit,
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
 cross join lateral (select coalesce(sum(t.lines),0)::int as plays,
 coalesce(sum(t.lines) filter(where t.created_at>=now()-${span}),0)::int as playing,
 coalesce(sum(t.lines) filter(where t.created_at>=now()-interval '14 days' and t.created_at<now()-interval '7 days'),0)::int as before
 from chats c join chat_turns t on t.chat_id=c.id and t.status='complete'
 where lower(c.opening->>'workId')=w.id::text and c.opening->>'preview'='false') p
 where ${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)
 ) select *,count(*) over()::int as total from cards where true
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
 ${q ? sql`and strpos(lower(concat_ws(' ',title,intro,genre,tags::text,nickname,people)),lower(${q}::text))>0` : sql``}
 ${genre ? sql`and genre=${genre}` : sql``}
 ${tag ? sql`and tags @> ${JSON.stringify([tag])}::jsonb` : sql``}
 ${place ? sql`and places @> ${JSON.stringify([{ name: place }])}::jsonb` : sql``}
 ${exclusive ? sql`and exclusive` : sql``}
 ${shelf ? sql`and ${sql.identifier(shelf)}` : sql``}
 ${rookie ? sql`and rookie and not mine` : sql``}
 ${sort === "rising" ? sql`and playing>before` : sql``}
 ${sort === "foryou" ? sql`and fit>0 and not mine` : sql``}
 order by ${orders[sort]} created_at desc,id limit 30 offset ${offset}`);
  const works = rows.map(({ total: _, people: __, ...w }) => ({
    ...w,
    tiers: w.directed ? modes : undefined,
  }));
  return Response.json({ works, total: rows[0]?.total ?? 0 });
}
// Writers with something to read. Without a name to look for, one writer's page.
export async function writers(user: string, params: URLSearchParams) {
  const parsed = z
    .union([
      z.strictObject({ q: field(100).min(1) }),
      z.strictObject({ id: z.uuid() }),
    ])
    .safeParse(Object.fromEntries(params));
  if (!parsed.success) return status(400);
  const d = parsed.data;
  const db = database();
  const live = sql`${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id) and w.published is not null`;
  if ("q" in d)
    return Response.json({
      writers:
        await db.execute(sql`select p.id,p.nickname,p.bio,count(*)::int as works,
 (select count(*)::int from follows where author=p.id) as followers,min(coalesce(e.content->>'cover',e.content->'posters'->>0)) as cover
 from profiles p join works w on w.owner_id=p.id join editions e on e.work_id=w.id and e.version=w.published
 where ${live} and strpos(lower(p.nickname),lower(${d.q.replace(/^@/, "")}::text))>0
 group by p.id order by followers desc,p.nickname limit 30`),
    });
  const [count] = await db.execute<{ followers: number }>(
    sql`select count(*)::int as followers from follows where author=${d.id} and not blocked(author,${user})`,
  );
  // News is what the writer wrote when publishing, so nothing new to moderate.
  const news =
    await db.execute(sql`select w.id,e.version,e.summary,e.created_at,now.content->>'title' as title,coalesce(now.content->>'cover',now.content->'posters'->>0) as cover,
 e.version=(select min(version) from editions where work_id=w.id) as first
 from works w join editions now on now.work_id=w.id and now.version=w.published join editions e on e.work_id=w.id
 where w.owner_id=${d.id} and ${live} order by e.created_at desc limit 30`);
  return Response.json({ followers: count.followers, news });
}
// A few of everything that matches, for the list under the search box.
export async function find(user: string, q: string) {
  const db = database();
  const live = sql`from works w join editions e on e.work_id=w.id and e.version=w.published
 left join profiles p on p.id=w.owner_id`;
  const open = sql`${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)`;
  const has = (text: ReturnType<typeof sql>) =>
    sql`strpos(lower(${text}),lower(${q}::text))>0`;
  const cover = sql`coalesce(e.content->>'cover',e.content->'posters'->>0)`;
  // One at a time: the pooled connection stalls for good when queries overlap.
  const people = await db.execute(
    sql`select w.id,c->>'name' as name,e.content->>'title' as title,c->'visuals'->>'portrait' as portrait ${live}
 cross join lateral jsonb_array_elements(e.content->'cast') with ordinality x(c,n) where ${open} and ${has(sql`c->>'name'`)} order by n,w.updated_at desc,w.id limit 5`,
  );
  const works = await db.execute(
    sql`select w.id,e.content->>'title' as title,coalesce(e.content->>'genre','') as genre,${cover} as cover ${live}
 where ${open} and ${has(sql`concat_ws(' ',e.content->>'title',e.content->>'intro',e.content->>'genre',e.content->>'tags',p.nickname,(select string_agg(c->>'name',' ') from jsonb_array_elements(e.content->'cast') c))`)}
 order by ${has(sql`e.content->>'title'`)} desc,w.updated_at desc,w.id limit 6`,
  );
  const writers = await db.execute(
    sql`select p.id,p.nickname,count(*)::int as works,(select count(*)::int from follows where author=p.id) as followers,min(${cover}) as cover ${live}
 where ${open} and ${has(sql`p.nickname`)} group by p.id order by followers desc,p.nickname limit 5`,
  );
  const tags = await db.execute<{ name: string }>(
    sql`select t as name ${live} cross join lateral jsonb_array_elements_text(coalesce(e.content->'tags','[]')) t
 where ${open} and ${has(sql`t`)} group by t order by count(*) desc,t limit 8`,
  );
  return Response.json({
    people,
    works: works.slice(0, 5),
    more: works.length > 5,
    writers,
    tags: tags.map((t) => t.name),
  });
}
// What a work's page shows before anyone plays. Settings for the AI stay out.
export async function introduce(user: string, id: string) {
  const [row] = await database().execute<{ version: number; content: Draft }>(
    sql`select e.version,e.content from works w join editions e on e.work_id=w.id and e.version=w.published where w.id=${id} and ${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)`,
  );
  if (!row) return status(404);
  const { cast, media, cover, posters } = row.content;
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
      ...new Set(
        [...(posters ?? []), cover, ...open.map((m) => m.assetId)].filter(
          Boolean,
        ),
      ),
    ],
    locked: items.length - open.length,
  });
}
// One start from its first line to its first choices, for reading before there
// is a room. It shows what a new room would show, and nothing more.
export async function prologue(user: string, id: string, start: number) {
  const [row] = await database().execute<{ content: Draft }>(
    sql`select e.content from works w join editions e on e.work_id=w.id and e.version=w.published where w.id=${id} and ${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)`,
  );
  const d = row?.content;
  const scenario = d?.starts[start];
  if (!scenario) return status(404);
  const list = slots(d.stats, d.cast);
  const values = initial(list);
  const world = d.plot
    ? direct(d.plot, start, [], "", undefined, id, undefined, {
        slots: list,
        initial: values,
      }).world
    : undefined;
  return Response.json({
    title: d.title,
    tone: d.tone ?? null,
    scene: scenario.title,
    frames: prologueOf(d, start).map((f, i) => ({ id: "opening." + i, ...f })),
    choices: (scenario.choices ?? [])
      .filter(Boolean)
      .map((c) => named(c, "당신")),
    stats: list
      .filter((s) => s.visible)
      .map(({ id, name, who, type, unit, min, max, pinned, lead, group }) => ({
        id,
        name,
        who,
        type,
        unit,
        min,
        max,
        visible: true,
        pinned,
        lead,
        ...(group ? { group } : {}),
        value: values[id] ?? null,
      })),
    world,
    judged: weighs(list, values, d.ai?.dice, d.plot?.world?.growth),
  });
}
// Ways into the catalog, counted over what is published right now.
export async function topics(user: string, q = "") {
  const live = sql`from works w join editions e on e.work_id=w.id and e.version=w.published`;
  const open = sql`${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user}) and not work_hidden(${user},w.id)`;
  const db = database();
  const places = await db.execute(
    sql`select p->>'name' as name,min(p->>'asset') as asset,count(distinct w.id)::int as n ${live} cross join lateral jsonb_array_elements(e.places) p where ${open} group by 1 order by n desc,name limit 8`,
  );
  const tags = await db.execute(
    sql`select t as name,count(*)::int as n ${live} cross join lateral jsonb_array_elements_text(coalesce(e.content->'tags','[]')) t where ${open} and strpos(lower(t),lower(${q}::text))>0 group by 1 order by n desc,name limit ${q ? 30 : 8}`,
  );
  const genres = await db.execute(
    sql`select e.content->>'genre' as name,count(*)::int as n ${live} where ${open} and coalesce(e.content->>'genre','')<>'' group by 1 order by n desc,name limit 12`,
  );
  return Response.json({ places, tags, genres });
}
