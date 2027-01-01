import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { z } from "zod";
import { introduce } from "../../../../lib/discover";
import { owner } from "../../../../lib/history";
import { status } from "../../../../lib/studio";
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get("id"));
  return id.success ? introduce(user, id.data) : status(400);
}

export const GET = protectedRoute(handleGET);
