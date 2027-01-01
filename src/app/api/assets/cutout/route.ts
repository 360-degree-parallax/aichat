import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { cutout } from "../../../../lib/cutout";
import { database, owner } from "../../../../lib/history";
import { status } from "../../../../lib/studio";
export const runtime = "nodejs";
// The original stays: a new transparent image is added next to it.
async function handlePOST(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const input = z
    .strictObject({ id: z.uuid().toLowerCase() })
    .safeParse(await req.json().catch(() => null));
  if (!input.success) return status(400);
  const { id } = input.data;
  const [row] = await database().execute<{ data: string }>(
    sql`select encode(content,'base64') as data from assets where owner_id=${user} and id=${id} and kind<>'audio'`,
  );
  if (!row) return status(404);
  const result = await cutout(Buffer.from(row.data, "base64"));
  if (!result) return status(422);
  const { data, info } = result;
  const [item] = await database()
    .execute(sql`insert into assets(owner_id,kind,name,alt,width,height,transparent,content)
 select owner_id,kind,name,alt,${info.width},${info.height},true,decode(${data.toString("base64")},'base64') from assets where owner_id=${user} and id=${id}
 returning id,kind,name,alt,width,height,transparent,octet_length(content) as bytes`);
  return item ? Response.json(item, { status: 201 }) : status(404);
}

export const POST = protectedRoute(handlePOST);
