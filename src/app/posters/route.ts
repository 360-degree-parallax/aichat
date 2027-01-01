import { sql } from "drizzle-orm";
import sharp from "sharp";
import { database } from "../../lib/history";
import { catalog } from "../../lib/originals";
import { protectedRoute } from "../../lib/security";

const picture = (body: BodyInit) =>
  new Response(body, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600",
    },
  });

// The pictures behind the sign-in page, small. Ours from the public posters
// bucket come first; without one, the covers of what is already published.
async function handleGET(req: Request) {
  const n = Number(new URL(req.url).searchParams.get("n"));
  if (!Number.isInteger(n) || n < 0 || n > 23)
    return new Response(null, { status: 400 });
  const ours = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/posters/${n}.webp`,
    { signal: AbortSignal.timeout(3000) },
  ).catch(() => null);
  if (ours?.ok && ours.headers.get("content-type") === "image/webp")
    return picture(await ours.arrayBuffer());
  const rows = await database().execute<{ id: string }>(
    sql`select distinct p.id from works w join editions e on e.work_id=w.id and e.version=w.published,
 lateral (select e.content->>'cover' as id union all
 select c->'visuals'->>'portrait' from jsonb_array_elements(e.content->'cast') c) p
 where p.id is not null and not w.suspended and ${catalog(sql`w.owner_id`)} order by p.id limit 12`,
  );
  if (!rows.length) return new Response(null, { status: 404 });
  const [row] = await database().execute<{ data: string }>(
    sql`select encode(content,'base64') as data from assets where id=${rows[n % rows.length].id}`,
  );
  if (!row) return new Response(null, { status: 404 });
  const image = await sharp(Buffer.from(row.data, "base64"))
    .resize(240, 320, { fit: "cover", position: "top" })
    .flatten({ background: "#1b1420" })
    .webp({ quality: 72 })
    .toBuffer();
  return picture(new Uint8Array(image));
}
export const GET = protectedRoute(handleGET);
