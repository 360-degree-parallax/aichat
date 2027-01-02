import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { sql } from "drizzle-orm";
import { owner, database } from "../../../lib/history";
import { blocks, named, stage, type Look } from "../../../lib/script";
import { status } from "../../../lib/studio";
type Row = {
  id: string;
  title: string;
  prologue: string | null;
  answer: string | null;
  question: string | null;
  visuals: Look | null;
  cast: string[];
};
// The newest thing a character said, so a list can show where the story stands.
function latest({ prologue, answer, visuals }: Row) {
  const frames = stage(
    blocks(answer ?? prologue ?? ""),
    visuals,
    visuals?.background ?? null,
  );
  const frame =
    // The reader's own lines have no portrait.
    frames.findLast((f) => f.kind === "dialogue" && f.portrait) ??
    frames.findLast((f) => f.kind === "dialogue") ??
    frames.findLast((f) => !f.media);
  return frame
    ? {
        speaker: frame.speaker,
        text: frame.text,
        portrait: frame.portrait,
        background: frame.background,
      }
    : null;
}
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const db = database();
  const rows =
    await db.execute<Row>(sql`select c.id,c.title,c.head,c.created_at,lower(c.opening->>'workId') as work_id,c.opening->'version' as version,
 c.opening->'scenario'->>'title' as start,c.opening->>'prologue' as prologue,c.visuals,t.answer,t.question,
 coalesce(now.content->>'cover',now.content->'posters'->>0) as cover,coalesce(now.content->'posters','[]') as posters,now.content->>'logo' as logo,now.content->'lettering' as lettering,coalesce(e.content->>'genre','') as genre,coalesce(e.content->'tags','[]') as tags,e.content->>'tone' as tone,w.published is not null as open,
 (select nickname from profiles where id=w.owner_id) as nickname,
 (select count(*)::int from chat_turns x where x.chat_id=c.id and x.status='complete') as turns,
 row_number() over(partition by lower(c.opening->>'workId') order by c.created_at,c.id)::int as round,
 (select count(*)::int from realms r where r.work_id=w.id and r.live is not null and not w.suspended) as worlds,
 doors.opened,doors.next,
 exists(select 1 from sns s where s.work_id=w.id and s.live is not null and not w.suspended) as sns,
 coalesce(t.created_at,c.created_at) as played_at
 from chats c left join chat_turns t on t.chat_id=c.id and t.request_id=c.head
 left join works w on w.id::text=lower(c.opening->>'workId')
 left join editions e on e.work_id=w.id and e.version=(c.opening->>'version')::int
 left join editions now on now.work_id=w.id and now.version=coalesce(w.published,e.version)
 left join lateral (select count(*) filter(where q.open)::int as opened,min(q.at) filter(where not q.open) as next from (
 select (r.live->>'opensAt')::int as at,(r.live->>'opensAt')::int<=(select count(*) from chat_turns x where x.chat_id=c.id and x.status='complete')
 or exists(select 1 from realm_unlocks u where u.owner_id=c.owner_id and u.realm_id=r.id) as open
 from realms r where r.work_id=w.id and r.live is not null and not w.suspended) q) doors on true
 where c.owner_id=${user} and c.opening->>'preview'='false' order by played_at desc,c.id`);
  const following = await db.execute(
    sql`select author from follows where reader=${user}`,
  );
  const met = new Set<string>();
  const sessions = rows.map((row) => {
    const { prologue, answer, visuals, question, ...rest } = row;
    for (const c of visuals?.cast ?? [])
      met.add(rest["work_id"] + "|" + c.name);
    return { ...rest, last: latest(row) };
  });
  return Response.json({
    sessions,
    met: met.size,
    following: following.map((f) => f.author),
  });
}

export const GET = protectedRoute(handleGET);
