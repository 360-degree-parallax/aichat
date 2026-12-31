import sharp from "sharp";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { database, owner } from "../../../lib/history";
import { lock } from "../../../lib/rooms";

const limit = 15 * 1024 * 1024;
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
  kind: z.enum(["portrait", "expression", "background"]),
});
const identity = z.strictObject({ id: z.uuid().toLowerCase() });
const inVisuals = (v: SQL, id: string) => {
  const ref = JSON.stringify([{ assetId: id }]);
  return sql`(${v}->>'portrait'=${id} or ${v}->>'background'=${id}
 or ${v}->'expressions' @> ${ref}::jsonb or ${v}->'scenes' @> ${ref}::jsonb or ${v}->'standings' @> ${ref}::jsonb)`;
};
export async function GET(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const id = new URL(req.url).searchParams.get("id");
  if (id === null)
    return Response.json({
      assets: await database().execute(
        sql`select ${fields} from assets where owner_id=${user} order by created_at desc`,
      ),
    });
  if (!z.uuid().safeParse(id).success) return status(400);
  // Besides the uploader: pictures of a published work, and the ones frozen
  // into a reader's own room. Blocking and suspension close both.
  const ref = id.toLowerCase();
  const [row] = await database().execute<{ data: string }>(
    sql`select encode(a.content,'base64') as data from assets a where a.id=${ref} and (a.owner_id=${user} or (not blocked(a.owner_id,${user}) and (
 exists(select 1 from works w join editions e on e.work_id=w.id and e.version=w.published
  where w.owner_id=a.owner_id and not w.suspended and ${ref}=any(content_assets(e.content)))
 or exists(select 1 from chats c where c.owner_id=${user} and c.opening is not null and ${inVisuals(sql`c.visuals`, ref)}
  and not exists(select 1 from works w where w.id::text=c.opening->>'workId' and w.suspended)))))`,
  );
  return row
    ? new Response(new Uint8Array(Buffer.from(row.data, "base64")), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : status(404);
}

async function convert(req: Request) {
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
  const image = sharp(Buffer.concat(chunks), {
    limitInputPixels: 16000000,
    failOn: "warning",
  });
  const meta = await image.metadata();
  if (
    !["png", "jpeg", "webp"].includes(meta.format) ||
    req.headers.get("content-type") !== "image/" + meta.format ||
    (meta.pages ?? 1) > 1
  )
    return status(415);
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
export async function POST(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const input = upload.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!input.success) return status(400);
  const { kind, name, alt } = input.data;
  const result = await convert(req).catch(() => status(415));
  if (result instanceof Response) return result;
  const { data, info, transparent } = result;
  const [item] = await database()
    .execute(sql`insert into assets(owner_id,kind,name,alt,width,height,transparent,content)
 values(${user},${kind},${name},${alt},${info.width},${info.height},${transparent},decode(${data.toString("base64")},'base64')) returning ${fields}`);
  return Response.json(item, { status: 201 });
}
export async function PATCH(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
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
export async function DELETE(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const input = identity.safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const { id } = input.data;
  return database().transaction(async (tx) => {
    await lock(tx, user);
    // Characters, any room holding a snapshot, work drafts and every edition.
    const [used] = await tx.execute(sql`select 1 from (
 select 1 from characters where owner_id=${user} and ${inVisuals(sql`profile->'visuals'`, id)}
 union all select 1 from chats where ${inVisuals(sql`visuals`, id)}
 union all select 1 from works where owner_id=${user} and ${id}=any(content_assets(draft))
 union all select 1 from works w join editions e on e.work_id=w.id where w.owner_id=${user} and ${id}=any(content_assets(e.content))
 ) refs limit 1`);
    if (used) return status(409);
    const [removed] = await tx.execute(
      sql`delete from assets where owner_id=${user} and id=${id} returning id`,
    );
    return status(removed ? 204 : 404);
  });
}
