import { z } from "zod";
import { introduce } from "../../../../lib/discover";
import { owner } from "../../../../lib/history";
import { status } from "../../../../lib/studio";
export async function GET(req: Request) {
  const user = await owner(req);
  if (!user) return status(401);
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get("id"));
  return id.success ? introduce(user, id.data) : status(400);
}
