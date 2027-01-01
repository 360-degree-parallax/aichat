import { protectedRoute } from "../../../../lib/security";
import { gatePolicy } from "../../../../lib/safety";
import { topics } from "../../../../lib/discover";
import { owner } from "../../../../lib/history";
import { status } from "../../../../lib/studio";
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return q.length > 100 ? status(400) : topics(user, q.replace(/^#/, ""));
}

export const GET = protectedRoute(handleGET);
