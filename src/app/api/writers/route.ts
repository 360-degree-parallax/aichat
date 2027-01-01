import { protectedRoute } from "../../../lib/security";
import { reader } from "../../../lib/safety";
import { writers } from "../../../lib/discover";
import { status } from "../../../lib/studio";
async function handleGET(req: Request) {
  const user = await reader(req);
  if (user instanceof Response) return user;
  return writers(user, new URL(req.url).searchParams);
}

export const GET = protectedRoute(handleGET);
