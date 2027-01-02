import { sql } from "drizzle-orm";
import { z } from "zod";
import { database, owner } from "../../../lib/history";
import { catalog, writer } from "../../../lib/originals";
import { direct, type Plot } from "../../../lib/plot";
import { lock, path, room, tracked, type Tx } from "../../../lib/rooms";
import { gatePolicy } from "../../../lib/safety";
import { named } from "../../../lib/script";
import { protectedRoute } from "../../../lib/security";
import {
  meetings,
  picturesOf,
  sheet,
  unfold,
  type Mark,
  type Sheet,
  type Sns,
  type State,
} from "../../../lib/sns";
import type { Slot } from "../../../lib/stats";
import { status } from "../../../lib/studio";

// One talk as its two apps see it. Null when its work has none.
async function open(tx: Tx, user: string, chat: string) {
  const [row] = await tx.execute<{ live: Sheet | null; plot: Plot | null }>(
    sql`select s.live,e.content->'plot' as plot from chats c
 join works w on w.id::text=lower(c.opening->>'workId')
 left join sns s on s.work_id=w.id
 left join editions e on e.work_id=w.id and e.version=w.published
 where c.owner_id=${user} and c.id=${chat} and c.opening->>'preview'='false'
 and ${catalog(sql`w.owner_id`)} and not w.suspended`,
  );
  if (!row?.live) return null;
  const live = row.live;
  const r = (await room(tx, user, chat))!;
  const rows = await path(tx, r);
  const marks = await tx.execute<Mark>(
    sql`select item,reply,liked from sns_marks where chat_id=${chat}`,
  );
  const bonds: State["bonds"] = new Map();
  const ties = row.plot?.world?.ties ?? [];
  if (r.opening?.tier && ties.length) {
    const [frozen] = await tx.execute<{
      plan: Plot;
      settings: { stats?: Slot[] };
    }>(
      sql`select prompt::jsonb->'plot' as plan,settings from chat_secrets where chat_id=${r.id}`,
    );
    const { plan } = frozen;
    // An older talk is judged by the names its relations carry today.
    const scene = direct(
      plan.world ? { ...plan, world: { ...plan.world, ties } } : plan,
      r.opening.start,
      rows,
      "",
      undefined,
      r.id,
      undefined,
      tracked(r, frozen.settings),
    );
    for (const t of scene.ties ?? [])
      bonds.set(t.who, {
        level: Math.max(
          0,
          ties
            .find((x) => x.actor === t.who)!
            .stages.findIndex((s) => s.title === t.title),
        ),
        title: t.title,
      });
  }
  const player = r.persona.split("\n")[0].trim() || "당신";
  return {
    title: r.title,
    people: live.people.length,
    ...unfold(
      live,
      {
        turns: rows.length,
        met: meetings(
          live.people.map((p) => p.name),
          // A prologue may show the whole cast. Only what the reader plays counts.
          ["", ...rows.map((t) => t.answer)],
        ),
        bonds,
        marks: new Map(marks.map((m) => [m.item, m])),
      },
      (text) => named(text, player),
    ),
  } satisfies Sns;
}
const fields = sql`work_id as "workId",version,draft,live is not null as live,live is not null and live is distinct from draft as changed`;
const mine = (user: string, work: string) =>
  sql`exists(select 1 from works w where w.id=${work} and w.owner_id=${user})`;

async function handleGET(req: Request) {
  const q = new URL(req.url).searchParams;
  const work = q.get("workId");
  const user = work === null ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const id = z.uuid().safeParse(work ?? q.get("chatId"));
  if (!id.success) return status(400);
  if (work === null) {
    const sns = await database().transaction((tx) => open(tx, user, id.data));
    return sns ? Response.json(sns) : status(404);
  }
  const db = database();
  const [own] = await db.execute<{ ok: boolean }>(
    sql`select ${mine(user, id.data)} as ok`,
  );
  if (!own.ok) return status(404);
  const [now] = await db.execute(
    sql`select ${fields} from sns where work_id=${id.data}`,
  );
  return Response.json(
    now ?? {
      workId: id.data,
      version: 0,
      draft: null,
      live: false,
      changed: false,
    },
  );
}
const target = z.strictObject({
  workId: z.uuid(),
  version: z.int().min(0),
});
const action = z.discriminatedUnion("action", [
  target.extend({ action: z.literal("save"), sheet }),
  target.extend({ action: z.literal("release"), checked: z.literal(true) }),
  target.extend({ action: z.literal("close") }),
]);
async function handlePATCH(req: Request) {
  const body = await req.json().catch(() => null);
  // Only an operator may put words in front of readers.
  const user = await writer(req, body?.action === "release");
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const input = action.safeParse(body);
  if (!input.success)
    return Response.json(
      {
        problems: input.error.issues
          .map((i) => i.path.join(".") + " " + i.message)
          .slice(0, 5),
      },
      { status: 400 },
    );
  const data = input.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const [own] = await tx.execute<{ ok: boolean }>(
      sql`select ${mine(user, data.workId)} as ok`,
    );
    if (!own.ok) return status(404);
    const [now] = await tx.execute<{ version: number; draft: Sheet }>(
      sql`select version,draft from sns where work_id=${data.workId} for update`,
    );
    if ((now?.version ?? 0) !== data.version) return status(409);
    if (data.action === "save") {
      const draft = JSON.stringify(data.sheet);
      const [saved] = await tx.execute(
        sql`insert into sns(work_id,draft) values(${data.workId},${draft}::jsonb)
 on conflict(work_id) do update set draft=excluded.draft,version=sns.version+1,updated_at=now() returning ${fields}`,
      );
      return Response.json(saved);
    }
    if (!now) return status(404);
    if (data.action === "close") {
      const [done] = await tx.execute(
        sql`update sns set live=null,pictures='[]',version=version+1,updated_at=now() where work_id=${data.workId} returning ${fields}`,
      );
      return Response.json(done);
    }
    // A picture of someone else's would be opened to readers with it.
    const pictures = JSON.stringify(picturesOf(now.draft));
    const [stray] = await tx.execute(
      sql`select 1 from jsonb_array_elements_text(${pictures}::jsonb) p where not exists(select 1 from assets a where a.id::text=p and a.owner_id=${user} and a.kind<>'audio') limit 1`,
    );
    if (stray) return status(422);
    const [done] = await tx.execute(
      sql`update sns set live=draft,pictures=${pictures}::jsonb,version=version+1,updated_at=now() where work_id=${data.workId} returning ${fields}`,
    );
    return Response.json(done);
  });
}
const mark = z.strictObject({
  chatId: z.uuid(),
  seen: z.array(z.uuid().toLowerCase()).max(100).default([]),
  reply: z
    .strictObject({ id: z.uuid().toLowerCase(), pick: z.literal([0, 1]) })
    .optional(),
  like: z
    .strictObject({ id: z.uuid().toLowerCase(), on: z.boolean() })
    .optional(),
});
// Reading, answering and liking. Only what is open in this talk counts.
async function handlePUT(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const input = mark.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const { chatId, seen, reply, like } = input.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const now = await open(tx, user, chatId);
    if (!now) return status(404);
    const notes = now.link.flatMap((t) => t.notes);
    const ids = new Set([...notes, ...now.pulse].map((x) => x.id));
    const keep = seen.filter((id) => ids.has(id));
    if (keep.length)
      await tx.execute(
        sql`insert into sns_marks(chat_id,item) select ${chatId},x::uuid from jsonb_array_elements_text(${JSON.stringify(keep)}::jsonb) x on conflict do nothing`,
      );
    if (reply) {
      const note = notes.find((n) => n.id === reply.id);
      if (!note) return status(404);
      // The first answer stands. A second tap changes nothing.
      if (note.replies.length)
        await tx.execute(
          sql`insert into sns_marks(chat_id,item,reply) values(${chatId},${reply.id},${reply.pick})
 on conflict(chat_id,item) do update set reply=coalesce(sns_marks.reply,excluded.reply)`,
        );
    }
    if (like) {
      if (!now.pulse.some((p) => p.id === like.id)) return status(404);
      await tx.execute(
        sql`insert into sns_marks(chat_id,item,liked) values(${chatId},${like.id},${like.on})
 on conflict(chat_id,item) do update set liked=excluded.liked`,
      );
    }
    return Response.json(await open(tx, user, chatId));
  });
}

export const GET = protectedRoute(handleGET);
export const PATCH = protectedRoute(handlePATCH);
export const PUT = protectedRoute(handlePUT);
