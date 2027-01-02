import { catalog, writer } from "../../../lib/originals";
import { animate } from "../../../lib/animation";
import { protectedRoute } from "../../../lib/security";
import { gatePolicy, reader } from "../../../lib/safety";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { database, owner } from "../../../lib/history";
import { lock } from "../../../lib/rooms";

const limit = 15 * 1024 * 1024;
// Hosted functions pass about 4.5 MB at most: four minutes of music at 128k.
const audioLimit = 4 * 1024 * 1024;
const status = (status: number) => new Response(null, { status });
const fields = sql`id,kind,name,alt,width,height,transparent,octet_length(content) as bytes`;
const text = (n: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .refine((s) => !s.includes("\0"));
const labels = z.strictObject({ name: text(60), alt: text(300) });
const upload = labels.extend({
  kind: z.enum([
    "portrait",
    "expression",
    "background",
    "cover",
    "media",
    "audio",
  ]),
});
const identity = z.strictObject({ id: z.uuid().toLowerCase() });
async function handleGET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const user = id === null ? await owner(req) : await reader(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = id === null ? await gatePolicy(user) : null;
  if (deniedByPolicy) return deniedByPolicy;
  if (id === null)
    return Response.json({
      assets: await database().execute(
        sql`select ${fields} from assets where owner_id=${user} order by created_at desc`,
      ),
    });
  if (!z.uuid().safeParse(id).success) return status(400);
  const [row] = await database().execute<{ kind: string; data: string }>(
    sql`select kind,encode(content,'base64') as data from assets a where id=${id} and (owner_id=${user}
 or exists(select 1 from chats where owner_id=${user} and media @> to_jsonb(a.id::text))
 or exists(select 1 from chats c join works w on w.id::text=lower(c.opening->>'workId') join editions e on e.work_id=w.id and e.version=w.published
  where c.owner_id=${user} and e.content->'plot'->'world'->'combat'->'foes' @> jsonb_build_array(jsonb_build_object('assetId',a.id::text)))
 or exists(select 1 from sns s join chats c on lower(c.opening->>'workId')=s.work_id::text join works w on w.id=s.work_id
 where c.owner_id=${user} and s.pictures @> to_jsonb(a.id::text) and ${catalog(sql`w.owner_id`)} and not w.suspended)
 or exists(select 1 from editions e join works w on w.id=e.work_id and w.published=e.version
 where e.assets @> to_jsonb(a.id::text) and ${catalog(sql`w.owner_id`)} and not w.suspended and not blocked(w.owner_id,${user})))`,
  );
  if (!row) return status(404);
  const data = Buffer.from(row.data, "base64");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type":
        row.kind === "audio"
          ? (audioType(data) ?? "application/octet-stream")
          : "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// The bytes decide what a sound is, not the name or header it came with.
function audioType(b: Uint8Array) {
  const at = (i: number, s: string) =>
    Buffer.from(b.subarray(i, i + s.length)).toString("latin1") === s;
  if (at(0, "ID3") || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2))
    return "audio/mpeg";
  if (at(0, "OggS")) return "audio/ogg";
  if (at(0, "RIFF") && at(8, "WAVE")) return "audio/wav";
  if (at(4, "ftypM4A")) return "audio/mp4";
  return null;
}
async function receive(req: Request, limit: number) {
  const reader = req.body?.getReader();
  if (!reader) return status(400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return status(413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
// Only thumbnails may move.
async function convert(req: Request, moving: boolean) {
  const source = await receive(req, limit);
  if (source instanceof Response) return source;
  const image = sharp(source, {
    limitInputPixels: 16000000,
    failOn: "warning",
  });
  const meta = await image.metadata();
  const moves = meta.format === "gif" || (meta.pages ?? 1) > 1;
  if (
    !["png", "jpeg", "webp", "gif"].includes(meta.format) ||
    req.headers.get("content-type") !== "image/" + meta.format ||
    (moves && !moving)
  )
    return status(415);
  if (moves)
    return (
      (await animate(source)) ??
      Response.json({ error: "gif_large" }, { status: 413 })
    );
  const { data, info } = await image
    .autoOrient()
    .webp({ quality: 90 })
    .toBuffer({ resolveWithObject: true });
  if (data.length > limit) return status(413);
  return {
    data,
    info,
    transparent: meta.hasAlpha && !(await sharp(data).stats()).isOpaque,
  };
}
async function record(req: Request) {
  const data = await receive(req, audioLimit);
  if (data instanceof Response) return data;
  if (!audioType(data)) return status(415);
  return { data, info: { width: 0, height: 0 }, transparent: false };
}
async function handlePOST(req: Request) {
  const user = req.method === "GET" ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const input = upload.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!input.success) return status(400);
  const { kind, name, alt } = input.data;
  const result = await (
    kind === "audio" ? record(req) : convert(req, kind === "cover")
  ).catch(() => status(415));
  if (result instanceof Response) return result;
  const { data, info, transparent } = result;
  const [item] = await database()
    .execute(sql`insert into assets(owner_id,kind,name,alt,width,height,transparent,content)
 values(${user},${kind},${name},${alt},${info.width},${info.height},${transparent},decode(${data.toString("base64")},'base64')) returning ${fields}`);
  return Response.json(item, { status: 201 });
}
async function handlePATCH(req: Request) {
  const user = req.method === "GET" ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const input = identity
    .extend(labels.shape)
    .safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const { id, name, alt } = input.data;
  const [item] = await database().execute(
    sql`update assets set name=${name},alt=${alt} where owner_id=${user} and id=${id} returning ${fields}`,
  );
  return item ? Response.json(item) : status(404);
}
async function handleDELETE(req: Request) {
  const user = req.method === "GET" ? await owner(req) : await writer(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const input = identity.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const { id } = input.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    const [used] = await tx.execute(sql`select 1 from (
 select profile->'visuals' as v from characters where owner_id=${user}
 union all select visuals from chats where owner_id=${user}
 union all select jsonb_build_object('portrait',${id}::text) from works w where owner_id=${user} and (strpos(draft::text,${id})>0
 or exists(select 1 from editions where work_id=w.id and strpos(content::text,${id})>0))
 union all select jsonb_build_object('portrait',${id}::text) from chats where media @> to_jsonb(${id}::text)
 ) snapshots where v->>'portrait'=${id} or v->>'background'=${id}
 or v->'expressions' @> ${JSON.stringify([{ assetId: id }])}::jsonb
 or v->'scenes' @> ${JSON.stringify([{ assetId: id }])}::jsonb limit 1`);
    if (used) return status(409);
    const [removed] = await tx.execute(
      sql`delete from assets where owner_id=${user} and id=${id} returning id`,
    );
    return status(removed ? 204 : 404);
  });
}

export const GET = protectedRoute(handleGET);
export const POST = protectedRoute(handlePOST);
export const PATCH = protectedRoute(handlePATCH);
export const DELETE = protectedRoute(handleDELETE);
