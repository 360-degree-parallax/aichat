import { sql } from "drizzle-orm";
import { z } from "zod";
import { compile } from "../../../lib/compile";
import { database, owner } from "../../../lib/history";
import { catalog, writer } from "../../../lib/originals";
import {
  maxPages,
  icons,
  priceOf,
  steps,
  type Live,
  type Place,
  type Story,
  type World,
} from "../../../lib/realm";
import { opened, talk } from "../../../lib/realms";
import { mode } from "../../../lib/payments";
import { lock } from "../../../lib/rooms";
import { gatePolicy } from "../../../lib/safety";
import { protectedRoute } from "../../../lib/security";
import type { Slot, Values } from "../../../lib/stats";
import {
  field,
  identity,
  pictures,
  status,
  type Draft as Work,
} from "../../../lib/studio";

const sheet = z.strictObject({
  name: field(20).min(1),
  note: field(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  icon: z.enum(icons),
  source: z
    .string()
    .max(200_000)
    .refine((s) => !s.includes("\0")),
  opensAt: z.literal(steps).optional(),
  picture: z.uuid().nullable().optional(),
});
const count = sql`(select count(*)::int from chat_turns x where x.chat_id=c.id and x.status='complete')`;

async function world(user: string, chat: string) {
  const db = database();
  const [row] = await db.execute<{
    work_id: string;
    title: string;
    persona: string;
    turns: number;
    round: number;
    content: Work;
    stats: Values | null;
    slots: Slot[] | null;
  }>(sql`select w.id as work_id,c.title,c.persona,${count} as turns,
 (select count(*)::int from chats o where o.owner_id=c.owner_id and lower(o.opening->>'workId')=w.id::text and o.opening->>'preview'='false' and (o.created_at,o.id)<=(c.created_at,c.id)) as round,
 (select content from editions e where e.work_id=w.id and e.version=coalesce(w.published,(c.opening->>'version')::int)) as content,
 coalesce(t.stats,c.initial_stats) as stats,
 (select settings->'stats' from chat_secrets s where s.chat_id=c.id) as slots
 from chats c left join chat_turns t on t.chat_id=c.id and t.request_id=c.head
 join works w on w.id::text=lower(c.opening->>'workId')
 where c.owner_id=${user} and c.id=${chat} and c.opening->>'preview'='false' and ${catalog(sql`w.owner_id`)} and not w.suspended`);
  if (!row) return status(404);
  const d = row.content;
  const story: Story = {
    title: row.title,
    player: row.persona.split("\n")[0].trim() || "당신",
    round: row.round,
    turns: row.turns,
    day: null,
    cast: (d?.cast ?? []).map((c) => ({ name: c.name })),
    stats: (row.slots ?? [])
      .filter((s) => s.visible)
      .map((s) => ({
        name: s.name,
        who: s.who,
        value: row.stats?.[s.id] ?? null,
        unit: s.unit,
      })),
  };
  const rows = await db.execute<{
    id: string;
    live: Live;
    data: unknown;
    open: boolean;
  }>(
    sql`select r.id,r.live,s.data,${opened(user, chat)} as open from realms r left join realm_saves s on s.realm_id=r.id and s.chat_id=${chat} where r.work_id=${row.work_id} and r.live is not null order by (r.live->>'opensAt')::int,r.created_at,r.id`,
  );
  const seen = new Set(d ? pictures(d).all : []);
  const scenes = [
    ...new Set([...(d?.backgrounds ?? []).map((b) => b.assetId), d?.cover]),
  ].filter((id) => id && seen.has(id));
  const places: Place[] = rows.map(({ id, live, open }, i) => ({
    id,
    name: live.name,
    // A closed page gives away its name and its picture, and nothing else.
    note: open ? live.note : "",
    picture:
      (live.picture && seen.has(live.picture)
        ? live.picture
        : scenes[i % scenes.length]) ?? null,
    opensAt: live.opensAt,
    price: priceOf(live.opensAt),
    open,
  }));
  const [purse] = await db.execute<{ n: number }>(
    sql`select least(w.balance-w.held,(select coalesce(sum(remaining),0) from payment_orders where owner_id=${user} and state='paid'))::int n from wallets w where owner_id=${user}`,
  );
  const pages = rows.filter((r) => r.open);
  const images: Record<string, string> = {};
  if (d) {
    const sources = pages.map((p) => p.live.source).join("\n");
    const put = (name?: string, id?: string, always = false) => {
      if (name && id && (always || sources.includes(name))) images[name] ??= id;
    };
    for (const c of d.cast) {
      put(c.name, c.visuals?.portrait, true);
      for (const e of c.visuals?.expressions ?? [])
        put(c.name + " " + e.mood, e.assetId);
    }
    for (const b of d.backgrounds ?? []) put(b.name, b.assetId);
    for (const m of d.media?.items ?? []) put(m.name, m.assetId);
    for (const [name, id] of Object.entries(images))
      if (!seen.has(id)) delete images[name];
  }
  return Response.json({
    turns: row.turns,
    flare: purse?.n ?? 0,
    selling: mode() !== null,
    places,
    workId: row.work_id,
    story,
    images,
    pages: pages.map(({ id, live, data }) => ({
      id,
      name: live.name,
      note: live.note,
      color: live.color,
      icon: live.icon,
      code: live.code,
      data: data ?? null,
    })),
  } satisfies World);
}
const fields = sql`id,version,name,note,color,icon,source,opens_at as "opensAt",picture,live is not null as live,
 live is not null and (live->>'source',live->>'name',live->>'note',live->>'color',live->>'icon',(live->>'opensAt')::int,live->>'picture') is distinct from (source,name,note,color,icon,opens_at,picture::text) as changed`;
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
  if (work === null) return world(user, id.data);
  return Response.json({
    pages: await database().execute(
      sql`select ${fields} from realms where work_id=${id.data} and ${mine(user, id.data)} order by created_at,id`,
    ),
  });
}
const action = z.discriminatedUnion("action", [
  identity.extend({ action: z.literal("save"), sheet }),
  // Code runs on a reader's phone, so opening it is a step of its own.
  identity.extend({
    action: z.literal("release"),
    checked: z.literal(true),
  }),
  identity.extend({ action: z.literal("close") }),
]);
async function modify(req: Request) {
  const body = await req.json().catch(() => null);
  // Only an operator may put code in front of readers.
  const user = await writer(req, body?.action === "release");
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  if (req.method === "POST") {
    const input = z.strictObject({ workId: z.uuid(), sheet }).safeParse(body);
    if (!input.success) return status(400);
    const { workId, sheet: s } = input.data;
    return database().transaction(async (tx) => {
      await lock(tx, user);
      const [work] = await tx.execute<{ n: number }>(
        sql`select (select count(*)::int from realms where work_id=w.id) n from works w where id=${workId} and owner_id=${user}`,
      );
      if (!work) return status(404);
      if (work.n >= maxPages) return status(409);
      const [made] = await tx.execute(
        sql`insert into realms(work_id,name,note,color,icon,source,opens_at,picture) values(${workId},${s.name},${s.note},${s.color},${s.icon},${s.source},${s.opensAt ?? steps[Math.min(2, work.n)]},${s.picture ?? null}) returning ${fields}`,
      );
      return Response.json(
        { ...made, built: compile(s.source) },
        { status: 201 },
      );
    });
  }
  const input = (
    req.method === "DELETE"
      ? identity.transform((v) => ({ ...v, action: "delete" as const }))
      : action
  ).safeParse(body);
  if (!input.success) return status(400);
  const data = input.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const [now] = await tx.execute<{ version: number } & Live>(
      sql`select r.version,r.name,r.note,r.color,r.icon,r.source,r.opens_at as "opensAt",r.picture from realms r join works w on w.id=r.work_id where r.id=${data.id} and w.owner_id=${user} for update of r`,
    );
    if (!now) return status(404);
    if (now.version !== data.version) return status(409);
    if (data.action === "delete") {
      // Someone paid to open it. It can be closed, but not thrown away.
      const [paid] = await tx.execute(
        sql`select 1 from realm_unlocks where realm_id=${data.id} limit 1`,
      );
      if (paid) return status(423);
      await tx.execute(sql`delete from realms where id=${data.id}`);
      return status(204);
    }
    if (data.action === "save") {
      const s = data.sheet;
      const [saved] = await tx.execute(
        sql`update realms set version=version+1,name=${s.name},note=${s.note},color=${s.color},icon=${s.icon},source=${s.source},opens_at=${s.opensAt ?? now.opensAt},picture=${s.picture === undefined ? now.picture : s.picture},updated_at=now() where id=${data.id} returning ${fields}`,
      );
      return Response.json({ ...saved, built: compile(s.source) });
    }
    let live: Live | null = null;
    if (data.action === "release") {
      const built = compile(now.source);
      if ("error" in built) return Response.json(built, { status: 422 });
      const { name, note, color, icon, source, opensAt, picture } = now;
      live = {
        name,
        note,
        color,
        icon,
        source,
        opensAt,
        picture,
        code: built.code,
      };
    }
    const [done] = await tx.execute(
      sql`update realms set version=version+1,live=${live && JSON.stringify(live)}::jsonb,updated_at=now() where id=${data.id} returning ${fields}`,
    );
    return Response.json(done);
  });
}
// A page keeps what it likes for one talk, in small amounts.
async function handlePUT(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const denied = await gatePolicy(user);
  if (denied) return denied;
  const text = await req.text();
  if (text.length > 65_000) return status(413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return status(400);
  }
  const input = z
    .strictObject({ chatId: z.uuid(), id: z.uuid(), data: z.json() })
    .safeParse(body);
  // Postgres cannot keep a null character.
  if (!input.success || text.includes("\\u0000")) return status(400);
  const { chatId, id, data } = input.data;
  const done = await database().execute(
    sql`insert into realm_saves(chat_id,realm_id,data) select ${chatId},r.id,${JSON.stringify(data)}::jsonb from realms r
 where r.id=${id} and r.live is not null and r.work_id=(select w.id ${talk(user, chatId)}) and ${opened(user, chatId)}
 on conflict(chat_id,realm_id) do update set data=excluded.data,updated_at=now() returning 1`,
  );
  return status(done.length ? 204 : 404);
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(modify);
export const PATCH = protectedRoute(modify);
export const DELETE = protectedRoute(modify);
export const PUT = protectedRoute(handlePUT);
