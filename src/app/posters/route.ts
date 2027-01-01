import { sql } from "drizzle-orm";
import sharp from "sharp";
import { database } from "../../lib/history";
import { catalog } from "../../lib/originals";
import { protectedRoute } from "../../lib/security";

// The covers behind the sign-in page. Only what is already published, and small.
async function handleGET(req: Request) {
  const n = Number(new URL(req.url).searchParams.get("n"));
  if (!Number.isInteger(n) || n < 0 || n > 11)
    return new Response(null, { status: 400 });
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
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
export const GET = protectedRoute(handleGET);
