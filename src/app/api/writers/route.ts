import { protectedRoute } from "../../../lib/security";
import { gatePolicy } from "../../../lib/safety";
import { writers } from "../../../lib/discover";
import { owner } from "../../../lib/history";
import { status } from "../../../lib/studio";
async function handleGET(req: Request) {
  const user = await owner(req);
  if (user instanceof Response) return user;
  if (!user) return status(401);
  const deniedByPolicy = await gatePolicy(user);
  if (deniedByPolicy) return deniedByPolicy;
  return writers(user, new URL(req.url).searchParams);
}

export const GET = protectedRoute(handleGET);
