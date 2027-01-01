import { protectedRoute } from "../../../../lib/security";
import { reader } from "../../../../lib/safety";
import { z } from "zod";
import { introduce } from "../../../../lib/discover";
import { status } from "../../../../lib/studio";
async function handleGET(req: Request) {
  const user = await reader(req);
  if (user instanceof Response) return user;
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get("id"));
  return id.success ? introduce(user, id.data) : status(400);
}

export const GET = protectedRoute(handleGET);
